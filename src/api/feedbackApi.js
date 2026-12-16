import api from "./axiosInstance";

export const getFeedback = async (params) => (await api.get("/feedback", { params })).data;

export const createFeedback = async (payload) => (await api.post("/feedback", payload)).data;

export const updateFeedback = async (id, payload) =>
    (await api.put(`/feedback/${id}`, payload)).data;

export const reactToFeedback = async (id, type) =>
    (await api.put(`/feedback/${id}/reaction`, { type })).data;

export const removeFeedback = async (id) => (await api.delete(`/feedback/${id}`)).data;

// Comments
export const getComments = async (id) => (await api.get(`/feedback/${id}/comments`)).data;

export const addComment = async (id, message) =>
    (await api.post(`/feedback/${id}/comments`, { message })).data;

export const removeComment = async (id, commentId) =>
    (await api.delete(`/feedback/${id}/comments/${commentId}`)).data;

export const reactToComment = async (id, commentId, type) =>
    (await api.put(`/feedback/${id}/comments/${commentId}/reaction`, { type })).data;