require('dotenv').config();
const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');
const mongoose = require('mongoose');
const { createApp } = require('../src/app');
const Order = require('../src/models/Order');
const Product = require('../src/models/Product');
const Session = require('../src/models/Session');
const User = require('../src/models/User');

const testDatabase = 'tech4youth_admin_dashboard_test';
let server;
let baseUrl;

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: testDatabase });
  await Promise.all([Order.init(), Product.init(), Session.init(), User.init()]);
  await new Promise(resolve => {
    server = createApp().listen(0, resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  await Promise.all([
    Order.deleteMany({}),
    Product.deleteMany({}),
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
    Session.deleteMany({}),
    User.deleteMany({})
  ]);
  await mongoose.disconnect();
});

async function request(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { response, data: await response.json() };
}

async function register(name, email) {
  const result = await request('/api/auth/register', {
    method: 'POST',
    body: { name, email, password: 'correct horse' }
  });
  assert.equal(result.response.status, 201);
  return result.data;
}

async function createProduct(name, category) {
  return Product.create({
    name,
    price: 100,
    rating: 4,
    category,
    image: 'https://example.com/product.png',
    description: 'Dashboard test product'
  });
}

async function createOrder(customerId, productId, total, status) {
  return Order.create({
    customer: customerId,
    items: [{ product: productId, productName: 'Dashboard product', quantity: 1, unitPrice: total }],
    total,
    delivery: { fullName: 'Dashboard Customer', phone: '1234567890', address: '1 Test Road', city: 'Test City' },
    status
  });
}

test('dashboard is protected and calculates persisted summaries and category inventory', async () => {
  const customer = await register('Dashboard Customer', 'dashboard-customer@example.com');
  const product = await createProduct('Dashboard Phone', 'Smartphones');
  await createProduct('Dashboard Laptop', 'Computers');
  await createOrder(customer.user.id, product._id, 150, 'pending');
  await createOrder(customer.user.id, product._id, 250, 'delivered');
  await createOrder(customer.user.id, product._id, 400, 'cancelled');

  const unauthorized = await request('/api/admin/dashboard');
  assert.equal(unauthorized.response.status, 401);
  const forbidden = await request('/api/admin/dashboard', { token: customer.token });
  assert.equal(forbidden.response.status, 403);

  await User.updateOne({ _id: customer.user.id }, { role: 'admin' });
  const result = await request('/api/admin/dashboard', { token: customer.token });
  assert.equal(result.response.status, 200);
  assert.deepEqual(result.data.summary, {
    totalOrders: 3,
    totalSales: 400,
    pendingOrders: 1,
    deliveredOrders: 1,
    productCount: 2
  });
  assert.equal(result.data.inventory.stockQuantitiesTracked, false);
  assert.deepEqual(result.data.inventory.categories, [
    { category: 'Computers', productCount: 1 },
    { category: 'Smartphones', productCount: 1 }
  ]);
  assert.equal(result.data.recentOrders.length, 3);
  assert.equal('email' in result.data.recentOrders[0].customer, false);
});

test('dashboard returns zero summaries and an empty inventory for an empty store', async () => {
  const admin = await register('Dashboard Admin', 'dashboard-admin@example.com');
  await User.updateOne({ _id: admin.user.id }, { role: 'admin' });

  const result = await request('/api/admin/dashboard', { token: admin.token });
  assert.equal(result.response.status, 200);
  assert.deepEqual(result.data.summary, {
    totalOrders: 0,
    totalSales: 0,
    pendingOrders: 0,
    deliveredOrders: 0,
    productCount: 0
  });
  assert.deepEqual(result.data.inventory.categories, []);
  assert.deepEqual(result.data.recentOrders, []);
});
