
require('dotenv').config();
const { promisify } = require('node:util');
const {
  createHash,
  randomBytes,
  scrypt: scryptCallback,
  timingSafeEqual,
} = require('node:crypto');
const express = require('express');
const http = require('node:http');
const attachChessMultiplayer = require('./chessMultiplayer');
const mongoose = require('mongoose');
const { ipKeyGenerator, rateLimit } = require('express-rate-limit');
const connectDB = require('./config/db');
const Product = require('./models/Product');
const Order = require('./models/Order');
const User = require('./models/User');
const ArcadeScore = require('./models/ArcadeScore');
const ChessMatch = require('./models/ChessMatch');
const ChessTournament = require('./models/ChessTournament');
const Session = require('./models/Session');
const WishlistItem = require('./models/WishlistItem');
const Review = require('./models/Review');

const scrypt = promisify(scryptCallback);
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const PASSWORD_KEY_LENGTH = 64;

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const derivedKey = await scrypt(password, salt, PASSWORD_KEY_LENGTH);

  return `${salt.toString('hex')}:${derivedKey.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
  const [saltHex, keyHex] = storedHash.split(':');

  if (
    !saltHex ||
    !keyHex ||
    !/^[a-f0-9]+$/i.test(saltHex) ||
    !/^[a-f0-9]+$/i.test(keyHex)
  ) {
    return false;
  }

  const expectedKey = Buffer.from(keyHex, 'hex');

  if (expectedKey.length !== PASSWORD_KEY_LENGTH) {
    return false;
  }

  const actualKey = await scrypt(
    password,
    Buffer.from(saltHex, 'hex'),
    PASSWORD_KEY_LENGTH
  );

  return timingSafeEqual(expectedKey, actualKey);
}

function publicUser(user) {
  return {
    id: user._id ? user._id.toString() : user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.created_at,
  };
}

async function createSession(userId) {
  const token = randomBytes(32).toString('base64url');
  const now = Date.now();

  await Session.create({
    token_hash: hashToken(token),
    user_id: userId,
    expires_at: new Date(now + SESSION_TTL_MS),
    created_at: new Date(now),
  });

  return token;
}

async function requireAuth(req, res, next) {
  try {
    const authorization = req.get('authorization') || '';
    const match = authorization.match(/^Bearer ([A-Za-z0-9_-]+)$/);

    if (!match) {
      throw new ApiError(401, 'Authentication required.');
    }

    const session = await Session.findOne({
      token_hash: hashToken(match[1]),
      expires_at: { $gt: new Date() },
    }).populate('user_id');

    if (!session || !session.user_id) {
      throw new ApiError(401, 'Invalid or expired session.');
    }

    req.user = publicUser(session.user_id);
    req.tokenHash = session.token_hash;

    next();
  } catch (error) {
    next(error);
  }
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return next(new ApiError(403, 'Administrator access required.'));
  }

  next();
}

function requireCustomer(req, res, next) {
  if (req.user.role !== 'customer') {
    return next(new ApiError(403, 'A customer account is required.'));
  }

  next();
}

function wishlistProduct(product) {
  return {
    ...product,
    _id: product._id.toString(),
    id: product.legacyId ?? product._id.toString()
  };
}

function isDuplicateReviewError(error) {
  if (error?.code !== 11000) return false;

  const response = error.errorResponse || error;
  const keyPattern = error.keyPattern || response.keyPattern;
  if (keyPattern) {
    const fields = Object.keys(keyPattern);
    return fields.length === 2 &&
      keyPattern.product === 1 &&
      keyPattern.customer === 1;
  }

  return `${error.message || ''} ${response.errmsg || ''}`.includes('product_1_customer_1');
}

function validateReviewInput(input, { partial = false } = {}) {
  const update = {};

  if (!partial || Object.hasOwn(input, 'rating')) {
    if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
      throw new ApiError(400, 'Rating must be a whole number between 1 and 5.');
    }
    update.rating = input.rating;
  }

  if (!partial || Object.hasOwn(input, 'body')) {
    if (
      typeof input.body !== 'string' ||
      input.body.trim().length < 10 ||
      input.body.trim().length > 2000
    ) {
      throw new ApiError(400, 'Review comment must be between 10 and 2000 characters.');
    }
    update.body = input.body.trim();
  }

  if (Object.hasOwn(input, 'title')) {
    if (typeof input.title !== 'string' || input.title.trim().length > 120) {
      throw new ApiError(400, 'Review title must be no longer than 120 characters.');
    }
    update.title = input.title.trim();
  } else if (!partial) {
    update.title = '';
  }

  if (partial && Object.keys(update).length === 0) {
    throw new ApiError(400, 'At least one review field must be provided.');
  }

  return update;
}

async function getReviewSummary(productId) {
  const [summary] = await Review.aggregate([
    { $match: { product: new mongoose.Types.ObjectId(String(productId)) } },
    {
      $group: {
        _id: null,
        ratingAverage: { $avg: '$rating' },
        reviewCount: { $sum: 1 }
      }
    }
  ]);

  return {
    ratingAverage: summary ? Math.round(summary.ratingAverage * 100) / 100 : 0,
    reviewCount: summary?.reviewCount || 0
  };
}

function isWishlistDuplicateKey(error, userId, productId) {
  if (error?.code !== 11000) return false;

  const response = error.errorResponse || error;
  const keyPattern = error.keyPattern || response.keyPattern;
  const keyValue = error.keyValue || response.keyValue;

  if (keyPattern) {
    const fields = Object.keys(keyPattern);
    if (
      fields.length !== 2 ||
      keyPattern.user_id !== 1 ||
      keyPattern.product_id !== 1
    ) {
      return false;
    }
  }

  if (keyValue) {
    const fields = Object.keys(keyValue);
    if (
      fields.length !== 2 ||
      !fields.includes('user_id') ||
      !fields.includes('product_id') ||
      String(keyValue.user_id) !== String(userId) ||
      String(keyValue.product_id) !== String(productId)
    ) {
      return false;
    }
  }

  return Boolean(keyPattern || keyValue);
}

function createApp() {
  const app = express();

  const configuredProxyHops = Number(process.env.TRUST_PROXY_HOPS);
  if (Number.isInteger(configuredProxyHops) && configuredProxyHops >= 1 && configuredProxyHops <= 3) {
    app.set('trust proxy', configuredProxyHops);
  } else if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  } else {
    app.set('trust proxy', false);
  }

  const loginRateLimitHandler = (req, res) => {
    const resetTime = req.rateLimit?.resetTime;
    const resetMilliseconds = resetTime instanceof Date
      ? resetTime.getTime()
      : Number(resetTime);
    const remainingMilliseconds = Number.isFinite(resetMilliseconds)
      ? resetMilliseconds - Date.now()
      : NaN;
    const retryAfter = Number.isFinite(remainingMilliseconds) && remainingMilliseconds > 0
      ? Math.ceil(remainingMilliseconds / 1000)
      : 900;

    res.set('Retry-After', String(retryAfter));
    res.status(429).json({
      error: 'Too many login attempts. Please try again later.',
    });
  };

  const loginIpLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: loginRateLimitHandler,
  });

  const loginCredentialLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => {
      const ip = ipKeyGenerator(req.ip || '0.0.0.0');
      const email = typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';
      const emailKey = createHash('sha256').update(email).digest('hex');
      return `${ip}:${emailKey}`;
    },
    handler: loginRateLimitHandler,
  });

  const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.disable('x-powered-by');

  app.use((req, res, next) => {
    const origin = req.get('origin');

    if (origin && !allowedOrigins.includes(origin)) {
      return res.status(403).json({ error: 'Origin not allowed.' });
    }

    if (origin) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Vary', 'Origin');
    }

    res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');

    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }

    next();
  });

  app.use(express.json({ limit: '10kb' }));

  const authenticate = requireAuth;

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  // Get all products from MongoDB
  app.get('/api/products', async (req, res, next) => {
    try {
      const products = await Product.find().sort({ createdAt: 1 }).lean();
      if (products.length === 0) {
        return res.json([]);
      }

      const reviewSummaries = await Review.aggregate([
        {
          $match: {
            product: { $in: products.map(product => product._id) }
          }
        },
        {
          $group: {
            _id: '$product',
            ratingAverage: { $avg: '$rating' },
            reviewCount: { $sum: 1 }
          }
        }
      ]);
      const summariesByProductId = new Map(reviewSummaries.map(summary => [
        String(summary._id),
        {
          ratingAverage: Math.round(summary.ratingAverage * 100) / 100,
          reviewCount: summary.reviewCount
        }
      ]));

      res.json(products.map(product => ({
        ...product,
        id: product.legacyId ?? product._id.toString(),
        ratingAverage: summariesByProductId.get(String(product._id))?.ratingAverage ?? 0,
        reviewCount: summariesByProductId.get(String(product._id))?.reviewCount ?? 0
      })));
    } catch (error) {
      next(error);
    }
  });

  // Add a product (administrators only)
  app.post('/api/products', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const {
        name,
        price,
        rating,
        category,
        image,
        description,
        subcategory,
        sizes,
        colors,
      } = req.body || {};

      if (
        typeof name !== 'string' ||
        !name.trim() ||
        typeof category !== 'string' ||
        !category.trim() ||
        typeof image !== 'string' ||
        !image.trim() ||
        typeof description !== 'string' ||
        !description.trim()
      ) {
        throw new ApiError(400, 'All product fields are required.');
      }

      if (
        typeof price !== 'number' ||
        !Number.isFinite(price) ||
        price <= 0 ||
        typeof rating !== 'number' ||
        !Number.isFinite(rating) ||
        rating < 0 ||
        rating > 5
      ) {
        throw new ApiError(400, 'Invalid product price or rating.');
      }

      const product = await Product.create({
        name: name.trim(),
        price,
        rating,
        category: category.trim(),
        image: image.trim(),
        description: description.trim(),
        subcategory: typeof subcategory === 'string' ? subcategory.trim() : '',
        sizes: Array.isArray(sizes) ? sizes.filter(item => typeof item === 'string').map(item => item.trim()).filter(Boolean) : [],
        colors: Array.isArray(colors) ? colors.filter(item => typeof item === 'string').map(item => item.trim()).filter(Boolean) : [],
      });

      res.status(201).json({
        ...product.toObject(),
        id: product._id.toString(),
      });
    } catch (error) {
      next(error);
    }
  });


  // Update a product (administrators only)
  app.put('/api/products/:id', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const {
        name,
        price,
        rating,
        category,
        image,
        description,
        subcategory,
        sizes,
        colors,
      } = req.body || {};

      if (
        typeof name !== 'string' || !name.trim() ||
        typeof category !== 'string' || !category.trim() ||
        typeof image !== 'string' || !image.trim() ||
        typeof description !== 'string' || !description.trim()
      ) {
        throw new ApiError(400, 'All product fields are required.');
      }

      if (
        typeof price !== 'number' || !Number.isFinite(price) || price <= 0 ||
        typeof rating !== 'number' || !Number.isFinite(rating) ||
        rating < 0 || rating > 5
      ) {
        throw new ApiError(400, 'Invalid product price or rating.');
      }

      if (!mongoose.isValidObjectId(req.params.id)) {
        throw new ApiError(400, 'Invalid product ID.');
      }

      const product = await Product.findByIdAndUpdate(
        req.params.id,
        {
          name: name.trim(),
          price,
          rating,
          category: category.trim(),
          image: image.trim(),
          description: description.trim(),
          subcategory: typeof subcategory === 'string' ? subcategory.trim() : '',
          sizes: Array.isArray(sizes) ? sizes.filter(item => typeof item === 'string').map(item => item.trim()).filter(Boolean) : [],
          colors: Array.isArray(colors) ? colors.filter(item => typeof item === 'string').map(item => item.trim()).filter(Boolean) : [],
        },
        { new: true, runValidators: true }
      );

      if (!product) {
        throw new ApiError(404, 'Product not found.');
      }

      res.json({
        ...product.toObject(),
        id: product.legacyId ?? product._id.toString(),
      });
    } catch (error) {
      next(error);
    }
  });

  // Delete a product (administrators only)
  app.delete('/api/products/:id', authenticate, requireAdmin, async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        throw new ApiError(400, 'Invalid product ID.');
      }

      const product = await Product.findByIdAndDelete(req.params.id);

      if (!product) {
        throw new ApiError(404, 'Product not found.');
      }

      res.json({ message: 'Product deleted successfully.' });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/products/:productId/reviews', async (req, res, next) => {
    try {
      const { productId } = req.params;
      if (!mongoose.isObjectIdOrHexString(productId)) {
        throw new ApiError(400, 'Invalid product ID.');
      }

      const product = await Product.findById(productId).select('_id').lean();
      if (!product) {
        throw new ApiError(404, 'Product not found.');
      }

      const parsePositiveInteger = (value, fallback, maximum) => {
        if (value === undefined) return fallback;
        if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
        const parsed = Number(value);
        return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= maximum
          ? parsed
          : null;
      };
      const page = parsePositiveInteger(req.query.page, 1, Number.MAX_SAFE_INTEGER);
      const limit = parsePositiveInteger(req.query.limit, 10, 100);
      if (page === null || limit === null) {
        throw new ApiError(400, 'Page and limit must be positive integers; limit cannot exceed 100.');
      }

      const summary = await getReviewSummary(product._id);
      const total = summary.reviewCount;
      const totalPages = Math.ceil(total / limit);
      const reviews = page > totalPages
        ? []
        : await Review.find({ product: product._id })
          .populate('customer', 'name')
          .sort({ createdAt: -1, _id: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean();

      res.json({
        reviews,
        page,
        limit,
        total,
        totalPages,
        ...summary
      });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/products/:productId/reviews', authenticate, requireCustomer, async (req, res, next) => {
    try {
      const { productId } = req.params;
      if (!mongoose.isObjectIdOrHexString(productId)) {
        throw new ApiError(400, 'Invalid product ID.');
      }

      const product = await Product.findById(productId).select('_id').lean();
      if (!product) {
        throw new ApiError(404, 'Product not found.');
      }

      const purchasedProduct = await Order.exists({
        customer: req.user.id,
        status: 'delivered',
        'items.product': product._id
      });
      if (!purchasedProduct) {
        throw new ApiError(403, 'A delivered order containing this product is required to leave a review.');
      }

      const reviewFields = validateReviewInput(req.body || {});
      let review;
      try {
        review = await Review.create({
          product: product._id,
          customer: req.user.id,
          ...reviewFields
        });
      } catch (error) {
        if (isDuplicateReviewError(error)) {
          throw new ApiError(409, 'You have already reviewed this product.');
        }
        throw error;
      }

      try {
        const [savedReview, summary] = await Promise.all([
          Review.findById(review._id)
            .populate('customer', 'name')
            .lean(),
          getReviewSummary(product._id)
        ]);
        res.status(201).json({ review: savedReview, ...summary });
      } catch (error) {
        console.error('Review saved but response enrichment failed:', error);
        res.status(201).json({
          review: review.toObject(),
          saved: true,
          summaryAvailable: false,
          message: 'Your review was saved, but its rating summary could not be refreshed.'
        });
      }
    } catch (error) {
      if (isDuplicateReviewError(error)) {
        return next(new ApiError(409, 'You have already reviewed this product.'));
      }
      next(error);
    }
  });

  app.put('/api/reviews/:reviewId', authenticate, requireCustomer, async (req, res, next) => {
    try {
      const { reviewId } = req.params;
      if (!mongoose.isObjectIdOrHexString(reviewId)) {
        throw new ApiError(400, 'Invalid review ID.');
      }

      const update = validateReviewInput(req.body || {}, { partial: true });
      const review = await Review.findOneAndUpdate(
        { _id: reviewId, customer: req.user.id },
        { $set: update },
        { returnDocument: 'after', runValidators: true }
      ).populate('customer', 'name');

      if (!review) {
        throw new ApiError(404, 'Review not found.');
      }

      const summary = await getReviewSummary(review.product);
      res.json({ review, ...summary });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/reviews/:reviewId', authenticate, requireCustomer, async (req, res, next) => {
    try {
      const { reviewId } = req.params;
      if (!mongoose.isObjectIdOrHexString(reviewId)) {
        throw new ApiError(400, 'Invalid review ID.');
      }

      const review = await Review.findOneAndDelete({
        _id: reviewId,
        customer: req.user.id
      });
      if (!review) {
        throw new ApiError(404, 'Review not found.');
      }

      const summary = await getReviewSummary(review.product);
      res.json({ message: 'Review deleted successfully.', ...summary });
    } catch (error) {
      next(error);
    }
  });

  // Get the logged-in customer's wishlist
  app.get('/api/wishlist', authenticate, requireCustomer, async (req, res, next) => {
    try {
      const wishlistItems = await WishlistItem.find({ user_id: req.user.id })
        .populate('product_id')
        .sort({ createdAt: -1 })
        .lean();

      const staleItemIds = wishlistItems
        .filter(item => !item.product_id)
        .map(item => item._id);

      if (staleItemIds.length) {
        await WishlistItem.deleteMany({
          _id: { $in: staleItemIds },
          user_id: req.user.id
        });
      }

      res.json({
        items: wishlistItems
          .filter(item => item.product_id)
          .map(item => wishlistProduct(item.product_id))
      });
    } catch (error) {
      next(error);
    }
  });

  // Add a product to the logged-in customer's wishlist
  app.post('/api/wishlist', authenticate, requireCustomer, async (req, res, next) => {
    try {
      const { productId } = req.body || {};
      if (typeof productId !== 'string' || !mongoose.isObjectIdOrHexString(productId)) {
        throw new ApiError(400, 'A valid product ID is required.');
      }

      const product = await Product.findById(productId).lean();
      if (!product) {
        throw new ApiError(404, 'Product not found.');
      }

      const userId = new mongoose.Types.ObjectId(req.user.id);
      const productObjectId = product._id;
      let created = false;

      try {
        const result = await WishlistItem.updateOne(
          { user_id: userId, product_id: productObjectId },
          { $setOnInsert: { user_id: userId, product_id: productObjectId } },
          { upsert: true }
        );
        created = result.upsertedCount === 1;
      } catch (error) {
        if (!isWishlistDuplicateKey(error, userId, productObjectId)) {
          throw error;
        }
      }

      res.status(created ? 201 : 200).json({
        product: wishlistProduct(product)
      });
    } catch (error) {
      next(error);
    }
  });

  // Remove a product from the logged-in customer's wishlist
  app.delete('/api/wishlist/:productId', authenticate, requireCustomer, async (req, res, next) => {
    try {
      const { productId } = req.params;
      if (!mongoose.isObjectIdOrHexString(productId)) {
        throw new ApiError(400, 'A valid product ID is required.');
      }

      const result = await WishlistItem.deleteOne({
        user_id: req.user.id,
        product_id: productId
      });
      if (result.deletedCount === 0) {
        throw new ApiError(404, 'Wishlist item not found.');
      }

      res.json({ message: 'Wishlist item removed successfully.' });
    } catch (error) {
      next(error);
    }
  });

  // Place an order (logged-in customers only)
  app.post('/api/orders', authenticate, async (req, res, next) => {
    try {
      const { items, delivery } = req.body || {};

      if (!Array.isArray(items) || items.length < 1 || items.length > 50) {
        throw new ApiError(400, 'Your order must contain between 1 and 50 items.');
      }

      const deliveryFields = ['fullName', 'phone', 'address', 'city'];

      for (const field of deliveryFields) {
        if (
          typeof delivery?.[field] !== 'string' ||
          delivery[field].trim().length < 2 ||
          delivery[field].trim().length > 200
        ) {
          throw new ApiError(400, `Please provide a valid delivery ${field}.`);
        }
      }

      const orderItems = [];
      let total = 0;

      for (const item of items) {
        const productId = item?.productId;
        const quantity = Number(item?.quantity);

        if (
          (typeof productId !== 'string' && typeof productId !== 'number') ||
          !String(productId).trim() ||
          !Number.isSafeInteger(quantity) ||
          quantity < 1 ||
          quantity > 100
        ) {
          throw new ApiError(400, 'Invalid product or quantity in your order.');
        }

        let product;

        if (mongoose.isValidObjectId(String(productId))) {
          product = await Product.findById(String(productId));
        } else if (
          Number.isSafeInteger(Number(productId)) &&
          Number(productId) > 0
        ) {
          product = await Product.findOne({ legacyId: Number(productId) });
        }

        if (!product) {
          throw new ApiError(404, `Product ${productId} was not found.`);
        }

        const size = typeof item?.size === 'string' ? item.size.trim() : '';
        const color = typeof item?.color === 'string' ? item.color.trim() : '';

        if (product.category === 'Clothing') {
          if (product.sizes?.length && !product.sizes.includes(size)) {
            throw new ApiError(400, 'Please select a valid size for ' + product.name + '.');
          }

          if (product.colors?.length && !product.colors.includes(color)) {
            throw new ApiError(400, 'Please select a valid colour for ' + product.name + '.');
          }
        }

        orderItems.push({
          product: product._id,
          productName: product.name,
          image: product.image,
          size,
          color,
          quantity,
          unitPrice: product.price
        });

        total += product.price * quantity;
      }

      const order = await Order.create({
        customer: req.user.id,
        items: orderItems,
        total: Math.round(total * 100) / 100,
        delivery: {
          fullName: delivery.fullName.trim(),
          phone: delivery.phone.trim(),
          address: delivery.address.trim(),
          city: delivery.city.trim()
        }
      });

      res.status(201).json({
        message: 'Order placed successfully.',
        order: {
          id: order._id.toString(),
          items: order.items,
          total: order.total,
          delivery: order.delivery,
          status: order.status,
          createdAt: order.createdAt
        }
      });
    } catch (error) {
      next(error);
    }
  });

  // View the logged-in customer's own order history
  app.get('/api/orders', authenticate, async (req, res, next) => {
    try {
      const orders = await Order.find({ customer: req.user.id })
        .sort({ createdAt: -1 })
        .lean();

      res.json({ orders });
    } catch (error) {
      next(error);
    }
  });

  // View all customer orders (administrators only)
  app.get('/api/admin/orders', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const orders = await Order.find()
        .populate('customer', 'name email')
        .sort({ createdAt: -1 })
        .lean();

      res.json({ orders });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/admin/dashboard', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const [orderSummary, categoryCounts, recentOrders] = await Promise.all([
        Order.aggregate([
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              totalSales: {
                $sum: {
                  $cond: [{ $ne: ['$status', 'cancelled'] }, '$total', 0]
                }
              },
              pendingOrders: {
                $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
              },
              deliveredOrders: {
                $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] }
              }
            }
          }
        ]),
        Product.aggregate([
          {
            $group: {
              _id: '$category',
              productCount: { $sum: 1 }
            }
          },
          { $sort: { _id: 1 } }
        ]),
        Order.find()
          .populate('customer', 'name')
          .sort({ createdAt: -1 })
          .limit(8)
          .lean()
      ]);
      const summary = orderSummary[0] || {
        totalOrders: 0,
        totalSales: 0,
        pendingOrders: 0,
        deliveredOrders: 0
      };
      const productCount = categoryCounts.reduce((total, category) => total + category.productCount, 0);

      res.json({
        summary: {
          totalOrders: summary.totalOrders,
          totalSales: Math.round(summary.totalSales * 100) / 100,
          pendingOrders: summary.pendingOrders,
          deliveredOrders: summary.deliveredOrders,
          productCount
        },
        inventory: {
          stockQuantitiesTracked: false,
          categories: categoryCounts.map(category => ({
            category: category._id,
            productCount: category.productCount
          }))
        },
        recentOrders
      });
    } catch (error) {
      next(error);
    }
  });

  // Update an order status (administrators only)
  app.patch('/api/admin/orders/:id/status', authenticate, requireAdmin, async (req, res, next) => {
    try {
      const { id } = req.params;
      const { status } = req.body || {};
      const allowedStatuses = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];

      if (!mongoose.isValidObjectId(id)) {
        throw new ApiError(400, 'Invalid order ID.');
      }

      if (!allowedStatuses.includes(status)) {
        throw new ApiError(400, 'Invalid order status.');
      }

      const order = await Order.findByIdAndUpdate(
        id,
        { status },
        { new: true, runValidators: true }
      ).populate('customer', 'name email');

      if (!order) {
        throw new ApiError(404, 'Order not found.');
      }

      res.json({
        message: 'Order status updated successfully.',
        order
      });
    } catch (error) {
      next(error);
    }
  });

  // Register a new account
  app.post('/api/auth/register', async (req, res, next) => {
    try {
      const { name, email, password } = req.body || {};

      if (
        typeof name !== 'string' ||
        name.trim().length < 1 ||
        name.trim().length > 80
      ) {
        throw new ApiError(400, 'Name must be between 1 and 80 characters.');
      }

      if (
        typeof email !== 'string' ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ) {
        throw new ApiError(400, 'A valid email address is required.');
      }

      if (
        typeof password !== 'string' ||
        password.length < 8 ||
        password.length > 128
      ) {
        throw new ApiError(400, 'Password must be between 8 and 128 characters.');
      }

      const normalizedEmail = email.trim().toLowerCase();
      const existingUser = await User.findOne({ email: normalizedEmail });

      if (existingUser) {
        throw new ApiError(409, 'An account with that email already exists.');
      }

      const user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        password_hash: await hashPassword(password),
      });

      const token = await createSession(user._id);

      res.status(201).json({
        user: publicUser(user),
        token,
      });
    } catch (error) {
      if (error.code === 11000) {
        return next(new ApiError(409, 'An account with that email already exists.'));
      }
      next(error);
    }
  });

  // Log in
  app.post('/api/auth/login', loginIpLimiter, loginCredentialLimiter, async (req, res, next) => {
    try {
      const { email, password } = req.body || {};

      if (typeof email !== 'string' || typeof password !== 'string') {
        throw new ApiError(400, 'Email and password are required.');
      }

      const user = await User.findOne({
        email: email.trim().toLowerCase(),
      });

      if (!user || !(await verifyPassword(password, user.password_hash))) {
        throw new ApiError(401, 'Invalid email or password.');
      }

      const token = await createSession(user._id);

      res.json({
        user: publicUser(user),
        token,
      });
    } catch (error) {
      next(error);
    }
  });

  // Get the currently logged-in user
  app.get('/api/auth/me', authenticate, (req, res) => {
    res.json({ user: req.user });
  });

  // Log out
  app.post('/api/auth/logout', authenticate, async (req, res, next) => {
    try {
      await Session.deleteOne({ token_hash: req.tokenHash });
      res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  });


  // Save a score for the authenticated customer
  app.post('/api/arcade/scores', authenticate, async (req, res, next) => {
    try {
      const { game, score } = req.body || {};

      if (!['snake', 'brain-blocks', 'chess'].includes(game)) {
        throw new ApiError(400, 'Invalid game.');
      }

      if (!Number.isSafeInteger(score) || score < 0 || score > 1000000) {
        throw new ApiError(400, 'Score must be a valid whole number.');
      }

      const savedScore = await ArcadeScore.create({
        user_id: req.user.id,
        game,
        score
      });

      res.status(201).json({
        message: 'Arcade score saved successfully.',
        score: {
          id: savedScore._id,
          game: savedScore.game,
          score: savedScore.score,
          createdAt: savedScore.createdAt
        }
      });
    } catch (error) {
      next(error);
    }
  });

  // Private multiplayer chess match history
  app.get('/api/arcade/chess-history', authenticate, async (req, res, next) => {
    try {
      const matches = await ChessMatch.find({
        $or: [
          { 'white.user_id': req.user.id },
          { 'black.user_id': req.user.id }
        ]
      })
        .sort({ completedAt: -1 })
        .limit(50)
        .lean();

      const history = matches.map(match => {
        const isWhite = match.white.user_id.toString() === req.user.id;
        const opponent = isWhite ? match.black : match.white;

        return {
          id: match._id,
          opponent: opponent.name,
          yourColor: isWhite ? 'white' : 'black',
          result: match.result === 'draw'
            ? 'draw'
            : match.result === (isWhite ? 'w' : 'b')
              ? 'win'
              : 'loss',
          completedAt: match.completedAt
        };
      });

      res.json({ history });
    } catch (error) {
      next(error);
    }
  });

  // Private multiplayer chess match replay
  app.get('/api/arcade/chess-history/:id', authenticate, async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        throw new ApiError(400, 'Invalid chess match ID.');
      }

      const match = await ChessMatch.findOne({
        _id: req.params.id,
        $or: [
          { 'white.user_id': req.user.id },
          { 'black.user_id': req.user.id }
        ]
      }).lean();

      if (!match) {
        throw new ApiError(404, 'Chess match not found.');
      }

      const isWhite = match.white.user_id.toString() === req.user.id;
      const opponent = isWhite ? match.black : match.white;

      res.json({
        match: {
          id: match._id,
          white: match.white,
          black: match.black,
          opponent: opponent.name,
          yourColor: isWhite ? 'white' : 'black',
          result: match.result === 'draw'
            ? 'draw'
            : match.result === (isWhite ? 'w' : 'b')
              ? 'win'
              : 'loss',
          moves: match.moves || [],
          pgn: match.pgn || '',
          termination: match.termination || 'unknown',
          timeControl: match.timeControl || '10+0',
          completedAt: match.completedAt,
          tournament: match.tournament || null
        }
      });
    } catch (error) {
      next(error);
    }
  });

  // Authenticated arcade player profile
  app.get('/api/arcade/profile', authenticate, async (req, res, next) => {
    try {
      const game = typeof req.query.game === 'string'
        ? req.query.game
        : 'snake';

      if (!['snake', 'brain-blocks', 'chess'].includes(game)) {
        throw new ApiError(400, 'Invalid game.');
      }

      const gameName = game === 'snake'
        ? 'Snake'
        : game === 'brain-blocks'
          ? 'Brain Blocks'
          : 'Chess';

      const scores = await ArcadeScore.find({
        user_id: req.user.id,
        game
      }).sort({ createdAt: -1 }).lean();

      const gamesPlayed = scores.length;
      const bestScore = scores.reduce(
        (best, entry) => Math.max(best, entry.score),
        0
      );

      const wins = scores.filter(entry => entry.score === 100).length;

      const achievements = game === 'chess'
        ? [
            {
              id: 'first-victory',
              name: 'First Victory',
              description: 'Win your first chess game.',
              earned: wins >= 1,
              progress: Math.min(wins, 1),
              target: 1
            },
            {
              id: 'chess-beginner',
              name: 'Chess Beginner',
              description: 'Play 5 chess games.',
              earned: gamesPlayed >= 5,
              progress: Math.min(gamesPlayed, 5),
              target: 5
            },
            {
              id: 'chess-regular',
              name: 'Chess Regular',
              description: 'Play 10 chess games.',
              earned: gamesPlayed >= 10,
              progress: Math.min(gamesPlayed, 10),
              target: 10
            },
            {
              id: 'chess-champion',
              name: 'Chess Champion',
              description: 'Win 10 chess games.',
              earned: wins >= 10,
              progress: Math.min(wins, 10),
              target: 10
            }
          ]
        : [
            {
              id: 'first-game',
              name: game === 'snake' ? 'First Steps' : 'First Block',
              description: `Complete your first ${gameName} game.`,
              earned: gamesPlayed >= 1
            },
            {
              id: 'five-games',
              name: game === 'snake' ? 'Getting Started' : 'Puzzle Regular',
              description: `Complete 5 ${gameName} games.`,
              earned: gamesPlayed >= 5
            },
            {
              id: 'score-100',
              name: game === 'snake' ? 'Century Club' : 'Century Solver',
              description: 'Reach a score of 100.',
              earned: bestScore >= 100
            },
            {
              id: 'score-500',
              name: game === 'snake' ? 'Snake Master' : 'Block Master',
              description: `Reach a score of 500 in ${gameName}.`,
              earned: bestScore >= 500
            }
          ];

      res.json({
        player: {
          name: req.user.name,
          gamesPlayed,
          bestScore,
          achievements
        }
      });
    } catch (error) {
      next(error);
    }
  });


  // Calculate competitive chess ranking from completed multiplayer matches
  function getChessRank(gamesPlayed, wins) {
    const ranks = [
      { title: 'Beginner', games: 0, wins: 0 },
      { title: 'Rising Star', games: 5, wins: 2 },
      { title: 'Chess Expert', games: 15, wins: 7 },
      { title: 'Chess Master', games: 30, wins: 18 },
      { title: 'Grandmaster', games: 50, wins: 35 }
    ];

    let currentIndex = 0;

    for (let i = 1; i < ranks.length; i++) {
      if (gamesPlayed >= ranks[i].games && wins >= ranks[i].wins) {
        currentIndex = i;
      }
    }

    const current = ranks[currentIndex];
    const next = ranks[currentIndex + 1];

    return {
      title: current.title,
      nextTitle: next ? next.title : 'Maximum rank reached',
      gamesNeeded: next ? Math.max(0, next.games - gamesPlayed) : 0,
      winsNeeded: next ? Math.max(0, next.wins - wins) : 0,
      progressPercent: next
        ? Math.floor(Math.min(
            gamesPlayed / next.games,
            wins / next.wins
          ) * 100)
        : 100
    };
  }

  // Authenticated multiplayer chess player profile
  app.get('/api/arcade/chess-profile', authenticate, async (req, res, next) => {
    try {
      const matches = await ChessMatch.find({
        $or: [
          { 'white.user_id': req.user.id },
          { 'black.user_id': req.user.id }
        ]
      })
        .sort({ completedAt: -1 })
        .lean();

      const tournaments = await ChessTournament.find({
        'participants.user_id': req.user.id
      }).lean();

      let tournamentChampionships = 0;
      let tournamentRunnerUps = 0;
      let tournamentPoints = 0;
      let bestTournamentFinish = null;
      let activeTournaments = 0;

      for (const tournament of tournaments) {
        const participant = tournament.participants.find(
          p => p.user_id.toString() === req.user.id
        );

        if (!participant) continue;

        tournamentPoints += participant.points || 0;

        if (tournament.status !== 'completed') {
          activeTournaments++;
          continue;
        }

        const standings = [...tournament.participants].sort((a, b) =>
          b.points - a.points ||
          b.wins - a.wins ||
          b.draws - a.draws ||
          a.name.localeCompare(b.name)
        );

        const placement = standings.findIndex(
          p => p.user_id.toString() === req.user.id
        ) + 1;

        if (placement === 1) tournamentChampionships++;
        if (placement === 2) tournamentRunnerUps++;

        if (
          placement > 0 &&
          (bestTournamentFinish === null || placement < bestTournamentFinish)
        ) {
          bestTournamentFinish = placement;
        }
      }

      const tournamentStats = {
        tournamentsPlayed: tournaments.length,
        championships: tournamentChampionships,
        runnerUps: tournamentRunnerUps,
        totalPoints: tournamentPoints,
        activeTournaments,
        bestFinish: bestTournamentFinish === null
          ? 'Not yet placed'
          : bestTournamentFinish === 1
            ? '1st Place'
            : bestTournamentFinish === 2
              ? '2nd Place'
              : `${bestTournamentFinish}th Place`
      };

      let wins = 0;
      let losses = 0;
      let draws = 0;
      let whiteGames = 0;
      let blackGames = 0;
      let winningStreak = 0;

      const allResults = matches.map(match => {
        const isWhite = match.white.user_id.toString() === req.user.id;
        const yourColor = isWhite ? 'white' : 'black';
        const opponent = isWhite ? match.black : match.white;

        if (isWhite) whiteGames++;
        else blackGames++;

        const result = match.result === 'draw'
          ? 'draw'
          : match.result === (isWhite ? 'w' : 'b')
            ? 'win'
            : 'loss';

        if (result === 'win') wins++;
        else if (result === 'loss') losses++;
        else draws++;

        return {
          opponent: opponent.name,
          yourColor,
          result,
          completedAt: match.completedAt
        };
      });

      for (const match of allResults) {
        if (match.result !== 'win') break;
        winningStreak++;
      }

      const totalGames = wins + losses + draws;
      const ranking = getChessRank(totalGames, wins);

      const achievements = [
        {
          name: 'First Victory',
          description: 'Win your first multiplayer match.',
          earned: wins >= 1
        },
        {
          name: 'Five-Time Winner',
          description: 'Win five multiplayer matches.',
          earned: wins >= 5
        },
        {
          name: 'Winning Streak',
          description: 'Win three consecutive matches.',
          earned: winningStreak >= 3
        },
        {
          name: 'Veteran',
          description: 'Complete 25 multiplayer matches.',
          earned: totalGames >= 25
        },
        {
          name: 'Elite Player',
          description: 'Complete 50 multiplayer matches.',
          earned: totalGames >= 50
        }
      ];

      res.json({
        totalGames,
        wins,
        losses,
        draws,
        winPercentage: totalGames
          ? Math.round((wins / totalGames) * 1000) / 10
          : 0,
        favouriteColor: whiteGames > blackGames
          ? 'White'
          : blackGames > whiteGames
            ? 'Black'
            : 'Balanced',
        whiteGames,
        blackGames,
        ranking,
        achievements,
        recentMatches: allResults.slice(0, 10),
        tournamentStats
      });
    } catch (error) {
      next(error);
    }
  });

  // Public multiplayer chess leaderboard
  app.get('/api/arcade/chess-leaderboard', async (req, res, next) => {
    try {
      const leaderboard = await ChessMatch.aggregate([
        {
          $project: {
            players: [
              {
                user_id: '$white.user_id',
                name: '$white.name',
                color: 'white',
                wins: { $cond: [{ $eq: ['$result', 'w'] }, 1, 0] },
                losses: { $cond: [{ $eq: ['$result', 'b'] }, 1, 0] },
                draws: { $cond: [{ $eq: ['$result', 'draw'] }, 1, 0] }
              },
              {
                user_id: '$black.user_id',
                name: '$black.name',
                color: 'black',
                wins: { $cond: [{ $eq: ['$result', 'b'] }, 1, 0] },
                losses: { $cond: [{ $eq: ['$result', 'w'] }, 1, 0] },
                draws: { $cond: [{ $eq: ['$result', 'draw'] }, 1, 0] }
              }
            ]
          }
        },
        { $unwind: '$players' },
        {
          $group: {
            _id: '$players.user_id',
            playerName: { $first: '$players.name' },
            gamesPlayed: { $sum: 1 },
            wins: { $sum: '$players.wins' },
            losses: { $sum: '$players.losses' },
            draws: { $sum: '$players.draws' },
            whiteGames: {
              $sum: { $cond: [{ $eq: ['$players.color', 'white'] }, 1, 0] }
            },
            blackGames: {
              $sum: { $cond: [{ $eq: ['$players.color', 'black'] }, 1, 0] }
            }
          }
        },
        {
          $project: {
            _id: 0,
            playerId: { $toString: '$_id' },
            playerName: 1,
            gamesPlayed: 1,
            wins: 1,
            losses: 1,
            draws: 1,
            winPercentage: {
              $round: [
                { $multiply: [{ $divide: ['$wins', '$gamesPlayed'] }, 100] },
                1
              ]
            },
            favouriteColor: {
              $cond: [
                { $gt: ['$whiteGames', '$blackGames'] },
                'White',
                {
                  $cond: [
                    { $gt: ['$blackGames', '$whiteGames'] },
                    'Black',
                    'Balanced'
                  ]
                }
              ]
            }
          }
        },
        { $sort: { wins: -1, winPercentage: -1, gamesPlayed: -1, playerName: 1 } },
        { $limit: 50 }
      ]);

      res.json({
        leaderboard: leaderboard.map((player, index) => ({
          rank: index + 1,
          ...player,
          rankingTitle: getChessRank(player.gamesPlayed, player.wins).title
        }))
      });
    } catch (error) {
      next(error);
    }
  });

  // Public leaderboard showing each player's best score
  app.get('/api/arcade/leaderboard', async (req, res, next) => {
    try {
      const game = typeof req.query.game === 'string'
        ? req.query.game
        : 'snake';

      if (!['snake', 'brain-blocks', 'chess'].includes(game)) {
        throw new ApiError(400, 'Invalid game.');
      }

      const leaderboard = await ArcadeScore.aggregate([
        { $match: { game } },
        {
          $group: {
            _id: '$user_id',
            bestScore: { $max: '$score' },
            gamesPlayed: { $sum: 1 }
          }
        },
        { $sort: { bestScore: -1, gamesPlayed: -1, _id: 1 } },
        { $limit: 50 },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'player'
          }
        },
        { $unwind: '$player' },
        {
          $project: {
            _id: 0,
            playerId: '$_id',
            playerName: '$player.name',
            bestScore: 1,
            gamesPlayed: 1
          }
        }
      ]);

      res.json({ game, leaderboard });
    } catch (error) {
      next(error);
    }
  });


  // Chess Tournament Center
  app.get('/api/arcade/chess-tournaments', authenticate, async (req, res, next) => {
    try {
      const tournaments = await ChessTournament.find()
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();

      res.json({
        tournaments: tournaments.map(t => ({
          id: t._id,
          title: t.title,
          status: t.status,
          maxPlayers: t.maxPlayers,
          players: t.participants.length,
          createdAt: t.createdAt,
          champion: t.champion || null
        }))
      });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/arcade/chess-tournaments', authenticate, async (req, res, next) => {
    try {
      if (req.user.role !== 'customer') {
        throw new ApiError(403, 'A customer account is required.');
      }

      const title = String(req.body.title || '').trim();
      const maxPlayers = Number(req.body.maxPlayers);

      if (!title || title.length > 70) {
        throw new ApiError(400, 'Enter a tournament name of 1 to 70 characters.');
      }
      if (!Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > 32) {
        throw new ApiError(400, 'Maximum players must be between 2 and 32.');
      }

      const tournament = await ChessTournament.create({
        title,
        createdBy: req.user.id,
        maxPlayers,
        participants: [{ user_id: req.user.id, name: req.user.name }]
      });

      res.status(201).json({ tournament });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/arcade/chess-tournaments/:id', authenticate, async (req, res, next) => {
    try {
      const tournament = await ChessTournament.findById(req.params.id).lean();
      if (!tournament) throw new ApiError(404, 'Tournament not found.');

      const standings = [...tournament.participants].sort((a, b) =>
        b.points - a.points ||
        b.wins - a.wins ||
        b.draws - a.draws ||
        a.name.localeCompare(b.name)
      );

      res.json({ tournament, standings, currentUserId: req.user.id });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/arcade/chess-tournaments/:id/join', authenticate, async (req, res, next) => {
    try {
      if (req.user.role !== 'customer') {
        throw new ApiError(403, 'A customer account is required.');
      }

      const tournament = await ChessTournament.findById(req.params.id);
      if (!tournament) throw new ApiError(404, 'Tournament not found.');
      if (tournament.status !== 'open') {
        throw new ApiError(400, 'This tournament is no longer accepting players.');
      }

      const alreadyJoined = tournament.participants.some(
        p => p.user_id.toString() === req.user.id
      );
      if (alreadyJoined) throw new ApiError(409, 'You have already joined this tournament.');
      if (tournament.participants.length >= tournament.maxPlayers) {
        throw new ApiError(400, 'This tournament is full.');
      }

      tournament.participants.push({
        user_id: req.user.id,
        name: req.user.name
      });
      await tournament.save();

      res.json({ tournament });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/arcade/chess-tournaments/:id/start', authenticate, async (req, res, next) => {
    try {
      const tournament = await ChessTournament.findById(req.params.id);
      if (!tournament) throw new ApiError(404, 'Tournament not found.');
      if (tournament.createdBy.toString() !== req.user.id) {
        throw new ApiError(403, 'Only the tournament creator can start it.');
      }
      if (tournament.status !== 'open') {
        throw new ApiError(400, 'This tournament has already started.');
      }
      if (tournament.participants.length < 2) {
        throw new ApiError(400, 'At least two players are required.');
      }

      const players = tournament.participants.map(p => ({
        user_id: p.user_id,
        name: p.name
      }));

      if (players.length % 2 !== 0) players.push(null);

      let rotation = [...players];
      const rounds = [];

      for (let roundIndex = 0; roundIndex < rotation.length - 1; roundIndex++) {
        const matches = [];

        for (let i = 0; i < rotation.length / 2; i++) {
          const first = rotation[i];
          const second = rotation[rotation.length - 1 - i];

          if (!first || !second) {
            const player = first || second;
            const participant = tournament.participants.find(
              p => p.user_id.toString() === player.user_id.toString()
            );
            participant.points += 3;
            matches.push({
              white: player,
              black: null,
              status: 'bye',
              result: 'w',
              completedAt: new Date()
            });
          } else {
            const white = roundIndex % 2 === 0 ? first : second;
            const black = roundIndex % 2 === 0 ? second : first;
            matches.push({ white, black, status: 'pending' });
          }
        }

        rounds.push({ number: roundIndex + 1, matches });

        const fixed = rotation[0];
        const rest = rotation.slice(1);
        rest.unshift(rest.pop());
        rotation = [fixed, ...rest];
      }

      tournament.rounds = rounds;
      tournament.status = 'in-progress';
      tournament.startedAt = new Date();
      await tournament.save();

      res.json({ tournament });
    } catch (error) {
      next(error);
    }
  });

  // Unknown routes
  app.use((req, res) => {
    res.status(404).json({ error: 'Route not found.' });
  });

  // Error handler
  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    if (error instanceof ApiError) {
      return res.status(error.status).json({
        error: error.message,
      });
    }

    if (
      error instanceof SyntaxError &&
      error.status === 400 &&
      'body' in error
    ) {
      return res.status(400).json({
        error: 'Request body must be valid JSON.',
      });
    }

    console.error(error);

    res.status(500).json({
      error: 'Internal server error.',
    });
  });

  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;

  async function startServer() {
    try {
      await connectDB();
      const app = createApp();
      const server = http.createServer(app);

      attachChessMultiplayer(server);

      server.listen(port, () => {
        console.log(`Tech4Youth API and Chess Multiplayer listening on port ${port}`);
      });
    } catch (error) {
      console.error('Server startup failed:', error.message);
      process.exit(1);
    }
  }

  startServer();
}

module.exports = { createApp };
