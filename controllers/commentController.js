const mongoose = require('mongoose');
const Recipe = require('../models/Recipe');
const Comment = require('../models/Comment');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES } = require('../constants/roles');

function commentRecipeId(comment) {
  const recipe = comment.recipe;
  return recipe && recipe._id ? recipe._id : recipe;
}

function canManageRecipe(req, recipe) {
  if (!req.user) return false;
  const author = recipe.author;
  const authorId =
    author && author._id ? author._id.toString() : author && author.toString();
  return req.user.role === ROLES.ADMIN || authorId === req.user.id;
}

async function renderRecipeWithComments(req, res, editingComment) {
  const recipe = await Recipe.findById(commentRecipeId(req.comment))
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
    editingComment,
  });
}

exports.create = asyncHandler(async (req, res) => {
  const content = (req.body.content || '').trim();
  const recipe = mongoose.Types.ObjectId.isValid(req.params.id)
    ? await Recipe.findById(req.params.id)
    : null;

  if (!recipe) {
    return res.status(404).render('error', {
      title: 'Not found',
      message: 'That recipe could not be found.',
    });
  }

  if (!content) {
    return res.redirect(`/recipes/${recipe._id}?error=Write%20a%20comment%20first.#comments`);
  }

  const comment = await Comment.create({
    content,
    author: req.user.id,
    recipe: recipe._id,
  });
  await Recipe.updateOne({ _id: recipe._id }, { $push: { comments: comment._id } });

  return res.redirect(`/recipes/${recipe._id}?message=Comment%20added.#comments`);
});

exports.editForm = asyncHandler(async (req, res) =>
  renderRecipeWithComments(req, res, req.comment._id.toString())
);

exports.update = asyncHandler(async (req, res) => {
  const content = (req.body.content || '').trim();
  const recipeId = commentRecipeId(req.comment);

  if (!content) {
    return res.redirect(`/recipes/${recipeId}?error=Comment%20cannot%20be%20empty.#comments`);
  }

  req.comment.content = content;
  await req.comment.save();

  return res.redirect(`/recipes/${recipeId}?message=Comment%20updated.#comments`);
});

exports.remove = asyncHandler(async (req, res) => {
  const recipeId = commentRecipeId(req.comment);

  await Recipe.updateOne(
    { _id: recipeId },
    { $pull: { comments: req.comment._id } }
  );
  await req.comment.deleteOne();

  return res.redirect(`/recipes/${recipeId}?message=Comment%20removed.#comments`);
});
