import mongoose from "mongoose";

const batchPurchaseSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    batchId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Batch",
        required: true
    },

    paymentOrderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "PaymentOrder",
        required: true
    },

    amountPaid: {
        type: Number,
        required: true,
        min: 0
    },

    status: {
        type: String,
        enum: ["VERIFIED", "REVOKED"],
        default: "VERIFIED"
    },

    purchasedAt: {
        type: Date,
        default: Date.now
    }
});

// Prevent duplicate ownership records for the same student and batch.
batchPurchaseSchema.index(
    { userId: 1, batchId: 1 },
    { unique: true }
);

// Efficiently count verified purchases for capacity checks.
batchPurchaseSchema.index(
    { batchId: 1, status: 1 }
);

export default mongoose.model("BatchPurchase", batchPurchaseSchema);