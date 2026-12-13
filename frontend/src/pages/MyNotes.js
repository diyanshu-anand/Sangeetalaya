 import React, { useEffect, useState } from "react";
  import { useNavigate } from "react-router-dom";
  import "../styles/MyNotes.css";

  const API_URL = "http://localhost:5000/api/notes";

  function MyNotes() {
    const navigate = useNavigate();

    const [notes, setNotes] = useState([]);
    const [filter, setFilter] = useState("all"); // 'all' | 'live' |
  'personal' | 'recorded'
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

    // Filtered notes based on sourceType
    const filteredNotes = notes.filter((note) => {
      if (filter === "all") return true;
      return note.sourceType === filter;
    });

    return (
      <div className="my-notes-container">
        <nav className="notes-navbar">
          <h2 onClick={() => navigate("/dashboard")} style={{ cursor:
  "pointer" }}>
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
          </div>

          {/* Source Type Filter Tabs */}
          <div style={{ display: "flex", gap: "10px", margin: "20px 0",
  flexWrap: "wrap" }}>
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
                {type} Notes ({type === "all" ? notes.length :
  notes.filter(n => n.sourceType === type).length})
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
              <p>Notes you take during live classes or personal study will
  appear here.</p>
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
                    Updated:{" "}
                    {new Date(note.updatedAt).toLocaleString()}
                  </small>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    );
  }