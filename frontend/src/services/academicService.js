
import api from "./api";

const academicService = {
  // Departments
  async getDepartments(educationLevel = "") {
    const response = await api.get("/admin/departments/", {
      params: educationLevel
        ? { education_level: educationLevel }
        : {},
    });

    return Array.isArray(response.data)
      ? response.data
      : response.data.results || [];
  },

  async createDepartment(data) {
    const response = await api.post("/admin/departments/", data);
    return response.data;
  },

  async updateDepartment(id, data) {
    const response = await api.patch(`/admin/departments/${id}/`, data);
    return response.data;
  },

  async deleteDepartment(id) {
    const response = await api.delete(`/admin/departments/${id}/`);
    return response.data;
  },

  // Courses
  async getCourses() {
    const response = await api.get("/admin/courses/");

    return Array.isArray(response.data)
      ? response.data
      : response.data.results || [];
  },

  async createCourse(data) {
    const response = await api.post("/admin/courses/", data);
    return response.data;
  },

  async updateCourse(id, data) {
    const response = await api.patch(`/admin/courses/${id}/`, data);
    return response.data;
  },

  async deleteCourse(id) {
    const response = await api.delete(`/admin/courses/${id}/`);
    return response.data;
  },
};

export default academicService;
