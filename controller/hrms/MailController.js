import { sendBroadcast } from "../../services/hrms/mailService.js";

export const broadcast = async (req, res) => {
    try {
        const { subject, message, userIds } = req.body;
        await sendBroadcast({ adminId: req.user._id, subject, message, userIds });
        return res.status(200).json({ success: true, message: "Broadcast sent" });
    } catch (err) {
        console.error("Error broadcasting mail", err);
        return res.status(500).json({ success: false, message: "Server error", error: err.message });
    }
};
