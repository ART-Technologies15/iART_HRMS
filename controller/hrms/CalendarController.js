import * as calendarService from "../../services/hrms/calendar.service.js";

export const addOrUpdateCalendarMonth = async (req, res) => {
    try {
        const entry = await calendarService.saveCalendarMonth(req.body);
        return res.status(200).json({
            success: true,
            message: "Calendar month saved successfully",
            data: entry,
        });
    } catch (err) {
        console.error("Error saving calendar month:", err);
        return res.status(500).json({
            success: false,
            message: "Server error",
            error: err.message,
        });
    }
};

export const getCalendarMonths = async (req, res) => {
    try {
        const entries = await calendarService.getCalendarMonths(req.query);
        return res.status(200).json({
            success: true,
            message: "Calendar months fetched successfully",
            data: entries,
        });
    } catch (err) {
        console.error("Error fetching calendar months:", err);
        return res.status(500).json({
            success: false,
            message: "Server error",
            error: err.message,
        });
    }
};

export const deleteCalendarMonth = async (req, res) => {
    try {
        const deleted = await calendarService.deleteCalendarMonth(req.params.id);
        if (!deleted) {
            return res.status(404).json({
                success: false,
                message: "Month not found",
            });
        }
        return res.status(200).json({
            success: true,
            message: "Calendar month deleted",
        });
    } catch (err) {
        console.error("Error deleting calendar month:", err);
        return res.status(500).json({
            success: false,
            message: "Server error",
            error: err.message,
        });
    }
};

export const autoGenerateWeekends = async (req, res) => {
    try {
        const { year, reason = "Weekend" } = req.body;
        const monthsCreated = await calendarService.generateWeekendsForYear({ year, reason });
        return res.status(201).json({
            success: true,
            message: `Weekends generated for year ${year}`,
            monthsCreated,
        });
    } catch (err) {
        console.error("Error generating weekends:", err);
        return res.status(500).json({
            success: false,
            message: "Server error",
            error: err.message,
        });
    }
};
