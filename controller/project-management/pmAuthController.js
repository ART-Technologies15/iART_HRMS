import {
    changeOwnClientPassword,
    loginClient,
    loginStaff,
} from "../../services/auth.service.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

export const staffLogin = asyncHandler(async (req, res) => {
    const { token, user } = await loginStaff(req.body);
    return res.status(200).json({
        success: true,
        message: "Login successful",
        token,
        user,
    });
});

export const clientLogin = asyncHandler(async (req, res) => {
    const { token, client } = await loginClient(req.body);
    return res.status(200).json({
        success: true,
        message: "Client login successful",
        token,
        client,
    });
});

export const changeClientPassword = asyncHandler(async (req, res) => {
    await changeOwnClientPassword(req.client._id, req.body);
    return res.status(200).json({
        success: true,
        message: "Password changed successfully",
    });
});

export const getMe = asyncHandler(async (req, res) => {
    if (req.actorType === "client") {
        return res.status(200).json({
            success: true,
            actorType: "client",
            client: req.client,
        });
    }
    return res.status(200).json({
        success: true,
        actorType: "staff",
        user: req.user,
    });
});
