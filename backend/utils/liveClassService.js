import LiveClass from "../models/LiveClass.js";
import ClassAttendance from "../models/ClassAttendance.js";
import { closeRoom } from "../utils/livekit.js";

const NOTES_WINDOW_MS = 10 * 60 * 1000; // students can submit notes for 10 min after class

// LIVE -> ENDING. Atomic: only one caller wins, so double-clicks are harmless.
export function beginGracefulEnd(liveClassId, reason, graceSeconds = 60) {
    return LiveClass.findOneAndUpdate(
        { _id: liveClassId, status: "LIVE" },
        { status: "ENDING", endReason: reason, endsAt: new Date(Date.now() + graceSeconds * 1000) },
        { new: true }
    );
}

// ENDING -> ENDED, close the room, close attendance rows
// LIVE or ENDING -> ENDED, close the room and attendance rows.
export async function finalizeClass(liveClassId) {
    const now = new Date();

    const cls = await LiveClass.findOneAndUpdate(
        {
            _id: liveClassId,
            status: { $in: ["LIVE", "ENDING"] }
        },
        {
            status: "ENDED",
            endedAt: now,
            endsAt: now,
            notesWindowEndsAt: new Date(now.getTime() + NOTES_WINDOW_MS)
        },
        { new: true }
    );

    if (!cls) return null;

    await closeRoom(cls.roomName);

    await ClassAttendance.updateMany(
        { liveClassId: cls._id, leftAt: null },
        { leftAt: now }
    );

    return cls;
}
// Automatically finalize classes after their graceful-ending period.
export async function finalizeExpiredClasses() {
    const now = new Date();

    const expiredClasses = await LiveClass.find({
        status: "ENDING",
        endsAt: { $lte: now }
    }).select("_id");

    for (const cls of expiredClasses) {
        try {
             await finalizeClass(cls._id);
            console.log(`Live class finalized: ${cls._id}`);
            } catch (error) {
            console.error(`Failed to finalize live class ${cls._id}:`, error);
    }
}
}

// Run the checker every 5 seconds.
export function startLiveClassFinalizer() {
    setInterval(async () => {
        try {
            await finalizeExpiredClasses();
        } catch (error) {
            console.error("Live class finalizer error:", error);
        }
    }, 5000);
}
