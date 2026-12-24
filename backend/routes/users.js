import express from "express";
import { protect } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";
import {
    getStudents,
    updateStudentType,
} from "../controllers/userControllers.js";

const router = express.Router();

// Admin and Teacher: view permitted students
router.get(
    "/students",
    protect,
    requireRole("ADMIN", "TEACHER"),
    getStudents
);

// Admin and Teacher: update permitted student category
router.patch(
    "/:id/student-type",
    protect,
    requireRole("ADMIN", "TEACHER"),
    updateStudentType
);

export default router;