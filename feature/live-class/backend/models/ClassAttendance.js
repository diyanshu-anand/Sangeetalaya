import mongoose from "mongoose";

const attendanceSchema = new mongoose.Schema({
    liveClassId: { type: mongoose.Schema.Types.ObjectId, ref: "LiveClass", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    joinedAt: { type: Date, default: Date.now },
    leftAt: { type: Date, default: null },
});

attendanceSchema.index({ liveClassId: 1, userId: 1 });

export default mongoose.model("ClassAttendance", attendanceSchema);
