
import mongoose from "mongoose";

const noteSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    title: {
      type: String,
      trim: true,
      maxlength: 150,
      default: "Untitled Note",
    },

    content: {
      type: String,
      default: "",
      maxlength: 100000,
    },

    sourceType: {
      type: String,
      enum: ["live", "recorded", "personal"],
      default: "personal",
      required: true,
    },

    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      default: null,
    },

    liveClass: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    lessonIndex: {
      type: Number,
      min: 0,
      default: null,
    },

    videoTimestamp: {
      type: Number,
      min: 0,
      default: null,
    },

    isPinned: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

noteSchema.index({ user: 1, updatedAt: -1 });

export default mongoose.model("Note", noteSchema);
