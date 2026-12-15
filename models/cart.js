const db = require('../db/database');
const { products } = require('./products');

function getItems(userId) {
  const rows = db.prepare(
    'SELECT * FROM cart_items WHERE user_id = ? ORDER BY product_name'
  ).all(userId);

  return rows.map((row) => {
    const product = products.find((p) => p.id === row.product_id);
    return {
      ...row,
      image: product ? product.image : null,
      imageAlt: product ? product.imageAlt : row.product_name,
    };
  });
}

function getCount(userId) {
  return db.prepare(
    'SELECT COALESCE(SUM(quantity), 0) AS count FROM cart_items WHERE user_id = ?'
  ).get(userId).count;
}

function addItem(userId, product, quantity) {
  db.prepare(`
    INSERT INTO cart_items (user_id, product_id, product_name, unit_price_cents, quantity)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (user_id, product_id)
    DO UPDATE SET quantity = cart_items.quantity + excluded.quantity
  `).run(userId, product.id, product.name, Math.round(product.price * 100), quantity);
}

function removeItem(userId, productId) {
  db.prepare(
    'DELETE FROM cart_items WHERE user_id = ? AND product_id = ?')
    .run(userId, productId);
}

function updateQuantity(userId, productId, quantity) {
  db.prepare(
    'UPDATE cart_items SET quantity = ? WHERE user_id = ? AND product_id = ?'
  ).run(quantity, userId, productId);
}

module.exports = { getItems, getCount, addItem, removeItem, updateQuantity };