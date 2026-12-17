require('dotenv').config();

const mongoose = require('mongoose');
const { createDatabase } = require('./database');
const User = require('./models/User');
const Session = require('./models/Session');

async function migrateUsers() {
  const db = createDatabase();
  let mongoSession;

  try {
    await mongoose.connect(process.env.MONGO_URI);

    const existingUsers = await User.countDocuments();
    const existingSessions = await Session.countDocuments();

    if (existingUsers !== 0 || existingSessions !== 0) {
      throw new Error(
        'Migration stopped: MongoDB already contains users or sessions.'
      );
    }

    const users = db.prepare(
      'SELECT id, name, email, password_hash, role, created_at FROM users ORDER BY id'
    ).all();

    const activeSessions = db.prepare(
      'SELECT token_hash, user_id, expires_at, created_at FROM sessions WHERE expires_at > ?'
    ).all(Date.now());

    mongoSession = await mongoose.startSession();

    await mongoSession.withTransaction(async () => {
      const migratedUsers = await User.insertMany(
        users.map((user) => ({
          name: user.name,
          email: user.email,
          password_hash: user.password_hash,
          role: user.role,
          created_at: new Date(user.created_at),
        })),
        { session: mongoSession }
      );

      const userIdMap = new Map();

      users.forEach((user, index) => {
        userIdMap.set(user.id, migratedUsers[index]._id);
      });

      const sessionDocuments = activeSessions.map((item) => {
        const mongoUserId = userIdMap.get(item.user_id);

        if (!mongoUserId) {
          throw new Error('A session refers to a missing user.');
        }

        return {
          token_hash: item.token_hash,
          user_id: mongoUserId,
          expires_at: new Date(item.expires_at),
          created_at: new Date(item.created_at),
        };
      });

      if (sessionDocuments.length) {
        await Session.insertMany(sessionDocuments, {
          session: mongoSession,
        });
      }
    });

    console.log('Migration successful!');
    console.log('Accounts migrated:', users.length);
    console.log('Active sessions migrated:', activeSessions.length);
    console.log('Admin accounts preserved:', users.filter(
      (user) => user.role === 'admin'
    ).length);
  } finally {
    if (mongoSession) await mongoSession.endSession();
    db.close();
    await mongoose.disconnect();
  }
}

migrateUsers().catch((error) => {
  console.error('Migration failed:', error.message);
  process.exitCode = 1;
});
