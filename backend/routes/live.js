
import express from "express";
import LiveClass from "../models/LiveClass.js";
import Batch from "../models/batch.js";
import ClassAttendance from "../models/ClassAttendance.js";

import { protect } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";

import {
    ensureRoom,
    createJoinToken,
    getWsUrl
} from "../utils/livekit.js";

import { finalizeClass } from "../utils/liveClassService.js";

const liveRouter = express.Router();

// --------------------------------------------------
// CHECK CLASS ACCESS
//
// ADMIN: all classes
// TEACHER: own classes
// STUDENT: active assigned batch membership
//
// Batch membership alone grants student live access.
// No separate course purchase check.
// --------------------------------------------------

async function accessFor(user, cls) {
    if (user.role === "ADMIN") {
        return "teacher";
    }

    if (
        user.role === "TEACHER" &&
        String(cls.teacherId) === String(user._id)
    ) {
        return "teacher";
    }

    if (user.role === "STUDENT") {
        const assignedBatch = await Batch.exists({
            _id: cls.batchId,
            studentIds: user._id,
            active: true
        });

        if (assignedBatch) {
            return "student";
        }
    }

    return null;
}

// --------------------------------------------------
// TEACHER / ADMIN: START OR RESUME A CLASS
// POST /api/live/start
//
// Every batch gets its own independent LiveKit room.
// --------------------------------------------------

liveRouter.post(
    "/start",
    protect,
    requireRole("TEACHER", "ADMIN"),
    async (req, res) => {
        try {
            const { batchId } = req.body;

            if (!batchId) {
                return res.status(400).json({
                    error: "Batch ID is required"
                });
            }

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

            return res.status(201).json({
                liveClassId: cls._id
            });

        } catch (err) {
            console.error("Start live class error:", err);

            return res.status(500).json({
                error: "Could not start class"
            });
        }
    }
);

// --------------------------------------------------
// ALL AUTHORIZED USERS: GET AVAILABLE BATCHES
// GET /api/live/my-batches
//
// STUDENT: assigned active batches only.
// TEACHER: own active batches only.
// ADMIN: all active batches.
// --------------------------------------------------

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

        const batches = await Batch.find(filter)
            .select("name teacherId schedule courseId")
            .populate("teacherId", "name")
            .populate("courseId", "title")
            .sort({ createdAt: -1 });

        return res.json({ batches });

    } catch (err) {
        console.error("Could not load user batches:", err);

        return res.status(500).json({
            error: "Could not load batches"
        });
    }
});

// --------------------------------------------------
// GET ACTIVE CLASSES
// GET /api/live/active
//
// Only classes from batches the user can access.
// --------------------------------------------------

liveRouter.get("/active", protect, async (req, res) => {
    try {
        let batchFilter;

        if (req.user.role === "STUDENT") {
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
        return res.json({ classes });

    } catch (err) {
        console.error("Fetch active classes error:", err);

        return res.status(500).json({
            error: "Could not load live classes"
        });
    }
});

// --------------------------------------------------
// JOIN LIVE CLASS
// POST /api/live/:id/join
//
// Access is checked every time a user joins.
// Removing batch membership revokes future joins.
// --------------------------------------------------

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

        return res.json({
            token,
            wsUrl: getWsUrl(),
            role: who
        });

    } catch (err) {
        console.error("Join live class error:", err);

        return res.status(500).json({
            error: "Could not join class"
        });
    }
});

// --------------------------------------------------
// TEACHER / ADMIN: END CLASS
// POST /api/live/:id/end
// --------------------------------------------------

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

            return res.json({
                status: updated.status,
                endedAt: updated.endedAt,
                notesWindowEndsAt: updated.notesWindowEndsAt
            });

        } catch (err) {
            console.error("End live class error:", err);

            return res.status(500).json({
                error: "Could not end class"
            });
        }
    }
);

// --------------------------------------------------
// CHECK CLASS STATUS
// GET /api/live/:id/status
// --------------------------------------------------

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

        return res.json({
            status: cls.status,
            endsAt: cls.endsAt,
            endedAt: cls.endedAt,
            notesWindowEndsAt: cls.notesWindowEndsAt,
            endReason: cls.endReason
        });

    } catch (err) {
        console.error("Check live class status error:", err);

        return res.status(500).json({
            error: "Could not load status"
        });
    }
});

export default liveRouter;
