import React, { useEffect, useState } from "react";
  import { useParams, useNavigate } from "react-router-dom";
  import axios from "axios";

  import {
    LiveKitRoom,
    VideoConference,
    RoomAudioRenderer,
  } from "@livekit/components-react";

  import "@livekit/components-styles";
  import "../styles/LiveRoom.css";

  const API = "http://localhost:5000";

  export default function LiveRoom() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [token, setToken] = useState("");
    const [wsUrl, setWsUrl] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    // Status tracking states
    const [classStatus, setClassStatus] = useState("LIVE");
    const [statusMessage, setStatusMessage] = useState("");

    // Note-taking states
    const [noteContent, setNoteContent] = useState("");
    const [saving, setSaving] = useState(false);

    // Handle saving private note
    const handleSaveNote = async () => {
      if (!noteContent.trim()) return;
      setSaving(true);
      try {
        const jwt = localStorage.getItem("token");
        await axios.post(
          `${API}/api/notes`,
          {
            title: `Live Note - ${new Date().toLocaleTimeString()}`,
            content: noteContent,
            sourceType: "live",
            liveClass: id,
          },
          {
            headers: {
              Authorization: `Bearer ${jwt}`,
            },
          }
        );
        setNoteContent("");
        alert("Note saved successfully!");
      } catch (err) {
        console.error("Save note error:", err.response?.data || err);
        alert(err.response?.data?.message || "Failed to save note");
      } finally {
        setSaving(false);
      }
    };

    // 1. Join class and obtain LiveKit token
    useEffect(() => {
      const joinClass = async () => {
        try {
          const jwt = localStorage.getItem("token");

          if (!jwt) {
            setError("Please login first.");
            setLoading(false);
            return;
          }

          const response = await axios.post(
            `${API}/api/live/${id}/join`,
            {},
            {
              headers: {
                Authorization: `Bearer ${jwt}`,
              },
            }
          );

          setToken(response.data.token);
          setWsUrl(response.data.wsUrl);

        } catch (err) {
          console.error("Live room error:", err.response?.data || err);

          setError(
            err.response?.data?.error ||
            "Unable to join the live classroom."
          );
        } finally {
          setLoading(false);
        }
      };

      joinClass();
    }, [id]);

    // 2. Poll class status every 5 seconds with lifecycle control
    useEffect(() => {
      const jwt = localStorage.getItem("token");
      if (!jwt || !id) return;

      let isMounted = true;
      let isFetching = false;
      let intervalId = null;

      const stopPolling = () => {
        if (intervalId) {
          clearInterval(intervalId);
          intervalId = null;
        }
      };

      const checkStatus = async () => {
        if (isFetching) return true;
        isFetching = true;

        try {
          const res = await axios.get(`${API}/api/live/${id}/status`, {
            headers: { Authorization: `Bearer ${jwt}` },
          });

          if (!isMounted) return false;

          const data = res.data;
          if (!data || !data.status) return true;

          setClassStatus(data.status);

          if (data.status === "ENDING") {
            const remainingSec = data.endsAt
              ? Math.max(0, Math.round((new Date(data.endsAt).getTime() -
  Date.now()) / 1000))
              : 60;
            setStatusMessage(`Class ending in ~${remainingSec}s. LiveKit
  connection remains active.`);
          } else if (data.status === "ENDED") {
            const windowEndTime = data.notesWindowEndsAt
              ? new Date(data.notesWindowEndsAt).getTime()
              : NaN;

            if (isNaN(windowEndTime) || windowEndTime <= Date.now()) {
              setStatusMessage("Class has ended. Notes window has expired.");
              stopPolling();
              return false;
            } else {
              const notesRemainingSec = Math.round((windowEndTime -
  Date.now()) / 1000);
              const minutes = Math.floor(notesRemainingSec / 60);
              const seconds = notesRemainingSec % 60;
              const formattedSec = seconds < 10 ? `0${seconds}` : seconds;

              setStatusMessage(`Class has ended. Notes window closes in
  ${minutes}m ${formattedSec}s.`);
            }
          } else {
            setStatusMessage("");
          }

          return true;
        } catch (err) {
          console.warn("Status poll error:", err.response?.data?.error ||
  err.message);
          return true;
        } finally {
          isFetching = false;
        }
      };

      const startPolling = async () => {
        const shouldContinue = await checkStatus();
        if (shouldContinue && isMounted && !intervalId) {
          intervalId = setInterval(checkStatus, 5000);
        }
      };

      startPolling();

      return () => {
        isMounted = false;
        stopPolling();
      };
    }, [id]);

    if (loading) {
      return (
        <div className="live-room-message">
          <h2>Connecting to Live Classroom...</h2>
          <p>Please wait while we prepare your classroom.</p>
        </div>
      );
    }

    if (error) {
      return (
        <div className="live-room-message">
          <h2>Unable to Join Class</h2>
          <p>{error}</p>

          <button onClick={() => navigate("/dashboard")}>
            Back to Dashboard
          </button>
        </div>
      );
    }

    if (!token || !wsUrl) {
      return (
        <div className="live-room-message">
          <h2>Classroom connection details are missing.</h2>
          <button onClick={() => navigate("/dashboard")}>
            Back to Dashboard
          </button>
        </div>
      );
    }

    return (
      <div className="live-room-container">
        <div className="live-room-header">
          <div>
            <h2>Sangeetalaya Live Classroom</h2>
            {statusMessage && (
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: classStatus === "ENDING" ? "#f59e0b" : "#ef4444",
                  marginLeft: "8px",
                }}
              >
                ⚠ {statusMessage}
              </span>
            )}
          </div>

          <button onClick={() => navigate("/dashboard")}>
            Leave Classroom
          </button>
        </div>

        {/* Student Notepad Input Bar */}
        <div style={{ padding: "10px 24px", background: "#1f2937",
  borderTop: "1px solid #374151" }}>
          <div style={{ display: "flex", gap: "10px", alignItems: "center"
  }}>
            <textarea
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Type your private note here during class..."
              style={{
                flex: 1,
                height: "40px",
                background: "#374151",
                color: "white",
                padding: "8px",
                borderRadius: "4px",
                border: "1px solid #4b5563",
                resize: "none",
              }}
            />
            <button
              onClick={handleSaveNote}
              disabled={saving}
              style={{
                padding: "8px 16px",
                background: saving ? "#6b7280" : "#10b981",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: saving ? "not-allowed" : "pointer",
                fontWeight: 600,
                height: "40px",
              }}
            >
              {saving ? "Saving..." : "Save Note"}
            </button>
          </div>
        </div>

        <LiveKitRoom
          serverUrl={wsUrl}
          token={token}
          connect={true}
          audio={true}
          video={true}
          onDisconnected={() => {
            console.log("Disconnected from LiveKit room");
          }}
          data-lk-theme="default"
          style={{ height: "calc(100vh - 125px)" }}
        >
          <VideoConference />
          <RoomAudioRenderer />
        </LiveKitRoom>
      </div>
    );
  }