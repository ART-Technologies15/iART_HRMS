import { z } from "zod";

export const loginSchema = {
    body: z.object({
        email: z.string({ error: "Email is required" }).trim().min(1, "Email is required"),
        password: z.string({ error: "Password is required" }).min(1, "Password is required"),
    }),
};

export const changeClientPasswordSchema = {
    body: z
        .object({
            currentPassword: z
                .string({ error: "Current password is required" })
                .min(1, "Current password is required"),
            newPassword: z
                .string({ error: "New password is required" })
                .min(6, "New password must be at least 6 characters long"),
            confirmPassword: z.string().optional(),
        })
        .refine(
            (data) => data.confirmPassword === undefined || data.newPassword === data.confirmPassword,
            {
                path: ["confirmPassword"],
                message: "New password and confirm password do not match",
            }
        ),
};
