
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/StudentManagement.css";

const API_URL = "http://localhost:5000/api/users";

function StudentManagement() {
    const navigate = useNavigate();

    const [students, setStudents] = useState([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [updatingId, setUpdatingId] = useState(null);

    const storedUser = JSON.parse(localStorage.getItem("user") || "{}");
    const role = storedUser.role;

    const fetchStudents = async () => {
        try {
            setError("");

            const token = localStorage.getItem("token");

            if (!token) {
                navigate("/");
                return;
            }

            if (!["ADMIN", "TEACHER"].includes(role)) {
                navigate("/dashboard");
                return;
            }

            const response = await fetch(`${API_URL}/students`, {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Unable to fetch students");
            }

            setStudents(data.students || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchStudents();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleCategoryChange = async (studentId, studentType) => {
        try {
            setUpdatingId(studentId);
            setError("");

            const token = localStorage.getItem("token");

            const response = await fetch(
                `${API_URL}/${studentId}/student-type`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ studentType }),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Unable to update category");
            }

            setStudents((previousStudents) =>
                previousStudents.map((student) =>
                    student._id === studentId
                        ? data.student
                        : student
                )
            );
        } catch (err) {
            setError(err.message);
        } finally {
            setUpdatingId(null);
        }
    };

    const filteredStudents = students.filter((student) => {
        const query = search.toLowerCase();

        return (
            student.name.toLowerCase().includes(query) ||
            student.email.toLowerCase().includes(query)
        );
    });

    return (
        <div className="student-management-container">
            <nav className="student-management-navbar">
                <h2>SANGEETALAYA</h2>

                <button onClick={() => navigate("/dashboard")}>
                    Back to Dashboard
                </button>
            </nav>

            <main className="student-management-main">
                <div className="student-management-header">
                    <div>
                        <h1>Student Management</h1>
                        <p>
                            Manage student categories and view student details.
                        </p>
                    </div>

                    <span className="management-role">
                        {role}
                    </span>
                </div>

                <div className="student-management-stats">
                    <div className="student-stat-card">
                        <h3>{students.length}</h3>
                        <p>Total Students</p>
                    </div>

                    <div className="student-stat-card">
                        <h3>
                            {students.filter(
                                (student) => student.studentType === "ONLINE"
                            ).length}
                        </h3>
                        <p>Online Students</p>
                    </div>

                    <div className="student-stat-card">
                        <h3>
                            {students.filter(
                                (student) => student.studentType === "PHYSICAL"
                            ).length}
                        </h3>
                        <p>Physical Students</p>
                    </div>
                </div>

                <div className="student-management-toolbar">
                    <input
                        type="text"
                        placeholder="Search by student name or email..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />

                    <button onClick={fetchStudents}>
                        Refresh
                    </button>
                </div>

                {loading ? (
                    <p className="student-management-message">
                        Loading students...
                    </p>
                ) : error && students.length === 0 ? (
                    <p className="student-management-error">{error}</p>
                ) : filteredStudents.length === 0 ? (
                    <p className="student-management-message">
                        No students found.
                    </p>
                ) : (
                    <div className="student-table-wrapper">
                        <table className="student-management-table">
                            <thead>
                                <tr>
                                    <th>Name</th>
                                    <th>Email</th>
                                    <th>Category</th>
                                    <th>Joined</th>
                                    <th>Action</th>
                                </tr>
                            </thead>

                            <tbody>
                                {filteredStudents.map((student) => (
                                    <tr key={student._id}>
                                        <td>{student.name}</td>
                                        <td>{student.email}</td>
                                        <td>
                                            <span
                                                className={`student-category ${student.studentType.toLowerCase()}`}
                                            >
                                                {student.studentType}
                                            </span>
                                        </td>
                                        <td>
                                            {student.createdAt
                                                ? new Date(
                                                    student.createdAt
                                                ).toLocaleDateString()
                                                : "—"}
                                        </td>
                                        <td>
                                            <select
                                                value={student.studentType}
                                                disabled={
                                                    updatingId === student._id
                                                }
                                                onChange={(e) =>
                                                    handleCategoryChange(
                                                        student._id,
                                                        e.target.value
                                                    )
                                                }
                                            >
                                                <option value="ONLINE">
                                                    ONLINE
                                                </option>
                                                <option value="PHYSICAL">
                                                    PHYSICAL
                                                </option>
                                            </select>

                                            {updatingId === student._id && (
                                                <small>Updating...</small>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {error && students.length > 0 && (
                    <p className="student-management-error">{error}</p>
                )}
            </main>
        </div>
    );
}

export default StudentManagement;
