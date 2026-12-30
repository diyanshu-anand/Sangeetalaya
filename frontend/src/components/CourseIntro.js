
import React, { useCallback, useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";

import "../styles/CourseIntro.css";
import logo from "../assests/Sangeetalaya_logo.png";
import CheckoutModal from "./checkoutmodal";

const API = "http://localhost:5000";
const REFRESH_INTERVAL = 10000;

function CourseIntro() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [course, setCourse] = useState(null);
  const [userRole, setUserRole] = useState("");

  const [batches, setBatches] = useState([]);
  const [liveClasses, setLiveClasses] = useState([]);

  const [hasAccess, setHasAccess] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);

  const [loading, setLoading] = useState(true);
  const [batchLoading, setBatchLoading] = useState(true);

  const [startingBatchId, setStartingBatchId] = useState(null);
  const [endingClassId, setEndingClassId] = useState(null);

  const [pageError, setPageError] = useState("");
  const [batchError, setBatchError] = useState("");

  const isManager = ["TEACHER", "ADMIN"].includes(userRole);
  const isStudent = userRole === "STUDENT";

  const getToken = () => localStorage.getItem("token");

  // Load batches and active classes belonging to this course.
  const loadBatchData = useCallback(async (showLoader = false) => {
    const jwt = getToken();

    let storedUser = {};

    try {
      storedUser = JSON.parse(
        localStorage.getItem("user") || "{}"
      );
    } catch {
      storedUser = {};
    }

    const role = storedUser.role || "";
    const manager = ["TEACHER", "ADMIN"].includes(role);
    const student = role === "STUDENT";

    if (!jwt || (!student && !manager)) {
      setBatches([]);
      setLiveClasses([]);
      setBatchLoading(false);
      return;
    }

    if (showLoader) {
      setBatchLoading(true);
    }

    try {
      setBatchError("");

      const authConfig = {
        headers: {
          Authorization: `Bearer ${jwt}`,
        },
      };

      const [batchResponse, activeResponse] = await Promise.all([
        axios.get(`${API}/api/live/my-batches`, authConfig),
        axios.get(`${API}/api/live/active`, authConfig),
      ]);

      const allBatches = batchResponse.data.batches || [];
      const allClasses = activeResponse.data.classes || [];

      const courseBatches = allBatches.filter((batch) => {
        const batchCourseId =
          batch.courseId?._id || batch.courseId;

        return String(batchCourseId) === String(id);
      });

      const allowedBatchIds = new Set(
        courseBatches.map((batch) => String(batch._id))
      );

      const courseClasses = allClasses.filter((liveClass) => {
        const classBatchId =
          liveClass.batchId?._id || liveClass.batchId;

        return allowedBatchIds.has(String(classBatchId));
      });

      console.log("COURSE BATCHES LOADED:", courseBatches);

      setBatches(courseBatches);
      setLiveClasses(courseClasses);
    } catch (error) {
      console.error(
        "Batch loading error:",
        error.response?.data || error
      );

      setBatchError(
        error.response?.data?.error ||
          "Unable to load batch information. Please try again."
      );
    } finally {
      setBatchLoading(false);
    }
  }, [id]);

  // Load course information and verify student purchase.
  useEffect(() => {
    let isMounted = true;

    const loadCourse = async () => {
      setLoading(true);
      setPageError("");
      setCourse(null);

      setBatches([]);
      setLiveClasses([]);
      setHasAccess(false);
      setBatchLoading(true);

      try {
        const courseResponse = await axios.get(
          `${API}/api/courses/${id}`
        );

        if (!isMounted) return;

        setCourse(courseResponse.data);

        let storedUser = {};

        try {
          storedUser = JSON.parse(
            localStorage.getItem("user") || "{}"
          );
        } catch {
          storedUser = {};
        }

        const role = storedUser.role || "";
        setUserRole(role);
        setLoading(false);

        const jwt = getToken();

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
          } catch (error) {
            console.error(
              "Course access check failed:",
              error.response?.data || error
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

        if (!isMounted) return;

        await loadBatchData(true);
      } catch (error) {
        console.error(
          "Course loading error:",
          error.response?.data || error
        );

        if (isMounted) {
          setPageError(
            error.response?.data?.error ||
              "Unable to load course details."
          );

          setLoading(false);
          setBatchLoading(false);
        }
      }
    };

    loadCourse();

    return () => {
      isMounted = false;
    };
  }, [id, loadBatchData]);

  // Refresh live-class status periodically.
  useEffect(() => {
    if (
      !getToken() ||
      (!isStudent && !isManager) ||
      (isStudent && !hasAccess)
    ) {
      return undefined;
    }

    const interval = setInterval(() => {
      loadBatchData(false);
    }, REFRESH_INTERVAL);

    return () => clearInterval(interval);
  }, [loadBatchData, isStudent, isManager, hasAccess]);

  const getLiveClassForBatch = (batchId) => {
    return liveClasses.find((liveClass) => {
      const classBatchId =
        liveClass.batchId?._id || liveClass.batchId;

      return String(classBatchId) === String(batchId);
    });
  };

  // Start or resume a specific batch's classroom.
  const handleStartClass = async (batch) => {
    if (!batch?._id || startingBatchId) return;

    const jwt = getToken();

    if (!jwt) {
      alert("Please log in again.");
      return;
    }

    setStartingBatchId(String(batch._id));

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
    } catch (error) {
      console.error(
        "Start class error:",
        error.response?.data || error
      );

      alert(
        error.response?.data?.error ||
          error.message ||
          "Unable to start the live class."
      );

      await loadBatchData(false);
    } finally {
      setStartingBatchId(null);
    }
  };

  // End a specific batch's live classroom.
  const handleEndClass = async (liveClass) => {
    if (!liveClass?._id || endingClassId) return;

    const confirmed = window.confirm(
      "Are you sure you want to end this live class?"
    );

    if (!confirmed) return;

    const jwt = getToken();

    if (!jwt) {
      alert("Please log in again.");
      return;
    }

    setEndingClassId(String(liveClass._id));

    try {
      await axios.post(
        `${API}/api/live/${liveClass._id}/end`,
        {},
        {
          headers: {
            Authorization: `Bearer ${jwt}`,
          },
        }
      );

      await loadBatchData(false);
    } catch (error) {
      console.error(
        "End class error:",
        error.response?.data || error
      );

      alert(
        error.response?.data?.error ||
          "Unable to end the live class."
      );

      await loadBatchData(false);
    } finally {
      setEndingClassId(null);
    }
  };

  const handleJoinClass = (liveClass) => {
    if (!liveClass?._id) return;

    navigate(`/live/${liveClass._id}`);
  };

  const getTeacherName = (batch) => {
    return batch.teacherId?.name || "Teacher not specified";
  };

  const getInstructorName = () => {
    if (course?.createdBy && typeof course.createdBy === "object") {
      return course.createdBy.name || "Instructor details unavailable";
    }

    return "Instructor details unavailable";
  };

  if (loading) {
    return (
      <div className="course-page-message">
        Loading course details...
      </div>
    );
  }

  if (!course) {
    return (
      <div className="course-page-message">
        {pageError || "Unable to load course details."}
      </div>
    );
  }

  return (
    <div className="course-intro-container">
      <nav className="course-navbar">
        <div className="course-nav-left">
          <img
            src={logo}
            alt="Sangeetalaya Logo"
            className="course-nav-logo"
          />
        </div>

        <div className="course-nav-center">
          <h1 className="course-nav-title">SANGEETALAYA</h1>
        </div>

        <div className="course-nav-right">
          <button
            className="course-back-btn"
            type="button"
            onClick={() => navigate(-1)}
          >
            ← Back
          </button>
        </div>
      </nav>

      <main className="course-intro-content">
        {course.thumbnail && (
          <img
            src={course.thumbnail}
            alt={course.title}
            className="course-intro-image"
          />
        )}

        <div className="course-heading">
          <span className="course-category">
            {course.category || "General"}
          </span>

          <h2>{course.title}</h2>

          <p className="course-full-desc">
            {course.description || course.fullDescription || ""}
          </p>
        </div>

        <div className="course-meta">
          <div className="course-meta-item">
            <span>Total Lessons</span>
            <strong>{course.lessons?.length ?? 0}</strong>
          </div>

          <div className="course-meta-item">
            <span>Category</span>
            <strong>{course.category || "General"}</strong>
          </div>

          <div className="course-meta-item">
            <span>Price</span>
            <strong>₹{course.price ?? 0}</strong>
          </div>

          <div className="course-meta-item">
            <span>Instructor</span>
            <strong>{getInstructorName()}</strong>
          </div>
        </div>

        {pageError && (
          <div className="course-error-message">
            {pageError}
          </div>
        )}

        {isStudent && !hasAccess && (
          <section className="course-purchase-section">
            <div>
              <h3>Start learning with this course</h3>
              <p>
                Purchase this course to access its batches and live classes.
              </p>
            </div>

            <button
              className="course-purchase-btn"
              type="button"
              onClick={() => setShowCheckout(true)}
            >
              Purchase Course
            </button>
          </section>
        )}

        {((isStudent && hasAccess) || isManager) && (
          <section className="course-batches-section">
            <div className="course-section-heading">
              <div>
                <span className="course-section-eyebrow">
                  YOUR LEARNING
                </span>

                <h3>
                  {isStudent ? "Your Course Batches" : "Course Batches"}
                </h3>

                <p>
                  {isStudent
                    ? "Your enrolled batches and their live classroom status."
                    : "Manage the batches and live classrooms associated with this course."}
                </p>
              </div>

              <span className="course-batch-count">
                {batches.length}{" "}
                {batches.length === 1 ? "Batch" : "Batches"}
              </span>
            </div>

            {batchLoading ? (
              <div className="batch-state-message">
                Loading batches...
              </div>
            ) : batchError ? (
              <div className="batch-state-message batch-error">
                {batchError}
              </div>
            ) : batches.length === 0 ? (
              <div className="batch-state-message">
                No active batches are currently available for this course.
              </div>
            ) : (
              <div className="course-batches-grid">
                {batches.map((batch) => {
                  const liveClass = getLiveClassForBatch(batch._id);

                  const isStarting =
                    startingBatchId === String(batch._id);

                  const isEnding =
                    endingClassId === String(liveClass?._id);

                  return (
                    <article
                      className="course-batch-card"
                      key={batch._id}
                    >
                      <div className="batch-card-top">
                        <div className="batch-card-icon">
                          <span aria-hidden="true">♫</span>
                        </div>

                        {liveClass?.status === "LIVE" ? (
                          <span className="batch-status status-live">
                            <span className="status-dot" />
                            LIVE NOW
                          </span>
                        ) : liveClass?.status === "ENDING" ? (
                          <span className="batch-status status-ending">
                            ENDING
                          </span>
                        ) : (
                          <span className="batch-status status-offline">
                            NOT LIVE
                          </span>
                        )}
                      </div>

                      <h4>{batch.name}</h4>

                      <div className="batch-information">
                        <p>
                          <span>Teacher</span>
                          <strong>{getTeacherName(batch)}</strong>
                        </p>

                        <p>
                          <span>Schedule</span>
                          <strong>{batch.schedule || "Flexible"}</strong>
                        </p>
                      </div>

                      <div className="batch-card-actions">
                        {isStudent && (
                          liveClass?.status === "LIVE" ? (
                            <button
                              className="batch-primary-btn"
                              type="button"
                              onClick={() => handleJoinClass(liveClass)}
                            >
                              Join Live Class
                            </button>
                          ) : liveClass?.status === "ENDING" ? (
                            <button
                              className="batch-secondary-btn"
                              type="button"
                              disabled
                            >
                              Class is ending
                            </button>
                          ) : (
                            <button
                              className="batch-secondary-btn"
                              type="button"
                              disabled
                            >
                              Waiting for teacher
                            </button>
                          )
                        )}

                        {isManager && (
                          <>
                            {liveClass?.status === "ENDING" ? (
                              <button
                                className="batch-secondary-btn"
                                type="button"
                                disabled
                              >
                                Class is ending
                              </button>
                            ) : (
                              <button
                                className="batch-primary-btn"
                                type="button"
                                onClick={() => handleStartClass(batch)}
                                disabled={isStarting || isEnding}
                              >
                                {isStarting
                                  ? "Connecting..."
                                  : liveClass?.status === "LIVE"
                                    ? "Resume Class"
                                    : "Start Class"}
                              </button>
                            )}

                            {liveClass?.status === "LIVE" && (
                              <button
                                className="batch-end-btn"
                                type="button"
                                onClick={() => handleEndClass(liveClass)}
                                disabled={isEnding || isStarting}
                              >
                                {isEnding ? "Ending..." : "End Class"}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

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
