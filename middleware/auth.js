const mongoose = require('mongoose');
const User = require('../models/User');
const Recipe = require('../models/Recipe');
const Comment = require('../models/Comment');
const { verifyToken } = require('../utils/jwt');
const { COOKIE_NAME, ROLES } = require('../constants/roles');

const loginRequiredMessage = 'Please sign in to continue.';

function redirectToLogin(req, res, message = loginRequiredMessage) {
  const query =
    `error=${encodeURIComponent(message)}` +
    `&returnTo=${encodeURIComponent(req.originalUrl || '/recipes/mine')}`;
  return res.redirect(`/login?${query}`);
}

function forbid(res, message = 'You do not have permission to do that.') {
  return res.status(403).render('error', {
    title: 'Not allowed',
    message,
  });
}

function missing(res, message) {
  return res.status(404).render('error', {
    title: 'Not found',
    message,
  });
}

async function extractUserFromToken(req, res, next) {
  const token = req.cookies && req.cookies[COOKIE_NAME];

  if (!token) {
    res.locals.user = null;
    return next();
  }

  try {
    const payload = verifyToken(token);
    const user = await User.findById(payload.id).select('-password');

    if (user) {
      req.user = {
        id: user._id.toString(),
        username: user.username,
        displayName: user.publicName(),
        role: user.role,
        record: user,
      };
      req.tokenPayload = payload;
    }
  } catch (error) {
    req.user = null;
  }

  res.locals.user = req.user || null;
  return next();
}

function requireAuth(req, res, next) {
  if (!req.user) return redirectToLogin(req, res);
  return next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return redirectToLogin(req, res);
    if (!roles.includes(req.user.role)) return forbid(res);
    return next();
  };
}

const requireAdmin = requireRole(ROLES.ADMIN);

async function loadRecipe(req, res, next) {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return missing(res, 'That recipe could not be found.');
  }

  try {
    const recipe = await Recipe.findById(req.params.id).populate(
      'author',
      'username displayName'
    );

    if (!recipe) return missing(res, 'That recipe could not be found.');
    req.recipe = recipe;
    return next();
  } catch (error) {
    return next(error);
  }
}

function requireRecipeOwnerOrAdmin(req, res, next) {
  if (!req.user) return redirectToLogin(req, res);

  const author = req.recipe.author;
  const authorId =
    author && author._id ? author._id.toString() : author && author.toString();

  if (req.user.role === ROLES.ADMIN || authorId === req.user.id) {
    return next();
  }

  return forbid(res, 'Only the recipe author or an admin can change this recipe.');
}

async function loadComment(req, res, next) {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return missing(res, 'That comment could not be found.');
  }

  try {
    const comment = await Comment.findById(req.params.id)
      .populate('author', 'username displayName')
      .populate('recipe', 'title');

    if (!comment) return missing(res, 'That comment could not be found.');
    req.comment = comment;
    return next();
  } catch (error) {
    return next(error);
  }
}

function requireCommentOwnerOrAdmin(req, res, next) {
  if (!req.user) return redirectToLogin(req, res);

  const author = req.comment.author;
  const authorId =
    author && author._id ? author._id.toString() : author && author.toString();

  if (req.user.role === ROLES.ADMIN || authorId === req.user.id) {
    return next();
  }

  return forbid(res, 'Only the comment author or an admin can change this comment.');
}

module.exports = {
  extractUserFromToken,
  requireAuth,
  requireRole,
  requireAdmin,
  loadRecipe,
  requireRecipeOwnerOrAdmin,
  loadComment,
  requireCommentOwnerOrAdmin,
};
