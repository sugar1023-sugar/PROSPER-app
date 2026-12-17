
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const defaultDatabasePath = path.join(__dirname, '..', 'data', 'tech4youth.sqlite');

function createDatabase(databasePath = defaultDatabasePath) {
  if (databasePath !== ':memory:') {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  }

  const db = new DatabaseSync(databasePath);

  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      rating REAL NOT NULL,
      category TEXT NOT NULL,
      image TEXT NOT NULL,
      description TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions(expires_at);
  `);

  const userColumns = db.prepare('PRAGMA table_info(users)').all();

  if (!userColumns.some((column) => column.name === 'role')) {
    db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'customer'");
  }

  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());

  const seedProduct = db.prepare(`
    INSERT OR IGNORE INTO products
    (id, name, price, rating, category, image, description)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  seedProduct.run(1, 'Smartphone', 250000, 4.5, 'Smartphones',
    'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=500',
    'A modern smartphone with excellent camera quality and performance.');

  seedProduct.run(5, 'iPhone 14 Pro', 850000, 4.8, 'Smartphones',
    'https://images.unsplash.com/photo-1678652197831-2d180705cd2c?w=500',
    'Apple iPhone 14 Pro with an advanced camera system and powerful performance.');

  seedProduct.run(6, 'iPhone 14 Pro Max', 950000, 4.9, 'Smartphones',
    'https://images.unsplash.com/photo-1678652197831-2d180705cd2c?w=500',
    'Apple iPhone 14 Pro Max with a large display, excellent cameras and powerful performance.');

  seedProduct.run(2, 'Laptop', 650000, 4.8, 'Computers',
    'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=500',
    'A powerful laptop for work, study, and entertainment.');

  seedProduct.run(3, 'Headphones', 45000, 4.2, 'Audio Devices',
    'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500',
    'Enjoy clear sound and an immersive listening experience.');

  seedProduct.run(4, 'Smart Television', 450000, 4.6, 'Entertainment',
    'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?w=500',
    'A high-quality television for an amazing viewing experience.');

  return db;
}

module.exports = { createDatabase };
