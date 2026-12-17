
const { createDatabase } = require('./database');

const email = process.argv[2];

if (!email) {
  console.error('Please provide the account email.');
  process.exit(1);
}

const db = createDatabase();

try {
  const result = db.prepare(`
    UPDATE users
    SET role = 'admin'
    WHERE email = ? COLLATE NOCASE
  `).run(email.trim());

  if (result.changes !== 1) {
    console.error('No matching account found.');
    process.exitCode = 1;
  } else {
    console.log('Administrator role assigned successfully!');
  }
} finally {
  db.close();
}
