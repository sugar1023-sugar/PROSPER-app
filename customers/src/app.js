
require('dotenv').config();
const { promisify } = require('node:util');
const {
  createHash,
  randomBytes,
  scrypt: scryptCallback,
  timingSafeEqual,
} = require('node:crypto');
const express = require('express');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const Product = require('./models/Product');
const Order = require('./models/Order');
const User = require('./models/User');
const ArcadeScore = require('./models/ArcadeScore');
const Session = require('./models/Session');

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

function createApp() {
  const app = express();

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

      res.json(products.map((product) => ({
        ...product,
        id: product.legacyId ?? product._id.toString(),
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
  app.post('/api/auth/login', async (req, res, next) => {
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

      app.listen(port, () => {
        console.log(`Tech4Youth API listening on port ${port}`);
      });
    } catch (error) {
      console.error('Server startup failed:', error.message);
      process.exit(1);
    }
  }

  startServer();
}

module.exports = { createApp };
