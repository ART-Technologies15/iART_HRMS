import { z } from "zod";
import { isValidObjectId } from "../../utils/request.js";

const assetObjectIdParam = z
    .string()
    .refine((val) => isValidObjectId(val), { message: "Invalid Asset Id." });

export const assetIdParamSchema = {
    params: z.object({ id: assetObjectIdParam }),
};

export const createAssetSchema = {
    body: z.object({
        assetCode: z.any().refine((v) => Boolean(v), {
            message: "Asset Code, Asset Name and Category are required.",
        }),
        assetName: z.any().refine((v) => Boolean(v), {
            message: "Asset Code, Asset Name and Category are required.",
        }),
        category: z.any().refine((v) => Boolean(v), {
            message: "Asset Code, Asset Name and Category are required.",
        }),
        brand: z.any().optional(),
        model: z.any().optional(),
        serialNumber: z.any().optional(),
        purchaseDate: z.any().optional(),
        purchasePrice: z.any().optional(),
        warrantyExpiry: z.any().optional(),
        vendor: z.any().optional(),
        condition: z.any().optional(),
        notes: z.any().optional(),
        status: z.any().optional(),
    }),
};

export const assignAssetSchema = {
    params: z.object({
        id: z.string().min(1, "assetId and employeeId are required"),
    }),
    body: z.object({
        employeeId: z.any().refine((v) => Boolean(v), {
            message: "assetId and employeeId are required",
        }),
        expectedReturnDate: z.any().optional(),
        remarks: z.any().optional(),
    }),
};
