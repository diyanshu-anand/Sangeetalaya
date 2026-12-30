import React, { useCallback, useEffect, useState } from "react";
import "../styles/Dashboard.css";
import logo from "../assests/Sangeetalaya_logo.png";
import { useNavigate } from "react-router-dom";

const API = "http://localhost:5000";

const authHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem("token")}`,
  "Content-Type": "application/json",
});

function Dashboard() {
  const [user, setUser] = useState({ name: "", role: "" });
  const [courses, setCourses] = useState([]);
  const [batches, setBatches] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [batchLoading, setBatchLoading] = useState(true);
  const [batchError, setBatchError] = useState("");
  const [loadingAction, setLoadingAction] = useState("");

  const navigate = useNavigate();

  const isManager = ["ADMIN", "TEACHER"].includes(user.role);

  useEffect(() => {
    const storedUser = localStorage.getItem("user");

    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (error) {
        console.error("Could not load user:", error);
        setUser({ name: "Guest", role: "" });
      }
    } else {
      setUser({ name: "Guest", role: "" });
    }

    const fetchCourses = async () => {
      try {
        const response = await fetch(`${API}/api/courses`);

        if (!response.ok) {
          throw new Error("Failed to fetch courses");
        }

        const data = await response.json();
        setCourses(data);
      } catch (error) {
        console.error("Error fetching courses:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchCourses();
  }, []);

  // Load assigned batches and active classes.
  const loadBatchData = useCallback(async () => {
    try {
      setBatchError("");

      const headers = authHeaders();

      const [batchResponse, classResponse] = await Promise.all([
        fetch(`${API}/api/live/my-batches`, { headers }),
        fetch(`${API}/api/live/active`, { headers }),
      ]);

      const batchData = await batchResponse.json();
      const classData = await classResponse.json();

      if (!batchResponse.ok) {
        throw new Error(batchData.error || "Could not load batches.");
      }

      if (!classResponse.ok) {
        throw new Error(classData.error || "Could not load live classes.");
      }

      setBatches(batchData.batches || []);
      setClasses(classData.classes || []);
    } catch (error) {
      console.error("Could not load batches:", error);
      setBatchError(error.message || "Could not load batches.");
    } finally {
      setBatchLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      setBatchLoading(false);
      return;
    }

    loadBatchData();

    const interval = setInterval(loadBatchData, 5000);

    return () => clearInterval(interval);
  }, [loadBatchData]);

  // Find the active class belonging to a batch.
  const getBatchClass = (batchId) => {
    return classes.find((item) => {
      const id = item.batchId?._id || item.batchId;
      return String(id) === String(batchId);
    });
  };

  // Start or resume a class.
  const startClass = async (batchId) => {
    setBatchError("");
    setLoadingAction(batchId);

    try {
      const existing = getBatchClass(batchId);

      if (existing) {
        if (existing.status === "ENDING") {
          setBatchError(
            "This class is currently ending. Please wait."
          );
          return;
        }

        navigate(`/live/${existing._id}`);
        return;
      }

      const response = await fetch(`${API}/api/live/start`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ batchId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not start class.");
      }

      await loadBatchData();
      navigate(`/live/${data.liveClassId}`);
    } catch (error) {
      setBatchError(error.message || "Could not start class.");
      await loadBatchData();
    } finally {
      setLoadingAction("");
    }
  };

  // Join a live class.
  const joinClass = (classId) => {
    navigate(`/live/${classId}`);
  };

  // End a live class.
  const endClass = async (classId) => {
    if (!window.confirm("Are you sure you want to end this class?")) {
      return;
    }

    setBatchError("");
    setLoadingAction(classId);

    try {
      const response = await fetch(
        `${API}/api/live/${classId}/end`,
        {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({}),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not end class.");
      }

      await loadBatchData();
    } catch (error) {
      setBatchError(error.message || "Could not end class.");
    } finally {
      setLoadingAction("");
    }
  };

  return (
    <div className="dashboard-container">
      {/* Navbar */}
      <nav className="navbar">
        <div className="nav-left">
          <img src={logo} alt="Logo" className="nav-logo" />
        </div>

        <div className="nav-center">
          <h1 className="nav-title">SANGEETALAYA</h1>
        </div>

        <div className="nav-right">
          <div className="user-badge">
            <span className="user-avatar">
              {user.name?.charAt(0).toUpperCase() || "U"}
            </span>
            <span className="user-name">{user.name}</span>
          </div>
        </div>
      </nav>

      {/* Dashboard Actions */}
      <div className="signometer-section">
        <button className="signometer-btn">
          Go to Signometer
        </button>

        <button
          className="my-notes-dashboard-btn"
          onClick={() => navigate("/my-notes")}
        >
          My Notes
        </button>

        {isManager && (
          <button
            className="student-management-dashboard-btn"
            onClick={() => navigate("/student-management")}
          >
            Manage Students
          </button>
        )}
      </div>

      {/* Available Courses with their associated batches */}
      <div className="courses-section">
        <h2 className="section-title">Available Courses</h2>

        {batchError && (
          <p
            style={{
              color: "#c62828",
              textAlign: "center",
              margin: "15px 0",
            }}
          >
            {batchError}
          </p>
        )}

        {loading ? (
          <p className="loading-text">Loading courses...</p>
        ) : courses.length === 0 ? (
          <p className="no-courses-text">
            No courses available yet.
          </p>
        ) : (
          <div className="courses-grid">
            {courses.map((course) => {
              // Only batches linked to this particular course.
              const courseBatches = batches.filter((batch) => {
                const batchCourseId =
                  batch.courseId?._id || batch.courseId;

                return (
                  String(batchCourseId) === String(course._id)
                );
              });

              return (
                <div key={course._id} className="course-card">
                  <img
                    src={
                      course.thumbnail ||
                      "https://via.placeholder.com/300"
                    }
                    alt={course.title}
                    className="course-image"
                  />

                  <div className="course-info">
                    <div className="course-details">
                      <h3>{course.title}</h3>
                      <p>{course.description}</p>
                    </div>

                    <div className="course-actions">
                      <button
                        className="purchase-btn"
                        onClick={() =>
                          navigate(`/course/${course._id}`)
                        }
                      >
                        View Details
                      </button>
                    </div>

                    {/* Batches belonging to this course */}
                    <div
                      className="course-batches"
                      style={{
                        marginTop: "22px",
                        paddingTop: "18px",
                        borderTop: "1px solid #ddd",
                        width: "100%",
                      }}
                    >
                      <h4 style={{ marginBottom: "14px" }}>
                        {user.role === "STUDENT"
                          ? "Your Enrolled Batches"
                          : "Course Batches"}
                      </h4>

                      {batchLoading ? (
                        <p>Loading batches...</p>
                      ) : courseBatches.length === 0 ? (
                        <p style={{ color: "#777" }}>
                          {user.role === "STUDENT"
                            ? "No purchased or assigned batch for this course."
                            : "No batches created for this course yet."}
                        </p>
                      ) : (
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "14px",
                          }}
                        >
                          {courseBatches.map((batch) => {
                            const activeClass = getBatchClass(
                              batch._id
                            );

                            const isLive =
                              activeClass?.status === "LIVE";

                            const isEnding =
                              activeClass?.status === "ENDING";

                            const actionLoading =
                              loadingAction === batch._id ||
                              loadingAction === activeClass?._id;

                            return (
                              <div
                                key={batch._id}
                                className="batch-card"
                                style={{
                                  padding: "16px",
                                  border: "1px solid #ddd",
                                  borderRadius: "10px",
                                  background: "#fafafa",
                                }}
                              >
                                <h4 style={{ marginBottom: "10px" }}>
                                  {batch.name}
                                </h4>

                                {batch.teacherId?.name && (
                                  <p>
                                    <strong>Teacher:</strong>{" "}
                                    {batch.teacherId.name}
                                  </p>
                                )}

                                {batch.schedule && (
                                  <p>
                                    <strong>Schedule:</strong>{" "}
                                    {batch.schedule}
                                  </p>
                                )}

                                <p style={{ marginTop: "10px" }}>
                                  <strong>Class Status:</strong>{" "}
                                  <span
                                    style={{
                                      color: isLive
                                        ? "green"
                                        : isEnding
                                        ? "#c47b00"
                                        : "#666",
                                      fontWeight: "bold",
                                    }}
                                  >
                                    {isLive
                                      ? "LIVE"
                                      : isEnding
                                      ? "ENDING"
                                      : "NOT STARTED"}
                                  </span>
                                </p>

                                {/* Teacher and Admin controls */}
                                <div
                                  style={{
                                    display: "flex",
                                    gap: "10px",
                                    flexWrap: "wrap",
                                    marginTop: "14px",
                                  }}
                                >
                                  {isManager ? (
                                    <>
                                      <button
                                        className="purchase-btn"
                                        disabled={
                                          actionLoading || isEnding
                                        }
                                        onClick={() =>
                                          startClass(batch._id)
                                        }
                                      >
                                        {actionLoading
                                          ? "Please wait..."
                                          : isLive
                                          ? "Resume Class"
                                          : isEnding
                                          ? "Class Ending..."
                                          : "Start Class"}
                                      </button>

                                      {activeClass && isLive && (
                                        <button
                                          className="purchase-btn"
                                          disabled={actionLoading}
                                          onClick={() =>
                                            endClass(activeClass._id)
                                          }
                                          style={{
                                            background: "#c62828",
                                          }}
                                        >
                                          {actionLoading
                                            ? "Please wait..."
                                            : "End Class"}
                                        </button>
                                      )}
                                    </>
                                  ) : (
                                    <>
                                      {isLive ? (
                                        <button
                                          className="purchase-btn"
                                          onClick={() =>
                                            joinClass(activeClass._id)
                                          }
                                        >
                                          Join Class
                                        </button>
                                      ) : (
                                        <p style={{ color: "#777" }}>
                                          {isEnding
                                            ? "Class is ending."
                                            : "No live class currently."}
                                        </p>
                                      )}
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default Dashboard;