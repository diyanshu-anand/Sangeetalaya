import express from "express";
import mongoose from "mongoose";

import Course from "../models/Course.js";
import Batch from "../models/batch.js";
import BatchPurchase from "../models/BatchPurchase.js";
import User from "../models/User.js";

import { protect } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";

const router = express.Router();

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const validId = (id) => mongoose.isValidObjectId(id);

const canManageBatch = (user, batch) =>
    user.role === "ADMIN" ||
    (
        user.role === "TEACHER" &&
        String(batch.teacherId) === String(user._id)
    );

const getBatchForManager = async (req, res) => {
    if (!validId(req.params.id)) {
        res.status(400).json({ error: "Invalid batch ID" });
        return null;
    }

    const batch = await Batch.findById(req.params.id);

    if (!batch) {
        res.status(404).json({ error: "Batch not found" });
        return null;
    }

    if (!canManageBatch(req.user, batch)) {
        res.status(403).json({
            error: "You cannot manage this batch"
        });
        return null;
    }

    return batch;
};

const getOccupiedStudentIds = async (batchId, rosterIds = []) => {
    const purchases = await BatchPurchase.find({
        batchId,
        status: "VERIFIED"
    }).select("userId").lean();

    return new Set([
        ...rosterIds.map(String),
        ...purchases.map((purchase) => String(purchase.userId))
    ]);
};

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
                error: "Unable to fetch teachers"
            });
        }
    }
);

// --------------------------------------------------
// STUDENT: BROWSE ACTIVE BATCHES
// GET /api/batches/catalog
//
// This remains the purchase catalogue.
// Catalogue visibility does not grant live access.
// --------------------------------------------------

router.get(
    "/catalog",
    protect,
    requireRole("STUDENT"),
    async (req, res) => {
        try {
            const batches = await Batch.find({ active: true })
                .select("name description courseId teacherId schedule price maxCapacity")
                .populate("teacherId", "name")
                .populate("courseId", "title")
                .sort({ createdAt: -1 })
                .lean();

            const purchases = await BatchPurchase.find({
                userId: req.user._id,
                status: "VERIFIED"
            }).select("batchId");

            const purchasedBatchIds = new Set(
                purchases.map((purchase) => String(purchase.batchId))
            );

            const result = batches.map((batch) => ({
                ...batch,
                isPurchased: purchasedBatchIds.has(String(batch._id)),
                isPurchasable:
                    Number.isFinite(batch.price) && batch.price > 0
            }));

            return res.json({ batches: result });
        } catch (error) {
            console.error("Batch catalogue error:", error);
            return res.status(500).json({
                error: "Unable to load batch catalogue"
            });
        }
    }
);

// --------------------------------------------------
// ADMIN / TEACHER: VIEW PERMITTED BATCHES
// GET /api/batches
//
// Admin: all batches
// Teacher: only their own batches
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
                .populate("courseId", "title")
                .populate("studentIds", "name email studentType")
                .sort({ createdAt: -1 });

            return res.json({ batches });
        } catch (error) {
            console.error("Fetch batches error:", error);
            return res.status(500).json({
                error: "Unable to fetch batches"
            });
        }
    }
);

// --------------------------------------------------
// ADMIN / TEACHER: CREATE A BATCH
// POST /api/batches
//
// Teacher: automatically assigned as batch teacher.
// Admin: must select a teacher.
// --------------------------------------------------

router.post(
    "/",
    protect,
    requireRole("ADMIN", "TEACHER"),
    async (req, res) => {
        try {
            const {
                name,
                description,
                teacherId,
                courseId,
                schedule,
                price,
                maxCapacity,
                studentIds
            } = req.body;

            if (typeof name !== "string" || !name.trim()) {
                return res.status(400).json({
                    error: "Batch name is required"
                });
            }

            /*if (!Number.isFinite(price) || price <= 0) {
                return res.status(400).json({
                    error: "Batch price must be greater than zero"
                });
            }*/

            if (
                typeof price !== "number" ||
                !Number.isFinite(price) ||
                price < 0
            ) {
                return res.status(400).json({
                error: "Batch price must be zero or greater"
            });
        }

            const capacity =
                maxCapacity === undefined ? 5 : maxCapacity;

            if (!Number.isInteger(capacity) || capacity < 1) {
                return res.status(400).json({
                    error: "Maximum capacity must be a positive integer"
                });
            }

            let assignedTeacherId;

            if (req.user.role === "TEACHER") {
                assignedTeacherId = req.user._id;
            } else {
                if (!validId(teacherId)) {
                    return res.status(400).json({
                        error: "A valid teacher must be selected"
                    });
                }

                const teacher = await User.findOne({
                    _id: teacherId,
                    role: "TEACHER"
                });

                if (!teacher) {
                    return res.status(404).json({
                        error: "Teacher not found"
                    });
                }

                assignedTeacherId = teacher._id;
            }

            let linkedCourseId = null;

            if (courseId !== undefined && courseId !== null && courseId !== "") {
                if (!validId(courseId)) {
                    return res.status(400).json({
                        error: "Invalid course ID"
                    });
                }

                const course = await Course.exists({ _id: courseId });

                if (!course) {
                    return res.status(404).json({
                        error: "Course not found"
                    });
                }

                linkedCourseId = courseId;
            }

            const requestedStudents = studentIds || [];

            if (!Array.isArray(requestedStudents)) {
                return res.status(400).json({
                    error: "Student IDs must be an array"
                });
            }

            if (!requestedStudents.every(validId)) {
                return res.status(400).json({
                    error: "One or more student IDs are invalid"
                });
            }

            const uniqueStudentIds = [
                ...new Set(requestedStudents.map(String))
            ];

            if (uniqueStudentIds.length > capacity) {
                return res.status(409).json({
                    error: "Selected students exceed batch capacity"
                });
            }

            if (uniqueStudentIds.length > 0) {
                const validStudents = await User.countDocuments({
                    _id: { $in: uniqueStudentIds },
                    role: "STUDENT"
                });

                if (validStudents !== uniqueStudentIds.length) {
                    return res.status(400).json({
                        error: "One or more selected users are not students"
                    });
                }
            }

            const batch = await Batch.create({
                name: name.trim(),
                description: description || "",
                courseId: linkedCourseId,
                teacherId: assignedTeacherId,
                studentIds: uniqueStudentIds,
                schedule: schedule || "",
                price,
                maxCapacity: capacity,
                active: true
            });

            const populatedBatch = await Batch.findById(batch._id)
                .populate("teacherId", "name email")
                .populate("courseId", "title")
                .populate("studentIds", "name email studentType");

            return res.status(201).json({
                message: "Batch created successfully",
                batch: populatedBatch
            });
        } catch (error) {
            console.error("Create batch error:", error);
            return res.status(500).json({
                error: "Unable to create batch"
            });
        }
    }
);

// --------------------------------------------------
// ADMIN / TEACHER: UPDATE A BATCH
// PATCH /api/batches/:id
//
// Teachers can update their own batches.
// Only Admin can change the assigned teacher.
// --------------------------------------------------

router.patch(
    "/:id",
    protect,
    requireRole("ADMIN", "TEACHER"),
    async (req, res) => {
        try {
            const batch = await getBatchForManager(req, res);

            if (!batch) return;

            const allowedFields = [
                "name",
                "description",
                "teacherId",
                "schedule",
                "price",
                "maxCapacity",
                "active",
                "courseId"
            ];

            const updates = {};

            for (const field of allowedFields) {
                if (Object.prototype.hasOwnProperty.call(req.body, field)) {
                    updates[field] = req.body[field];
                }
            }

            if (Object.keys(updates).length === 0) {
                return res.status(400).json({
                    error: "No valid fields provided for update"
                });
            }

            if (
                updates.name !== undefined &&
                (typeof updates.name !== "string" || !updates.name.trim())
            ) {
                return res.status(400).json({
                    error: "Batch name cannot be empty"
                });
            }

            if (
                updates.description !== undefined &&
                typeof updates.description !== "string"
            ) {
                return res.status(400).json({
                    error: "Description must be text"
                });
            }

            if (
                updates.schedule !== undefined &&
                typeof updates.schedule !== "string"
            ) {
                return res.status(400).json({
                    error: "Schedule must be text"
                });
            }

            /*if (
                updates.price !== undefined &&
                (!Number.isFinite(updates.price) || updates.price <= 0)
            ) {
                return res.status(400).json({
                    error: "Batch price must be greater than zero"
                });
            }*/

            if (
                updates.price !== undefined &&(
                    typeof updates.price !== "number" ||
                    !Number.isFinite(updates.price) ||
                    updates.price < 0
                )
            ) {
                return res.status(400).json({
                    error: "Batch price must be zero or greater"
                });
            }

            if (updates.teacherId !== undefined) {
                if (req.user.role !== "ADMIN") {
                    return res.status(403).json({
                        error: "Only Admin can reassign a batch teacher"
                    });
                }

                if (!validId(updates.teacherId)) {
                    return res.status(400).json({
                        error: "Invalid teacher ID"
                    });
                }

                const teacher = await User.findOne({
                    _id: updates.teacherId,
                    role: "TEACHER"
                });

                if (!teacher) {
                    return res.status(404).json({
                        error: "Teacher not found"
                    });
                }
            }

            if (updates.courseId !== undefined) {
                if (updates.courseId === null || updates.courseId === "") {
                    updates.courseId = null;
                } else {
                    if (!validId(updates.courseId)) {
                        return res.status(400).json({
                            error: "Invalid course ID"
                        });
                    }

                    const courseExists = await Course.exists({
                        _id: updates.courseId
                    });

                    if (!courseExists) {
                        return res.status(404).json({
                            error: "Course not found"
                        });
                    }
                }
            }

            if (updates.maxCapacity !== undefined) {
                if (
                    !Number.isInteger(updates.maxCapacity) ||
                    updates.maxCapacity < 1
                ) {
                    return res.status(400).json({
                        error: "Maximum capacity must be a positive integer"
                    });
                }

                const occupiedIds = await getOccupiedStudentIds(
                    batch._id,
                    batch.studentIds
                );

                if (updates.maxCapacity < occupiedIds.size) {
                    return res.status(409).json({
                        error: `Capacity cannot be lower than the ${occupiedIds.size} currently occupied places`
                    });
                }
            }

            if (
                updates.active !== undefined &&
                typeof updates.active !== "boolean"
            ) {
                return res.status(400).json({
                    error: "Active must be true or false"
                });
            }

            if (updates.name !== undefined) {
                updates.name = updates.name.trim();
            }

            const updatedBatch = await Batch.findByIdAndUpdate(
                batch._id,
                { $set: updates },
                {
                    new: true,
                    runValidators: true
                }
            )
                .populate("teacherId", "name email")
                .populate("courseId", "title")
                .populate("studentIds", "name email studentType");

            return res.json({
                message: "Batch updated successfully",
                batch: updatedBatch
            });
        } catch (error) {
            console.error("Update batch error:", error);
            return res.status(500).json({
                error: "Unable to update batch"
            });
        }
    }
);

// --------------------------------------------------
// ADMIN / TEACHER: ADD STUDENTS TO A BATCH
// POST /api/batches/:id/students
//
// Body: { "studentIds": ["studentMongoId"] }
// --------------------------------------------------

router.post(
    "/:id/students",
    protect,
    requireRole("ADMIN", "TEACHER"),
    async (req, res) => {
        try {
            const batch = await getBatchForManager(req, res);

            if (!batch) return;

            if (!batch.active) {
                return res.status(409).json({
                    error: "Cannot assign students to an inactive batch"
                });
            }

            const { studentIds } = req.body;

            if (!Array.isArray(studentIds) || studentIds.length === 0) {
                return res.status(400).json({
                    error: "Provide at least one student ID"
                });
            }

            if (!studentIds.every(validId)) {
                return res.status(400).json({
                    error: "One or more student IDs are invalid"
                });
            }

            const requestedIds = [
                ...new Set(studentIds.map(String))
            ];

            const validStudents = await User.countDocuments({
                _id: { $in: requestedIds },
                role: "STUDENT"
            });

            if (validStudents !== requestedIds.length) {
                return res.status(400).json({
                    error: "One or more selected users are not students"
                });
            }

            const currentIds = batch.studentIds.map(String);

            const newIds = requestedIds.filter(
                (id) => !currentIds.includes(id)
            );

            if (newIds.length === 0) {
                return res.status(200).json({
                    message: "All selected students are already assigned",
                    batch
                });
            }

            const occupiedIds = await getOccupiedStudentIds(
                batch._id,
                batch.studentIds
            );

            for (const id of newIds) {
                occupiedIds.add(id);
            }

            if (occupiedIds.size > batch.maxCapacity) {
                return res.status(409).json({
                    error: `Batch capacity is ${batch.maxCapacity}. There is not enough space for these students.`
                });
            }

            batch.studentIds.push(...newIds);
            await batch.save();

            const updatedBatch = await Batch.findById(batch._id)
                .populate("teacherId", "name email")
                .populate("courseId", "title")
                .populate("studentIds", "name email studentType");

            return res.json({
                message: "Students assigned successfully",
                batch: updatedBatch
            });
        } catch (error) {
            console.error("Assign students error:", error);
            return res.status(500).json({
                error: "Unable to assign students"
            });
        }
    }
);

// --------------------------------------------------
// ADMIN / TEACHER: REMOVE A STUDENT FROM A BATCH
// DELETE /api/batches/:id/students/:studentId
//
// Removing membership revokes future live-class joins.
// --------------------------------------------------

router.delete(
    "/:id/students/:studentId",
    protect,
    requireRole("ADMIN", "TEACHER"),
    async (req, res) => {
        try {
            const batch = await getBatchForManager(req, res);

            if (!batch) return;

            if (!validId(req.params.studentId)) {
                return res.status(400).json({
                    error: "Invalid student ID"
                });
            }

            const previousCount = batch.studentIds.length;

            batch.studentIds = batch.studentIds.filter(
                (id) => String(id) !== String(req.params.studentId)
            );

            if (batch.studentIds.length === previousCount) {
                return res.status(404).json({
                    error: "Student is not assigned to this batch"
                });
            }

            await batch.save();

            const updatedBatch = await Batch.findById(batch._id)
                .populate("teacherId", "name email")
                .populate("courseId", "title")
                .populate("studentIds", "name email studentType");

            return res.json({
                message: "Student removed from batch successfully",
                batch: updatedBatch
            });
        } catch (error) {
            console.error("Remove student error:", error);
            return res.status(500).json({
                error: "Unable to remove student"
            });
        }
    }
);

// --------------------------------------------------
// ADMIN / TEACHER: DEACTIVATE A BATCH
// PATCH /api/batches/:id/deactivate
//
// Existing purchase and roster records are preserved.
// --------------------------------------------------

router.patch(
    "/:id/deactivate",
    protect,
    requireRole("ADMIN", "TEACHER"),
    async (req, res) => {
        try {
            const batch = await getBatchForManager(req, res);

            if (!batch) return;

            batch.active = false;
            await batch.save();

            return res.json({
                message: "Batch deactivated successfully",
                batch
            });
        } catch (error) {
            console.error("Deactivate batch error:", error);
            return res.status(500).json({
                error: "Unable to deactivate batch"
            });
        }
    }
);

export default router;
