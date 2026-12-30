import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";

import "../styles/CourseIntro.css";
import logo from "../assests/Sangeetalaya_logo.png";
import CheckoutModal from "./checkoutmodal";

const API = "http://localhost:5000";

function CourseIntro() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [course, setCourse] = useState(null);
  const [userRole, setUserRole] = useState("");
  const [batch, setBatch] = useState(null);
  const [liveClass, setLiveClass] = useState(null);

  const [hasAccess, setHasAccess] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);

  const [loading, setLoading] = useState(true);
  const [batchLoading, setBatchLoading] = useState(true);
  const [startingClass, setStartingClass] = useState(false);
  const [pageError, setPageError] = useState("");

  const isTeacherOrAdmin =
    userRole === "TEACHER" || userRole === "ADMIN";

  useEffect(() => {
    let isMounted = true;

    const loadCourseData = async () => {
      setLoading(true);
      setBatchLoading(true);
      setPageError("");
      setBatch(null);
      setLiveClass(null);
      setHasAccess(false);

      try {
        const courseResponse = await axios.get(
          `${API}/api/courses/${id}`
        );

        if (!isMounted) return;

        setCourse(courseResponse.data);

        const jwt = localStorage.getItem("token");

        let storedUser = {};

        try {
          storedUser = JSON.parse(
            localStorage.getItem("user") || "{}"
          );
        } catch {
          storedUser = {};
        }

        const role = storedUser.role || "";

        if (!isMounted) return;

        setUserRole(role);
        setLoading(false);

        if (!jwt) {
          setBatchLoading(false);
          return;
        }

        if (role === "STUDENT") {
          try {
            const accessResponse = await axios.get(
              `${API}/api/payments/access/${id}`,
              {
                headers: {
                  Authorization: `Bearer ${jwt}`,
                },
              }
            );

            if (!isMounted) return;

            const accessGranted =
              accessResponse.data.hasAccess === true;

            setHasAccess(accessGranted);

            if (!accessGranted) {
              setBatchLoading(false);
              return;
            }
          } catch (err) {
            console.error(
              "Course access check failed:",
              err.response?.data || err
            );

            if (!isMounted) return;

            setHasAccess(false);
            setBatchLoading(false);
            return;
          }
        } else if (role !== "TEACHER" && role !== "ADMIN") {
          setBatchLoading(false);
          return;
        }

        const batchResponse = await axios.get(
          `${API}/api/live/my-batches`,
          {
            headers: {
              Authorization: `Bearer ${jwt}`,
            },
          }
        );

        if (!isMounted) return;

        const batches = batchResponse.data.batches || [];

        const matchingBatch = batches.find((item) => {
          const courseId =
            item.courseId?._id || item.courseId;

          return String(courseId) === String(id);
        });

        setBatch(matchingBatch || null);

        if (!matchingBatch) {
          setBatchLoading(false);
          return;
        }

        const activeResponse = await axios.get(
          `${API}/api/live/active`,
          {
            headers: {
              Authorization: `Bearer ${jwt}`,
            },
          }
        );

        if (!isMounted) return;

        const classes = activeResponse.data.classes || [];

        const matchingClass = classes.find((item) => {
          const classBatchId =
            item.batchId?._id || item.batchId;

          return (
            String(classBatchId) === String(matchingBatch._id) &&
            (item.status === "LIVE" ||
              item.status === "ENDING")
          );
        });

        setLiveClass(matchingClass || null);
      } catch (err) {
        console.error(
          "Course or batch loading error:",
          err.response?.data || err
        );

        if (isMounted) {
          setPageError(
            err.response?.data?.error ||
              "Unable to load course or batch information."
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
          setBatchLoading(false);
        }
      }
    };

    loadCourseData();

    return () => {
      isMounted = false;
    };
  }, [id]);

  const handleStartClass = async () => {
    if (!batch || startingClass) return;

    const jwt = localStorage.getItem("token");

    if (!jwt) {
      alert("Please login again.");
      return;
    }

    setStartingClass(true);

    try {
      const response = await axios.post(
        `${API}/api/live/start`,
        { batchId: batch._id },
        {
          headers: {
            Authorization: `Bearer ${jwt}`,
          },
        }
      );

      const liveClassId = response.data.liveClassId;

      if (!liveClassId) {
        throw new Error("Live classroom ID was not returned.");
      }

      navigate(`/live/${liveClassId}`);
    } catch (err) {
      console.error(
        "Start class error:",
        err.response?.data || err
      );

      alert(
        err.response?.data?.error ||
          err.message ||
          "Unable to start the live class."
      );
    } finally {
      setStartingClass(false);
    }
  };

  const handleJoinClass = () => {
    if (!liveClass?._id) return;
    navigate(`/live/${liveClass._id}`);
  };

  if (loading) {
    return <div className="loading">Loading course details...</div>;
  }

  if (!course) {
    return <div className="loading">Unable to load course details.</div>;
  }

  return (
    <div className="course-intro-container">
      <nav className="navbar">
        <div className="nav-left">
          <img src={logo} alt="Logo" className="nav-logo" />
        </div>

        <div className="nav-center">
          <h1 className="nav-title">SANGEETALAYA</h1>
        </div>

        <div className="nav-right">
          <button className="back-btn" onClick={() => navigate(-1)}>
            ← Back
          </button>
        </div>
      </nav>

      <div className="course-intro-content">
        <img
          src={course.thumbnail || "https://via.placeholder.com/600"}
          alt={course.title}
          className="intro-image"
        />

        <h2>{course.title}</h2>

        <p className="course-full-desc">
          {course.description || course.fullDescription}
        </p>

        <div className="course-meta">
          <p>
            <strong>Total Lessons:</strong>{" "}
            {course.lessons?.length ?? 0}
          </p>

          <p>
            <strong>Category:</strong>{" "}
            {course.category || "General"}
          </p>

          <p>
            <strong>Price:</strong> ₹{course.price}
          </p>

          <p>
            <strong>Instructor:</strong>{" "}
            <strong>MONA ANAND</strong>
          </p>
        </div>

        {userRole === "STUDENT" && !hasAccess && (
          <button
            className="purchase-btn"
            onClick={() => setShowCheckout(true)}
          >
            Purchase Course
          </button>
        )}

        {userRole === "STUDENT" && hasAccess && (
          <div style={{ marginTop: "25px", padding: "20px", border: "1px solid #ddd", borderRadius: "8px" }}>
            <h3>Your Batch</h3>

            {batchLoading ? (
              <p>Loading your batch...</p>
            ) : !batch ? (
              <p>No batch found for this course.</p>
            ) : (
              <>
                <h4>{batch.name}</h4>
                <p><strong>Schedule:</strong> {batch.schedule || "Flexible"}</p>

                {liveClass?.status === "LIVE" ? (
                  <button onClick={handleJoinClass}>
                    Join Class
                  </button>
                ) : liveClass?.status === "ENDING" ? (
                  <p>The teacher is ending this class. Please wait.</p>
                ) : (
                  <p>Your teacher has not started the live class yet.</p>
                )}
              </>
            )}
          </div>
        )}

        {isTeacherOrAdmin && (
          <div style={{ marginTop: "25px", padding: "20px", border: "1px solid #ddd", borderRadius: "8px" }}>
            <h3>Batch Live Classroom</h3>

            {batchLoading ? (
              <p>Loading assigned batches...</p>
            ) : !batch ? (
              <p>No batch found for this course.</p>
            ) : (
              <>
                <h4>{batch.name}</h4>
                <p><strong>Schedule:</strong> {batch.schedule || "Flexible"}</p>

                {liveClass?.status === "LIVE" ? (
                  <button
                    onClick={handleStartClass}
                    disabled={startingClass}
                  >
                    {startingClass ? "Connecting..." : "Resume Class"}
                  </button>
                ) : liveClass?.status === "ENDING" ? (
                  <p>This class is currently ending. Please wait.</p>
                ) : (
                  <button
                    onClick={handleStartClass}
                    disabled={startingClass}
                  >
                    {startingClass ? "Starting..." : "Start Class"}
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {pageError && (
          <p style={{ color: "red", marginTop: "15px" }}>
            {pageError}
          </p>
        )}
      </div>

      {showCheckout && (
        <CheckoutModal
          course={course}
          onClose={() => setShowCheckout(false)}
        />
      )}
    </div>
  );
}

export default CourseIntro;
