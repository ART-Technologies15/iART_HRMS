import { z } from "zod";

const requiredField = (message) =>
    z.any().refine((v) => v !== undefined && v !== null && v !== "", { message });

export const createNotificationSchema = {
    body: z.object({
        title: requiredField("Title, body, dateFrom and dateTo are required."),
        body: requiredField("Title, body, dateFrom and dateTo are required."),
        dateFrom: requiredField("Title, body, dateFrom and dateTo are required."),
        dateTo: requiredField("Title, body, dateFrom and dateTo are required."),
        color: z.string().optional(),
        active: z.boolean().optional(),
    }),
};
