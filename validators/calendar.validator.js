import { z } from "zod";

export const saveCalendarMonthSchema = {
    body: z.object({
        month: z.any().refine((v) => Boolean(v), {
            message: "month, year and nonWorkingDays[] are required",
        }),
        year: z.any().refine((v) => Boolean(v), {
            message: "month, year and nonWorkingDays[] are required",
        }),
        nonWorkingDays: z.array(z.any(), {
            error: "month, year and nonWorkingDays[] are required",
        }),
    }),
};

export const generateWeekendsSchema = {
    body: z.object({
        year: z.any().refine((v) => Boolean(v), {
            message: "Year is required",
        }),
        reason: z.string().optional().default("Weekend"),
    }),
};
