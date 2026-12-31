import { z } from "zod";
import { isValidObjectId } from "../../utils/request.js";

export const updateAttendanceSchema = {
    body: z.object({
        userId: z.any().refine((v) => Boolean(v), {
            message: "userId and date are required.",
        }),
        date: z.any().refine((v) => Boolean(v), {
            message: "userId and date are required.",
        }),
        punchIn: z.any().optional(),
        punchOut: z.any().optional(),
        remarks: z.any().optional(),
    }),
};

export const reviewRegularizationSchema = {
    params: z.object({
        regularizationId: z
            .string()
            .refine((v) => isValidObjectId(v), { message: "Invalid regularization ID." }),
    }),
    body: z.object({
        status: z
            .any()
            .refine((v) => v && ["Approved", "Rejected"].includes(v), {
                message: "status is required and must be one of: Approved, Rejected",
            }),
        reviewComment: z.any().optional(),
    }),
};

export const regularizationIdParamSchema = {
    params: z.object({
        regularizationId: z
            .string()
            .refine((v) => isValidObjectId(v), { message: "Invalid regularization ID." }),
    }),
};
