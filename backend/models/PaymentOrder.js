
import mongoose from "mongoose";

const paymentOrderSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    // Set for course purchases.
    courseId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Course",
        default: null
    },

    // Set for batch purchases.
    batchId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Batch",
        default: null
    },

    amount: {
        type: Number,
        required: true,
        min: 0
    },

    currency: {
        type: String,
        default: "INR"
    },

    status: {
        type: String,
        enum: [
            "CREATED",
            "QR_ISSUED",
            "PAID",
            "PENDING_REVIEW",
            "VERIFIED",
            "REJECTED",
            "EXPIRED"
        ],
        default: "CREATED"
    },

    paymentMode: {
        type: String,
        enum: ["QR", "MANUAL"],
        required: true
    },

    txnId: {
        type: String,
        default: null
    },

    expiresAt: {
        type: Date,
        default: null
    },

    createdAt: {
        type: Date,
        default: Date.now
    }
});

// Every order must belong to exactly one purchase type.
paymentOrderSchema.pre("validate", function (next) {
    const hasCourse = !!this.courseId;
    const hasBatch = !!this.batchId;

    if (hasCourse === hasBatch) {
        return next(
            new Error("An order must contain either courseId or batchId, not both.")
        );
    }

    next();
});

export default mongoose.model("PaymentOrder", paymentOrderSchema);
