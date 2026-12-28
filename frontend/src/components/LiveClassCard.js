
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

const API = "http://localhost:5000";

const auth = () => ({
  headers: {
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  },
});

export default function LiveClassCard({ user }) {
  const [classes, setClasses] = useState([]);
  const [batches, setBatches] = useState([]);
  const [error, setError] = useState("");
  const [loadingAction, setLoadingAction] = useState("");

  const navigate = useNavigate();

  const isTeacher =
    user?.role === "TEACHER" || user?.role === "ADMIN";

  // Load active classes
  useEffect(() => {
    let alive = true;

    const load = async () => {
      try {
        const r = await axios.get(`${API}/api/live/active`, auth());

        if (alive) {
          setClasses(r.data.classes || []);
        }
      } catch (e) {
        console.error("Could not load live classes:", e);
      }
    };

    load();

    const t = setInterval(load, 5000);

    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  // Load teacher/admin batches
  useEffect(() => {
    if (!isTeacher) return;

    let alive = true;

    axios
      .get(`${API}/api/live/my-batches`, auth())
      .then((r) => {
        if (alive) {
          setBatches(r.data.batches || []);
        }
      })
      .catch((e) => {
        console.error("Could not load batches:", e);
      });

    return () => {
      alive = false;
    };
  }, [isTeacher]);

  // Find the active class for a batch
  const liveFor = (batchId) =>
    classes.find(
      (c) =>
        c.batchId?._id === batchId &&
        (c.status === "LIVE" || c.status === "ENDING")
    );

  // Start or resume a class
  const startClass = async (batchId) => {
    setError("");
    setLoadingAction(batchId);

    try {
      const existing = liveFor(batchId);

      if (existing) {
        navigate(`/live/${existing._id}`);
        return;
      }

      const r = await axios.post(
        `${API}/api/live/start`,
        { batchId },
        auth()
      );

      navigate(`/live/${r.data.liveClassId}`);
    } catch (e) {
      setError(
        e.response?.data?.error || "Could not start class"
      );
    } finally {
      setLoadingAction("");
    }
  };

  // End a live class
  const endClass = async (classId) => {
    const confirmed = window.confirm(
      "Are you sure you want to end this live class?"
    );

    if (!confirmed) return;

    setError("");
    setLoadingAction(classId);

    try {
      const r = await axios.post(
        `${API}/api/live/${classId}/end`,
        {},
        auth()
      );

      setClasses((previous) =>
        previous.map((c) =>
          c._id === classId
            ? {
                ...c,
                status: r.data.status,
                endsAt: r.data.endsAt,
              }
            : c
        )
      );
    } catch (e) {
      setError(
        e.response?.data?.error || "Could not end class"
      );
    } finally {
      setLoadingAction("");
    }
  };

  // Student view
  if (!isTeacher && classes.length === 0) {
    return null;
  }

  return (
    <div style={{ marginBottom: 16 }}>
      {error && (
        <p style={{ color: "crimson" }}>{error}</p>
      )}

      {isTeacher
        ? batches.map((b) => {
            const activeClass = liveFor(b._id);
            const isEnding = activeClass?.status === "ENDING";

            return (
              <div
                key={b._id}
                style={{
                  padding: 16,
                  border: "1px solid #ccc",
                  borderRadius: 8,
                  marginBottom: 12,
                }}
              >
                <strong>{b.name}</strong>

                {activeClass && (
                  <p>
                    Status: <strong>{activeClass.status}</strong>
                  </p>
                )}

                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    onClick={() => startClass(b._id)}
                    disabled={
                      loadingAction === b._id || isEnding
                    }
                  >
                    {loadingAction === b._id
                      ? "Please wait..."
                      : activeClass
                      ? "Resume class"
                      : "Start class"}
                  </button>

                  {activeClass?.status === "LIVE" && (
                    <button
                      onClick={() => endClass(activeClass._id)}
                      disabled={loadingAction === activeClass._id}
                      style={{
                        background: "#dc2626",
                        color: "white",
                        border: "none",
                        padding: "8px 14px",
                        borderRadius: 5,
                        cursor: "pointer",
                      }}
                    >
                      {loadingAction === activeClass._id
                        ? "Ending..."
                        : "End Class"}
                    </button>
                  )}

                  {isEnding && (
                    <span style={{ color: "#d97706" }}>
                      Class is ending...
                    </span>
                  )}
                </div>
              </div>
            );
          })
        : classes.map((c) => (
            <div
              key={c._id}
              style={{
                padding: 16,
                border: "1px solid #ccc",
                borderRadius: 8,
                marginBottom: 12,
              }}
            >
              <strong>{c.batchId?.name}</strong>

              {c.status === "LIVE" && (
                <>
                  <p>Class is live now.</p>

                  <button
                    onClick={() => navigate(`/live/${c._id}`)}
                  >
                    Join live class
                  </button>
                </>
              )}

              {c.status === "ENDING" && (
                <p>Class is ending. Please wait.</p>
              )}
            </div>
          ))}
    </div>
  );
}
