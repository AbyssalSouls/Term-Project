const bcrypt = require('bcryptjs');
const db = require('../db/database');

function createUser(fullName, email, phone, password) {
  const passwordHash = bcrypt.hashSync(password, 10);
  const result = db
    .prepare(
      'INSERT INTO users (full_name, email, phone, password_hash, bio) VALUES (?, ?, ?, ?, ?)'
    )
    .run(fullName, email, phone, passwordHash, '');

  return { userId: result.lastInsertRowid, fullName };
}

function authenticate(email, password) {
  const user = db
    .prepare('SELECT user_id, full_name, email, password_hash FROM users WHERE email = ?')
    .get(email);

  if (!user) return null;

  const isMatch = bcrypt.compareSync(password, user.password_hash);
  if (!isMatch) return null;

  return { userId: user.user_id, fullName: user.full_name };
}

function getUserById(userId) {
  return db
    .prepare('SELECT user_id, full_name, email, phone, bio FROM users WHERE user_id = ?')
    .get(userId);
}

function updateBio(userId, bio) {
  return db
    .prepare('UPDATE users SET bio = ? WHERE user_id = ?')
    .run(bio, userId);
}

function createOrder(userId, fullName, email, address, cityState, deliveryZip) {
  return db
    .prepare(
      `INSERT INTO orders (user_id, full_name, email, address, city_state, delivery_zip)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(userId || null, fullName, email, address, cityState, deliveryZip);
}

module.exports = {
  createUser,
  authenticate,
  getUserById,
  updateBio,
  createOrder,
};
