
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/MyNotes.css";

// const API_URL = "https://sangeetalaya.onrender.com/api/notes";
const API_URL = "http://localhost:5000/api/notes"; //Development URL (Divyanshu Anand 11/12/2026)

function MyNotes() {
  const navigate = useNavigate();

  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchNotes = async () => {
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
        throw new Error(data.error || "Unable to fetch notes");
      }

      setNotes(data.notes || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotes();
  }, []);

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
        throw new Error(data.error || "Unable to delete note");
      }

      setNotes((previousNotes) =>
        previousNotes.filter((note) => note._id !== noteId)
      );
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="my-notes-container">
      <nav className="notes-navbar">
        <h2 onClick={() => navigate("/dashboard")}>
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
            <p>All your learning notes in one place.</p>
          </div>

          <button className="create-note-btn">
            + Create Note
          </button>
        </div>

        {loading ? (
          <p className="notes-message">Loading your notes...</p>
        ) : error ? (
          <p className="notes-error">{error}</p>
        ) : notes.length === 0 ? (
          <div className="empty-notes">
            <h3>No notes yet</h3>
            <p>Your saved notes will appear here.</p>
          </div>
        ) : (
          <div className="notes-grid">
            {notes.map((note) => (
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
                  <span className="note-source">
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
                  Updated:{" "}
                  {new Date(note.updatedAt).toLocaleDateString()}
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
