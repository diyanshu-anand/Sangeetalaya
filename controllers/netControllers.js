
import mongoose from "mongoose";
import Note from "../models/Note.js";

const validId = (id) => mongoose.isValidObjectId(id);

// GET all notes belonging to logged-in user
export const getNotes = async (req, res) => {
  try {
    const filter = { user: req.user.id };

    if (req.query.sourceType) {
      if (!["live", "recorded", "personal"].includes(req.query.sourceType)) {
        return res.status(400).json({ error: "Invalid source type" });
      }

      filter.sourceType = req.query.sourceType;
    }

    if (req.query.courseId) {
      if (!validId(req.query.courseId)) {
        return res.status(400).json({ error: "Invalid course ID" });
      }

      filter.course = req.query.courseId;
    }

    const notes = await Note.find(filter)
      .sort({ isPinned: -1, updatedAt: -1 })
      .lean();

    return res.status(200).json(notes);
  } catch (error) {
    console.error("Get notes error:", error);
    return res.status(500).json({ error: "Failed to fetch notes" });
  }
};

// GET one note
export const getNoteById = async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ error: "Invalid note ID" });
    }

    const note = await Note.findOne({
      _id: req.params.id,
      user: req.user.id,
    });

    if (!note) {
      return res.status(404).json({ error: "Note not found" });
    }

    return res.status(200).json(note);
  } catch (error) {
    console.error("Get note error:", error);
    return res.status(500).json({ error: "Failed to fetch note" });
  }
};

// CREATE note
export const createNote = async (req, res) => {
  try {
    const {
      title,
      content,
      sourceType,
      course,
      liveClass,
      lessonIndex,
      videoTimestamp,
    } = req.body;

    const type = sourceType || "personal";

    if (!["live", "recorded", "personal"].includes(type)) {
      return res.status(400).json({ error: "Invalid source type" });
    }

    if (course && !validId(course)) {
      return res.status(400).json({ error: "Invalid course ID" });
    }

    if (liveClass && !validId(liveClass)) {
      return res.status(400).json({ error: "Invalid live class ID" });
    }

    if (
      lessonIndex != null &&
      (!Number.isInteger(Number(lessonIndex)) || Number(lessonIndex) < 0)
    ) {
      return res.status(400).json({ error: "Invalid lesson index" });
    }

    if (
      videoTimestamp != null &&
      (!Number.isFinite(Number(videoTimestamp)) || Number(videoTimestamp) < 0)
    ) {
      return res.status(400).json({ error: "Invalid video timestamp" });
    }

    const note = await Note.create({
      user: req.user.id,
      title: title || "Untitled Note",
      content: content || "",
      sourceType: type,
      course: course || null,
      liveClass: liveClass || null,
      lessonIndex: lessonIndex ?? null,
      videoTimestamp: videoTimestamp ?? null,
    });

    return res.status(201).json({
      message: "Note created successfully",
      note,
    });
  } catch (error) {
    console.error("Create note error:", error);
    return res.status(500).json({ error: "Failed to create note" });
  }
};

// UPDATE note (also used for autosave)
export const updateNote = async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ error: "Invalid note ID" });
    }

    const allowedFields = [
      "title",
      "content",
      "isPinned",
      "videoTimestamp",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No valid fields provided" });
    }

    if (updates.title !== undefined && typeof updates.title !== "string") {
      return res.status(400).json({ error: "Title must be a string" });
    }

    if (updates.content !== undefined && typeof updates.content !== "string") {
      return res.status(400).json({ error: "Content must be a string" });
    }

    if (
      updates.isPinned !== undefined &&
      typeof updates.isPinned !== "boolean"
    ) {
      return res.status(400).json({ error: "isPinned must be boolean" });
    }

    if (updates.videoTimestamp !== undefined) {
      const timestamp = Number(updates.videoTimestamp);

      if (!Number.isFinite(timestamp) || timestamp < 0) {
        return res.status(400).json({ error: "Invalid video timestamp" });
      }

      updates.videoTimestamp = timestamp;
    }

    const note = await Note.findOneAndUpdate(
      {
        _id: req.params.id,
        user: req.user.id,
      },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!note) {
      return res.status(404).json({ error: "Note not found" });
    }

    return res.status(200).json({
      message: "Note updated successfully",
      note,
    });
  } catch (error) {
    console.error("Update note error:", error);
    return res.status(500).json({ error: "Failed to update note" });
  }
};

// DELETE note
export const deleteNote = async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ error: "Invalid note ID" });
    }

    const note = await Note.findOneAndDelete({
      _id: req.params.id,
      user: req.user.id,
    });

    if (!note) {
      return res.status(404).json({ error: "Note not found" });
    }

    return res.status(200).json({
      message: "Note deleted successfully",
    });
  } catch (error) {
    console.error("Delete note error:", error);
    return res.status(500).json({ error: "Failed to delete note" });
  }
};
