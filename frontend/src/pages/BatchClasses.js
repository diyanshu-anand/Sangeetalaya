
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

    /*
    ==========================================================
    OLD TC-04 BATCH CLASSES UI - PRESERVED
    ==========================================================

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

    ==========================================================
    END OF OLD TC-04 UI
    ==========================================================
    */


    // ==========================================================
    // NEW TC-04: IMPROVED STUDENTS BATCHES UI
    // ==========================================================

    return (
        <div className="batch-classes-page">

            {/* PAGE HEADER */}
            <div className="batch-classes-header">
                <div className="batch-classes-heading">
                    <span className="batch-page-eyebrow">
                        SANGEETALAYA • LEARNING
                    </span>

                    <h1>
                        {role === "STUDENT"
                            ? "My Batches"
                            : "Students & Batches"}
                    </h1>

                    <p>
                        {role === "ADMIN"
                            ? "View and monitor all your active batches and live classes."
                            : role === "TEACHER"
                            ? "Manage your batches and conduct live classes."
                            : "View your enrolled batches and join your live classes."}
                    </p>
                </div>

                <button
                    className="batch-back-button"
                    onClick={() => navigate("/dashboard")}
                >
                    ← Back to Dashboard
                </button>
            </div>

            {/* ERROR MESSAGE */}
            {error && (
                <div className="batch-page-error" role="alert">
                    {error}
                </div>
            )}

            {/* SUMMARY CARDS */}
            {!loading && batches.length > 0 && (
                <div className="batch-summary-grid">

                    <div className="batch-summary-card">
                        <span className="batch-summary-label">
                            Total Batches
                        </span>
                        <strong>{batches.length}</strong>
                        <small>Available batches</small>
                    </div>

                    <div className="batch-summary-card batch-summary-live">
                        <span className="batch-summary-label">
                            Live Classes
                        </span>
                        <strong>
                            {batches.filter(
                                (batch) =>
                                    getBatchClass(batch._id)?.status === "LIVE"
                            ).length}
                        </strong>
                        <small>Currently running</small>
                    </div>

                    <div className="batch-summary-card">
                        <span className="batch-summary-label">
                            Waiting
                        </span>
                        <strong>
                            {batches.filter((batch) => {
                                const status = getBatchClass(batch._id)?.status;
                                return status !== "LIVE" && status !== "ENDING";
                            }).length}
                        </strong>
                        <small>Classes not started</small>
                    </div>

                </div>
            )}

            {/* LOADING STATE */}
            {loading ? (
                <div className="batch-page-message">
                    <div className="batch-loading-indicator"></div>
                    <h3>Loading your batches...</h3>
                    <p>Please wait while we fetch your batch information.</p>
                </div>

            ) : batches.length === 0 ? (

                /* EMPTY STATE */
                <div className="batch-page-message batch-empty-state">
                    <div className="batch-empty-icon">♫</div>

                    <h3>No batches available</h3>

                    <p>
                        {role === "STUDENT"
                            ? "You have not been assigned to any active batch yet."
                            : "No active batches have been assigned to you yet."}
                    </p>

                    <button
                        className="batch-back-button"
                        onClick={() => navigate("/dashboard")}
                    >
                        Back to Dashboard
                    </button>
                </div>

            ) : (

                /* BATCH CARDS */
                <div className="batch-classes-grid">

                    {batches.map((batch) => {
                        const activeClass = getBatchClass(batch._id);
                        const isEnding = activeClass?.status === "ENDING";
                        const isLive = activeClass?.status === "LIVE";

                        return (
                            <div
                                key={batch._id}
                                className={`batch-class-card ${
                                    isLive ? "batch-card-is-live" : ""
                                }`}
                            >

                                <div className="batch-class-card-header">
                                    <div className="batch-card-title-area">
                                        <span className="batch-card-eyebrow">
                                            LEARNING BATCH
                                        </span>

                                        <h2>{batch.name}</h2>
                                    </div>

                                    <span
                                        className={`batch-class-status ${
                                            isLive
                                                ? "status-live"
                                                : isEnding
                                                ? "status-ending"
                                                : "status-waiting"
                                        }`}
                                    >
                                        {isLive
                                            ? "LIVE"
                                            : isEnding
                                            ? "ENDING"
                                            : "NOT STARTED"}
                                    </span>
                                </div>

                                <div className="batch-class-information">

                                    {batch.teacherId?.name && (
                                        <div className="batch-info-row">
                                            <span className="batch-info-label">
                                                Teacher
                                            </span>
                                            <strong>
                                                {batch.teacherId.name}
                                            </strong>
                                        </div>
                                    )}

                                    {batch.schedule && (
                                        <div className="batch-info-row">
                                            <span className="batch-info-label">
                                                Schedule
                                            </span>
                                            <strong>{batch.schedule}</strong>
                                        </div>
                                    )}

                                    <div className="batch-info-row">
                                        <span className="batch-info-label">
                                            Class Status
                                        </span>
                                        <strong>
                                            {isLive
                                                ? "Your class is running"
                                                : isEnding
                                                ? "Class is ending"
                                                : "Waiting for teacher"}
                                        </strong>
                                    </div>

                                </div>

                                {/* MANAGER ACTIONS */}
                                {isManager ? (
                                    <div className="batch-class-actions">

                                        <button
                                            className="batch-primary-action"
                                            onClick={() => startClass(batch._id)}
                                            disabled={
                                                loadingAction === batch._id ||
                                                isEnding
                                            }
                                        >
                                            {loadingAction === batch._id
                                                ? "Please wait..."
                                                : isLive
                                                ? "Resume Class"
                                                : "Start Live Class"}
                                        </button>

                                        {isLive && (
                                            <button
                                                className="batch-end-action"
                                                onClick={() =>
                                                    endClass(activeClass._id)
                                                }
                                                disabled={
                                                    loadingAction === activeClass._id
                                                }
                                            >
                                                {loadingAction === activeClass._id
                                                    ? "Ending..."
                                                    : "End Class"}
                                            </button>
                                        )}

                                        {isEnding && (
                                            <p className="batch-action-message">
                                                This class is currently ending.
                                                Please wait.
                                            </p>
                                        )}

                                    </div>

                                ) : (

                                    /* STUDENT ACTIONS */
                                    <div className="batch-class-actions">

                                        {isLive ? (
                                            <button
                                                className="batch-primary-action"
                                                onClick={() =>
                                                    joinClass(activeClass._id)
                                                }
                                            >
                                                Join Live Class →
                                            </button>
                                        ) : isEnding ? (
                                            <p className="batch-action-message">
                                                Class is ending. Please wait.
                                            </p>
                                        ) : (
                                            <p className="batch-waiting-message">
                                                Waiting for your teacher to start
                                                the class.
                                            </p>
                                        )}

                                    </div>
                                )}

                            </div>
                        );
                    })}

                </div>
            )}

        </div>
    );
}
