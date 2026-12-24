
import mongoose from "mongoose";
import User from "../models/User.js";
import Batch from "../models/batch.js";

// GET /api/users/students
// Admin: all students
// Teacher: students in their active batches
export const getStudents = async (req, res) => {
    try {
        let studentFilter = { role: "STUDENT" };

        if (req.user.role === "TEACHER") {
            const studentIds = await Batch.distinct("studentIds", {
                teacherId: req.user._id,
                active: true,
            });

            studentFilter._id = { $in: studentIds };
        }

        const students = await User.find(studentFilter)
            .select("name email studentType createdAt")
            .sort({ createdAt: -1 })
            .lean();

        return res.status(200).json({
            count: students.length,
            students,
        });
    } catch (error) {
        console.error("Get students error:", error);
        return res.status(500).json({
            error: "Unable to fetch students",
        });
    }
};

// PATCH /api/users/:id/student-type
// Admin: any student
// Teacher: only students in their active batches
export const updateStudentType = async (req, res) => {
    try {
        const { id } = req.params;
        const { studentType } = req.body;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                error: "Invalid student ID",
            });
        }

        if (!["ONLINE", "PHYSICAL"].includes(studentType)) {
            return res.status(400).json({
                error: "studentType must be ONLINE or PHYSICAL",
            });
        }

        const student = await User.findOne({
            _id: id,
            role: "STUDENT",
        });

        if (!student) {
            return res.status(404).json({
                error: "Student not found",
            });
        }

        if (req.user.role === "TEACHER") {
            const assignedBatch = await Batch.exists({
                teacherId: req.user._id,
                studentIds: student._id,
                active: true,
            });

            if (!assignedBatch) {
                return res.status(403).json({
                    error: "You can only manage students in your active batches",
                });
            }
        }

        student.studentType = studentType;
        await student.save();

        return res.status(200).json({
            message: "Student category updated successfully",
            student: {
                _id: student._id,
                name: student.name,
                email: student.email,
                studentType: student.studentType,
                createdAt: student.createdAt,
            },
        });
    } catch (error) {
        console.error("Update student type error:", error);
        return res.status(500).json({
            error: "Unable to update student category",
        });
    }
};