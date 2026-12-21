import axiosInstance from "./axiosInstance";

// Punch In
export const punchInAPI = async () => {
  const res = await axiosInstance.post("/attendance/punch-in");
  return res.data;
};

// Punch Out
export const punchOutAPI = async () => {
  const res = await axiosInstance.post("/attendance/punch-out");
  return res.data;
};

// Get Today's Punch Status
export const getTodayStatusAPI = async () => {
  const res = await axiosInstance.get("/attendance/today");
  return res.data;
};

// Monthly working hours
export const getMonthlyWorkingHoursAPI = async (userId, month, year) => {
  const res = await axiosInstance.get(`/attendance/monthly-hours/${userId}`, {
    params: { month, year },
  });
  return res.data;
};

// Punctuality stats
export const getPunctualityAPI = async (userId, month, year) => {
  const res = await axiosInstance.get(`/attendance/punctuality/${userId}`, {
    params: { month, year },
  });
  return res.data;
};

export const getDashboardStatsAPI = async (userId) => (
  await axiosInstance.get(`/attendance/dashboard-stats/${userId}`)).data;

// Attendance between dates
export const getUserAttendance = async (userId, startDate, endDate) => {
  const res = await axiosInstance.get(`/attendance/records/${userId}`, {
    params: { startDate, endDate },
  });
  return res.data;
};

// Update attendance (Admin)
export const updateAttendanceAPI = async (payload) => {
  const res = await axiosInstance.put(`/attendance/update-attendance`, payload);
  return res.data;
};

// Admin: attendance by date
export const getAttendanceByDate = async (date) => {
  const res = await axiosInstance.get(`/admin/date/${date}`);
  return res.data;
};

// Admin: attendance by date (new route)
export const getAdminAttendanceByDate = async (date) => {
  const res = await axiosInstance.get(`/attendance/admin/date/${date}`);
  return res.data;
};

// Non Admin: attendance by date (new route)
export const getColleaguesAttendanceByDate = async (date, { page, limit, search, status } = {}) => {
  const targetDate = date || new Date().toLocaleDateString("en-CA");
  const params = {};
  if (page !== undefined && page !== null && page !== "") params.page = page;
  if (limit !== undefined && limit !== null && limit !== "") params.limit = limit;
  if (search !== undefined && search !== null && String(search).trim() !== "") {
    params.search = String(search).trim();
  }
  if (status !== undefined && status !== null && status !== "") params.status = status;

  const res = await axiosInstance.get(`/attendance/colleagues/${targetDate}`, { params });
  return res.data;
};

export const getAdminMonthlyAttendance = async (month, year, role) => {
  const res = await axiosInstance.get(`/attendance/admin/monthly`, {
    params: { month, year, role },
  });
  return res.data;
};

// ----------------------------------Regularization API's-------------------------------------

export const createRegularizationAPI = async (payload) => {
  const res = await axiosInstance.post(`/attendance/regularization`, payload);
  return res.data;
};

export const updateRegularizationAPI = async (regularizationId, payload) => {
  const res = await axiosInstance.put(
    `/attendance/regularization/${regularizationId}`,
    payload
  );
  return res.data;
};

export const updateRegularizationByAdminAPI = async (
  regularizationId,
  payload
) => {
  const res = await axiosInstance.put(
    `/attendance/regularization/${regularizationId}/review`,
    payload
  );
  return res.data;
};

export const getAllRegularizationAPI = async (params = {}) => {
  const res = await axiosInstance.get(`/attendance/regularization`, { params });
  return res.data;
};

export const getRegularizationByIdAPI = async (regularizationId) => {
  const res = await axiosInstance.get(
    `/attendance/regularization/${regularizationId}`
  );
  return res.data;
};

