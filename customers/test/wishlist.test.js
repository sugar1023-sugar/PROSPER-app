require('dotenv').config();
const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');
const mongoose = require('mongoose');
const { createApp } = require('../src/app');
const Product = require('../src/models/Product');
const Session = require('../src/models/Session');
const User = require('../src/models/User');
const WishlistItem = require('../src/models/WishlistItem');

let server;
let baseUrl;

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, {
    dbName: 'tech4youth_wishlist_test'
  });
  await Promise.all([
    Product.init(),
    Session.init(),
    User.init(),
    WishlistItem.init()
  ]);

  await new Promise(resolve => {
    server = createApp().listen(0, resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  await Promise.all([
    Product.deleteMany({}),
    Session.deleteMany({}),
    User.deleteMany({}),
    WishlistItem.deleteMany({})
  ]);
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }

  await Promise.all([
    Product.deleteMany({}),
    Session.deleteMany({}),
    User.deleteMany({}),
    WishlistItem.deleteMany({})
  ]);
  await mongoose.disconnect();
});

async function request(pathname, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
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
    name: 'Wishlist product',
    price: 129.99,
    rating: 4.5,
    category: 'Electronics',
    image: 'https://example.com/product.png',
    description: 'A product for wishlist tests.',
    ...overrides
  });
}

test('rejects unauthenticated wishlist requests', async () => {
  const product = await createProduct();
  const get = await request('/api/wishlist');
  const add = await request('/api/wishlist', {
    method: 'POST',
    body: { productId: product._id.toString() }
  });
  const remove = await request(`/api/wishlist/${product._id}`, { method: 'DELETE' });

  assert.equal(get.response.status, 401);
  assert.equal(add.response.status, 401);
  assert.equal(remove.response.status, 401);
});

test('customer can add and retrieve a product with frontend-friendly IDs', async () => {
  const customer = await registerCustomer('Wishlist Customer', 'wishlist@example.com');
  const product = await createProduct({ legacyId: 701 });

  const added = await request('/api/wishlist', {
    method: 'POST',
    token: customer.token,
    body: { productId: product._id.toString() }
  });
  assert.equal(added.response.status, 201);
  assert.equal(added.data.product._id, product._id.toString());
  assert.equal(added.data.product.id, 701);
  assert.equal(added.data.product.name, product.name);

  const wishlist = await request('/api/wishlist', { token: customer.token });
  assert.equal(wishlist.response.status, 200);
  assert.equal(wishlist.data.items.length, 1);
  assert.equal(wishlist.data.items[0]._id, product._id.toString());
  assert.equal(wishlist.data.items[0].id, 701);
});

test('repeated and concurrent adds create one wishlist item', async () => {
  const customer = await registerCustomer('Duplicate Customer', 'duplicates@example.com');
  const product = await createProduct();
  const payload = {
    method: 'POST',
    token: customer.token,
    body: { productId: product._id.toString() }
  };

  const sequential = await request('/api/wishlist', payload);
  assert.equal(sequential.response.status, 201);

  const concurrent = await Promise.all([
    request('/api/wishlist', payload),
    request('/api/wishlist', payload)
  ]);
  assert.ok(concurrent.every(result => result.response.status === 200));
  assert.equal(
    await WishlistItem.countDocuments({
      user_id: customer.user.id,
      product_id: product._id
    }),
    1
  );
});

test('customer can remove a wishlist item', async () => {
  const customer = await registerCustomer('Removal Customer', 'remove@example.com');
  const product = await createProduct();
  await request('/api/wishlist', {
    method: 'POST',
    token: customer.token,
    body: { productId: product._id.toString() }
  });

  const removed = await request(`/api/wishlist/${product._id}`, {
    method: 'DELETE',
    token: customer.token
  });
  assert.equal(removed.response.status, 200);
  assert.equal(await WishlistItem.countDocuments({ user_id: customer.user.id }), 0);
  assert.deepEqual(
    (await request('/api/wishlist', { token: customer.token })).data.items,
    []
  );
});

test('customer cannot retrieve or remove another customer wishlist item', async () => {
  const first = await registerCustomer('First Customer', 'first@example.com');
  const second = await registerCustomer('Second Customer', 'second@example.com');
  const product = await createProduct();

  const added = await request('/api/wishlist', {
    method: 'POST',
    token: second.token,
    body: {
      productId: product._id.toString(),
      userId: first.user.id
    }
  });
  assert.equal(added.response.status, 201);

  const firstWishlist = await request('/api/wishlist', { token: first.token });
  assert.deepEqual(firstWishlist.data.items, []);

  const attemptedRemove = await request(`/api/wishlist/${product._id}`, {
    method: 'DELETE',
    token: first.token
  });
  assert.equal(attemptedRemove.response.status, 404);

  const secondWishlist = await request('/api/wishlist', { token: second.token });
  assert.equal(secondWishlist.data.items.length, 1);
  assert.equal(secondWishlist.data.items[0]._id, product._id.toString());
  assert.equal(
    await WishlistItem.countDocuments({
      user_id: second.user.id,
      product_id: product._id
    }),
    1
  );
});

test('rejects invalid and nonexistent product IDs', async () => {
  const customer = await registerCustomer('Validation Customer', 'validate@example.com');

  const invalid = await request('/api/wishlist', {
    method: 'POST',
    token: customer.token,
    body: { productId: 'not-an-object-id' }
  });
  assert.equal(invalid.response.status, 400);

  const invalidObjectId = await request('/api/wishlist', {
    method: 'POST',
    token: customer.token,
    body: { productId: '123456789012' }
  });
  assert.equal(invalidObjectId.response.status, 400);

  const missing = await request('/api/wishlist', {
    method: 'POST',
    token: customer.token,
    body: { productId: new mongoose.Types.ObjectId().toString() }
  });
  assert.equal(missing.response.status, 404);
});

test('omits and cleans up products deleted after they were wishlisted', async () => {
  const customer = await registerCustomer('Deleted Product Customer', 'deleted@example.com');
  const product = await createProduct();
  await request('/api/wishlist', {
    method: 'POST',
    token: customer.token,
    body: { productId: product._id.toString() }
  });
  await Product.deleteOne({ _id: product._id });

  const wishlist = await request('/api/wishlist', { token: customer.token });
  assert.equal(wishlist.response.status, 200);
  assert.deepEqual(wishlist.data.items, []);
  assert.equal(await WishlistItem.countDocuments({ user_id: customer.user.id }), 0);
});
