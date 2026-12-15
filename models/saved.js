const db = require('../db/database');
const { products } = require('./products');

function getSavedItems(userId) {
  const rows = db
    .prepare('SELECT product_id FROM saved_items WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId);

  return rows
    .map((row) => products.find((p) => p.id === row.product_id))
    .filter(Boolean);
}

function isSaved(userId, productId) {
  const row = db
    .prepare('SELECT 1 FROM saved_items WHERE user_id = ? AND product_id = ?')
    .get(userId, productId);
  return Boolean(row);
}

function toggleSaved(userId, productId) {
  if (isSaved(userId, productId)) {
    db.prepare('DELETE FROM saved_items WHERE user_id = ? AND product_id = ?')
      .run(userId, productId);
  } else {
    db.prepare('INSERT INTO saved_items (user_id, product_id) VALUES (?, ?)')
      .run(userId, productId);
  }
}

module.exports = { getSavedItems, isSaved, toggleSaved };