import { z } from "zod";
import { isValidObjectId } from "../utils/request.js";

const clientIdSchema = z
    .string()
    .refine((val) => isValidObjectId(val), { message: "Invalid client ID" });

export const clientIdParamSchema = {
    params: z.object({ id: clientIdSchema }),
};

export const createClientAddressSchema = {
    body: z.object({
        name: z
            .string({ error: "Client name is required" })
            .refine((v) => v.trim().length > 0, { message: "Client name is required" }),
        address: z
            .string({ error: "Client address is required" })
            .refine((v) => v.trim().length > 0, { message: "Client address is required" }),
        company: z.string().optional(),
        email: z.string().optional(),
        phone: z.string().optional(),
    }),
};

export const updateClientAddressSchema = {
    params: z.object({ id: clientIdSchema }),
    body: z.record(z.string(), z.any()),
};
