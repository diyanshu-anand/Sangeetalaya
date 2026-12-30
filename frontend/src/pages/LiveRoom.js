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

  const [userRole, setUserRole] = useState("");

  const [classStatus, setClassStatus] = useState("LIVE");
  const [statusMessage, setStatusMessage] = useState("");

  const [noteContent, setNoteContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [endingClass, setEndingClass] = useState(false);

  const isTeacherOrAdmin =
    userRole === "TEACHER" || userRole === "ADMIN";

  // Save a private note for the currently logged-in user.
  const handleSaveNote = async () => {
    if (!noteContent.trim() || saving) return;

    if (classStatus !== "LIVE" && classStatus !== "ENDING") {
      alert(
        "This class has ended. You can access your previously saved notes in My Notes."
      );
      return;
    }

    const jwt = localStorage.getItem("token");

    if (!jwt) {
      alert("Please login again to save your note.");
      return;
    }

    setSaving(true);

    try {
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

      alert(
        err.response?.data?.message ||
          err.response?.data?.error ||
          "Failed to save note."
      );
    } finally {
      setSaving(false);
    }
  };

  // Teacher/Admin manually ends the current batch's live class.
  const handleEndClass = async () => {
    if (!isTeacherOrAdmin || endingClass) return;

    const confirmed = window.confirm(
      "Are you sure you want to end this live class? Students will be disconnected."
    );

    if (!confirmed) return;

    const jwt = localStorage.getItem("token");

    if (!jwt) {
      setError("Your session has expired. Please login again.");
      return;
    }

    setEndingClass(true);
    setStatusMessage("Ending classroom...");

    try {
      await axios.post(
        `${API}/api/live/${id}/end`,
        {},
        {
          headers: {
            Authorization: `Bearer ${jwt}`,
          },
        }
      );

      setClassStatus("ENDED");
      setStatusMessage("Class has ended successfully.");
    } catch (err) {
      console.error("End class error:", err.response?.data || err);

      setStatusMessage(
        err.response?.data?.error || "Unable to end the class."
      );

      alert(
        err.response?.data?.error ||
          "Unable to end the class. Please try again."
      );
    } finally {
      setEndingClass(false);
    }
  };

  // 1. Join the existing LiveKit classroom.
  useEffect(() => {
    let isMounted = true;

    const joinClass = async () => {
      try {
        const jwt = localStorage.getItem("token");

        if (!jwt) {
          if (isMounted) {
            setError("Please login first.");
            setLoading(false);
          }
          return;
        }

        let storedUser = {};

        try {
          storedUser = JSON.parse(
            localStorage.getItem("user") || "{}"
          );
        } catch {
          storedUser = {};
        }

        if (isMounted) {
          setUserRole(storedUser.role || "");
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

        if (!isMounted) return;

        setToken(response.data.token);
        setWsUrl(response.data.wsUrl);
      } catch (err) {
        console.error("Live room error:", err.response?.data || err);

        if (isMounted) {
          setError(
            err.response?.data?.error ||
              "Unable to join the live classroom."
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    joinClass();

    return () => {
      isMounted = false;
    };
  }, [id]);

  // 2. Check class status every 5 seconds.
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
      if (isFetching) return false;

      isFetching = true;

      try {
        const response = await axios.get(
          `${API}/api/live/${id}/status`,
          {
            headers: {
              Authorization: `Bearer ${jwt}`,
            },
          }
        );

        if (!isMounted) return false;

        const data = response.data;

        if (!data || !data.status) return true;

        setClassStatus(data.status);

        if (data.status === "ENDING") {
          const remainingSec = data.endsAt
            ? Math.max(
                0,
                Math.round(
                  (new Date(data.endsAt).getTime() - Date.now()) /
                    1000
                )
              )
            : 60;

          setStatusMessage(
            `Class ending in approximately ${remainingSec} seconds.`
          );

        } else if (data.status === "ENDED") {
          setStatusMessage("Class has ended.");

          stopPolling();

          if (userRole === "STUDENT") {
            navigate("/dashboard", { replace: true });
            return false;
          }

          return false;
        } else {
          setStatusMessage("");
        }

        return true;
      } catch (err) {
        console.warn(
          "Status poll error:",
          err.response?.data?.error || err.message
        );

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
  }, [id, userRole, navigate]);

  // Loading screen.
  if (loading) {
    return (
      <div className="live-room-message">
        <h2>Connecting to Live Classroom...</h2>
        <p>Please wait while we prepare your classroom.</p>
      </div>
    );
  }

  // Error screen.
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

  // Missing LiveKit connection details.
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

  // Ended classroom screen for Teacher/Admin.
  if (classStatus === "ENDED" && userRole !== "STUDENT") {
    return (
      <div className="live-room-message">
        <h2>Class Has Ended</h2>
        <p>The live classroom has been closed successfully.</p>

        <button onClick={() => navigate("/dashboard")}>
          Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="live-room-container">
      {/* Classroom Header */}
      <div className="live-room-header">
        <div>
          <h2>Sangeetalaya Live Classroom</h2>

          {statusMessage && (
            <span
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "#f59e0b",
                marginLeft: "8px",
              }}
            >
              ⚠ {statusMessage}
            </span>
          )}
        </div>

        <div
          style={{
            display: "flex",
            gap: "10px",
            alignItems: "center",
          }}
        >
          {isTeacherOrAdmin && classStatus === "LIVE" && (
            <button
              onClick={handleEndClass}
              disabled={endingClass}
              style={{
                background: endingClass ? "#6b7280" : "#dc2626",
                color: "white",
                border: "none",
                borderRadius: "5px",
                padding: "9px 14px",
                cursor: endingClass ? "not-allowed" : "pointer",
                fontWeight: 600,
              }}
            >
              {endingClass ? "Ending Class..." : "End Class"}
            </button>
          )}

          <button onClick={() => navigate("/dashboard")}>
            Leave Classroom
          </button>
        </div>
      </div>

      {/* Private Notepad */}
      <div
        style={{
          padding: "10px 24px",
          background: "#1f2937",
          borderTop: "1px solid #374151",
        }}
      >
        <div
          style={{
            display: "flex",
            gap: "10px",
            alignItems: "center",
          }}
        >
          <textarea
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            placeholder="Type your private note here during class..."
            disabled={classStatus === "ENDED"}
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
            disabled={
              saving ||
              classStatus === "ENDED" ||
              !noteContent.trim()
            }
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

      {/* Existing LiveKit Classroom */}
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
        style={{
          height: "calc(100vh - 125px)",
        }}
      >
        <VideoConference />
        <RoomAudioRenderer />
      </LiveKitRoom>
    </div>
  );
}
