import mongoose from 'mongoose';

const itemSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 140,
    },
    category: {
      type: String,
      enum: ['feature', 'bug', 'chore'],
      default: 'feature',
    },
    completed: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

export const ItemModel = mongoose.models.Item || mongoose.model('Item', itemSchema);
