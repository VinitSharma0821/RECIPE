const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { signToken, cookieOptions, clearCookieOptions, COOKIE_NAME } = require('../utils/jwt');
const { ROLES } = require('../constants/roles');

function safeReturnTo(value, fallback) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) {
    return fallback;
  }
  if (/[\r\n\\]/.test(value)) return fallback;
  return value;
}

exports.registerForm = (req, res) => {
  res.render('register', {
    title: 'Join the kitchen',
    errors: [],
    old: {},
    notice: null,
  });
};

exports.register = asyncHandler(async (req, res) => {
  const { username, password, passwordConfirm, displayName } = req.body;
  const errors = [];

  const cleanUsername = (username || '').trim().toLowerCase();

  if (!/^[a-z0-9_]{3,30}$/.test(cleanUsername)) {
    errors.push('Username must be 3-30 characters and use letters, numbers, or underscores.');
  }
  if (!password || password.length < 6) {
    errors.push('Password must be at least 6 characters.');
  }
  if (password !== passwordConfirm) {
    errors.push('Passwords do not match.');
  }

  if (errors.length === 0) {
    const existing = await User.findOne({
      username: cleanUsername,
    })
      .select('_id')
      .lean();

    if (existing) {
      errors.push('That username is already registered.');
    }
  }

  if (errors.length > 0) {
    return res.status(400).render('register', {
      title: 'Join the kitchen',
      errors,
      old: { username: cleanUsername, displayName: displayName || '' },
      notice: null,
    });
  }

  await User.create({
    username: cleanUsername,
    password,
    displayName: (displayName || '').trim(),
    role: ROLES.USER,
  });

  return res.redirect('/login?registered=1');
});

exports.loginForm = (req, res) => {
  res.render('login', {
    title: 'Welcome back',
    errors: req.query.error ? [req.query.error] : [],
    old: { username: req.query.username || '' },
    notice: req.query.registered ? 'Your account is ready. Sign in to start cooking.' : null,
    returnTo: safeReturnTo(req.query.returnTo, ''),
  });
};

exports.login = asyncHandler(async (req, res) => {
  const identifier = (req.body.username || '').trim().toLowerCase();
  const password = req.body.password || '';
  const errors = [];

  if (!identifier) errors.push('Enter your username.');
  if (!password) errors.push('Enter your password.');

  if (errors.length > 0) {
    return res.status(401).render('login', {
      title: 'Welcome back',
      errors,
      old: { username: identifier },
      notice: null,
      returnTo: safeReturnTo(req.body.returnTo, ''),
    });
  }

  const user = await User.findOne({ username: identifier }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    return res.status(401).render('login', {
      title: 'Welcome back',
      errors: ['Incorrect username or password.'],
      old: { username: identifier },
      notice: null,
      returnTo: safeReturnTo(req.body.returnTo, ''),
    });
  }

  const token = signToken(user);
  res.cookie(COOKIE_NAME, token, cookieOptions());

  return res.redirect(safeReturnTo(req.body.returnTo, '/recipes/mine'));
});

exports.logout = (req, res) => {
  res.clearCookie(COOKIE_NAME, clearCookieOptions());
  res.redirect('/recipes?message=You%20have%20signed%20out.');
};
