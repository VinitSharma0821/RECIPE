const mongoose = require('mongoose');

const recipeSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1200,
    },
    ingredients: {
      type: [String],
      required: true,
      validate: {
        validator: (value) => Array.isArray(value) && value.length > 0,
        message: 'Add at least one ingredient',
      },
    },
    instructions: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      trim: true,
      default: 'Main Course',
    },
    cuisine: {
      type: String,
      trim: true,
      default: 'Home Cooking',
    },
    prepTime: {
      type: Number,
      min: 0,
      default: 0,
    },
    cookTime: {
      type: Number,
      min: 0,
      default: 0,
    },
    servings: {
      type: Number,
      min: 1,
      default: 2,
    },
    imageUrl: {
      type: String,
      trim: true,
      default: '/images/recipe-placeholder.svg',
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    comments: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Comment' }],
  },
  { timestamps: true }
);

recipeSchema.virtual('totalTime').get(function () {
  return (this.prepTime || 0) + (this.cookTime || 0);
});

recipeSchema.set('toJSON', { virtuals: true });
recipeSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Recipe', recipeSchema);
