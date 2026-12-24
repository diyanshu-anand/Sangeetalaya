import mongoose from "mongoose";
import validator from "validator";

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 80,
    },

    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
        validate: [validator.isEmail, "Invalid Email"],
    },

    passwordHash: {
        type: String,
        required: true,
    },

    role: {
        type: String,
        enum: ["ADMIN", "TEACHER", "STUDENT"],
        default: "STUDENT",
        required: true,
    },

    studentType: {
        type: String,
        enum: ["ONLINE", "PHYSICAL"],
        default: function () {
            return this.role === "STUDENT" ? "ONLINE" : undefined;
        },
        required: function () {
            return this.role === "STUDENT";
        },
    },

    resetPasswordToken: {
        type: String,
    },

    resetPasswordExpire: {
        type: Date,
    },

    createdAt: {
        type: Date,
        default: Date.now,
    },
});

export default mongoose.model("User", userSchema);
