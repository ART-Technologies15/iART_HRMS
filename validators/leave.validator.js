import { z } from "zod";

export const applyLeaveSchema = {
    body: z.object({
        userId: z.any().refine((v) => Boolean(v), {
            message: "Missing fields: userId, reason, leaveDays",
        }),
        reason: z.any().refine((v) => Boolean(v), {
            message: "Missing fields: userId, reason, leaveDays",
        }),
        leaveDays: z.array(z.any(), {
            error: "Missing fields: userId, reason, leaveDays",
        }).min(1, "Missing fields: userId, reason, leaveDays"),
    }),
};

export const updateLeaveStatusSchema = {
    params: z.object({
        leaveId: z.string().min(1, "Missing required fields: leaveId, action"),
    }),
    body: z.object({
        action: z.any().refine((v) => Boolean(v), {
            message: "Missing required fields: leaveId, action",
        }),
        rejectionReason: z.any().optional(),
        userId: z.any().optional(),
        adminId: z.any().optional(),
    }),
};

export const updatePendingLeaveSchema = {
    body: z.object({
        reason: z
            .any()
            .refine((v) => typeof v === "string" && v.trim().length > 0, {
                message: "Reason is required",
            }),
        leaveDays: z
            .array(z.any(), { error: "At least one leave day is required" })
            .min(1, "At least one leave day is required"),
    }),
};
