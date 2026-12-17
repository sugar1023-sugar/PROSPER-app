
require('dotenv').config();

const mongoose = require('mongoose');
const { createDatabase } = require('./database');
const Product = require('./models/Product');

async function migrateProducts() {
  const db = createDatabase();

  try {
    const existingProducts = db.prepare(
      'SELECT * FROM products ORDER BY id'
    ).all();

    await mongoose.connect(process.env.MONGO_URI);

    const mongoCount = await Product.countDocuments();

    if (mongoCount > 0) {
      console.log(`Migration stopped: MongoDB already contains ${mongoCount} products.`);
      console.log('No products were changed.');
      return;
    }

    if (existingProducts.length === 0) {
      console.log('No SQLite products found.');
      return;
    }

    const productsToImport = existingProducts.map(product => ({
      legacyId: Number(product.id),
      name: product.name,
      price: product.price,
      rating: product.rating,
      category: product.category,
      image: product.image,
      description: product.description
    }));

    await Product.insertMany(productsToImport);

    console.log(`Successfully migrated ${productsToImport.length} products to MongoDB.`);
  } catch (error) {
    console.error('Migration failed:', error.message);
    process.exitCode = 1;
  } finally {
    db.close();
    if (mongoose.connection.readyState) {
      await mongoose.disconnect();
    }
  }
}

migrateProducts();
