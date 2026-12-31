import express from "express";
import multer from "multer";
import {
    register,
    login,
    getAllUsers,
    getProfile,
    deleteUser,
    updateUser,
    getPendingVerificationRequests,
    getWebsiteContacts,
    websiteTrainingSubmit,
    reviewAllPendingVerification,
    websiteContactUs,
    reviewPendingVerification,
    toggleUserStatus,
    changeUserPassword,
    getAllUsersPhoneBook,
    getWebsiteTraining,
    createCareerPost,
    updateCareerPost,
    closeCareerPost,
    getAllCareerPosts,
    getWebsiteOpportunities,
    getOpportunities,
    getOpportunitiesDetails,
    applyForCareer,
    getCareerPostById,
    updateCareerApplicationStatus,
    getClientInvoiceNumber,
    createClientInvoiceNumber,
    uploadUserLetter,
    getSelfLetters,
    getEmployeeLetters,
    updateLetterStatus,
} from "../../controller/hrms/authController.js";
import { protect } from "../../middleware/authMiddleware.js";
import { protectAdminHr, authorizeRoles } from "../../middleware/hrms/rbacMiddleware.js";
import { ADMIN_HR_ROLES, ADMIN_ONLY } from "../../constants/roles.js";
import { authLimiter, publicFormLimiter } from "../../middleware/rateLimiter.js";
import { validate } from "../../middleware/validate.js";
import {
    changeUserPasswordSchema,
    createClientInvoiceSchema,
    letterIdParamSchema,
    toggleUserStatusSchema,
} from "../../validators/auth.validator.js";

const router = express.Router();
const storage = multer.memoryStorage();

export const upload = multer({ storage });

const uploadFields = upload.fields([
    { name: "panFile", maxCount: 1 },
    { name: "aadhaarFile", maxCount: 1 },
    { name: "cancelledChequeFile", maxCount: 1 },
    { name: "passbookFile", maxCount: 1 },
    { name: "profilePhoto", maxCount: 1 },
    { name: "resume", maxCount: 1 },
]);

const uploadResume = upload.fields([{ name: "resume", maxCount: 1 }]);
const uploadLetter = upload.fields([{ name: "file", maxCount: 1 }]);

const adminOnly = authorizeRoles(ADMIN_ONLY, { message: "Access denied. Admins only." });

/* ------------------------- AUTH & USERS ------------------------- */

router.post(
    "/register",
    protect,
    authorizeRoles(ADMIN_HR_ROLES, {
        message: "Access denied. Only Admin and HR can register users.",
    }),
    uploadFields,
    register
);
router.post("/login", authLimiter, login);
router.get("/getAllUsers", protect, getAllUsers);
router.get("/getAllUsersPhoneBook", protect, getAllUsersPhoneBook);
router.get("/getProfile", protect, getProfile);
router.get(
    "/getPendingVerificationRequests",
    protect,
    authorizeRoles(ADMIN_HR_ROLES, { message: "Access denied." }),
    getPendingVerificationRequests
);
router.delete("/:id", protect, adminOnly, deleteUser);
router.put("/:id", protect, uploadFields, updateUser);
router.patch(
    "/users/:userId/status",
    protect,
    authorizeRoles(ADMIN_ONLY, { message: "Only admins can update user status" }),
    validate(toggleUserStatusSchema, { errorMode: "firstMessage" }),
    toggleUserStatus
);
router.patch(
    "/users/:userId/change-password",
    protect,
    authorizeRoles(ADMIN_HR_ROLES, {
        message: "Access denied. Only Admin and HR can change user passwords.",
    }),
    validate(changeUserPasswordSchema, { errorMode: "firstMessage" }),
    changeUserPassword
);
router.patch(
    "/actionPendingVerification/:id",
    protect,
    authorizeRoles(ADMIN_HR_ROLES, {
        message: "Only Admin and HR can review verification submissions",
    }),
    reviewPendingVerification
);
router.patch(
    "/actionPendingVerification/:id/review-all",
    protect,
    authorizeRoles(ADMIN_HR_ROLES, {
        message: "Only Admin and HR can review verification submissions",
    }),
    reviewAllPendingVerification
);

/* ------------------------- WEBSITE & CAREERS ------------------------- */

router.get(
    "/website-contacts",
    protect,
    authorizeRoles(ADMIN_ONLY, {
        message: "Access denied. Only Admin can view website contacts.",
    }),
    getWebsiteContacts
);
router.get(
    "/website-training",
    protect,
    authorizeRoles(ADMIN_HR_ROLES, {
        message: "Access denied. Only Admin and HR can view training enquiries.",
    }),
    getWebsiteTraining
);
router.post(
    "/career-posts",
    protect,
    authorizeRoles(ADMIN_HR_ROLES, {
        message: "Access denied. Only Admin and HR can create career posts.",
    }),
    createCareerPost
);
router.put(
    "/career-post/:id",
    protect,
    authorizeRoles(ADMIN_HR_ROLES, {
        message: "Access denied. Only Admin and HR can update career posts.",
    }),
    updateCareerPost
);
router.put(
    "/career-post/:id/close",
    protect,
    authorizeRoles(ADMIN_HR_ROLES, { message: "Access denied." }),
    closeCareerPost
);
router.get(
    "/career-posts",
    protect,
    authorizeRoles(ADMIN_HR_ROLES, {
        message: "Access denied. Only Admin and HR can view career posts.",
    }),
    getAllCareerPosts
);
router.get("/website-opportunities", protect, getWebsiteOpportunities);
router.get("/career-posts/:id", protect, getCareerPostById);
router.put("/application-update/:id", protect, updateCareerApplicationStatus);

/* ------------------------- CLIENT INVOICES ------------------------- */

router.post(
    "/client-invoice",
    protect,
    adminOnly,
    validate(createClientInvoiceSchema, { errorMode: "firstMessage" }),
    createClientInvoiceNumber
);
router.get("/client-invoice/next-number", protect, adminOnly, getClientInvoiceNumber);

/* ------------------------- EMPLOYEE LETTERS ------------------------- */

router.post("/assign-letter", protectAdminHr, uploadLetter, uploadUserLetter);
router.get("/assign-letter/:id", protectAdminHr, getEmployeeLetters);
router.patch(
    "/letter/:id/status",
    protectAdminHr,
    validate(letterIdParamSchema, { errorMode: "firstMessage" }),
    updateLetterStatus
);
router.get("/assign-letter", protect, getSelfLetters);

/* ------------------------- PUBLIC WEBSITE ROUTES ------------------------- */

router.post("/contact-us", publicFormLimiter, websiteContactUs);
router.post("/training-submit", publicFormLimiter, uploadFields, websiteTrainingSubmit);
router.get("/career", getOpportunities);
router.get("/career/:id", getOpportunitiesDetails);
router.post("/career/apply", publicFormLimiter, uploadResume, applyForCareer);

export default router;
