const mongoose = require('mongoose');
const User = require('../models/User');
const Recipe = require('../models/Recipe');
const Comment = require('../models/Comment');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES } = require('../constants/roles');

const DEFAULT_IMAGE = '/images/recipe-placeholder.svg';

function parseLines(value) {
  return (value || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function toNonNegativeNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : fallback;
}

function getRecipeInput(body) {
  return {
    title: (body.title || '').trim(),
    description: (body.description || '').trim(),
    ingredients: parseLines(body.ingredients),
    instructions: (body.instructions || '').trim(),
    category: (body.category || '').trim() || 'Main Course',
    cuisine: (body.cuisine || '').trim() || 'Home Cooking',
    prepTime: toNonNegativeNumber(body.prepTime, 0),
    cookTime: toNonNegativeNumber(body.cookTime, 0),
    servings: Math.max(1, toNonNegativeNumber(body.servings, 2)),
    imageUrl: (body.imageUrl || '').trim() || DEFAULT_IMAGE,
  };
}

function validateRecipeInput(input) {
  const errors = [];

  if (!input.title) errors.push('Give your recipe a title.');
  if (!input.description) errors.push('Add a short description.');
  if (input.ingredients.length === 0) errors.push('Add at least one ingredient.');
  if (!input.instructions) errors.push('Describe how to make it.');

  return errors;
}

function emptyForm() {
  return {
    title: '',
    description: '',
    ingredientsText: '',
    instructions: '',
    category: 'Main Course',
    cuisine: 'Home Cooking',
    prepTime: 15,
    cookTime: 30,
    servings: 2,
    imageUrl: DEFAULT_IMAGE,
  };
}

function toFormState(recipe) {
  const object = recipe.toObject ? recipe.toObject() : recipe;

  return {
    ...object,
    id: object._id ? object._id.toString() : undefined,
    ingredientsText: (object.ingredients || []).join('\n'),
  };
}

function renderRecipeForm(res, options) {
  return res.status(options.status || 200).render('recipeForm', {
    title: options.title,
    active: options.active,
    heading: options.heading,
    submitLabel: options.submitLabel,
    action: options.action,
    editing: options.editing,
    form: options.form,
    errors: options.errors || [],
  });
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function canManageRecipe(req, recipe) {
  if (!req.user) return false;
  const author = recipe.author;
  const authorId =
    author && author._id ? author._id.toString() : author && author.toString();
  return req.user.role === ROLES.ADMIN || authorId === req.user.id;
}

exports.list = asyncHandler(async (req, res) => {
  const q = (req.query.q || '').trim();
  const category = (req.query.category || '').trim();
  const filter = {};

  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [
      { title: pattern },
      { description: pattern },
      { cuisine: pattern },
      { category: pattern },
    ];
  }
  if (category) filter.category = category;

  const [recipes, categories] = await Promise.all([
    Recipe.find(filter)
      .populate('author', 'username displayName')
      .sort({ createdAt: -1 }),
    Recipe.distinct('category').then((values) => values.sort()),
  ]);

  res.render('recipeList', {
    title: 'All recipes',
    active: 'recipes',
    recipes,
    categories,
    query: { q, category },
  });
});

exports.myRecipes = asyncHandler(async (req, res) => {
  const [user, recipes] = await Promise.all([
    User.findById(req.user.id).populate('recipes'),
    Recipe.find({ author: req.user.id })
      .populate('author', 'username displayName')
      .sort({ createdAt: -1 }),
  ]);

  res.render('myRecipes', {
    title: 'My recipes',
    active: 'mine',
    recipes,
    user,
    associatedCount: user ? user.recipes.length : 0,
  });
});

exports.newForm = (req, res) => {
  renderRecipeForm(res, {
    title: 'Share a recipe',
    active: 'new',
    heading: 'Share something delicious',
    submitLabel: 'Publish recipe',
    action: '/recipes',
    editing: false,
    form: emptyForm(),
    errors: [],
  });
};

exports.create = asyncHandler(async (req, res) => {
  const input = getRecipeInput(req.body);
  const errors = validateRecipeInput(input);

  if (errors.length > 0) {
    return renderRecipeForm(res, {
      title: 'Share a recipe',
      active: 'new',
      heading: 'Share something delicious',
      submitLabel: 'Publish recipe',
      action: '/recipes',
      editing: false,
      form: { ...input, ingredientsText: req.body.ingredients || '' },
      errors,
      status: 400,
    });
  }

  const recipe = await Recipe.create({ ...input, author: req.user.id });
  await User.updateOne({ _id: req.user.id }, { $push: { recipes: recipe._id } });

  return res.redirect(`/recipes/${recipe._id}?message=Recipe%20published.`);
});

exports.show = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).render('error', {
      title: 'Not found',
      message: 'That recipe could not be found.',
    });
  }

  const recipe = await Recipe.findById(req.params.id)
    .populate('author', 'username displayName')
    .populate({
      path: 'comments',
      populate: { path: 'author', select: 'username displayName' },
      options: { sort: { createdAt: 1 } },
    });

  if (!recipe) {
    return res.status(404).render('error', {
      title: 'Not found',
      message: 'That recipe could not be found.',
    });
  }

  return res.render('recipeItem', {
    title: recipe.title,
    active: 'recipes',
    recipe,
    canEdit: canManageRecipe(req, recipe),
    editingComment: null,
  });
});

exports.editForm = (req, res) => {
  renderRecipeForm(res, {
    title: 'Edit recipe',
    active: 'mine',
    heading: 'Polish your recipe',
    submitLabel: 'Save changes',
    action: `/recipes/${req.recipe._id}`,
    editing: true,
    form: toFormState(req.recipe),
    errors: [],
  });
};

exports.update = asyncHandler(async (req, res) => {
  const input = getRecipeInput(req.body);
  const errors = validateRecipeInput(input);

  if (errors.length > 0) {
    return renderRecipeForm(res, {
      title: 'Edit recipe',
      active: 'mine',
      heading: 'Polish your recipe',
      submitLabel: 'Save changes',
      action: `/recipes/${req.recipe._id}`,
      editing: true,
      form: { ...toFormState(req.recipe), ...input, ingredientsText: req.body.ingredients || '' },
      errors,
      status: 400,
    });
  }

  Object.assign(req.recipe, input);
  await req.recipe.save();

  return res.redirect(`/recipes/${req.recipe._id}?message=Recipe%20updated.`);
});

exports.remove = asyncHandler(async (req, res) => {
  const recipeId = req.recipe._id;
  const authorId = req.recipe.author && req.recipe.author._id
    ? req.recipe.author._id
    : req.recipe.author;

  await Comment.deleteMany({ recipe: recipeId });
  if (authorId) {
    await User.updateOne({ _id: authorId }, { $pull: { recipes: recipeId } });
  }
  await req.recipe.deleteOne();

  return res.redirect('/recipes?message=Recipe%20removed.');
});

exports.adminDashboard = asyncHandler(async (req, res) => {
  const [users, recipeCount, commentCount] = await Promise.all([
    User.find().select('-password').sort({ createdAt: -1 }),
    Recipe.countDocuments(),
    Comment.countDocuments(),
  ]);

  res.render('admin', {
    title: 'Kitchen admin',
    active: 'admin',
    users,
    recipeCount,
    commentCount,
  });
});
