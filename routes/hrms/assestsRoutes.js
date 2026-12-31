import express from "express";
import multer from "multer";
import {
    createAsset,
    getAllAssets,
    getAssetById,
    updateAsset,
    deleteAsset,
    assignAsset,
    returnAsset,
    transferAsset,
    getAssignedAssets,
    toggleAssetStatus,
    getEmployeeAssets,
    getAssetHistory,
    getAssetDashboard,
} from "../../controller/hrms/assestsController.js";
import { protect } from "../../middleware/authMiddleware.js";
import { validate } from "../../middleware/validate.js";
import {
    assetIdParamSchema,
    assignAssetSchema,
    createAssetSchema,
} from "../../validators/hrms/asset.validator.js";

const router = express.Router();
const storage = multer.memoryStorage();

export const upload = multer({ storage });

/* ==========================================================
   Dashboard
========================================================== */
router.get("/dashboard", protect, getAssetDashboard);

/* ==========================================================
   Inventory
========================================================== */
router.post("/", protect, validate(createAssetSchema, { errorMode: "firstMessage" }), createAsset);
router.get("/", protect, getAllAssets);
router.get("/:id", validate(assetIdParamSchema, { errorMode: "firstMessage" }), getAssetById);
router.put("/:id", protect, updateAsset);
router.delete("/:id", protect, validate(assetIdParamSchema, { errorMode: "firstMessage" }), deleteAsset);
router.patch("/toggle-status/:id", protect, validate(assetIdParamSchema, { errorMode: "firstMessage" }), toggleAssetStatus);

/* ==========================================================
   Assignment
========================================================== */
router.post("/assign/:id", protect, validate(assignAssetSchema, { errorMode: "firstMessage" }), assignAsset);
router.post("/return/:id", protect, returnAsset);
router.post("/transfer/:id", protect, transferAsset);

/* ==========================================================
   Reports / History
========================================================== */
router.get("/assigned/list", protect, getAssignedAssets);
router.get("/employee/:employeeId", protect, getEmployeeAssets);
router.get("/history/:id", protect, getAssetHistory);

export default router;
