
import { useCallback, useEffect, useMemo, useState } from "react";
import {
    BookOpen,
    Building2,
    Plus,
    Search,
    Pencil,
    Trash2,
    Power,
    LoaderCircle,
    RefreshCw,
    X,
    ChevronDown,
    GraduationCap,
} from "lucide-react";
import toast from "react-hot-toast";

import academicService from "../../services/academicService";

const inputClass =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20";

const EMPTY_COURSE = {
    name: "",
    code: "",
    is_active: true,
};

const EMPTY_DEPARTMENT = {
    name: "",
    code: "",
    education_level: "COLLEGE",
};

function getErrorMessage(error) {
    const data = error?.response?.data;

    if (!data) return error?.message || "Something went wrong.";
    if (typeof data === "string") return data;

    return Object.entries(data)
        .map(([field, messages]) => {
            const message = Array.isArray(messages)
                ? messages.join(", ")
                : typeof messages === "string"
                    ? messages
                    : JSON.stringify(messages);

            return `${field}: ${message}`;
        })
        .join("\n");
}

function StatusBadge({ active }) {
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                active
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-slate-100 text-slate-500"
            }`}
        >
            <span
                className={`h-1.5 w-1.5 rounded-full ${
                    active ? "bg-emerald-500" : "bg-slate-400"
                }`}
            />
            {active ? "Active" : "Inactive"}
        </span>
    );
}

function Modal({ title, description, onClose, children }) {
    useEffect(() => {
        const onKeyDown = (event) => {
            if (event.key === "Escape") onClose();
        };

        document.addEventListener("keydown", onKeyDown);
        document.body.style.overflow = "hidden";

        return () => {
            document.removeEventListener("keydown", onKeyDown);
            document.body.style.overflow = "";
        };
    }, [onClose]);

    return (
        <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 sm:items-center sm:p-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
            >
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
                    <div>
                        <h2 className="font-semibold text-slate-900">
                            {title}
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                            {description}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        aria-label="Close"
                    >
                        <X size={18} />
                    </button>
                </div>

                {children}
            </div>
        </div>
    );
}

function CourseModal({ course, onClose, onSave, saving }) {
    const [form, setForm] = useState(() => ({
        ...EMPTY_COURSE,
        ...(course || {}),
        name: course?.name || "",
        code: course?.code || "",
        is_active: course?.is_active ?? true,
    }));

    const update = (field, value) => {
        setForm((current) => ({ ...current, [field]: value }));
    };

    const submit = (event) => {
        event.preventDefault();

        if (!form.name.trim()) {
            toast.error("Course name is required.");
            return;
        }

        onSave({
            name: form.name.trim(),
            code: form.code.trim(),
            is_active: form.is_active,
        });
    };

    return (
        <Modal
            title={course ? "Edit course" : "Add course"}
            description="Manage an academic program available for College evaluations."
            onClose={onClose}
        >
            <form onSubmit={submit}>
                <div className="space-y-4 px-5 py-5">
                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                            Course name
                        </label>
                        <input
                            autoFocus
                            required
                            value={form.name}
                            onChange={(e) => update("name", e.target.value)}
                            placeholder="e.g. Bachelor of Science in Information Technology"
                            className={inputClass}
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                            Course code
                            <span className="ml-1 font-normal text-slate-400">
                                (optional)
                            </span>
                        </label>
                        <input
                            value={form.code || ""}
                            onChange={(e) => update("code", e.target.value)}
                            placeholder="e.g. BSIT"
                            className={inputClass}
                        />
                    </div>

                    {course && (
                        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 p-3">
                            <input
                                type="checkbox"
                                checked={form.is_active}
                                onChange={(e) =>
                                    update("is_active", e.target.checked)
                                }
                                className="h-4 w-4 accent-brand-600"
                            />
                            <span className="text-sm text-slate-700">
                                Course is active
                            </span>
                        </label>
                    )}
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                        Cancel
                    </button>

                    <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                    >
                        {saving && <LoaderCircle size={16} className="animate-spin" />}
                        {saving ? "Saving..." : course ? "Save changes" : "Create course"}
                    </button>
                </div>
            </form>
        </Modal>
    );
}

function DepartmentModal({ department, onClose, onSave, saving }) {
    const [form, setForm] = useState(() => ({
        ...EMPTY_DEPARTMENT,
        ...(department || {}),
        name: department?.name || "",
        code: department?.code || "",
        education_level: department?.education_level || "COLLEGE",
    }));

    const update = (field, value) => {
        setForm((current) => ({ ...current, [field]: value }));
    };

    const submit = (event) => {
        event.preventDefault();

        if (!form.name.trim() || !form.code.trim()) {
            toast.error("Department name and code are required.");
            return;
        }

        onSave({
            name: form.name.trim(),
            code: form.code.trim(),
            education_level: form.education_level,
        });
    };

    return (
        <Modal
            title={department ? "Edit department" : "Add department"}
            description="Create an organizational department for teachers."
            onClose={onClose}
        >
            <form onSubmit={submit}>
                <div className="space-y-4 px-5 py-5">
                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                            Department name
                        </label>
                        <input
                            autoFocus
                            required
                            value={form.name}
                            onChange={(e) => update("name", e.target.value)}
                            placeholder="e.g. College of Computer Studies"
                            className={inputClass}
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                            Department code
                        </label>
                        <input
                            required
                            value={form.code}
                            onChange={(e) => update("code", e.target.value)}
                            placeholder="e.g. CCS"
                            className={inputClass}
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                            Education division
                        </label>
                        <div className="relative">
                            <select
                                value={form.education_level}
                                onChange={(e) =>
                                    update("education_level", e.target.value)
                                }
                                className={`${inputClass} appearance-none pr-10`}
                            >
                                <option value="COLLEGE">College</option>
                                <option value="BASIC">Basic Education</option>
                            </select>
                            <ChevronDown
                                size={16}
                                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                            />
                        </div>
                    </div>
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                        Cancel
                    </button>

                    <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                    >
                        {saving && <LoaderCircle size={16} className="animate-spin" />}
                        {saving
                            ? "Saving..."
                            : department
                                ? "Save changes"
                                : "Create department"}
                    </button>
                </div>
            </form>
        </Modal>
    );
}

export default function AcademicsPage() {
    const [activeTab, setActiveTab] = useState("courses");
    const [courses, setCourses] = useState([]);
    const [departments, setDepartments] = useState([]);

    const [search, setSearch] = useState("");
    const [division, setDivision] = useState("ALL");
    const [courseStatus, setCourseStatus] = useState("ALL");

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [courseModal, setCourseModal] = useState(null);
    const [departmentModal, setDepartmentModal] = useState(null);

    const loadData = useCallback(async () => {
        setLoading(true);

        try {
            const [courseData, departmentData] = await Promise.all([
                academicService.getCourses(),
                academicService.getDepartments(),
            ]);

            setCourses(Array.isArray(courseData) ? courseData : []);
            setDepartments(Array.isArray(departmentData) ? departmentData : []);
        } catch (error) {
            toast.error(getErrorMessage(error) || "Unable to load academic records.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const filteredCourses = useMemo(() => {
        const query = search.trim().toLowerCase();

        return courses.filter((course) => {
            const matchesSearch =
                !query ||
                course.name?.toLowerCase().includes(query) ||
                course.code?.toLowerCase().includes(query);

            const matchesStatus =
                courseStatus === "ALL" ||
                (courseStatus === "ACTIVE" && course.is_active !== false) ||
                (courseStatus === "INACTIVE" && course.is_active === false);

            return matchesSearch && matchesStatus;
        });
    }, [courses, search, courseStatus]);

    const filteredDepartments = useMemo(() => {
        const query = search.trim().toLowerCase();

        return departments.filter((department) => {
            const matchesSearch =
                !query ||
                department.name?.toLowerCase().includes(query) ||
                department.code?.toLowerCase().includes(query);

            const matchesDivision =
                division === "ALL" || department.education_level === division;

            return matchesSearch && matchesDivision;
        });
    }, [departments, search, division]);

    const saveCourse = async (data) => {
        setSaving(true);

        try {
            if (courseModal?.id) {
                await academicService.updateCourse(courseModal.id, data);
                toast.success("Course updated.");
            } else {
                await academicService.createCourse(data);
                toast.success("Course created.");
            }

            setCourseModal(null);
            await loadData();
        } catch (error) {
            toast.error(getErrorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    const saveDepartment = async (data) => {
        setSaving(true);

        try {
            if (departmentModal?.id) {
                await academicService.updateDepartment(
                    departmentModal.id,
                    data
                );
                toast.success("Department updated.");
            } else {
                await academicService.createDepartment(data);
                toast.success("Department created.");
            }

            setDepartmentModal(null);
            await loadData();
        } catch (error) {
            toast.error(getErrorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    const toggleCourseStatus = async (course) => {
        const nextActive = course.is_active === false;

        const confirmed = window.confirm(
            nextActive
                ? `Activate ${course.name}? It will become available for new teacher assignments and evaluations.`
                : `Deactivate ${course.name}? It will no longer be available for new teacher assignments and evaluations. Existing evaluation history will be preserved.`
        );

        if (!confirmed) return;

        try {
            await academicService.updateCourse(course.id, {
                is_active: nextActive,
            });

            toast.success(nextActive ? "Course activated." : "Course deactivated.");
            await loadData();
        } catch (error) {
            toast.error(getErrorMessage(error));
        }
    };

    const deleteDepartment = async (department) => {
        const confirmed = window.confirm(
            `Delete ${department.name}?\n\nThis is only allowed when no teachers are assigned to this department.`
        );

        if (!confirmed) return;

        try {
            await academicService.deleteDepartment(department.id);
            toast.success("Department deleted.");
            await loadData();
        } catch (error) {
            toast.error(getErrorMessage(error));
        }
    };

    const activeCourses = courses.filter((course) => course.is_active !== false).length;
    const activeDepartments = departments.length;

    return (
        <div className="space-y-5 sm:space-y-6">
            {/* Page header */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                        Courses & Departments
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage academic programs and teacher organizational units.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() =>
                        activeTab === "courses"
                            ? setCourseModal({})
                            : setDepartmentModal({})
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
                >
                    <Plus size={17} />
                    {activeTab === "courses" ? "Add course" : "Add department"}
                </button>
            </div>

            {/* Summary */}
            <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                        <BookOpen size={20} />
                    </div>
                    <div>
                        <p className="text-xs text-slate-500">Active courses</p>
                        <p className="text-xl font-semibold text-slate-900">
                            {loading ? "–" : activeCourses}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                        <Building2 size={20} />
                    </div>
                    <div>
                        <p className="text-xs text-slate-500">Departments</p>
                        <p className="text-xl font-semibold text-slate-900">
                            {loading ? "–" : activeDepartments}
                        </p>
                    </div>
                </div>
            </div>

            {/* Main content */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                {/* Tabs */}
                <div className="flex border-b border-slate-200 px-4">
                    <button
                        type="button"
                        onClick={() => {
                            setActiveTab("courses");
                            setSearch("");
                        }}
                        className={`inline-flex items-center gap-2 border-b-2 px-4 py-3.5 text-sm font-medium transition ${
                            activeTab === "courses"
                                ? "border-brand-600 text-brand-700"
                                : "border-transparent text-slate-500 hover:text-slate-800"
                        }`}
                    >
                        <BookOpen size={17} />
                        Courses
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                            {courses.length}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setActiveTab("departments");
                            setSearch("");
                        }}
                        className={`inline-flex items-center gap-2 border-b-2 px-4 py-3.5 text-sm font-medium transition ${
                            activeTab === "departments"
                                ? "border-brand-600 text-brand-700"
                                : "border-transparent text-slate-500 hover:text-slate-800"
                        }`}
                    >
                        <Building2 size={17} />
                        Departments
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                            {departments.length}
                        </span>
                    </button>
                </div>

                {/* Toolbar */}
                <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center">
                    <div className="relative min-w-0 flex-1">
                        <Search
                            size={16}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={
                                activeTab === "courses"
                                    ? "Search courses or codes..."
                                    : "Search departments or codes..."
                            }
                            className={`${inputClass} pl-9`}
                        />
                    </div>

                    {activeTab === "courses" ? (
                        <select
                            value={courseStatus}
                            onChange={(e) => setCourseStatus(e.target.value)}
                            className={`${inputClass} sm:w-40`}
                        >
                            <option value="ALL">All courses</option>
                            <option value="ACTIVE">Active only</option>
                            <option value="INACTIVE">Inactive only</option>
                        </select>
                    ) : (
                        <select
                            value={division}
                            onChange={(e) => setDivision(e.target.value)}
                            className={`${inputClass} sm:w-48`}
                        >
                            <option value="ALL">All divisions</option>
                            <option value="COLLEGE">College</option>
                            <option value="BASIC">Basic Education</option>
                        </select>
                    )}

                    <button
                        type="button"
                        onClick={loadData}
                        disabled={loading}
                        title="Refresh"
                        aria-label="Refresh"
                        className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-3 py-2.5 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                    >
                        <RefreshCw
                            size={16}
                            className={loading ? "animate-spin" : ""}
                        />
                    </button>
                </div>

                {/* Loading */}
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-16">
                        <LoaderCircle size={25} className="animate-spin text-brand-600" />
                        <p className="mt-3 text-sm text-slate-500">
                            Loading academic records...
                        </p>
                    </div>
                ) : activeTab === "courses" ? (
                    /* Courses */
                    filteredCourses.length === 0 ? (
                        <div className="px-5 py-14 text-center">
                            <BookOpen size={26} className="mx-auto text-slate-300" />
                            <h3 className="mt-3 text-sm font-semibold text-slate-900">
                                No courses found
                            </h3>
                            <p className="mt-1 text-sm text-slate-500">
                                Add a course or change your search.
                            </p>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100">
                            {filteredCourses.map((course) => (
                                <div
                                    key={course.id}
                                    className="flex items-center gap-3 px-4 py-4 transition hover:bg-slate-50 sm:px-5"
                                >
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                                        <GraduationCap size={20} />
                                    </div>

                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold text-slate-900">
                                            {course.name}
                                        </p>
                                        <div className="mt-1 flex flex-wrap items-center gap-2">
                                            {course.code && (
                                                <span className="text-xs text-slate-500">
                                                    {course.code}
                                                </span>
                                            )}
                                            <StatusBadge active={course.is_active !== false} />
                                        </div>
                                    </div>

                                    <div className="flex shrink-0 items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => setCourseModal(course)}
                                            title="Edit course"
                                            aria-label={`Edit ${course.name}`}
                                            className="rounded-lg p-2 text-slate-500 hover:bg-brand-50 hover:text-brand-700"
                                        >
                                            <Pencil size={17} />
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => toggleCourseStatus(course)}
                                            title={course.is_active === false ? "Activate course" : "Deactivate course"}
                                            aria-label={course.is_active === false ? "Activate course" : "Deactivate course"}
                                            className={`rounded-lg p-2 ${
                                                course.is_active === false
                                                    ? "text-emerald-600 hover:bg-emerald-50"
                                                    : "text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                                            }`}
                                        >
                                            <Power size={17} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )
                ) : (
                    /* Departments */
                    filteredDepartments.length === 0 ? (
                        <div className="px-5 py-14 text-center">
                            <Building2 size={26} className="mx-auto text-slate-300" />
                            <h3 className="mt-3 text-sm font-semibold text-slate-900">
                                No departments found
                            </h3>
                            <p className="mt-1 text-sm text-slate-500">
                                Add a department or change your filters.
                            </p>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100">
                            {filteredDepartments.map((department) => (
                                <div
                                    key={department.id}
                                    className="flex items-center gap-3 px-4 py-4 transition hover:bg-slate-50 sm:px-5"
                                >
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                                        <Building2 size={19} />
                                    </div>

                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold text-slate-900">
                                            {department.name}
                                        </p>
                                        <div className="mt-1 flex flex-wrap items-center gap-2">
                                            <span className="text-xs text-slate-500">
                                                {department.code}
                                            </span>
                                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                                                {department.education_level_display ||
                                                    (department.education_level === "COLLEGE"
                                                        ? "College"
                                                        : "Basic Education")}
                                            </span>
                                            <span className="text-xs text-slate-400">
                                                {department.teacher_count ?? 0} teachers
                                            </span>
                                        </div>
                                    </div>

                                    <div className="flex shrink-0 items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => setDepartmentModal(department)}
                                            title="Edit department"
                                            aria-label={`Edit ${department.name}`}
                                            className="rounded-lg p-2 text-slate-500 hover:bg-brand-50 hover:text-brand-700"
                                        >
                                            <Pencil size={17} />
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => deleteDepartment(department)}
                                            title="Delete department"
                                            aria-label={`Delete ${department.name}`}
                                            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
                                        >
                                            <Trash2 size={17} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )
                )}
            </div>

            {courseModal && (
                <CourseModal
                    course={courseModal.id ? courseModal : null}
                    onClose={() => setCourseModal(null)}
                    onSave={saveCourse}
                    saving={saving}
                />
            )}

            {departmentModal && (
                <DepartmentModal
                    department={departmentModal.id ? departmentModal : null}
                    onClose={() => setDepartmentModal(null)}
                    onSave={saveDepartment}
                    saving={saving}
                />
            )}
        </div>
    );
}
