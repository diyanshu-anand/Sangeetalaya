import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/MyNotes.css";

const API_URL = "http://localhost:5000/api/notes";

function MyNotes() {
  const navigate = useNavigate();

  const [notes, setNotes] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Personal note form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [createError, setCreateError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const fetchNotes = useCallback(async () => {
    try {
      setError("");
      const token = localStorage.getItem("token");

      if (!token) {
        navigate("/");
        return;
      }

      const response = await fetch(API_URL, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || data.error || "Unable to fetch notes"
        );
      }

      setNotes(data.notes || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    fetchNotes();
  }, [fetchNotes]);
  const handleCreateNote = async (event) => {
    event.preventDefault();

    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();

    if (!trimmedTitle || !trimmedContent) {
      setCreateError("Please enter both a title and note content.");
      return;
    }

    try {
      setSaving(true);
      setCreateError("");
      setSuccessMessage("");

      const token = localStorage.getItem("token");

      if (!token) {
        navigate("/");
        return;
      }

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: trimmedTitle,
          content: trimmedContent,
          sourceType: "personal",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || data.error || "Unable to create note"
        );
      }

      if (!data.note) {
        throw new Error("The server did not return the saved note.");
      }

      // Add the database-saved note immediately to the UI.
      setNotes((previousNotes) => [data.note, ...previousNotes]);

      setTitle("");
      setContent("");
      setShowCreateForm(false);
      setFilter("personal");
      setSuccessMessage("Your personal note was saved successfully.");
    } catch (err) {
      setCreateError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (noteId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this note?"
    );

    if (!confirmed) return;

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(`${API_URL}/${noteId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || data.error || "Unable to delete note"
        );
      }

      setNotes((previousNotes) =>
        previousNotes.filter((note) => note._id !== noteId)
      );
    } catch (err) {
      alert(err.message);
    }
  };

  const filteredNotes = notes.filter((note) => {
    if (filter === "all") return true;
    return note.sourceType === filter;
  });

  return (
    <div className="my-notes-container">
      <nav className="notes-navbar">
        <h2
          onClick={() => navigate("/dashboard")}
          style={{ cursor: "pointer" }}
        >
          SANGEETALAYA
        </h2>

        <button onClick={() => navigate("/dashboard")}>
          Back to Dashboard
        </button>
      </nav>

      <main className="notes-main">
        <div className="notes-header">
          <div>
            <h1>My Notes</h1>
            <p>All your learning and live class notes in one place.</p>
          </div>

          <button
            className="create-note-btn"
            onClick={() => {
              setShowCreateForm((previous) => !previous);
              setCreateError("");
              setSuccessMessage("");
            }}
          >
            {showCreateForm ? "Close Form" : "+ Create Personal Note"}
          </button>
        </div>

        {showCreateForm && (
          <form className="note-form" onSubmit={handleCreateNote}>
            <h2>Create Personal Note</h2>

            <label htmlFor="personal-note-title">Title</label>
            <input
              id="personal-note-title"
              type="text"
              placeholder="Enter note title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={150}
              required
            />

            <label htmlFor="personal-note-content">Content</label>
            <textarea
              id="personal-note-content"
              placeholder="Write your learning notes here..."
              value={content}
              onChange={(event) => setContent(event.target.value)}
              rows={6}
              required
            />

            {createError && (
              <p className="note-form-error">{createError}</p>
            )}

            <div className="note-form-actions">
              <button
                type="button"
                className="cancel-note-btn"
                onClick={() => {
                  setShowCreateForm(false);
                  setTitle("");
                  setContent("");
                  setCreateError("");
                }}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="save-note-btn"
                disabled={saving}
              >
                {saving ? "Saving..." : "Save Note"}
              </button>
            </div>
          </form>
        )}

        {successMessage && (
          <p className="note-success-message">{successMessage}</p>
        )}

        <div
          style={{
            display: "flex",
            gap: "10px",
            margin: "20px 0",
            flexWrap: "wrap",
          }}
        >
          {["all", "live", "personal", "recorded"].map((type) => (
            <button
              key={type}
              onClick={() => setFilter(type)}
              style={{
                padding: "8px 16px",
                borderRadius: "20px",
                border: "none",
                background: filter === type ? "#4f46e5" : "#374151",
                color: "white",
                cursor: "pointer",
                textTransform: "capitalize",
                fontWeight: filter === type ? "bold" : "normal",
              }}
            >
              {type} Notes (
                {type === "all"
                  ? notes.length
                  : notes.filter((note) => note.sourceType === type).length}
              )
            </button>
          ))}
        </div>

        {loading ? (
          <p className="notes-message">Loading your notes...</p>
        ) : error ? (
          <p className="notes-error">{error}</p>
        ) : filteredNotes.length === 0 ? (
          <div className="empty-notes">
            <h3>No {filter !== "all" ? filter : ""} notes found</h3>
            <p>
              Notes you take during live classes or personal study will
              appear here.
            </p>
          </div>
        ) : (
          <div className="notes-grid">
            {filteredNotes.map((note) => (
              <div className="note-card" key={note._id}>
                <div className="note-card-header">
                  <h3>{note.title}</h3>

                  {note.isPinned && (
                    <span className="pinned-label">Pinned</span>
                  )}
                </div>

                <p className="note-content">
                  {note.content || "No content"}
                </p>

                <div className="note-card-footer">
                  <span
                    className="note-source"
                    style={{
                      background:
                        note.sourceType === "live"
                          ? "#065f46"
                          : note.sourceType === "recorded"
                          ? "#1e40af"
                          : "#374151",
                      padding: "2px 8px",
                      borderRadius: "4px",
                      fontSize: "12px",
                      textTransform: "uppercase",
                    }}
                  >
                    {note.sourceType}
                  </span>

                  <button
                    className="delete-note-btn"
                    onClick={() => handleDelete(note._id)}
                  >
                    Delete
                  </button>
                </div>

                <small>
                  Updated: {new Date(note.updatedAt).toLocaleString()}
                </small>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default MyNotes;
