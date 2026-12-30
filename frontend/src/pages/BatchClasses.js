
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

const API = "http://localhost:5000";

const auth = () => ({
    headers: {
        Authorization: `Bearer ${localStorage.getItem("token")}`
    }
});

export default function BatchClasses() {
    const navigate = useNavigate();

    const user = JSON.parse(localStorage.getItem("user") || "{}");
    const role = user.role;

    const [batches, setBatches] = useState([]);
    const [classes, setClasses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [loadingAction, setLoadingAction] = useState("");

    const isManager = ["ADMIN", "TEACHER"].includes(role);

    const loadData = useCallback(async () => {
        try {
            setError("");

            const [batchResponse, classResponse] = await Promise.all([
                axios.get(`${API}/api/live/my-batches`, auth()),
                axios.get(`${API}/api/live/active`, auth())
            ]);

            setBatches(batchResponse.data.batches || []);
            setClasses(classResponse.data.classes || []);
        } catch (err) {
            setError(
                err.response?.data?.error ||
                "Could not load batches. Please try again."
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!localStorage.getItem("token")) {
            navigate("/");
            return;
        }

        if (!["ADMIN", "TEACHER", "STUDENT"].includes(role)) {
            navigate("/dashboard");
            return;
        }

        loadData();

        const interval = setInterval(loadData, 5000);

        return () => clearInterval(interval);
    }, [navigate, role, loadData]);

    const getBatchClass = (batchId) => {
        return classes.find((item) => {
            const id = item.batchId?._id || item.batchId;
            return String(id) === String(batchId);
        });
    };

    const startClass = async (batchId) => {
        setError("");
        setLoadingAction(batchId);

        try {
            const existing = getBatchClass(batchId);

            if (existing) {
                if (existing.status === "ENDING") {
                    setError("This class is currently ending. Please wait.");
                    return;
                }

                navigate(`/live/${existing._id}`);
                return;
            }

            const response = await axios.post(
                `${API}/api/live/start`,
                { batchId },
                auth()
            );

            navigate(`/live/${response.data.liveClassId}`);
        } catch (err) {
            setError(
                err.response?.data?.error || "Could not start class."
            );
            await loadData();
        } finally {
            setLoadingAction("");
        }
    };

    const joinClass = (classId) => {
        navigate(`/live/${classId}`);
    };

    const endClass = async (classId) => {
        if (!window.confirm("Are you sure you want to end this class?")) {
            return;
        }

        setError("");
        setLoadingAction(classId);

        try {
            await axios.post(
                `${API}/api/live/${classId}/end`,
                {},
                auth()
            );

            await loadData();
        } catch (err) {
            setError(
                err.response?.data?.error || "Could not end class."
            );
        } finally {
            setLoadingAction("");
        }
    };

    return (
        <div style={{
            maxWidth: 1100,
            margin: "30px auto",
            padding: 20
        }}>
            <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 12,
                marginBottom: 24
            }}>
                <div>
                    <h1>My Batches & Live Classes</h1>
                    <p>
                        {role === "ADMIN"
                            ? "Manage and monitor all active batches."
                            : role === "TEACHER"
                            ? "Manage your batches and conduct live classes."
                            : "View your assigned batches and join live classes."}
                    </p>
                </div>

                <button onClick={() => navigate("/dashboard")}>
                    Back to Dashboard
                </button>
            </div>

            {error && (
                <p style={{ color: "crimson", marginBottom: 16 }}>
                    {error}
                </p>
            )}

            {loading ? (
                <p>Loading batches...</p>
            ) : batches.length === 0 ? (
                <div style={{
                    padding: 24,
                    border: "1px solid #ddd",
                    borderRadius: 10
                }}>
                    <h3>No batches available</h3>
                    <p>
                        {role === "STUDENT"
                            ? "You have not been assigned to any active batch."
                            : "No active batches have been assigned to you."}
                    </p>
                </div>
            ) : (
                <div style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                    gap: 18
                }}>
                    {batches.map((batch) => {
                        const activeClass = getBatchClass(batch._id);
                        const isEnding = activeClass?.status === "ENDING";
                        const isLive = activeClass?.status === "LIVE";

                        return (
                            <div
                                key={batch._id}
                                style={{
                                    padding: 20,
                                    border: "1px solid #ddd",
                                    borderRadius: 12,
                                    background: "#fff",
                                    boxShadow: "0 2px 8px rgba(0,0,0,0.06)"
                                }}
                            >
                                <h2 style={{ marginTop: 0 }}>
                                    {batch.name}
                                </h2>

                                {batch.teacherId?.name && (
                                    <p>
                                        Teacher: {batch.teacherId.name}
                                    </p>
                                )}

                                {batch.schedule && (
                                    <p>
                                        Schedule: {batch.schedule}
                                    </p>
                                )}

                                <p>
                                    Status:{" "}
                                    <strong>
                                        {isEnding
                                            ? "ENDING"
                                            : isLive
                                            ? "LIVE"
                                            : "NOT STARTED"}
                                    </strong>
                                </p>

                                {isManager ? (
                                    <>
                                        <button
                                            onClick={() => startClass(batch._id)}
                                            disabled={
                                                loadingAction === batch._id ||
                                                isEnding
                                            }
                                            style={{
                                                padding: "10px 16px",
                                                marginRight: 8,
                                                cursor: "pointer"
                                            }}
                                        >
                                            {loadingAction === batch._id
                                                ? "Please wait..."
                                                : isLive
                                                ? "Resume Class"
                                                : "Start Class"}
                                        </button>

                                        {isLive && (
                                            <button
                                                onClick={() => endClass(activeClass._id)}
                                                disabled={
                                                    loadingAction === activeClass._id
                                                }
                                                style={{
                                                    padding: "10px 16px",
                                                    background: "#dc2626",
                                                    color: "#fff",
                                                    border: "none",
                                                    borderRadius: 5,
                                                    cursor: "pointer"
                                                }}
                                            >
                                                {loadingAction === activeClass._id
                                                    ? "Ending..."
                                                    : "End Class"}
                                            </button>
                                        )}

                                        {isEnding && (
                                            <p style={{ color: "#d97706" }}>
                                                Class is ending. Please wait.
                                            </p>
                                        )}
                                    </>
                                ) : (
                                    <>
                                        {isLive ? (
                                            <button
                                                onClick={() => joinClass(activeClass._id)}
                                                style={{
                                                    padding: "10px 16px",
                                                    cursor: "pointer"
                                                }}
                                            >
                                                Join Live Class
                                            </button>
                                        ) : isEnding ? (
                                            <p>Class is ending. Please wait.</p>
                                        ) : (
                                            <p>Waiting for your teacher to start.</p>
                                        )}
                                    </>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
