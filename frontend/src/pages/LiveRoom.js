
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
        <h2>Sangeetalaya Live Classroom</h2>

        <button onClick={() => navigate("/dashboard")}>
          Leave Classroom
        </button>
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
        style={{ height: "calc(100vh - 65px)" }}
      >
        <VideoConference />
        <RoomAudioRenderer />
      </LiveKitRoom>
    </div>
  );
}