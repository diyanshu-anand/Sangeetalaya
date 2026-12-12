// Put <LiveClassCard user={user} /> on the Dashboard / home page.
// Students: shows a Join button only when their batch has a live class.
// Teachers: shows Start / Resume buttons for each of their batches.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

// const API = process.env.REACT_APP_API_URL; // e.g. https://your-backend.onrender.com
const API = "http://localhost:5000"; // e.g. https://your-backend.onrender.com

const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }); // adjust to how you store the JWT

export default function LiveClassCard({ user }) {
  const [classes, setClasses] = useState([]);
  const [batches, setBatches] = useState([]);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const isTeacher = user?.role === "TEACHER" || user?.role === "ADMIN";

  useEffect(() => {
    let alive = true;
    const load = () =>
      axios.get(`${API}/api/live/active`, auth())
        .then((r) => alive && setClasses(r.data.classes))
        .catch(() => {});
    load();
    const t = setInterval(load, 15000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  useEffect(() => {
    if (!isTeacher) return;
    axios.get(`${API}/api/live/my-batches`, auth())
      .then((r) => setBatches(r.data.batches))
      .catch(() => {});
  }, [isTeacher]);

  const startClass = async (batchId) => {
    setError("");
    try {
      const r = await axios.post(`${API}/api/live/start`, { batchId }, auth());
      navigate(`/live/${r.data.liveClassId}`);
    } catch (e) {
      setError(e.response?.data?.error || "Could not start class");
    }
  };

  const liveFor = (batchId) => classes.find((c) => c.batchId?._id === batchId && c.status === "LIVE");

  if (!isTeacher && classes.length === 0) return null;

  return (
    <div style={{ marginBottom: 16 }}>
      {error && <p style={{ color: "crimson" }}>{error}</p>}

      {isTeacher
        ? batches.map((b) => (
            <div key={b._id} style={{ padding: 16, border: "1px solid #ccc", borderRadius: 8, marginBottom: 12 }}>
              <strong>{b.name}</strong>
              <div>
                <button onClick={() => startClass(b._id)}>
                  {liveFor(b._id) ? "Resume class" : "Start class"}
                </button>
              </div>
            </div>
          ))
        : classes.map((c) => (
            <div key={c._id} style={{ padding: 16, border: "1px solid #ccc", borderRadius: 8, marginBottom: 12 }}>
              <strong>{c.batchId?.name}</strong> is live now
              {c.status === "ENDING" && <span> (ending soon)</span>}
              <div>
                {c.status === "LIVE" && (
                  <button onClick={() => navigate(`/live/${c._id}`)}>Join live class</button>
                )}
              </div>
            </div>
          ))}
    </div>
  );
}