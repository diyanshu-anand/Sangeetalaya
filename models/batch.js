import mongoose from "mongoose";

// A group of physical students taught by one teacher
const batchSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    studentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    schedule: { type: String, default: "" },
    active: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
});

batchSchema.index({ studentIds: 1 });

export default mongoose.model("Batch", batchSchema);
