import mongoose from "mongoose";

const liveClassSchema = new mongoose.Schema({
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: "Batch", required: true, index: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    roomName: { type: String, required: true, unique: true },

    // LIVE -> ENDING (grace countdown) -> ENDED
    status: { type: String, enum: ["LIVE", "ENDING", "ENDED"], default: "LIVE", index: true },
    endReason: { type: String, enum: ["TEACHER_ENDED", "IDLE_TIMEOUT", "MAX_DURATION", null], default: null },

    startedAt: { type: Date, default: Date.now },
    endsAt: { type: Date, default: null },          // when the ENDING countdown finishes
    endedAt: { type: Date, default: null },
    notesWindowEndsAt: { type: Date, default: null }, // friend's notes feature uses this

    lastTeacherSeenAt: { type: Date, default: Date.now },
    lastActivityAt: { type: Date, default: Date.now },
});

export default mongoose.model("LiveClass", liveClassSchema);