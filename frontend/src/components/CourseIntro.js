import React, { useCallback, useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";

import "../styles/CourseIntro.css";
import logo from "../assests/Sangeetalaya_logo.png";
import CheckoutModal from "./checkoutmodal";

const API = process.env.REACT_APP_API_URL || "http://localhost:5000";

const getToken = () => localStorage.getItem("token");

const getStoredUser = () => {
    try {
        return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
        return {};
    }
};

const getRole = () => {
    const user = getStoredUser();
    return String(user.role || localStorage.getItem("role") || "").toUpperCase();
};

const authConfig = () => ({
    headers: {
        Authorization: `Bearer ${getToken()}`
    }
});

const getId = (value) => {
    if (!value) return "";
    if (typeof value === "string") return value;
    return String(value._id || value.id || "");
};

const getBatchCourseId = (batch) => getId(batch.courseId);

const getStudentName = (student) => {
    if (!student) return "Unknown student";
    if (typeof student === "string") return student;
    return student.name || student.email || "Unknown student";
};

const initialCreateForm = {
    name: "",
    description: "",
    schedule: "",
    price: "",
    maxCapacity: 5,
    teacherId: "",
    studentIds: []
};

export default function CourseIntro() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [course, setCourse] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [userRole, setUserRole] = useState(getRole());
    const [hasAccess, setHasAccess] = useState(false);
    const [showCheckout, setShowCheckout] = useState(false);

    const [batches, setBatches] = useState([]);
    const [liveClasses, setLiveClasses] = useState([]);
    const [batchLoading, setBatchLoading] = useState(false);
    const [batchError, setBatchError] = useState("");

    const [students, setStudents] = useState([]);
    const [teachers, setTeachers] = useState([]);

    const [showCreateForm, setShowCreateForm] = useState(false);
    const [createForm, setCreateForm] = useState(initialCreateForm);

    const [editingBatchId, setEditingBatchId] = useState("");
    const [editForm, setEditForm] = useState({});
    const [rosterBatchId, setRosterBatchId] = useState("");
    const [newStudentSelections, setNewStudentSelections] = useState({});

    const [saving, setSaving] = useState(false);

    const isAdmin = userRole === "ADMIN";
    const isTeacher = userRole === "TEACHER";
    const isManager = isAdmin || isTeacher;
    const isStudent = userRole === "STUDENT";

    const loadBatchData = useCallback(async (showLoader = false) => {
        const token = getToken();
        const role = getRole();

        if (!token || !["ADMIN", "TEACHER", "STUDENT"].includes(role)) {
            setBatches([]);
            setLiveClasses([]);
            return;
        }

        if (showLoader) setBatchLoading(true);

        try {
            const batchUrl = role === "STUDENT"
                ? `${API}/api/live/my-batches`
                : `${API}/api/batches`;

            const [batchResponse, liveResponse] = await Promise.all([
                axios.get(batchUrl, authConfig()),
                axios.get(`${API}/api/live/active`, authConfig())
            ]);

            const receivedBatches = batchResponse.data?.batches || [];
            const receivedClasses = liveResponse.data?.classes || [];

            const courseBatches = receivedBatches.filter(
                (batch) => getBatchCourseId(batch) === String(id)
            );

            const courseBatchIds = new Set(
                courseBatches.map((batch) => getId(batch._id))
            );

            const courseClasses = receivedClasses.filter((liveClass) =>
                courseBatchIds.has(getId(liveClass.batchId))
            );

            setBatches(courseBatches);
            setLiveClasses(courseClasses);
            setBatchError("");
        } catch (err) {
            console.error("Batch loading error:", err);
            setBatchError(
                err.response?.data?.error || "Unable to load batches."
            );
        } finally {
            if (showLoader) setBatchLoading(false);
        }
    }, [id]);

    const loadManagerOptions = useCallback(async () => {
        const role = getRole();

        if (!["ADMIN", "TEACHER"].includes(role) || !getToken()) return;

        try {
            const requests = [
                axios.get(`${API}/api/users/students`, authConfig())
            ];

            if (role === "ADMIN") {
                requests.push(
                    axios.get(`${API}/api/batches/teachers`, authConfig())
                );
            }

            const responses = await Promise.all(requests);

            setStudents(responses[0].data?.students || []);
            setTeachers(
                role === "ADMIN"
                    ? responses[1]?.data?.teachers || []
                    : []
            );
        } catch (err) {
            console.error("Manager options loading error:", err);
            setBatchError(
                err.response?.data?.error ||
                "Unable to load registered students or teachers."
            );
        }
    }, []);

    useEffect(() => {
        let mounted = true;

        const loadPage = async () => {
            setLoading(true);
            setError("");

            const role = getRole();
            setUserRole(role);

            try {
                const courseResponse = await axios.get(
                    `${API}/api/courses/${id}`
                );

                if (!mounted) return;

                setCourse(courseResponse.data);

                if (role === "STUDENT" && getToken()) {
                    try {
                        const accessResponse = await axios.get(
                            `${API}/api/payments/access/${id}`,
                            authConfig()
                        );

                        if (mounted) {
                            setHasAccess(
                                Boolean(accessResponse.data?.hasAccess)
                            );
                        }
                    } catch (accessError) {
                        console.error("Course purchase access check:", accessError);

                        if (mounted) setHasAccess(false);
                    }
                } else {
                    setHasAccess(false);
                }

                if (mounted) {
                    await loadBatchData(true);
                    await loadManagerOptions();
                }
            } catch (err) {
                console.error("Course loading error:", err);

                if (mounted) {
                    setError(
                        err.response?.data?.error ||
                        "Unable to load course details."
                    );
                }
            } finally {
                if (mounted) setLoading(false);
            }
        };

        loadPage();

        return () => {
            mounted = false;
        };
    }, [id, loadBatchData, loadManagerOptions]);

    useEffect(() => {
        if (!getToken() || (!isManager && !isStudent)) return undefined;

        const interval = setInterval(() => {
            loadBatchData(false);
        }, 10000);

        return () => clearInterval(interval);
    }, [isManager, isStudent, loadBatchData]);

    const getLiveClassForBatch = (batchId) => {
        return liveClasses.find(
            (liveClass) => getId(liveClass.batchId) === getId(batchId)
        );
    };

    const handleCreateBatch = async (event) => {
        event.preventDefault();

        const price = Number(createForm.price);
        const maxCapacity = Number(createForm.maxCapacity);

        if (!createForm.name.trim()) {
            setBatchError("Please enter a batch name.");
            return;
        }

        /*if (!Number.isFinite(price) || price <= 0) {
            setBatchError("Batch price must be greater than zero.");
            return;
        }
        */
       // TC-05: Allow free batches with a price of zero
        if (!Number.isFinite(price) || price < 0) {
          setBatchError("Batch price must be zero or greater.");
          return;
        }

        if (!Number.isInteger(maxCapacity) || maxCapacity < 1) {
            setBatchError("Batch capacity must be at least 1.");
            return;
        }

        if (isAdmin && !createForm.teacherId) {
            setBatchError("Please assign a teacher to this batch.");
            return;
        }

        setSaving(true);
        setBatchError("");

        try {
            const payload = {
                name: createForm.name.trim(),
                description: createForm.description.trim(),
                schedule: createForm.schedule.trim(),
                price,
                maxCapacity,
                courseId: id,
                studentIds: createForm.studentIds
            };

            if (isAdmin) {
                payload.teacherId = createForm.teacherId;
            }

            await axios.post(
                `${API}/api/batches`,
                payload,
                authConfig()
            );

            setCreateForm(initialCreateForm);
            setShowCreateForm(false);

            await loadBatchData(true);
        } catch (err) {
            console.error("Create batch error:", err);
            setBatchError(
                err.response?.data?.error || "Unable to create batch."
            );
        } finally {
            setSaving(false);
        }
    };

    const startEditing = (batch) => {
        setEditingBatchId(getId(batch._id));
        setEditForm({
            name: batch.name || "",
            description: batch.description || "",
            schedule: batch.schedule || "",
            price: batch.price ?? "",
            maxCapacity: batch.maxCapacity ?? 5
        });
        setRosterBatchId("");
    };

    const handleSaveEdit = async (batchId) => {
        const price = Number(editForm.price);
        const maxCapacity = Number(editForm.maxCapacity);

        if (!editForm.name?.trim()) {
            setBatchError("Batch name is required.");
            return;
        }
        /*
        if (!Number.isFinite(price) || price <= 0) {
            setBatchError("Batch price must be greater than zero.");
            return;
        }
        */

        // TC-05: Allow editing a batch to a free price
        if (!Number.isFinite(price) || price < 0) {
          setBatchError("Batch price must be zero or greater.");
          return;
        }

        if (!Number.isInteger(maxCapacity) || maxCapacity < 1) {
            setBatchError("Batch capacity must be at least 1.");
            return;
        }

        setSaving(true);
        setBatchError("");

        try {
            await axios.patch(
                `${API}/api/batches/${batchId}`,
                {
                    name: editForm.name.trim(),
                    description: editForm.description.trim(),
                    schedule: editForm.schedule.trim(),
                    price,
                    maxCapacity
                },
                authConfig()
            );

            setEditingBatchId("");
            await loadBatchData(true);
        } catch (err) {
            console.error("Update batch error:", err);
            setBatchError(
                err.response?.data?.error || "Unable to update batch."
            );
        } finally {
            setSaving(false);
        }
    };

    const handleAddStudent = async (batchId) => {
        const studentId = newStudentSelections[batchId];

        if (!studentId) {
            setBatchError("Please select a student first.");
            return;
        }

        setSaving(true);
        setBatchError("");

        try {
            await axios.post(
                `${API}/api/batches/${batchId}/students`,
                { studentIds: [studentId] },
                authConfig()
            );

            setNewStudentSelections((previous) => ({
                ...previous,
                [batchId]: ""
            }));

            await loadBatchData(true);
        } catch (err) {
            console.error("Add student error:", err);
            setBatchError(
                err.response?.data?.error || "Unable to add student."
            );
        } finally {
            setSaving(false);
        }
    };

    const handleRemoveStudent = async (batchId, studentId) => {
        if (!window.confirm("Remove this student from the batch?")) return;

        setSaving(true);
        setBatchError("");

        try {
            await axios.delete(
                `${API}/api/batches/${batchId}/students/${studentId}`,
                authConfig()
            );

            await loadBatchData(true);
        } catch (err) {
            console.error("Remove student error:", err);
            setBatchError(
                err.response?.data?.error || "Unable to remove student."
            );
        } finally {
            setSaving(false);
        }
    };

    const handleDeactivateBatch = async (batch) => {
        const batchId = getId(batch._id);

        if (batch.active && !window.confirm(
            `Deactivate "${batch.name}"? Its existing records will be preserved.`
        )) {
            return;
        }

        setSaving(true);
        setBatchError("");

        try {
            if (batch.active) {
                await axios.patch(
                    `${API}/api/batches/${batchId}/deactivate`,
                    {},
                    authConfig()
                );
            } else {
                await axios.patch(
                    `${API}/api/batches/${batchId}`,
                    { active: true },
                    authConfig()
                );
            }

            await loadBatchData(true);
        } catch (err) {
            console.error("Batch status update error:", err);
            setBatchError(
                err.response?.data?.error ||
                "Unable to update batch status."
            );
        } finally {
            setSaving(false);
        }
    };

    const handleStartClass = async (batchId) => {
        setBatchError("");

        try {
            const response = await axios.post(
                `${API}/api/live/start`,
                { batchId },
                authConfig()
            );

            const liveClass = response.data?.liveClass || response.data?.class;
            const liveClassId =
                getId(liveClass) ||
                response.data?.liveClassId ||
                response.data?.id;

            if (!liveClassId) {
                throw new Error("The server did not return a live class ID.");
            }

            navigate(`/live/${liveClassId}`);
        } catch (err) {
            console.error("Start class error:", err);
            setBatchError(
                err.response?.data?.error ||
                err.message ||
                "Unable to start the live class."
            );
        }
    };

    const handleEndClass = async (liveClassId) => {
        if (!window.confirm("Are you sure you want to end this live class?")) {
            return;
        }

        setBatchError("");

        try {
            await axios.post(
                `${API}/api/live/${liveClassId}/end`,
                {},
                authConfig()
            );

            await loadBatchData(true);
        } catch (err) {
            console.error("End class error:", err);
            setBatchError(
                err.response?.data?.error || "Unable to end the live class."
            );
        }
    };

    const handleJoinClass = (liveClassId) => {
        navigate(`/live/${liveClassId}`);
    };

    if (loading) {
        return (
            <div className="course-intro-container">
                <p>Loading course...</p>
            </div>
        );
    }

    if (error || !course) {
        return (
            <div className="course-intro-container">
                <button onClick={() => navigate(-1)}>← Back</button>
                <p>{error || "Course not found."}</p>
            </div>
        );
    }

    const courseTitle = course.title || course.name || "Course";
    const coursePrice = Number(course.price || 0);

    return (
        <div className="course-intro-container">
            <nav className="course-navbar">
                <div className="course-navbar-brand">
                    <img src={logo} alt="Sangeetalaya" />
                    <span>Sangeetalaya</span>
                </div>

                <button
                    type="button"
                    className="back-button"
                    onClick={() => navigate(-1)}
                >
                    ← Back
                </button>
            </nav>

            <main className="course-intro-content">
                <section className="course-detail-section">
                    <div className="course-thumbnail">
                        {course.thumbnail ? (
                            <img
                                src={course.thumbnail}
                                alt={courseTitle}
                            />
                        ) : (
                            <div className="course-thumbnail-placeholder">
                                ♫
                            </div>
                        )}
                    </div>

                    <div className="course-detail-info">
                        <p className="course-category">
                            {course.category || "Music"}
                        </p>

                        <h1>{courseTitle}</h1>

                        <p className="course-description">
                            {course.description || "Explore this course on Sangeetalaya."}
                        </p>

                        <div className="course-meta">
                            {course.instructor?.name && (
                                <span>
                                    Instructor: {course.instructor.name}
                                </span>
                            )}

                            {course.createdBy?.name && (
                                <span>
                                    Created by: {course.createdBy.name}
                                </span>
                            )}

                            {Array.isArray(course.lessons) && (
                                <span>
                                    {course.lessons.length} lessons
                                </span>
                            )}
                        </div>

                        {isStudent && !hasAccess && (
                            <div className="course-purchase-section">
                                <h3>Course access</h3>
                                <p>
                                    Purchase this course to access its course
                                    content. Your assigned batch live classes
                                    are shown separately below.
                                </p>

                                <div className="course-price">
                                    ₹{coursePrice}
                                </div>

                                <button
                                    type="button"
                                    className="purchase-button"
                                    onClick={() => setShowCheckout(true)}
                                >
                                    Purchase Course
                                </button>
                            </div>
                        )}

                        {isStudent && hasAccess && (
                            <div className="course-access-message">
                                <p>Course purchase access is active.</p>
                            </div>
                        )}
                    </div>
                </section>

                {(isStudent || isManager) && (
                    <section className="batch-section">
                        <div className="batch-section-heading">
                            <div>
                                <h2>
                                    {isManager ? "Course Batch Management" : "My Batches"}
                                </h2>

                                <p>
                                    {isManager
                                        ? "Create and manage batches, assign students, and control live classes."
                                        : "Your assigned batches and their live classes appear here."}
                                </p>
                            </div>

                            {isManager && (
                                <button
                                    type="button"
                                    className="create-batch-button"
                                    onClick={() => {
                                        setShowCreateForm((value) => !value);
                                        setBatchError("");
                                    }}
                                >
                                    {showCreateForm ? "Cancel" : "+ Create Batch"}
                                </button>
                            )}
                        </div>

                        {batchError && (
                            <div className="batch-error">
                                {batchError}
                            </div>
                        )}

                        {isManager && showCreateForm && (
    <form
        className="batch-management-form batch-create-form"
        onSubmit={handleCreateBatch}
    >
        <div className="batch-form-header">
            <div>
                <span className="batch-form-eyebrow">NEW BATCH</span>
                <h3>Create a new batch</h3>
                <p>
                    Set up the batch details and choose who will
                    manage and attend it.
                </p>
            </div>
            <span className="batch-form-required-note">
                * Required fields
            </span>
        </div>

        {/* SECTION 01: BATCH INFORMATION */}
        <section
            className="batch-form-section"
            aria-labelledby="create-batch-information"
        >
            <div className="batch-form-section-heading">
                <span className="batch-form-step">01</span>
                <div>
                    <h4 id="create-batch-information">
                        Batch information
                    </h4>
                    <p>
                        Give this batch a clear name and optional details.
                    </p>
                </div>
            </div>

            <div className="batch-form-fields">
                <label className="batch-form-field batch-form-field-full">
                    <span>
                        Batch name <span className="batch-required">*</span>
                    </span>
                    <input
                        type="text"
                        value={createForm.name}
                        placeholder="e.g. Beginner Vocal - Batch 2"
                        onChange={(event) =>
                            setCreateForm((previous) => ({
                                ...previous,
                                name: event.target.value
                            }))
                        }
                        required
                    />
                    <small>
                        Use a name that students can easily recognise.
                    </small>
                </label>

                <label className="batch-form-field batch-form-field-full">
                    <span>Description</span>
                    <textarea
                        value={createForm.description}
                        placeholder="Optional batch description"
                        onChange={(event) =>
                            setCreateForm((previous) => ({
                                ...previous,
                                description: event.target.value
                            }))
                        }
                    />
                </label>

                <label className="batch-form-field batch-form-field-full">
                    <span>Schedule</span>
                    <input
                        type="text"
                        value={createForm.schedule}
                        placeholder="e.g. Monday and Wednesday, 5 PM"
                        onChange={(event) =>
                            setCreateForm((previous) => ({
                                ...previous,
                                schedule: event.target.value
                            }))
                        }
                    />
                    <small>
                        You can update the schedule later.
                    </small>
                </label>
            </div>
        </section>

        {/* SECTION 02: BATCH SETTINGS */}
        <section
            className="batch-form-section"
            aria-labelledby="create-batch-settings"
        >
            <div className="batch-form-section-heading">
                <span className="batch-form-step">02</span>
                <div>
                    <h4 id="create-batch-settings">Batch settings</h4>
                    <p>
                        Set the batch price and maximum student capacity.
                    </p>
                </div>
            </div>

            <div className="batch-form-fields batch-form-fields-two">
                <label className="batch-form-field">
                    <span>
                        Batch price (₹){" "}
                        <span className="batch-required">*</span>
                    </span>
                    <input
                        type="number"
                        /* Old minimum: min="1" — preserved for TC-05 */
                        min="0"
                        step="1"
                        value={createForm.price}
                        placeholder="Enter amount"
                        onChange={(event) =>
                            setCreateForm((previous) => ({
                                ...previous,
                                price: event.target.value
                            }))
                        }
                        required
                    />
                    {/*<small>Enter an amount greater than zero.</small>*/}
                    <small>Enter 0 for a free batch, or a positive amount for a paid batch.</small>
                </label>

                <label className="batch-form-field">
                    <span>
                        Maximum students{" "}
                        <span className="batch-required">*</span>
                    </span>
                    <input
                        type="number"
                        min="1"
                        step="1"
                        value={createForm.maxCapacity}
                        onChange={(event) =>
                            setCreateForm((previous) => ({
                                ...previous,
                                maxCapacity: event.target.value
                            }))
                        }
                        required
                    />
                    <small>
                        Maximum students allowed in this batch.
                    </small>
                </label>
            </div>
        </section>

        {/* SECTION 03: ASSIGNMENTS */}
        <section
            className="batch-form-section"
            aria-labelledby="create-batch-assignments"
        >
            <div className="batch-form-section-heading">
                <span className="batch-form-step">03</span>
                <div>
                    <h4 id="create-batch-assignments">Assignments</h4>
                    <p>
                        Choose the teacher and students for this batch.
                    </p>
                </div>
            </div>

            <div className="batch-form-fields">
                {isAdmin && (
                    <label className="batch-form-field batch-form-field-full">
                        <span>
                            Assign teacher{" "}
                            <span className="batch-required">*</span>
                        </span>
                        <select
                            value={createForm.teacherId}
                            onChange={(event) =>
                                setCreateForm((previous) => ({
                                    ...previous,
                                    teacherId: event.target.value
                                }))
                            }
                            required
                        >
                            <option value="">Select teacher</option>
                            {teachers.map((teacher) => (
                                <option
                                    key={teacher._id}
                                    value={teacher._id}
                                >
                                    {teacher.name} ({teacher.email})
                                </option>
                            ))}
                        </select>
                    </label>
                )}

{/* OLD TC-02 STUDENT SELECTION - PRESERVED
    This native multiple-select required keyboard interaction.

                <label className="batch-form-field batch-form-field-full">
                    <span>
                        Assign students{" "}
                        <span className="batch-form-optional">
                            (Optional)
                        </span>
                    </span>
                    <select
                        multiple
                        size={5}
                        value={createForm.studentIds}
                        onChange={(event) => {
                            const selected = Array.from(
                                event.target.selectedOptions
                            ).map((option) => option.value);

                            setCreateForm((previous) => ({
                                ...previous,
                                studentIds: selected
                            }));
                        }}
                    >
                        {students.map((student) => (
                            <option
                                key={student._id}
                                value={student._id}
                            >
                                {student.name} ({student.email})
                            </option>
                        ))}
                    </select>
                    <small>
                        Hold Ctrl while selecting multiple students.
                        Touch-friendly selection will be handled in TC-03.
                    </small>
                </label>

                */}

{/* NEW TC-03 TOUCH-FRIENDLY STUDENT SELECTION */}
                <div className="batch-form-field batch-form-field-full student-selection-field">
    <span>
        Assign students{" "}
        <span className="batch-form-optional">(Optional)</span>
    </span>

    <p className="student-selection-help">
        Tap a student's checkbox to select or deselect them.
        You can select multiple students.
    </p>

    <div className="student-selection-summary">
        {createForm.studentIds.length} of {students.length} students selected
    </div>

    <div className="student-selection-list">
        {students.length === 0 ? (
            <p className="student-selection-empty">
                No registered students available.
            </p>
        ) : (
            students.map((student) => {
                const studentId = String(student._id);
                const isSelected =
                    createForm.studentIds.includes(studentId);

                return (
                    <label
                        key={studentId}
                        className={`student-selection-item ${
                            isSelected ? "selected" : ""
                        }`}
                    >
                        <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(event) => {
                                const checked = event.target.checked;

                                setCreateForm((previous) => ({
                                    ...previous,
                                    studentIds: checked
                                        ? [
                                            ...previous.studentIds,
                                            studentId
                                        ]
                                        : previous.studentIds.filter(
                                            (selectedId) =>
                                                selectedId !== studentId
                                        )
                                }));
                            }}
                        />

                        <span className="student-selection-details">
                            <strong>{student.name}</strong>
                            <small>{student.email}</small>
                        </span>
                    </label>
                );
            })
        )}
    </div>
</div>


            </div>
        </section>

        <div className="batch-form-actions">
            <button
                type="submit"
                disabled={saving}
            >
                {saving ? "Creating..." : "Create Batch"}
            </button>

            <button
                type="button"
                onClick={() => {
                    setShowCreateForm(false);
                    setCreateForm(initialCreateForm);
                }}
                disabled={saving}
            >
                Cancel
            </button>
        </div>
    </form>
)}

                        {batchLoading ? (
                            <p>Loading batches...</p>
                        ) : batches.length === 0 ? (
                            <div className="no-batches-message">
                                {isManager
                                    ? "No batches have been created for this course yet."
                                    : "You have not been assigned to an active batch for this course yet."}
                            </div>
                        ) : (
                            <div className="batch-grid">
                                {batches.map((batch) => {
                                    const batchId = getId(batch._id);
                                    const liveClass = getLiveClassForBatch(batchId);
                                    const isLive = liveClass?.status === "LIVE";
                                    const isInactive = batch.active === false;
                                    const assignedStudents = Array.isArray(batch.studentIds)
                                        ? batch.studentIds
                                        : [];

                                    const assignedIds = new Set(
                                        assignedStudents.map((student) => getId(student))
                                    );

                                    const availableStudents = students.filter(
                                        (student) => !assignedIds.has(getId(student._id))
                                    );

                                    const isEditing = editingBatchId === batchId;
                                    const isManagingRoster = rosterBatchId === batchId;

                                    return (
                                        <article
                                            className="batch-card"
                                            key={batchId}
                                        >
                                            <div className="batch-card-header">
                                                <div>
                                                    <h3>{batch.name}</h3>
                                                    <span className={
                                                        isInactive
                                                            ? "batch-status inactive"
                                                            : "batch-status active"
                                                    }>
                                                        {isInactive ? "Inactive" : "Active"}
                                                    </span>
                                                </div>
                                            </div>

                                            {batch.description && (
                                                <p>{batch.description}</p>
                                            )}

                                            <div className="batch-card-details">
                                                {batch.schedule && (
                                                    <p>
                                                        <strong>Schedule:</strong>{" "}
                                                        {batch.schedule}
                                                    </p>
                                                )}

                                                <p>
                                                    <strong>Price:</strong>{" "}
                                                    ₹{batch.price ?? 0}
                                                </p>

                                                <p>
                                                    <strong>Capacity:</strong>{" "}
                                                    {assignedStudents.length} / {batch.maxCapacity || 0}
                                                </p>

                                                {batch.teacherId && (
                                                    <p>
                                                        <strong>Teacher:</strong>{" "}
                                                        {typeof batch.teacherId === "object"
                                                            ? batch.teacherId.name
                                                            : "Assigned"}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="batch-live-status">
                                                {isLive ? (
                                                    <span className="live-indicator">
                                                        ● Live now
                                                    </span>
                                                ) : (
                                                    <span>
                                                        {isInactive
                                                            ? "Batch inactive"
                                                            : "No live class running"}
                                                    </span>
                                                )}
                                            </div>

                                            {isStudent && !isInactive && (
                                                <div className="batch-actions">
                                                    {isLive ? (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleJoinClass(getId(liveClass._id))
                                                            }
                                                        >
                                                            Join Live Class
                                                        </button>
                                                    ) : (
                                                        <p>
                                                            Your teacher has not started
                                                            this batch's live class yet.
                                                        </p>
                                                    )}
                                                </div>
                                            )}

                                            {isManager && (
                                                <div className="batch-actions">
                                                    {!isInactive && (
                                                        <>
                                                            {isLive ? (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            handleStartClass(batchId)
                                                                        }
                                                                    >
                                                                        Resume Class
                                                                    </button>

                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            handleEndClass(getId(liveClass._id))
                                                                        }
                                                                    >
                                                                        End Class
                                                                    </button>
                                                                </>
                                                            ) : (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        handleStartClass(batchId)
                                                                    }
                                                                >
                                                                    Start Live Class
                                                                </button>
                                                            )}
                                                        </>
                                                    )}

                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            if (isEditing) {
                                                                setEditingBatchId("");
                                                            } else {
                                                                startEditing(batch);
                                                            }
                                                        }}
                                                    >
                                                        {isEditing ? "Close Edit" : "Edit Batch"}
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setRosterBatchId(
                                                                isManagingRoster ? "" : batchId
                                                            )
                                                        }
                                                    >
                                                        {isManagingRoster
                                                            ? "Close Students"
                                                            : "Manage Students"}
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleDeactivateBatch(batch)
                                                        }
                                                        disabled={saving}
                                                    >
                                                        {isInactive ? "Reactivate" : "Deactivate"}
                                                    </button>
                                                </div>
                                            )}

                                            {isManager && isEditing && (
                                                <div className="batch-editor">
                                                    <h4>Edit batch details</h4>

                                                    <label>
                                                        Batch name
                                                        <input
                                                            type="text"
                                                            value={editForm.name || ""}
                                                            onChange={(event) =>
                                                                setEditForm((previous) => ({
                                                                    ...previous,
                                                                    name: event.target.value
                                                                }))
                                                            }
                                                        />
                                                    </label>

                                                    <label>
                                                        Description
                                                        <textarea
                                                            value={editForm.description || ""}
                                                            onChange={(event) =>
                                                                setEditForm((previous) => ({
                                                                    ...previous,
                                                                    description: event.target.value
                                                                }))
                                                            }
                                                        />
                                                    </label>

                                                    <label>
                                                        Schedule
                                                        <input
                                                            type="text"
                                                            value={editForm.schedule || ""}
                                                            onChange={(event) =>
                                                                setEditForm((previous) => ({
                                                                    ...previous,
                                                                    schedule: event.target.value
                                                                }))
                                                            }
                                                        />
                                                    </label>

                                                    <div className="batch-form-row">
                                                        <label>
                                                            Price (₹)
                                                            <input
                                                                type="number"
                                                                /* Old minimum: min="1" — preserved for TC-05 */
                                                                min="0"
                                                                value={editForm.price}
                                                                onChange={(event) =>
                                                                    setEditForm((previous) => ({
                                                                        ...previous,
                                                                        price: event.target.value
                                                                    }))
                                                                }
                                                            />
                                                        </label>

                                                        <label>
                                                            Maximum students
                                                            <input
                                                                type="number"
                                                                min="1"
                                                                step="1"
                                                                value={editForm.maxCapacity}
                                                                onChange={(event) =>
                                                                    setEditForm((previous) => ({
                                                                        ...previous,
                                                                        maxCapacity: event.target.value
                                                                    }))
                                                                }
                                                            />
                                                        </label>
                                                    </div>

                                                    <div className="batch-form-actions">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSaveEdit(batchId)}
                                                            disabled={saving}
                                                        >
                                                            {saving ? "Saving..." : "Save Changes"}
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() => setEditingBatchId("")}
                                                            disabled={saving}
                                                        >
                                                            Cancel
                                                        </button>
                                                    </div>
                                                </div>
                                            )}

                                            {isManager && isManagingRoster && (
                                                <div className="batch-roster">
                                                    <h4>Assigned students</h4>

                                                    <div className="batch-add-student">
                                                        <select
                                                            value={newStudentSelections[batchId] || ""}
                                                            onChange={(event) =>
                                                                setNewStudentSelections((previous) => ({
                                                                    ...previous,
                                                                    [batchId]: event.target.value
                                                                }))
                                                            }
                                                        >
                                                            <option value="">
                                                                Select registered student
                                                            </option>

                                                            {availableStudents.map((student) => (
                                                                <option
                                                                    key={student._id}
                                                                    value={student._id}
                                                                >
                                                                    {student.name} ({student.email})
                                                                </option>
                                                            ))}
                                                        </select>

                                                        <button
                                                            type="button"
                                                            onClick={() => handleAddStudent(batchId)}
                                                            disabled={
                                                                saving ||
                                                                isInactive ||
                                                                !newStudentSelections[batchId]
                                                            }
                                                        >
                                                            Add Student
                                                        </button>
                                                    </div>

                                                    {assignedStudents.length === 0 ? (
                                                        <p>No students assigned yet.</p>
                                                    ) : (
                                                        <ul>
                                                            {assignedStudents.map((student, index) => {
                                                                const studentId = getId(student);

                                                                return (
                                                                    <li key={studentId || index}>
                                                                        <span>
                                                                            {getStudentName(student)}
                                                                            {student?.email
                                                                                ? ` (${student.email})`
                                                                                : ""}
                                                                        </span>

                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                handleRemoveStudent(
                                                                                    batchId,
                                                                                    studentId
                                                                                )
                                                                            }
                                                                            disabled={saving || isInactive}
                                                                        >
                                                                            Remove
                                                                        </button>
                                                                    </li>
                                                                );
                                                            })}
                                                        </ul>
                                                    )}
                                                </div>
                                            )}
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
