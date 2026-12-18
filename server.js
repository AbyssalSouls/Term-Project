const express = require('express');
const path = require('path');
const session = require('express-session');
const users = require('./models/users');
const cart = require('./models/cart');
const saved = require('./models/saved');
const { products, searchProducts } = require('./models/products');
const requireLogin = require('./middleware/requireLogin');

const app = express();
const PORT = process.env.PORT || 3000;
const formatMoney = (cents) =>
  (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

// 1. View engine setup 
app.set('view engine', 'pug');
app.set('views', path.join(__dirname, 'views'));

// 2. Middleware 
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: false }));
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'pcpartshub-dev-secret',
    resave: false,
    saveUninitialized: false,
  })
);

// Make current user & year available to all Pug templates
app.use((req, res, next) => {
  res.locals.currentUser = req.session.fullName || null;
  res.locals.cartCount = req.session.userId ? cart.getCount(req.session.userId) : 0;
  res.locals.year = new Date().getFullYear();
  res.locals.searchQuery =
    typeof req.query.search === 'string' ? req.query.search.trim() : '';
  next();
});

// 3. Page Routes (GET)
app.get('/', (req, res) => {
  const searchQuery = res.locals.searchQuery;

  res.render('storefront', {
    title: searchQuery ? 'Search Results | PCPartsHub' : 'PCPartsHub',
    activePage: 'home',
    products: searchProducts(searchQuery),
    totalProducts: products.length,
    searchQuery,
  });
});

app.get('/product', (req, res) => {
  const product = products.find((item) => item.id === req.query.id);
  if (!product) return res.status(404).render('404', { title: 'Product Not Found' });
  const category = product.category.split(' ')[0];
  const relatedProducts = products.filter((item) =>
    item.id !== product.id && item.category.split(' ')[0] === category
  ).slice(0, 3);
  const isSaved = req.session.userId ? saved.isSaved(req.session.userId, product.id) : false;

  res.render('product', {
    title: product.name + ' | PCPartsHub',
    relatedProducts,
    activePage: 'home',
    product,
    isSaved,
  });
});

app.get('/cart', requireLogin, (req, res) => {
  const items = cart.getItems(req.session.userId);
  const subtotal = items.reduce((sum, item) => sum + item.unit_price_cents * item.quantity, 0);
  res.render('cart', {
    title: 'Shopping Cart | PCPartsHub',
    activePage: 'cart',
    items,
    subtotal,
    money: formatMoney,
  });
});

app.post('/cart/add/:productId', requireLogin, (req, res) => {
  const product = products.find((item) => item.id === req.params.productId);
  if (!product) return res.status(404).render('404', { title: 'Product Not Found' });

  const quantity = Number(req.body?.quantity ?? 1);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    return res.status(400).send('Choose a quantity from 1 to 10.');
  }

  cart.addItem(req.session.userId, product, quantity);
  res.redirect('/cart');
});

app.post('/cart/remove/:productId', requireLogin, (req, res) => {
  cart.removeItem(req.session.userId, req.params.productId);
  res.redirect('/cart');
});

app.post('/cart/update/:productId', requireLogin, (req, res) => {
  const quantity = Number(req.body?.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    return res.status(400).send('Choose a quantity from 1 to 10.');
  }

  cart.updateQuantity(req.session.userId, req.params.productId, quantity);
  res.redirect('/cart');
});

app.get('/about', (req, res) => {
  res.render('about', { title: 'About PCPartsHub', activePage: 'about' });
});

app.get('/faq', (req, res) => {
  res.render('faq', {
    title: 'Frequently Asked Questions | PCPartsHub',
    activePage: 'faq',
  });
});

app.get('/login', (req, res) => {
  res.render('login', {
    title: 'Sign In | PCPartsHub',
    activePage: 'login',
    errors: [],
    values: {},
  });
});

app.get('/register', (req, res) => {
  res.render('register', {
    title: 'Create Account | PCPartsHub',
    activePage: 'register',
    errors: [],
    values: {},
  });
});

app.get('/profile', requireLogin, (req, res) => {
  const user = users.getUserById(req.session.userId);
  const savedItems = saved.getSavedItems(req.session.userId);
  const trendingItems = [...products]
    .sort(() => 0.5 - Math.random())
    .slice(0, 3);
  res.render('profile', {
    title: 'User Profile | PCPartsHub',
    activePage: 'profile',
    user,
    savedItems,
    trendingItems,
  });
});

app.get('/payment', (req, res) => {
  const items = req.session.userId ? cart.getItems(req.session.userId) : [];
  const subtotal = items.reduce(
    (sum, item) => sum + item.unit_price_cents * item.quantity,
    0
  );

  res.render('payment', {
    title: 'Payment | PCPartsHub',
    activePage: 'payment',
    errors: [],
    values: {},
    orderConfirmed: req.query.confirmed === '1',
    items,
    subtotal,
    money: formatMoney,
  });
});

// 4. Form & Auth Routes (POST — Post/Redirect/Get pattern)
app.post('/register', (req, res) => {
  const fullName = (req.body['full-name'] || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const phone = (req.body.phone || '').trim();
  const password = req.body.password || '';
  const terms = req.body.terms;
  const conduct = req.body.conduct;

  const errors = [];
  if (!fullName) errors.push('Full name is required.');
  if (!email.includes('@')) errors.push('Please enter a valid email address.');
  if (!phone) errors.push('Phone number is required.');
  if (password.length < 6) errors.push('Password must be at least 6 characters.');
  if (!terms || !conduct) errors.push('You must agree to the Terms and Code of Conduct.');

  if (errors.length > 0) {
    return res.status(400).render('register', {
      title: 'Create Account | PCPartsHub',
      activePage: 'register',
      errors,
      values: { fullName, email, phone },
    });
  }

  try {
    const newUser = users.createUser(fullName, email, phone, password);
    req.session.userId = newUser.userId;
    req.session.fullName = newUser.fullName;
    return res.redirect('/profile');
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(400).render('register', {
        title: 'Create Account | PCPartsHub',
        activePage: 'register',
        errors: ['An account with that email already exists.'],
        values: { fullName, email, phone },
      });
    }
    throw err;
  }
});

app.post('/login', (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password || '';

  const user = users.authenticate(email, password);
  if (!user) {
    return res.status(400).render('login', {
      title: 'Sign In | PCPartsHub',
      activePage: 'login',
      errors: ['Invalid email or password.'],
      values: { email },
    });
  }

  req.session.userId = user.userId;
  req.session.fullName = user.fullName;
  res.redirect('/profile');
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

app.post('/profile/bio', requireLogin, (req, res) => {
  if (typeof req.body?.bio !== 'string') {
    return res.status(400).send('Please submit the bio form.');
  }
  const bio = req.body.bio.replace(/\r\n/g, '\n').trim();
  if (bio.length > 300) {
    return res.status(400).send('Your bio can contain up to 300 characters.');
  }
  users.updateBio(req.session.userId, bio);
  res.redirect('/profile');
});

app.post('/saved/toggle/:productId', requireLogin, (req, res) => {
  const product = products.find((item) => item.id === req.params.productId);
  if (!product) return res.status(404).render('404', { title: 'Product Not Found' });

  saved.toggleSaved(req.session.userId, product.id);
  res.redirect(`/product?id=${product.id}`);
});

app.post('/payment', (req, res) => {
  const fullName = (req.body.fullName || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const address = (req.body.address || '').trim();
  const cityState = (req.body.cityState || '').trim();
  const deliveryZip = (req.body.deliveryZip || '').trim();

  const errors = [];
  if (!fullName || !email || !address || !cityState || !deliveryZip) {
    errors.push('All delivery fields are required.');
  }

  if (errors.length > 0) {
    const items = req.session.userId ? cart.getItems(req.session.userId) : [];
    const subtotal = items.reduce(
      (sum, item) => sum + item.unit_price_cents * item.quantity,
      0
    );

    return res.status(400).render('payment', {
      title: 'Payment | PCPartsHub',
      activePage: 'payment',
      errors,
      values: { fullName, email, address, cityState, deliveryZip },
      orderConfirmed: false,
      items,
      subtotal,
      money: formatMoney,
    });
  }

  users.createOrder(req.session.userId, fullName, email, address, cityState, deliveryZip);
  res.redirect('/payment?confirmed=1');
});

// 5. Catch-all 404 handler (must stay AFTER all routes)
app.use((req, res) => {
  res.status(404).render('404', { title: '404 - Page Not Found' });
});

app.listen(PORT, () => {
  console.log(`PCPartsHub server running at http://localhost:${PORT}`);
});
