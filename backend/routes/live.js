import express from "express";
import LiveClass from "../models/LiveClass.js";
import Batch from "../models/batch.js";
import ClassAttendance from "../models/ClassAttendance.js";
import { protect } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";
import Usercourse from "../models/Usercourse.js";
import {
    ensureRoom,
    createJoinToken,
    getWsUrl
} from "../utils/livekit.js";
import { finalizeClass } from "../utils/liveClassService.js";


const liveRouter = express.Router();

// Check whether the user is allowed in this class.
// Returns "teacher" | "student" | null
async function accessFor(user, cls) {
    if (user.role === "ADMIN") return "teacher";

    if (
        user.role === "TEACHER" &&
        String(cls.teacherId) === String(user._id)
    ) {
        return "teacher";
    }

    if (user.role === "STUDENT") {
        const batch = await Batch.findOne({
            _id: cls.batchId,
            studentIds: user._id,
            active: true
        }).select("courseId");

        if (!batch || !batch.courseId) {
            return null;
        }

        const hasPurchasedCourse = await Usercourse.exists({
            userId: user._id,
            courseId: batch.courseId
        });

        if (hasPurchasedCourse) {
            return "student";
        }
    }

    return null;
}

/* ---------- TEACHER: start or resume a class ---------- */

liveRouter.post(
    "/start",
    protect,
    requireRole("TEACHER", "ADMIN"),
    async (req, res) => {
        try {
            const { batchId } = req.body;

            const batch = await Batch.findById(batchId);

            if (!batch || !batch.active) {
                return res.status(404).json({
                    error: "Batch not found"
                });
            }

            if (
                req.user.role === "TEACHER" &&
                String(batch.teacherId) !== String(req.user._id)
            ) {
                return res.status(403).json({
                    error: "Not your batch"
                });
            }

            // Resume an existing live class if available.
            let cls = await LiveClass.findOne({
                batchId,
                status: { $in: ["LIVE", "ENDING"] }
            });

            if (cls && cls.status === "ENDING") {
                return res.status(409).json({
                    error: "Previous class is still ending, try in a minute"
                });
            }

            if (!cls) {
                const roomName = `class-${batchId}-${Date.now()}`;

                await ensureRoom(roomName);

                cls = await LiveClass.create({
                    batchId,
                    teacherId: batch.teacherId,
                    roomName
                });
            }

            res.status(201).json({
                liveClassId: cls._id
            });

        } catch (err) {
            console.error(err);

            res.status(500).json({
                error: "Could not start class"
            });
        }
    }
);

/* ---------- EVERYONE: get batches available to the user ---------- */

liveRouter.get("/my-batches", protect, async (req, res) => {
    try {
        let filter;

        if (req.user.role === "ADMIN") {
            filter = { active: true };
        } else if (req.user.role === "TEACHER") {
            filter = {
                teacherId: req.user._id,
                active: true
            };
        } else if (req.user.role === "STUDENT") {
            filter = {
                studentIds: req.user._id,
                active: true
            };
        } else {
            return res.status(403).json({
                error: "Not authorized"
            });
        }

        let batches = await Batch.find(filter)

            .select("name teacherId schedule courseId")
            .populate("teacherId", "name")
            .populate("courseId", "title");

// Students must have verified course access.
            if (req.user.role === "STUDENT") {
                const purchasedCourses = await Usercourse.find({
                    userId: req.user._id
                }).distinct("courseId");

                const purchasedCourseIds = new Set(
                purchasedCourses.map(id => String(id))
            );

            batches = batches.filter(batch =>
            batch.courseId &&
            purchasedCourseIds.has(String(batch.courseId._id))
        );
        }

        res.json({ batches });
    } catch (err) {
        console.error("Could not load user batches:", err);

        res.status(500).json({
            error: "Could not load batches"
        });
    }
});

/* ---------- HOME SCREEN: get active classes ---------- */

liveRouter.get("/active", protect, async (req, res) => {
    try {
        let batchFilter;

        if (req.user.role === "STUDENT") {

            // Both ONLINE and PHYSICAL students
            // can see classes from their assigned active batches.
            const batches = await Batch.find({
                studentIds: req.user._id,
                active: true
            }).select("_id");

            batchFilter = {
                $in: batches.map((batch) => batch._id)
            };

        } else if (req.user.role === "TEACHER") {

            const batches = await Batch.find({
                teacherId: req.user._id,
                active: true
            }).select("_id");

            batchFilter = {
                $in: batches.map((batch) => batch._id)
            };

        } else if (req.user.role === "ADMIN") {

            batchFilter = { $exists: true };

        } else {

            return res.status(403).json({
                error: "Not authorized"
            });
        }

        const classes = await LiveClass.find({
            batchId: batchFilter,
            status: { $in: ["LIVE", "ENDING"] }
        })
            .populate("batchId", "name")
            .select("batchId status startedAt endsAt");

        // Never expose room names or LiveKit tokens here.
        res.json({ classes });

    } catch (err) {
        console.error(err);

        res.status(500).json({
            error: "Could not load live classes"
        });
    }
});

/* ---------- JOIN: verify access and generate LiveKit token ---------- */

liveRouter.post("/:id/join", protect, async (req, res) => {
    try {
        const cls = await LiveClass.findById(req.params.id);

        if (!cls || cls.status !== "LIVE") {
            return res.status(404).json({
                error: "Class is not live"
            });
        }

        const who = await accessFor(req.user, cls);

        if (!who) {
            return res.status(403).json({
                error: "You are not part of this class"
            });
        }

        const token = await createJoinToken({
            identity: String(req.user._id),
            name: req.user.name,
            room: cls.roomName
        });

        await ClassAttendance.create({
            liveClassId: cls._id,
            userId: req.user._id
        });

        res.json({
            token,
            wsUrl: getWsUrl(),
            role: who
        });

    } catch (err) {
        console.error(err);

        res.status(500).json({
            error: "Could not join class"
        });
    }
});

/* ---------- TEACHER: end class gracefully ---------- */

liveRouter.post(
    "/:id/end",
    protect,
    requireRole("TEACHER", "ADMIN"),
    async (req, res) => {
        try {
            const cls = await LiveClass.findById(req.params.id);

            if (!cls) {
                return res.status(404).json({
                    error: "Class not found"
                });
            }

            if ((await accessFor(req.user, cls)) !== "teacher") {
                return res.status(403).json({
                    error: "Not your class"
                });
            }

            const updated = await finalizeClass(cls._id);

                if (!updated) {
                return res.status(409).json({
                    error: "Class has already ended or is being finalized"
                });
            }

            res.json({
            status: updated.status,
                endedAt: updated.endedAt,
                 notesWindowEndsAt: updated.notesWindowEndsAt
            });

        } catch (err) {
            console.error(err);

            res.status(500).json({
                error: "Could not end class"
            });
        }
    }
);

/* ---------- EVERYONE: check class status ---------- */

liveRouter.get("/:id/status", protect, async (req, res) => {
    try {
        const cls = await LiveClass.findById(req.params.id);

        if (!cls) {
            return res.status(404).json({
                error: "Class not found"
            });
        }

        if (!(await accessFor(req.user, cls))) {
            return res.status(403).json({
                error: "Not allowed"
            });
        }

        res.json({
            status: cls.status,
            endsAt: cls.endsAt,
            endedAt: cls.endedAt,
            notesWindowEndsAt: cls.notesWindowEndsAt,
            endReason: cls.endReason
        });

    } catch (err) {
        console.error(err);

        res.status(500).json({
            error: "Could not load status"
        });
    }
});

export default liveRouter;
