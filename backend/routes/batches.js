import Course from "../models/Course.js";
import express from "express";
import mongoose from "mongoose";

import Batch from "../models/batch.js";
import BatchPurchase from "../models/BatchPurchase.js";
import User from "../models/User.js";

import { protect } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";

const router = express.Router();

// --------------------------------------------------
// ADMIN: GET ALL TEACHERS
// GET /api/batches/teachers
// --------------------------------------------------
router.get(
    "/teachers",
    protect,
    requireRole("ADMIN"),
    async (req, res) => {
        try {
            const teachers = await User.find({ role: "TEACHER" })
                .select("_id name email")
                .sort({ name: 1 });

            return res.json({ teachers });
        } catch (error) {
            console.error("Fetch teachers error:", error);
            return res.status(500).json({
                error: "Unable to fetch teachers",
            });
        }
    }
);

// --------------------------------------------------
// STUDENT: BROWSE ACTIVE BATCHES
// GET /api/batches/catalog
// A roster assignment does not grant paid access.
// --------------------------------------------------
router.get(
    "/catalog",
    protect,
    requireRole("STUDENT"),
    async (req, res) => {
        try {
            const batches = await Batch.find({ active: true })
                .select("name description teacherId schedule price maxCapacity")
                .populate("teacherId", "name")
                .sort({ createdAt: -1 })
                .lean();

            const purchases = await BatchPurchase.find({
                userId: req.user._id,
                status: "VERIFIED",
            }).select("batchId");

            const purchasedBatchIds = new Set(
                purchases.map((purchase) => String(purchase.batchId))
            );

            const result = batches.map((batch) => ({
                ...batch,
                isPurchased: purchasedBatchIds.has(String(batch._id)),
                isPurchasable:
                    Number.isFinite(batch.price) && batch.price > 0,
            }));

            return res.json({ batches: result });
        } catch (error) {
            console.error("Batch catalogue error:", error);
            return res.status(500).json({
                error: "Unable to load batch catalogue",
            });
        }
    }
);

// --------------------------------------------------
// ADMIN / TEACHER: VIEW PERMITTED BATCHES
// GET /api/batches
// Teachers can only see their own batches.
// --------------------------------------------------
router.get(
    "/",
    protect,
    requireRole("ADMIN", "TEACHER"),
    async (req, res) => {
        try {
            const filter =
                req.user.role === "ADMIN"
                    ? {}
                    : { teacherId: req.user._id };

            const batches = await Batch.find(filter)
                .populate("teacherId", "name email")
                .populate("studentIds", "name email studentType")
                .sort({ createdAt: -1 });

            return res.json({ batches });
        } catch (error) {
            console.error("Fetch batches error:", error);
            return res.status(500).json({
                error: "Unable to fetch batches",
            });
        }
    }
);

// --------------------------------------------------
// ADMIN: CREATE A BATCH
// POST /api/batches
// --------------------------------------------------
router.post(
    "/",
    protect,
    requireRole("ADMIN"),
    async (req, res) => {
        try {
            const {
                name,
                description,
                teacherId,
                schedule,
                price,
                maxCapacity,
            } = req.body;

            if (!name || !name.trim()) {
                return res.status(400).json({
                    error: "Batch name is required",
                });
            }

            if (!mongoose.isValidObjectId(teacherId)) {
                return res.status(400).json({
                    error: "A valid teacher must be selected",
                });
            }

            const teacher = await User.findOne({
                _id: teacherId,
                role: "TEACHER",
            });

            if (!teacher) {
                return res.status(404).json({
                    error: "Teacher not found",
                });
            }

            if (!Number.isFinite(price) || price <= 0) {
                return res.status(400).json({
                    error: "Batch price must be greater than zero",
                });
            }

            const capacity =
                maxCapacity === undefined ? 5 : maxCapacity;

            if (!Number.isInteger(capacity) || capacity < 1) {
                return res.status(400).json({
                    error: "Maximum capacity must be a positive integer",
                });
            }

            const batch = await Batch.create({
                name: name.trim(),
                description: description || "",
                teacherId,
                schedule: schedule || "",
                price,
                maxCapacity: capacity,
                active: true,
            });

            return res.status(201).json({
                message: "Batch created successfully",
                batch,
            });
        } catch (error) {
            console.error("Create batch error:", error);
            return res.status(500).json({
                error: "Unable to create batch",
            });
        }
    }
);

// --------------------------------------------------
// ADMIN: UPDATE A BATCH
// PATCH /api/batches/:id
// --------------------------------------------------
router.patch(
    "/:id",
    protect,
    requireRole("ADMIN"),
    async (req, res) => {
        try {
            const { id } = req.params;

            if (!mongoose.isValidObjectId(id)) {
                return res.status(400).json({
                    error: "Invalid batch ID",
                });
            }

            const batch = await Batch.findById(id);

            if (!batch) {
                return res.status(404).json({
                    error: "Batch not found",
                });
            }

            const allowedFields = [
                "name",
                "description",
                "teacherId",
                "schedule",
                "price",
                "maxCapacity",
                "active",
                "courseId",
            ];

            const updates = {};

            for (const field of allowedFields) {
                if (Object.prototype.hasOwnProperty.call(req.body, field)) {
                    updates[field] = req.body[field];
                }
            }

            if (Object.keys(updates).length === 0) {
                return res.status(400).json({
                    error: "No valid fields provided for update",
                });
            }

            if (
                updates.name !== undefined &&
                (typeof updates.name !== "string" || !updates.name.trim())
            ) {
                return res.status(400).json({
                    error: "Batch name cannot be empty",
                });
            }

            if (
                updates.teacherId !== undefined
            ) {
                if (!mongoose.isValidObjectId(updates.teacherId)) {
                    return res.status(400).json({
                        error: "Invalid teacher ID",
                    });
                }

                const teacher = await User.findOne({
                    _id: updates.teacherId,
                    role: "TEACHER",
                });

                if (!teacher) {
                    return res.status(404).json({
                        error: "Teacher not found",
                    });
                }
            }

            if (
                updates.price !== undefined &&
                (!Number.isFinite(updates.price) || updates.price <= 0)
            ) {
                return res.status(400).json({
                    error: "Batch price must be greater than zero",
                });
            }

            if (updates.maxCapacity !== undefined) {
                if (
                    !Number.isInteger(updates.maxCapacity) ||
                    updates.maxCapacity < 1
                ) {
                    return res.status(400).json({
                        error: "Maximum capacity must be a positive integer",
                    });
                }

                const verifiedCount = await BatchPurchase.countDocuments({
                    batchId: batch._id,
                    status: "VERIFIED",
                });

                if (updates.maxCapacity < verifiedCount) {
                    return res.status(409).json({
                        error: `Capacity cannot be lower than ${verifiedCount} verified purchases`,
                    });
                }
            }

            if (
                updates.active !== undefined &&
                typeof updates.active !== "boolean"
            ) {
                return res.status(400).json({
                    error: "Active must be true or false",
                });
            }

            if (updates.name !== undefined) {
                updates.name = updates.name.trim();
            }

            const updatedBatch = await Batch.findByIdAndUpdate(
                id,
                { $set: updates },
                {
                    new: true,
                    runValidators: true,
                }
            )
                .populate("teacherId", "name email");

            return res.json({
                message: "Batch updated successfully",
                batch: updatedBatch,
            });
        } catch (error) {
            console.error("Update batch error:", error);
            return res.status(500).json({
                error: "Unable to update batch",
            });
        }
    }
);
// --------------------------------------------------
// ADMIN: UPDATE A BATCH
// PATCH /api/batches/:id
// --------------------------------------------------
router.patch(
    "/:id",
    protect,
    requireRole("ADMIN"),
    async (req, res) => {
        try {
            const { id } = req.params;

            if (!mongoose.isValidObjectId(id)) {
                return res.status(400).json({
                    error: "Invalid batch ID",
                });
            }

            const batch = await Batch.findById(id);

            if (!batch) {
                return res.status(404).json({
                    error: "Batch not found",
                });
            }

            const allowedFields = [
                "name",
                "description",
                "teacherId",
                "schedule",
                "price",
                "maxCapacity",
                "active",
                "courseId",
            ];

            const updates = {};

            for (const field of allowedFields) {
                if (Object.prototype.hasOwnProperty.call(req.body, field)) {
                    updates[field] = req.body[field];
                }
            }

            if (Object.keys(updates).length === 0) {
                return res.status(400).json({
                    error: "No valid fields provided for update",
                });
            }

            // Validate batch name
            if (
                updates.name !== undefined &&
                (typeof updates.name !== "string" || !updates.name.trim())
            ) {
                return res.status(400).json({
                    error: "Batch name cannot be empty",
                });
            }

            // Validate linked course
            if (updates.courseId !== undefined) {
                if (!mongoose.isValidObjectId(updates.courseId)) {
                    return res.status(400).json({
                        error: "Invalid course ID",
                    });
                }

                const courseExists = await Course.exists({
                    _id: updates.courseId,
                });

                if (!courseExists) {
                    return res.status(404).json({
                        error: "Course not found",
                    });
                }

                const existingActiveBatch = await Batch.findOne({
                    courseId: updates.courseId,
                    active: true,
                    _id: { $ne: batch._id },
                });

                if (existingActiveBatch) {
                    return res.status(409).json({
                        error: "An active batch is already linked to this course",
                    });
                }
            }

            // Validate teacher
            if (updates.teacherId !== undefined) {
                if (!mongoose.isValidObjectId(updates.teacherId)) {
                    return res.status(400).json({
                        error: "Invalid teacher ID",
                    });
                }

                const teacher = await User.findOne({
                    _id: updates.teacherId,
                    role: "TEACHER",
                });

                if (!teacher) {
                    return res.status(404).json({
                        error: "Teacher not found",
                    });
                }
            }

            // Validate price
            if (
                updates.price !== undefined &&
                (!Number.isFinite(updates.price) || updates.price <= 0)
            ) {
                return res.status(400).json({
                    error: "Batch price must be greater than zero",
                });
            }

            // Validate capacity
            if (updates.maxCapacity !== undefined) {
                if (
                    !Number.isInteger(updates.maxCapacity) ||
                    updates.maxCapacity < 1
                ) {
                    return res.status(400).json({
                        error: "Maximum capacity must be a positive integer",
                    });
                }

                const verifiedCount = await BatchPurchase.countDocuments({
                    batchId: batch._id,
                    status: "VERIFIED",
                });

                if (updates.maxCapacity < verifiedCount) {
                    return res.status(409).json({
                        error: `Capacity cannot be lower than ${verifiedCount} verified purchases`,
                    });
                }
            }

            // Validate active status
            if (
                updates.active !== undefined &&
                typeof updates.active !== "boolean"
            ) {
                return res.status(400).json({
                    error: "Active must be true or false",
                });
            }

            if (updates.name !== undefined) {
                updates.name = updates.name.trim();
            }

            const updatedBatch = await Batch.findByIdAndUpdate(
                id,
                { $set: updates },
                {
                    new: true,
                    runValidators: true,
                }
            )
                .populate("teacherId", "name email")
                .populate("courseId", "title");

            return res.json({
                message: "Batch updated successfully",
                batch: updatedBatch,
            });
        } catch (error) {
            console.error("Update batch error:", error);

            // Handle unique index conflicts
            if (error.code === 11000) {
                return res.status(409).json({
                    error: "An active batch is already linked to this course",
                });
            }

            return res.status(500).json({
                error: "Unable to update batch",
            });
        }
    }
);
// --------------------------------------------------
// ADMIN: DEACTIVATE A BATCH
// PATCH /api/batches/:id/deactivate
// Existing purchase records are preserved.
// --------------------------------------------------
router.patch(
    "/:id/deactivate",
    protect,
    requireRole("ADMIN"),
    async (req, res) => {
        try {
            if (!mongoose.isValidObjectId(req.params.id)) {
                return res.status(400).json({
                    error: "Invalid batch ID",
                });
            }

            const batch = await Batch.findByIdAndUpdate(
                req.params.id,
                { $set: { active: false } },
                { new: true }
            );

            if (!batch) {
                return res.status(404).json({
                    error: "Batch not found",
                });
            }

            return res.json({
                message: "Batch deactivated successfully",
                batch,
            });
        } catch (error) {
            console.error("Deactivate batch error:", error);
            return res.status(500).json({
                error: "Unable to deactivate batch",
            });
        }
    }
);

// Export router
export default router;
