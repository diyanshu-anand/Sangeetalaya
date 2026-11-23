import express from "express";
import LiveClass from "../models/LiveClass.js";
import Batch from "../models/Batch.js";
import ClassAttendance from "../models/ClassAttendance.js";
import { protect } from "../middleware/auth.js";
import { requireRole } from "../middleware/roles.js";
import { ensureRoom, createJoinToken, getWsUrl } from "../utils/livekit.js";
import { beginGracefulEnd } from "../utils/liveClassService.js";

const liveRouter = express.Router();

// Is this user allowed in this class? Returns "teacher" | "student" | null
async function accessFor(user, cls) {
    if (user.role === "ADMIN") return "teacher";
    if (user.role === "TEACHER" && String(cls.teacherId) === String(user._id)) return "teacher";
    if (user.role === "STUDENT" && user.studentType === "PHYSICAL") {
        const inBatch = await Batch.exists({ _id: cls.batchId, studentIds: user._id, active: true });
        if (inBatch) return "student";
    }
    return null;
}

/* ---------- TEACHER: start (or resume) a class ---------- */
liveRouter.post("/start", protect, requireRole("TEACHER", "ADMIN"), async (req, res) => {
    try {
        const { batchId } = req.body;
        const batch = await Batch.findById(batchId);
        if (!batch || !batch.active) return res.status(404).json({ error: "Batch not found" });

        if (req.user.role === "TEACHER" && String(batch.teacherId) !== String(req.user._id)) {
            return res.status(403).json({ error: "Not your batch" });
        }

        // Already running? Resume it (teacher closed the tab and came back)
        let cls = await LiveClass.findOne({ batchId, status: { $in: ["LIVE", "ENDING"] } });
        if (cls && cls.status === "ENDING") {
            return res.status(409).json({ error: "Previous class is still ending, try in a minute" });
        }

        if (!cls) {
            const roomName = `class-${batchId}-${Date.now()}`;
            await ensureRoom(roomName);
            cls = await LiveClass.create({ batchId, teacherId: batch.teacherId, roomName });
        }

        res.status(201).json({ liveClassId: cls._id }); // LiveRoom then calls /join for the token
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Could not start class" });
    }
});

/* ---------- TEACHER: which batches can I start a class for? ---------- */
liveRouter.get("/my-batches", protect, requireRole("TEACHER", "ADMIN"), async (req, res) => {
    try {
        const filter = req.user.role === "ADMIN" ? { active: true } : { teacherId: req.user._id, active: true };
        const batches = await Batch.find(filter).select("name");
        res.json({ batches });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Could not load batches" });
    }
});

/* ---------- Home screen: is there a class I can join? ---------- */
liveRouter.get("/active", protect, async (req, res) => {
    try {
        let batchFilter;
        if (req.user.role === "STUDENT") {
            if (req.user.studentType !== "PHYSICAL") return res.json({ classes: [] });
            const batches = await Batch.find({ studentIds: req.user._id, active: true }).select("_id");
            batchFilter = { $in: batches.map((b) => b._id) };
        } else if (req.user.role === "TEACHER") {
            const batches = await Batch.find({ teacherId: req.user._id, active: true }).select("_id");
            batchFilter = { $in: batches.map((b) => b._id) };
        } else {
            batchFilter = { $exists: true };
        }

        const classes = await LiveClass.find({ batchId: batchFilter, status: { $in: ["LIVE", "ENDING"] } })
            .populate("batchId", "name")
            .select("batchId status startedAt endsAt");

        // roomName / tokens are never sent here
        res.json({ classes });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Could not load live classes" });
    }
});

/* ---------- Join: backend checks, then hands out the token ---------- */
liveRouter.post("/:id/join", protect, async (req, res) => {
    try {
        const cls = await LiveClass.findById(req.params.id);
        if (!cls || cls.status !== "LIVE") return res.status(404).json({ error: "Class is not live" });

        const who = await accessFor(req.user, cls);
        if (!who) return res.status(403).json({ error: "You are not part of this class" });

        const token = await createJoinToken({
            identity: String(req.user._id),
            name: req.user.name,
            room: cls.roomName,
        });
        await ClassAttendance.create({ liveClassId: cls._id, userId: req.user._id });

        res.json({ token, wsUrl: getWsUrl(), role: who });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Could not join class" });
    }
});

/* ---------- Teacher: end smoothly (60s countdown) ---------- */
liveRouter.post("/:id/end", protect, requireRole("TEACHER", "ADMIN"), async (req, res) => {
    try {
        const cls = await LiveClass.findById(req.params.id);
        if (!cls) return res.status(404).json({ error: "Class not found" });
        if ((await accessFor(req.user, cls)) !== "teacher") return res.status(403).json({ error: "Not your class" });

        const updated = await beginGracefulEnd(cls._id, "TEACHER_ENDED", 60);
        res.json({ status: (updated || cls).status, endsAt: (updated || cls).endsAt });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Could not end class" });
    }
});

/* ---------- Everyone in the room polls this every ~10s ---------- */
liveRouter.get("/:id/status", protect, async (req, res) => {
    try {
        const cls = await LiveClass.findById(req.params.id);
        if (!cls) return res.status(404).json({ error: "Class not found" });
        if (!(await accessFor(req.user, cls))) return res.status(403).json({ error: "Not allowed" });

        // notesWindowEndsAt + status are the contract with the notes feature
        res.json({
            status: cls.status,
            endsAt: cls.endsAt,
            endedAt: cls.endedAt,
            notesWindowEndsAt: cls.notesWindowEndsAt,
            endReason: cls.endReason,
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Could not load status" });
    }
});

export default liveRouter;
