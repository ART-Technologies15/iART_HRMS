import { z } from "zod";
import { isValidObjectId } from "../utils/request.js";

export const toggleUserStatusSchema = {
    body: z.object({
        isActive: z.boolean({ error: "isActive must be a boolean value" }),
    }),
};

export const changeUserPasswordSchema = {
    params: z.object({
        userId: z
            .string()
            .refine((v) => isValidObjectId(v), { message: "Invalid user ID" }),
    }),
    body: z
        .object({
            newPassword: z
                .string({ error: "New password is required" })
                .min(6, "New password must be at least 6 characters long"),
            confirmPassword: z
                .string({ error: "Confirm password is required" })
                .min(1, "Confirm password is required"),
        })
        .refine((data) => data.newPassword === data.confirmPassword, {
            path: ["confirmPassword"],
            message: "New password and confirm password do not match",
        }),
};

export const createClientInvoiceSchema = {
    body: z.object({
        serial: z.any().refine((v) => Boolean(v), {
            message: "Serial is required.",
        }),
        invoiceDate: z.any().refine((v) => Boolean(v), {
            message: "Invoice date is required.",
        }),
        type: z.any().optional(),
        service: z.any().optional(),
        invoiceDueDate: z.any().optional(),
    }),
};

export const letterIdParamSchema = {
    params: z.object({
        id: z
            .string()
            .refine((v) => isValidObjectId(v), { message: "Invalid letter ID." }),
    }),
};
