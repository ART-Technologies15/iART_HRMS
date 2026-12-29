import { z } from "zod";

export const broadcastMailSchema = {
    body: z.object({
        subject: z
            .string({ error: "subject and message are required" })
            .trim()
            .min(1, "subject and message are required"),
        message: z
            .string({ error: "subject and message are required" })
            .trim()
            .min(1, "subject and message are required"),
        userIds: z.array(z.string()).optional(),
    }),
};
