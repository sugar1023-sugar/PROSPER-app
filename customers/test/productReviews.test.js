require('dotenv').config();
const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');
const mongoose = require('mongoose');
const { createApp } = require('../src/app');
const Order = require('../src/models/Order');
const Product = require('../src/models/Product');
const Review = require('../src/models/Review');
const Session = require('../src/models/Session');
const User = require('../src/models/User');

const testDatabase = 'tech4youth_product_reviews_test';
let server;
let baseUrl;

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: testDatabase });
  await Promise.all([
    Order.init(),
    Product.init(),
    Review.init(),
    Session.init(),
    User.init()
  ]);

  await new Promise(resolve => {
    server = createApp().listen(0, resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  await Promise.all([
    Order.deleteMany({}),
    Product.deleteMany({}),
    Review.deleteMany({}),
    Session.deleteMany({}),
    User.deleteMany({})
  ]);
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
  await Promise.all([
    Order.deleteMany({}),
    Product.deleteMany({}),
    Review.deleteMany({}),
    Session.deleteMany({}),
    User.deleteMany({})
  ]);
  await mongoose.disconnect();
});

async function request(pathname, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return {
    response,
    data: response.status === 204 ? null : await response.json()
  };
}

async function registerCustomer(name, email) {
  const result = await request('/api/auth/register', {
    method: 'POST',
    body: { name, email, password: 'correct horse' }
  });
  assert.equal(result.response.status, 201);
  return result.data;
}

async function createProduct(overrides = {}) {
  return Product.create({
    name: 'Review product',
    price: 99.99,
    rating: 4,
    category: 'Electronics',
    image: 'https://example.com/product.png',
    description: 'A product for review tests.',
    ...overrides
  });
}

async function createOrder(customerId, productId, status = 'delivered') {
  return Order.create({
    customer: customerId,
    items: [{
      product: productId,
      productName: 'Review product',
      image: 'https://example.com/product.png',
      quantity: 1,
      unitPrice: 99.99
    }],
    total: 99.99,
    delivery: {
      fullName: 'Test Customer',
      phone: '1234567890',
      address: '1 Test Street',
      city: 'Test City'
    },
    status
  });
}

const validReview = (overrides = {}) => ({
  rating: 5,
  title: 'Excellent',
  body: 'This product works exactly as described.',
  ...overrides
});

async function postReview(productId, token, body = validReview()) {
  return request(`/api/products/${productId}/reviews`, {
    method: 'POST',
    token,
    body
  });
}

test('public review listing returns paginated reviews and rating summary', async () => {
  const product = await createProduct();
  const first = await registerCustomer('First Reviewer', 'first-reviewer@example.com');
  const second = await registerCustomer('Second Reviewer', 'second-reviewer@example.com');
  await Promise.all([
    createOrder(first.user.id, product._id),
    createOrder(second.user.id, product._id)
  ]);
  await Promise.all([
    postReview(product._id, first.token, validReview({ rating: 4 })),
    postReview(product._id, second.token, validReview({ rating: 5 }))
  ]);

  const result = await request(`/api/products/${product._id}/reviews`);
  assert.equal(result.response.status, 200);
  assert.equal(result.data.reviewCount, 2);
  assert.equal(result.data.ratingAverage, 4.5);
  assert.equal(result.data.page, 1);
  assert.equal(result.data.limit, 10);
  assert.equal(result.data.total, 2);
  assert.equal(result.data.totalPages, 1);
  assert.equal(result.data.reviews.length, 2);
  assert.deepEqual(
    result.data.reviews.map(review => review.customer.name).sort(),
    ['First Reviewer', 'Second Reviewer']
  );
  assert.equal('email' in result.data.reviews[0].customer, false);
});

test('product catalogue includes bulk review summaries without changing product ratings', async () => {
  const reviewedProduct = await createProduct({ rating: 3 });
  const unratedProduct = await createProduct({ name: 'Unreviewed product', rating: 2 });
  const customer = await registerCustomer('Catalogue Reviewer', 'catalogue-reviewer@example.com');
  await createOrder(customer.user.id, reviewedProduct._id);
  const created = await postReview(reviewedProduct._id, customer.token, validReview({ rating: 5 }));
  assert.equal(created.response.status, 201);

  const result = await request('/api/products');
  assert.equal(result.response.status, 200);
  const reviewed = result.data.find(product => product._id === reviewedProduct._id.toString());
  const unrated = result.data.find(product => product._id === unratedProduct._id.toString());
  assert.ok(reviewed);
  assert.ok(unrated);
  assert.equal(reviewed.rating, 3);
  assert.equal(reviewed.ratingAverage, 5);
  assert.equal(reviewed.reviewCount, 1);
  assert.equal(unrated.rating, 2);
  assert.equal(unrated.ratingAverage, 0);
  assert.equal(unrated.reviewCount, 0);
});

test('catalogue review aggregation matches only listed products and skips empty catalogues', async () => {
  const product = await createProduct();
  const customer = await registerCustomer('Scoped Aggregate Reviewer', 'scoped-aggregate@example.com');
  await createOrder(customer.user.id, product._id);
  await postReview(product._id, customer.token);
  await Review.create({
    product: new mongoose.Types.ObjectId(),
    customer: new mongoose.Types.ObjectId(),
    rating: 4,
    body: 'Orphan review for aggregation scope.'
  });

  const originalAggregate = Review.aggregate;
  const aggregatePipelines = [];
  try {
    Review.aggregate = function (pipeline) {
      aggregatePipelines.push(pipeline);
      return originalAggregate.call(this, pipeline);
    };
    const result = await request('/api/products');
    assert.equal(result.response.status, 200);
    assert.equal(aggregatePipelines.length, 1);
    assert.deepEqual(aggregatePipelines[0][0].$match.product.$in, [product._id]);

    await Product.deleteMany({});
    aggregatePipelines.length = 0;
    const emptyResult = await request('/api/products');
    assert.equal(emptyResult.response.status, 200);
    assert.deepEqual(emptyResult.data, []);
    assert.equal(aggregatePipelines.length, 0);
  } finally {
    Review.aggregate = originalAggregate;
  }
});

test('review listing pagination returns only the requested page', async () => {
  const product = await createProduct();
  const reviewers = await Promise.all([
    registerCustomer('Reviewer One', 'reviewer-one@example.com'),
    registerCustomer('Reviewer Two', 'reviewer-two@example.com'),
    registerCustomer('Reviewer Three', 'reviewer-three@example.com')
  ]);

  for (const reviewer of reviewers) {
    await createOrder(reviewer.user.id, product._id);
    const submitted = await postReview(product._id, reviewer.token);
    assert.equal(submitted.response.status, 201);
  }

  const result = await request(`/api/products/${product._id}/reviews?page=2&limit=2`);
  assert.equal(result.response.status, 200);
  assert.equal(result.data.reviews.length, 1);
  assert.equal(result.data.page, 2);
  assert.equal(result.data.limit, 2);
  assert.equal(result.data.total, 3);
  assert.equal(result.data.totalPages, 2);
});

test('review listing rejects malformed and unsafe pagination values', async () => {
  const product = await createProduct();

  for (const page of ['abc', '1.5', '9007199254740992']) {
    const result = await request(`/api/products/${product._id}/reviews?page=${page}`);
    assert.equal(result.response.status, 400);
    assert.match(result.data.error, /positive integers/);
  }

  const excessiveLimit = await request(`/api/products/${product._id}/reviews?limit=101`);
  assert.equal(excessiveLimit.response.status, 400);
});

test('review listing safely returns empty results for excessive and out-of-range pages', async () => {
  const product = await createProduct();
  const customer = await registerCustomer('Out Of Range Reviewer', 'out-of-range@example.com');
  await createOrder(customer.user.id, product._id);
  await postReview(product._id, customer.token);

  for (const page of ['2', '9007199254740991']) {
    const result = await request(`/api/products/${product._id}/reviews?page=${page}`);
    assert.equal(result.response.status, 200);
    assert.deepEqual(result.data.reviews, []);
    assert.equal(result.data.page, Number(page));
    assert.equal(result.data.limit, 10);
    assert.equal(result.data.total, 1);
    assert.equal(result.data.totalPages, 1);
    assert.equal(result.data.reviewCount, 1);
  }

  const emptyProduct = await createProduct();
  const emptyResult = await request(`/api/products/${emptyProduct._id}/reviews`);
  assert.equal(emptyResult.response.status, 200);
  assert.deepEqual(emptyResult.data.reviews, []);
  assert.equal(emptyResult.data.page, 1);
  assert.equal(emptyResult.data.total, 0);
  assert.equal(emptyResult.data.totalPages, 0);
  assert.equal(emptyResult.data.ratingAverage, 0);
});

test('customer with a delivered order can submit a review', async () => {
  const customer = await registerCustomer('Verified Customer', 'verified@example.com');
  const product = await createProduct();
  await createOrder(customer.user.id, product._id);

  const result = await postReview(product._id, customer.token);
  assert.equal(result.response.status, 201);
  assert.equal(result.data.review.rating, 5);
  assert.equal(result.data.review.customer.name, 'Verified Customer');
  assert.equal(result.data.ratingAverage, 5);
  assert.equal(result.data.reviewCount, 1);
});

test('review remains a successful creation when response enrichment fails', async () => {
  const customer = await registerCustomer('Enrichment Failure', 'enrichment-failure@example.com');
  const product = await createProduct();
  await createOrder(customer.user.id, product._id);

  const originalAggregate = Review.aggregate;
  try {
    Review.aggregate = function () {
      throw new Error('simulated summary query failure');
    };
    const result = await postReview(product._id, customer.token);
    assert.equal(result.response.status, 201);
    assert.equal(result.data.saved, true);
    assert.equal(result.data.summaryAvailable, false);
    assert.match(result.data.message, /review was saved/i);
    assert.equal(result.data.review.product.toString(), product._id.toString());
    assert.equal(result.data.review.rating, 5);
    assert.equal(await Review.countDocuments({ product: product._id, customer: customer.user.id }), 1);
  } finally {
    Review.aggregate = originalAggregate;
  }
});

test('customer without a delivered order cannot submit a review', async () => {
  const customer = await registerCustomer('No Purchase', 'no-purchase@example.com');
  const product = await createProduct();

  const result = await postReview(product._id, customer.token);
  assert.equal(result.response.status, 403);
  assert.match(result.data.error, /delivered order/);
});

test('pending, processing, shipped and cancelled orders do not verify purchases', async () => {
  const customer = await registerCustomer('Unfinished Purchase', 'unfinished@example.com');
  const product = await createProduct();

  for (const status of ['pending', 'processing', 'shipped', 'cancelled']) {
    await createOrder(customer.user.id, product._id, status);
  }

  const result = await postReview(product._id, customer.token);
  assert.equal(result.response.status, 403);
  assert.equal(await Review.countDocuments({}), 0);
});

test('rejects invalid ratings and invalid review text', async () => {
  const customer = await registerCustomer('Review Validator', 'validator@example.com');
  const product = await createProduct();
  await createOrder(customer.user.id, product._id);

  for (const rating of [0, 6, 2.5, '5']) {
    const result = await postReview(product._id, customer.token, validReview({ rating }));
    assert.equal(result.response.status, 400);
  }

  for (const body of ['', 'short', 'x'.repeat(2001)]) {
    const result = await postReview(product._id, customer.token, validReview({ body }));
    assert.equal(result.response.status, 400);
  }

  const longTitle = await postReview(product._id, customer.token, validReview({ title: 'x'.repeat(121) }));
  assert.equal(longTitle.response.status, 400);
  assert.equal(await Review.countDocuments({}), 0);
});

test('prevents duplicate reviews, including concurrent submissions', async () => {
  const customer = await registerCustomer('Duplicate Reviewer', 'duplicate-reviewer@example.com');
  const product = await createProduct();
  await createOrder(customer.user.id, product._id);

  const results = await Promise.all([
    postReview(product._id, customer.token),
    postReview(product._id, customer.token)
  ]);
  assert.deepEqual(results.map(result => result.response.status).sort(), [201, 409]);
  assert.equal(await Review.countDocuments({ product: product._id, customer: customer.user.id }), 1);
});

test('customer can edit their own review and summary is recalculated', async () => {
  const customer = await registerCustomer('Editing Reviewer', 'editing@example.com');
  const product = await createProduct();
  await createOrder(customer.user.id, product._id);
  const created = await postReview(product._id, customer.token, validReview({ rating: 2 }));

  const edited = await request(`/api/reviews/${created.data.review._id}`, {
    method: 'PUT',
    token: customer.token,
    body: { rating: 4, title: 'Updated', body: 'Updated after more product use.' }
  });
  assert.equal(edited.response.status, 200);
  assert.equal(edited.data.review.rating, 4);
  assert.equal(edited.data.review.title, 'Updated');
  assert.equal(edited.data.ratingAverage, 4);
  assert.equal(edited.data.reviewCount, 1);
});

test('customer cannot edit another customer review', async () => {
  const owner = await registerCustomer('Review Owner', 'review-owner@example.com');
  const other = await registerCustomer('Other Reviewer', 'other-reviewer@example.com');
  const product = await createProduct();
  await createOrder(owner.user.id, product._id);
  const created = await postReview(product._id, owner.token);

  const edited = await request(`/api/reviews/${created.data.review._id}`, {
    method: 'PUT',
    token: other.token,
    body: { rating: 1 }
  });
  assert.equal(edited.response.status, 404);
  assert.equal((await Review.findById(created.data.review._id)).rating, 5);
});

test('customer can delete their own review and summary is recalculated', async () => {
  const customer = await registerCustomer('Deleting Reviewer', 'deleting@example.com');
  const product = await createProduct();
  await createOrder(customer.user.id, product._id);
  const created = await postReview(product._id, customer.token);

  const deleted = await request(`/api/reviews/${created.data.review._id}`, {
    method: 'DELETE',
    token: customer.token
  });
  assert.equal(deleted.response.status, 200);
  assert.equal(deleted.data.reviewCount, 0);
  assert.equal(deleted.data.ratingAverage, 0);

  const listing = await request(`/api/products/${product._id}/reviews`);
  assert.equal(listing.data.reviewCount, 0);
  assert.equal(listing.data.reviews.length, 0);
});

test('customer cannot delete another customer review', async () => {
  const owner = await registerCustomer('Delete Owner', 'delete-owner@example.com');
  const other = await registerCustomer('Delete Other', 'delete-other@example.com');
  const product = await createProduct();
  await createOrder(owner.user.id, product._id);
  const created = await postReview(product._id, owner.token);

  const deleted = await request(`/api/reviews/${created.data.review._id}`, {
    method: 'DELETE',
    token: other.token
  });
  assert.equal(deleted.response.status, 404);
  assert.ok(await Review.exists({ _id: created.data.review._id }));
});

test('review summaries remain accurate across creation, edit and deletion', async () => {
  const first = await registerCustomer('Summary One', 'summary-one@example.com');
  const second = await registerCustomer('Summary Two', 'summary-two@example.com');
  const product = await createProduct();
  await Promise.all([
    createOrder(first.user.id, product._id),
    createOrder(second.user.id, product._id)
  ]);

  const firstReview = await postReview(product._id, first.token, validReview({ rating: 2 }));
  assert.equal(firstReview.data.ratingAverage, 2);
  assert.equal(firstReview.data.reviewCount, 1);
  const secondReview = await postReview(product._id, second.token, validReview({ rating: 4 }));
  assert.equal(secondReview.data.ratingAverage, 3);
  assert.equal(secondReview.data.reviewCount, 2);

  const edited = await request(`/api/reviews/${firstReview.data.review._id}`, {
    method: 'PUT',
    token: first.token,
    body: { rating: 5 }
  });
  assert.equal(edited.data.ratingAverage, 4.5);
  assert.equal(edited.data.reviewCount, 2);

  const deleted = await request(`/api/reviews/${secondReview.data.review._id}`, {
    method: 'DELETE',
    token: second.token
  });
  assert.equal(deleted.data.ratingAverage, 5);
  assert.equal(deleted.data.reviewCount, 1);

  const listing = await request(`/api/products/${product._id}/reviews`);
  assert.equal(listing.data.ratingAverage, 5);
  assert.equal(listing.data.reviewCount, 1);
});

test('rejects invalid and nonexistent product and review IDs', async () => {
  const customer = await registerCustomer('Invalid IDs', 'invalid-ids@example.com');
  const invalidProduct = await request('/api/products/not-an-id/reviews');
  const missingProduct = await request(`/api/products/${new mongoose.Types.ObjectId()}/reviews`);
  const invalidReviewUpdate = await request('/api/reviews/not-an-id', {
    method: 'PUT',
    token: customer.token,
    body: { rating: 4 }
  });
  const invalidReviewDelete = await request('/api/reviews/not-an-id', {
    method: 'DELETE',
    token: customer.token
  });
  const missingReviewUpdate = await request(`/api/reviews/${new mongoose.Types.ObjectId()}`, {
    method: 'PUT',
    token: customer.token,
    body: { rating: 4 }
  });
  const missingReviewDelete = await request(`/api/reviews/${new mongoose.Types.ObjectId()}`, {
    method: 'DELETE',
    token: customer.token
  });

  assert.equal(invalidProduct.response.status, 400);
  assert.equal(missingProduct.response.status, 404);
  assert.equal(invalidReviewUpdate.response.status, 400);
  assert.equal(invalidReviewDelete.response.status, 400);
  assert.equal(missingReviewUpdate.response.status, 404);
  assert.equal(missingReviewDelete.response.status, 404);
});

test('rejects unauthenticated and non-customer review submissions and mutations', async () => {
  const product = await createProduct();
  const customer = await registerCustomer('Role Check', 'role-check@example.com');
  await createOrder(customer.user.id, product._id);
  const review = await postReview(product._id, customer.token);
  assert.equal(review.response.status, 201);

  const unauthenticatedPost = await postReview(product._id, undefined);
  const unauthenticatedEdit = await request(`/api/reviews/${review.data.review._id}`, {
    method: 'PUT',
    body: { rating: 2 }
  });
  const unauthenticatedDelete = await request(`/api/reviews/${review.data.review._id}`, {
    method: 'DELETE'
  });
  assert.equal(unauthenticatedPost.response.status, 401);
  assert.equal(unauthenticatedEdit.response.status, 401);
  assert.equal(unauthenticatedDelete.response.status, 401);

  await User.updateOne({ _id: customer.user.id }, { role: 'admin' });
  const adminPost = await postReview(product._id, customer.token);
  const adminEdit = await request(`/api/reviews/${review.data.review._id}`, {
    method: 'PUT',
    token: customer.token,
    body: { rating: 2 }
  });
  const adminDelete = await request(`/api/reviews/${review.data.review._id}`, {
    method: 'DELETE',
    token: customer.token
  });
  assert.equal(adminPost.response.status, 403);
  assert.equal(adminEdit.response.status, 403);
  assert.equal(adminDelete.response.status, 403);
});
