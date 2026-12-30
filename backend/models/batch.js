import Course from "../models/Course.js";
import mongoose from "mongoose";

const batchSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },

    description: {
        type: String,
        default: "",
        trim: true
    },

    // Connects this batch to its course.
    courseId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Course",
        default: null,
        index: true
    },

    teacherId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    studentIds: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    }],

    schedule: {
        type: String,
        default: ""
    },

    price: {
        type: Number,
        required: true,
        min: 0
    },

    maxCapacity: {
        type: Number,
        default: 5,
        min: 1
    },

    active: {
        type: Boolean,
        default: true
    },

    createdAt: {
        type: Date,
        default: Date.now
    }
});

// Existing indexes
batchSchema.index({ studentIds: 1 });
batchSchema.index({ teacherId: 1, active: 1 });

// Only one active batch per course.
// Historical/inactive batches can remain linked to the same course.
batchSchema.index(
    { courseId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            courseId: { $type: "objectId" },
            active: true
        }
    }
);

export default mongoose.model("Batch", batchSchema);
