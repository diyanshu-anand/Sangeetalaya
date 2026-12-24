
// ------------------------------
// Generate unique local IDs
// ------------------------------
export function generateLocalId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `note-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

// ------------------------------
// Get logged-in user ID
// ------------------------------
export function getCurrentUserId() {
  try {
    const storedUser = localStorage.getItem("user");

    if (!storedUser) return null;

    const user = JSON.parse(storedUser);

    return user?.id || user?._id || null;
  } catch (error) {
    console.error("Unable to read logged-in user:", error);
    return null;
  }
}

// ------------------------------
// Generate ISO timestamps
// ------------------------------
export function getCurrentTimestamp() {
  return new Date().toISOString();
}

// ------------------------------
// Validate note content
// ------------------------------
export function validateNote(note) {
  const errors = [];

  if (!note || typeof note !== "object") {
    return ["Invalid note data."];
  }

  if (!note.title || typeof note.title !== "string") {
    errors.push("Note title is required.");
  } else if (note.title.trim().length > 150) {
    errors.push("Note title cannot exceed 150 characters.");
  }

  if (typeof note.content !== "string") {
    errors.push("Note content must be text.");
  } else if (note.content.length > 100000) {
    errors.push("Note content cannot exceed 100,000 characters.");
  }

  const allowedSourceTypes = ["live", "recorded", "personal"];

  if (
    note.sourceType &&
    !allowedSourceTypes.includes(note.sourceType)
  ) {
    errors.push("Invalid note source type.");
  }

  return errors;
}

// ------------------------------
// Normalize note data
// ------------------------------
export function normalizeNote(note) {
  const now = getCurrentTimestamp();

  return {
    title: note.title?.trim() || "Untitled Note",
    content: note.content || "",
    sourceType: note.sourceType || "personal",
    course: note.course || null,
    liveClass: note.liveClass || null,
    lessonIndex: note.lessonIndex ?? null,
    videoTimestamp: note.videoTimestamp ?? null,
    isPinned: Boolean(note.isPinned),
    localUpdatedAt: now,
  };
}

// ------------------------------
// Check browser connectivity
// ------------------------------
export function isBrowserOnline() {
  return typeof navigator !== "undefined" && navigator.onLine;
}
