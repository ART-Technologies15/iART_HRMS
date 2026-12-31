import { z } from "zod";
import { isValidObjectId } from "../../utils/request.js";

const clientIdSchema = z
    .string()
    .refine((val) => isValidObjectId(val), { message: "Invalid client ID" });

export const clientIdParamSchema = {
    params: z.object({ id: clientIdSchema }),
};

export const createClientAddressSchema = {
    body: z
        .object({
            name: z
                .string({ error: "Client name is required" })
                .refine((v) => v.trim().length > 0, { message: "Client name is required" }),
            address: z
                .string({ error: "Client address is required" })
                .refine((v) => v.trim().length > 0, { message: "Client address is required" }),
            company: z.string().optional(),
            email: z.string().optional(),
            phone: z.string().optional(),
            password: z.string().min(6, "Password must be at least 6 characters long").optional(),
        })
        .refine(
            (data) => !data.password || Boolean(data.email && data.email.trim()),
            {
                path: ["email"],
                message: "Email is required when setting a client password",
            }
        ),
};

export const updateClientAddressSchema = {
    params: z.object({ id: clientIdSchema }),
    body: z.record(z.string(), z.any()),
};

export const setClientPasswordSchema = {
    params: z.object({ id: clientIdSchema }),
    body: z.object({
        password: z
            .string({ error: "Password is required" })
            .min(6, "Password must be at least 6 characters long"),
        mustChangePassword: z.boolean().optional(),
    }),
};

export const toggleClientStatusSchema = {
    params: z.object({ id: clientIdSchema }),
    body: z.object({
        isActive: z.boolean({ error: "isActive must be a boolean value" }),
    }),
};
