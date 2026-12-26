const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { after, before, test } = require('node:test');
const mongoose = require('mongoose');
const { createApp } = require('../src/app');
const Session = require('../src/models/Session');

let server;
let baseUrl;

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, {
    dbName: 'tech4youth_auth_test',
  });

  for (const collection of await mongoose.connection.db.collections()) {
    await collection.deleteMany({});
  }

  await new Promise((resolve) => {
    server = createApp().listen(0, resolve);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }

  for (const collection of await mongoose.connection.db.collections()) {
    await collection.deleteMany({});
  }
  await mongoose.disconnect();
});

async function request(pathname, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = response.status === 204 ? null : await response.json();
  return { response, data };
}

test('registers an account, rejects duplicate email, and authenticates a session', async () => {
  const registration = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'Taylor User', email: 'Taylor@example.com', password: 'correct horse' },
  });

  assert.equal(registration.response.status, 201);
  assert.equal(registration.data.user.email, 'taylor@example.com');
  assert.equal('password_hash' in registration.data.user, false);
  assert.ok(registration.data.token);

  const session = await Session.findOne({
    token_hash: createHash('sha256').update(registration.data.token).digest('hex'),
  });
  assert.ok(session);
  assert.equal(
    session.expires_at.getTime(),
    session.created_at.getTime() + 7 * 24 * 60 * 60 * 1000
  );
  assert.ok(
    Session.schema.indexes().some(([fields, options]) =>
      fields.expires_at === 1 && options.expireAfterSeconds === 0
    )
  );

  const duplicate = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'Another User', email: 'TAYLOR@example.com', password: 'correct horse' },
  });
  assert.equal(duplicate.response.status, 409);

  const profile = await request('/api/auth/me', { token: registration.data.token });
  assert.equal(profile.response.status, 200);
  assert.equal(profile.data.user.name, 'Taylor User');

  const logout = await request('/api/auth/logout', {
    method: 'POST',
    token: registration.data.token,
  });
  assert.equal(logout.response.status, 204);
  assert.equal(
    await Session.findOne({
      token_hash: createHash('sha256').update(registration.data.token).digest('hex'),
    }),
    null
  );

  const expiredSession = await request('/api/auth/me', { token: registration.data.token });
  assert.equal(expiredSession.response.status, 401);
});

test('rejects an expired session even while its record exists', async () => {
  const registration = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'Expired User', email: 'expired@example.com', password: 'correct horse' },
  });
  assert.equal(registration.response.status, 201);

  const tokenHash = createHash('sha256').update(registration.data.token).digest('hex');
  const session = await Session.findOne({ token_hash: tokenHash });
  assert.ok(session);
  await Session.updateOne(
    { _id: session._id },
    { $set: { expires_at: new Date(Date.now() - 1000) } }
  );

  const profile = await request('/api/auth/me', { token: registration.data.token });
  assert.equal(profile.response.status, 401);
});

test('logs in with a correct password and rejects invalid credentials', async () => {
  const login = await request('/api/auth/login', {
    method: 'POST',
    body: { email: 'taylor@example.com', password: 'correct horse' },
  });
  assert.equal(login.response.status, 200);
  assert.ok(login.data.token);

  const invalidLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { email: 'taylor@example.com', password: 'wrong password' },
  });
  assert.equal(invalidLogin.response.status, 401);
});

test('rate limits repeated login attempts with a clear 429 response', async () => {
  const email = 'brute-force-test@example.com';

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const response = await request('/api/auth/login', {
      method: 'POST',
      body: { email, password: 'wrong password' },
    });
    assert.equal(response.response.status, 401);
  }

  const limited = await request('/api/auth/login', {
    method: 'POST',
    body: { email, password: 'wrong password' },
  });

  assert.equal(limited.response.status, 429);
  assert.equal(limited.data.error, 'Too many login attempts. Please try again later.');
  const retryAfter = Number(limited.response.headers.get('retry-after'));
  assert.ok(Number.isInteger(retryAfter));
  assert.ok(retryAfter > 0);
});

test('validates registration input and requires authentication for account routes', async () => {
  const invalidRegistration = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'User', email: 'not-an-email', password: 'short' },
  });
  assert.equal(invalidRegistration.response.status, 400);

  const unauthenticated = await request('/api/auth/me');
  assert.equal(unauthenticated.response.status, 401);
});
