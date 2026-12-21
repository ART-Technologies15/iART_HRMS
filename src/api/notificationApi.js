import axiosInstance from "./axiosInstance";

/* ------------------------------------------
   Create Notification
------------------------------------------ */
export const createNotification = async (data) => {
    const res = await axiosInstance.post("/notifications", data);
    return res.data;
};

/* ------------------------------------------
   Update Notification
------------------------------------------ */
export const updateNotification = async (id, data) => {
    const res = await axiosInstance.put(`/notifications/${id}`, data);
    return res.data;
};

/* ------------------------------------------
   Get All Notifications (Admin)
------------------------------------------ */
export const getAllNotifications = async ({
    page = 1,
    limit = 10,
    search = "",
} = {}) => {
    const res = await axiosInstance.get("/notifications", {
        params: {
            page,
            limit,
            search,
        },
    });

    return res.data;
};

/* ------------------------------------------
   Get Active Notifications
------------------------------------------ */
const ACTIVE_CACHE_TTL_MS = 5000;
let activeNotificationsInFlight = null;
let activeNotificationsCache = null;
let activeNotificationsCachedAt = 0;

export const getActiveNotifications = async ({ force = false } = {}) => {
    const now = Date.now();
    if (
        !force &&
        activeNotificationsCache &&
        now - activeNotificationsCachedAt < ACTIVE_CACHE_TTL_MS
    ) {
        return activeNotificationsCache;
    }

    if (!activeNotificationsInFlight || force) {
        activeNotificationsInFlight = axiosInstance
            .get("/notifications/active")
            .then((res) => {
                activeNotificationsCache = res.data;
                activeNotificationsCachedAt = Date.now();
                return res.data;
            })
            .finally(() => {
                activeNotificationsInFlight = null;
            });
    }
    return activeNotificationsInFlight;
};

/* ------------------------------------------
   Activate / Deactivate Notification
------------------------------------------ */
export const toggleNotificationStatus = async (id) => {
    const res = await axiosInstance.patch(`/notifications/${id}/status`);
    return res.data;
};

/* ------------------------------------------
   Delete Notification
------------------------------------------ */
export const deleteNotification = async (id) => {
    const res = await axiosInstance.delete(`/notifications/${id}`);
    return res.data;
};