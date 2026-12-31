import moment from "moment";
import { processAutoAbsentees } from "../../services/hrms/autoAbsent.service.js";

export const autoMarkAbsentees = async (req, res) => {
    try {
        const { targetDate, log } = await processAutoAbsentees(req.body?.date);

        return res.status(200).json({
            success: true,
            message: `Auto-absence processing completed for ${moment(targetDate).format("YYYY-MM-DD")}`,
            processed: log.length,
            log,
        });
    } catch (err) {
        console.error("Error in autoMarkAbsentees:", err);
        return res.status(500).json({
            success: false,
            message: "Server error while processing auto absentees.",
            error: err.message,
        });
    }
};
