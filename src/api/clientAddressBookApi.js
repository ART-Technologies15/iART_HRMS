import axiosInstance from "./axiosInstance";

// Get all clients with optional pagination and search
export const getClientAddresses = async (params = {}) => {
    try {
        const res = await axiosInstance.get("/client-address-book", {
            params,
        });
        return res.data;
    } catch (error) {
        return error.response?.data;
    }
};

// Create a new client
export const createClientAddress = async (data) => {
    try {
        const res = await axiosInstance.post("/client-address-book", data);
        return res.data;
    } catch (error) {
        return error.response?.data;
    }
};

// Get client details by ID
export const getClientAddressById = async (id) => {
    try {
        const res = await axiosInstance.get(`/client-address-book/${id}`);
        return res.data;
    } catch (error) {
        return error.response?.data;
    }
};

// Update client details
export const updateClientAddress = async (id, data) => {
    try {
        const res = await axiosInstance.patch(
            `/client-address-book/${id}`,
            data
        );
        return res.data;
    } catch (error) {
        return error.response?.data;
    }
};

// Delete client by ID
export const deleteClientAddress = async (id) => {
    try {
        const res = await axiosInstance.delete(`/client-address-book/${id}`);
        return res.data;
    } catch (error) {
        return error.response?.data;
    }
};
