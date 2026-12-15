import Note from "../models/Note.js";

const validSourceTypes = ["live", "recorded", "personal"];

// GET /api/notes
export const getNotes = async (req, res) => {
  try {
    const notes = await Note.find({ user: req.user.id })
      .sort({ updatedAt: -1 });

    res.status(200).json({ success: true, notes });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch notes",
      error: error.message,
    });
  }
};

// GET /api/notes/:id
export const getNoteById = async (req, res) => {
  try {
    const note = await Note.findOne({
      _id: req.params.id,
      user: req.user.id,
    });

    if (!note) {
      return res.status(404).json({
        success: false,
        message: "Note not found",
      });
    }

    res.status(200).json({ success: true, note });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch note",
      error: error.message,
    });
  }
};

// POST /api/notes
export const createNote = async (req, res) => {
    try {
      const {
        title,
        content,
        sourceType = "personal",
        course,
        liveClass,
        lessonIndex,
        videoTimestamp,
      } = req.body;

    if (!validSourceTypes.includes(sourceType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid note source type",
      });
    }

    const note = await Note.create({
      user: req.user.id,
      title: title || "Untitled Note",
      content: content || "",
      sourceType,
      course: course || null,
      liveClass: liveClass || null,
      lessonIndex: lessonIndex ?? null,
      videoTimestamp: videoTimestamp ?? null,
    });

    res.status(201).json({ success: true, note });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to create note",
      error: error.message,
    });
  }
};

// PATCH /api/notes/:id
export const updateNote = async (req, res) => {
  try {
    const allowedFields = [
      "title",
      "content",
      "isPinned",
      "videoTimestamp",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided",
      });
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
      return res.status(404).json({
        success: false,
        message: "Note not found",
      });
    }

    res.status(200).json({ success: true, note });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to update note",
      error: error.message,
    });
  }
};

// DELETE /api/notes/:id
export const deleteNote = async (req, res) => {
  try {
    const note = await Note.findOneAndDelete({
      _id: req.params.id,
      user: req.user.id,
    });

    if (!note) {
      return res.status(404).json({
        success: false,
        message: "Note not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Note deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to delete note",
      error: error.message,
    });
  }
};
