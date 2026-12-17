const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { createApp } = require('../src/app');
const { createDatabase } = require('../src/database');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tech4youth-auth-'));
const db = createDatabase(path.join(directory, 'test.sqlite'));
const server = createApp({ db }).listen(0);
let baseUrl;

before(async () => {
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  db.close();
  fs.rmSync(directory, { recursive: true, force: true });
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

  const expiredSession = await request('/api/auth/me', { token: registration.data.token });
  assert.equal(expiredSession.response.status, 401);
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

test('validates registration input and requires authentication for account routes', async () => {
  const invalidRegistration = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'User', email: 'not-an-email', password: 'short' },
  });
  assert.equal(invalidRegistration.response.status, 400);

  const unauthenticated = await request('/api/auth/me');
  assert.equal(unauthenticated.response.status, 401);
});
