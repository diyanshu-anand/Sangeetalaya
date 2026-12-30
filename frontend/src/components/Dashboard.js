
import React, { useEffect, useState } from "react";
import "../styles/Dashboard.css";
import logo from "../assests/Sangeetalaya_logo.png";
import { useNavigate } from "react-router-dom";

const API = "http://localhost:5000";

function Dashboard() {
  const [user, setUser] = useState({ name: "", role: "" });
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [courseError, setCourseError] = useState("");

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
  }, []);

  useEffect(() => {
    const fetchCourses = async () => {
      try {
        setCourseError("");

        const response = await fetch(`${API}/api/courses`);

        if (!response.ok) {
          throw new Error("Failed to fetch courses. Please try again.");
        }

        const data = await response.json();

        setCourses(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Error fetching courses:", error);
        setCourseError(error.message || "Could not load courses.");
      } finally {
        setLoading(false);
      }
    };

    fetchCourses();
  }, []);

  const openCourse = (courseId) => {
    navigate(`/course/${courseId}`);
  };

  const handleCourseKeyDown = (event, courseId) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openCourse(courseId);
    }
  };

  return (
    <div className="dashboard-container">
      {/* Navbar */}
      <nav className="navbar">
        <div className="nav-left">
          <img src={logo} alt="Sangeetalaya Logo" className="nav-logo" />
        </div>

        <div className="nav-center">
          <h1 className="nav-title">SANGEETALAYA</h1>
        </div>

        <div className="nav-right">
          <div className="user-badge">
            <span className="user-avatar">
              {user.name?.charAt(0).toUpperCase() || "U"}
            </span>

            <span className="user-name">
              {user.name || "Guest"}
            </span>
          </div>
        </div>
      </nav>

      {/* Dashboard Actions */}
      <div className="signometer-section">
        <button
          className="signometer-btn"
          type="button"
        >
          Go to Signometer
        </button>

        <button
          className="my-notes-dashboard-btn"
          type="button"
          onClick={() => navigate("/my-notes")}
        >
          My Notes
        </button>

        {isManager && (
          <button
            className="student-management-dashboard-btn"
            type="button"
            onClick={() => navigate("/student-management")}
          >
            Manage Students
          </button>
        )}
      </div>

      {/* Course Catalogue */}
      <main className="courses-section">
        <div className="courses-heading">
          <h2 className="section-title">Explore Our Courses</h2>
          <p className="courses-subtitle">
            Discover music courses and continue your learning journey.
          </p>
        </div>

        {loading ? (
          <p className="loading-text">Loading courses...</p>
        ) : courseError ? (
          <div className="course-message course-error">
            {courseError}
          </div>
        ) : courses.length === 0 ? (
          <p className="no-courses-text">
            No courses available yet.
          </p>
        ) : (
          <div className="courses-grid">
            {courses.map((course) => (
              <article
                key={course._id}
                className="course-card"
                role="button"
                tabIndex={0}
                aria-label={`View details for ${course.title}`}
                onClick={() => openCourse(course._id)}
                onKeyDown={(event) =>
                  handleCourseKeyDown(event, course._id)
                }
              >
                <div className="course-image-container">
                  {course.thumbnail && (
                    <img
                      src={course.thumbnail}
                      alt={course.title || "Course"}
                      className="course-image"
                      loading="lazy"
                    />
                  )}
                </div>

                <div className="course-info">
                  <div className="course-details">
                    <h3>{course.title}</h3>

                    <p>
                      {course.description ||
                        "Explore this course and learn more about its content."}
                    </p>
                  </div>

                  <span className="course-view-link">
                    View Course Details
                    <span aria-hidden="true">→</span>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default Dashboard;
