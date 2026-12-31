import * as authService from "../../services/hrms/user.service.js";
import * as verificationService from "../../services/hrms/verification.service.js";
import * as websiteService from "../../services/hrms/website.service.js";
import * as careerService from "../../services/hrms/career.service.js";
import * as invoiceService from "../../services/hrms/invoice.service.js";
import * as letterService from "../../services/hrms/letter.service.js";
import { AppError } from "../../utils/AppError.js";

const handleError = (res, err, logLabel, fallbackMessage, { includeError = true, useLog = false } = {}) => {
    if (err instanceof AppError) {
        const extra = err.details && typeof err.details === "object" ? err.details : {};
        return res.status(err.statusCode).json({
            success: false,
            message: err.message,
            ...extra,
        });
    }

    if (useLog) console.log(logLabel, err);
    else console.error(logLabel, err);

    if (!includeError) {
        return res.status(500).json({
            success: false,
            message: fallbackMessage,
        });
    }

    return res.status(500).json({
        success: false,
        message: fallbackMessage,
        error: err.message,
    });
};

/* ==========================================================
   AUTH & USERS
   ========================================================== */

export const register = async (req, res) => {
    try {
        const user = await authService.registerUser(req.user, req.body, req.files);
        return res.status(201).json({
            success: true,
            message: "User registered successfully",
            user,
        });
    } catch (err) {
        return handleError(res, err, "Error registering user:", "Server error");
    }
};

export const login = async (req, res) => {
    try {
        const { token, user } = await authService.loginUser(req.body);
        return res.status(200).json({
            success: true,
            message: "Login successful",
            token,
            user,
        });
    } catch (err) {
        return handleError(res, err, "Error logging in:", "Server error during login");
    }
};

export const getAllUsers = async (req, res) => {
    try {
        const { users, pagination } = await authService.getAllUsers(req.user, req.query);
        return res.status(200).json({
            success: true,
            message: "Users fetched successfully",
            users,
            pagination,
        });
    } catch (err) {
        return handleError(res, err, "Error fetching users:", "Server error while fetching users");
    }
};

export const getAllUsersPhoneBook = async (req, res) => {
    try {
        const { users, pagination } = await authService.getAllUsersPhoneBook(req.user, req.query);
        return res.status(200).json({
            success: true,
            message: "Users fetched successfully",
            users,
            pagination,
        });
    } catch (err) {
        return handleError(res, err, "Error fetching users:", "Server error while fetching users");
    }
};

export const getProfile = async (req, res) => {
    try {
        const user = await authService.getProfile(req.user._id);
        return res.status(200).json({ success: true, user });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error fetching profile:",
            "Server error while fetching profile"
        );
    }
};

export const deleteUser = async (req, res) => {
    try {
        await authService.deleteUser(req.params.id);
        return res.status(200).json({
            success: true,
            message: "User deleted successfully",
        });
    } catch (err) {
        return handleError(res, err, "Error deleting user:", "Server error while deleting user");
    }
};

export const updateUser = async (req, res) => {
    try {
        const user = await authService.updateUser(req.user, req.params.id, req.body, req.files);
        return res.status(200).json({
            success: true,
            message: "User updated successfully",
            user,
        });
    } catch (err) {
        if (err instanceof AppError) {
            return res.status(err.statusCode).json({ success: false, message: err.message });
        }

        console.error("Error updating user:", err);

        if (err.code === 11000) {
            const field = Object.keys(err.keyPattern)[0];
            return res.status(400).json({
                success: false,
                message: `A user with this ${field} already exists`,
            });
        }

        if (err.name === "ValidationError") {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: Object.values(err.errors).map((e) => e.message),
            });
        }

        return res.status(500).json({
            success: false,
            message: "Something went wrong while updating the user",
            error: err.message,
        });
    }
};

export const toggleUserStatus = async (req, res) => {
    try {
        const { isActive } = req.body;
        const user = await authService.toggleUserStatus(req.user, req.params.userId, isActive);
        return res.status(200).json({
            success: true,
            message: `User ${isActive ? "activated" : "deactivated"} successfully`,
            user,
        });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error toggling user status:",
            "Server error while updating user status"
        );
    }
};

export const changeUserPassword = async (req, res) => {
    try {
        await authService.changeUserPassword(
            req.user,
            req.params.userId,
            req.body.newPassword
        );
        return res.status(200).json({
            success: true,
            message: "Password changed successfully",
        });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error changing user password:",
            "Server error while changing password"
        );
    }
};

/* ==========================================================
   KYC / VERIFICATION
   ========================================================== */

export const getPendingVerificationRequests = async (req, res) => {
    try {
        const data = await verificationService.getPendingVerificationRequests(req.user, req.query);
        return res.status(200).json({
            success: true,
            message: "Pending verification requests fetched successfully",
            ...data,
        });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error fetching pending verification requests:",
            "Server error while fetching pending verification requests"
        );
    }
};

export const reviewPendingVerification = async (req, res) => {
    try {
        const { message, user } = await verificationService.reviewPendingVerification(
            req.user,
            req.params.id,
            req.body
        );
        return res.status(200).json({ success: true, message, user });
    } catch (err) {
        if (err.code === 11000) {
            const dupField = Object.keys(err.keyPattern)[0];
            return res.status(400).json({
                success: false,
                message: `Approval failed — another user already has this ${dupField}`,
            });
        }
        return handleError(
            res,
            err,
            "Error reviewing verification:",
            "Server error while reviewing submission"
        );
    }
};

export const reviewAllPendingVerification = async (req, res) => {
    try {
        const { message, results, user } = await verificationService.reviewAllPendingVerification(
            req.user,
            req.params.id
        );
        return res.status(200).json({ success: true, message, results, user });
    } catch (err) {
        if (err.code === 11000) {
            const dupField = Object.keys(err.keyPattern)[0];
            return res.status(400).json({
                success: false,
                message: `Approval failed — another user already has this ${dupField}`,
            });
        }
        return handleError(
            res,
            err,
            "Error approving all verifications:",
            "Server error while approving submissions"
        );
    }
};

/* ==========================================================
   WEBSITE CONTACTS & TRAINING
   ========================================================== */

export const getWebsiteContacts = async (req, res) => {
    try {
        const data = await websiteService.getWebsiteContacts(req.query);
        return res.status(200).json({ success: true, ...data });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error fetching website contacts:",
            "Server error while fetching website contacts"
        );
    }
};

export const getWebsiteTraining = async (req, res) => {
    try {
        const data = await websiteService.getWebsiteTraining(req.query);
        return res.status(200).json({ success: true, ...data });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error fetching website training enquiries:",
            "Server error while fetching website training enquiries"
        );
    }
};

export const websiteContactUs = async (req, res) => {
    try {
        const contact = await websiteService.submitWebsiteContact(req.body);
        return res.status(201).json({
            success: true,
            message: "Contact form submitted successfully",
            contact,
        });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error submitting website contact form:",
            "Server error while submitting contact form"
        );
    }
};

export const websiteTrainingSubmit = async (req, res) => {
    try {
        const enquiry = await websiteService.submitWebsiteTraining(req.body, req.files);
        return res.status(201).json({
            success: true,
            message: "Training enquiry submitted successfully. Our team will contact you shortly.",
            enquiry,
        });
    } catch (err) {
        return handleError(
            res,
            err,
            "Website Training Submit Error:",
            "Failed to submit training enquiry."
        );
    }
};

/* ==========================================================
   CAREER POSTS & APPLICATIONS
   ========================================================== */

export const createCareerPost = async (req, res) => {
    try {
        const careerPost = await careerService.createCareerPost(req.user, req.body);
        return res.status(201).json({
            success: true,
            message: "Career post created successfully.",
            careerPost,
        });
    } catch (err) {
        return handleError(res, err, "Create Career Post Error:", "Failed to create career post.");
    }
};

export const updateCareerPost = async (req, res) => {
    try {
        const careerPost = await careerService.updateCareerPost(req.user, req.params.id, req.body);
        return res.status(200).json({
            success: true,
            message: "Career post updated successfully.",
            careerPost,
        });
    } catch (err) {
        return handleError(res, err, "Update Career Post Error:", "Failed to update career post.");
    }
};

export const closeCareerPost = async (req, res) => {
    try {
        const careerPost = await careerService.closeCareerPost(req.user, req.params.id);
        return res.status(200).json({
            success: true,
            message: "Career post closed successfully.",
            careerPost,
        });
    } catch (err) {
        return handleError(res, err, "Close Career Post Error:", "Failed to close career post.");
    }
};

export const getAllCareerPosts = async (req, res) => {
    try {
        const data = await careerService.getAllCareerPosts(req.query);
        return res.status(200).json({ success: true, ...data });
    } catch (err) {
        return handleError(res, err, "Get Career Posts Error:", "Failed to fetch career posts.");
    }
};

export const getWebsiteOpportunities = async (req, res) => {
    try {
        const data = await careerService.getWebsiteOpportunities(req.query);
        return res.status(200).json({ success: true, ...data });
    } catch (err) {
        return handleError(
            res,
            err,
            "Get Website Opportunities Error:",
            "Failed to fetch website opportunities."
        );
    }
};

export const getOpportunities = async (req, res) => {
    try {
        const data = await careerService.getPublicOpportunities(req.query);
        return res.status(200).json({ success: true, ...data });
    } catch (err) {
        return handleError(
            res,
            err,
            "Get Website Opportunities Error:",
            "Failed to fetch website opportunities."
        );
    }
};

export const getCareerPostById = async (req, res) => {
    try {
        const data = await careerService.getCareerPostById(req.params.id);
        return res.status(200).json({ success: true, data });
    } catch (err) {
        return handleError(res, err, "Get Career Post By ID Error:", "Failed to fetch career post.");
    }
};

export const getOpportunitiesDetails = async (req, res) => {
    try {
        const data = await careerService.getOpportunityDetails(req.params.id);
        return res.status(200).json({ success: true, data });
    } catch (err) {
        return handleError(
            res,
            err,
            "Get Opportunity Details Error:",
            "Failed to fetch opportunity details."
        );
    }
};

export const updateCareerApplicationStatus = async (req, res) => {
    try {
        const data = await careerService.updateCareerApplicationStatus(
            req.user,
            req.params.id,
            req.body
        );
        return res.status(200).json({
            success: true,
            message: "Application status updated successfully",
            data,
        });
    } catch (err) {
        return handleError(
            res,
            err,
            "Update Career Application Status Error:",
            "Failed to update application status"
        );
    }
};

export const applyForCareer = async (req, res) => {
    try {
        const data = await careerService.applyForCareer(req.body, req.files);
        return res.status(201).json({
            success: true,
            message: "Application submitted successfully",
            data,
        });
    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "You have already applied for this opportunity",
            });
        }
        return handleError(res, err, "Apply Career Error:", "Failed to submit application");
    }
};

/* ==========================================================
   CLIENT INVOICES
   ========================================================== */

export const createClientInvoiceNumber = async (req, res) => {
    try {
        const data = await invoiceService.createClientInvoiceNumber(req.body);
        return res.status(201).json({
            success: true,
            message: "Client invoice created successfully.",
            data,
        });
    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "This invoice already exists.",
                error: "Duplicate invoice number or serial.",
            });
        }
        return handleError(
            res,
            err,
            "Error create client invoice number:",
            "Server error during create client invoice number."
        );
    }
};

export const getClientInvoiceNumber = async (req, res) => {
    try {
        const data = await invoiceService.getNextInvoiceSerial();
        return res.status(200).json({
            success: true,
            message: "Next client invoice serial generated successfully.",
            data,
        });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error get client invoice number:",
            "Server error during get client invoice number."
        );
    }
};

/* ==========================================================
   EMPLOYEE LETTERS
   ========================================================== */

export const uploadUserLetter = async (req, res) => {
    try {
        const letter = await letterService.uploadUserLetter(req.user, req.body, req.files);
        return res.status(201).json({
            success: true,
            message: "User letter uploaded successfully.",
            letter,
        });
    } catch (err) {
        return handleError(res, err, "Error uploading user letter", "Server error during letter upload.", {
            includeError: false,
            useLog: true,
        });
    }
};

export const getSelfLetters = async (req, res) => {
    try {
        const data = await letterService.getSelfLetters(req.user?._id);
        return res.status(200).json({
            success: true,
            message: "Letters fetched successfully.",
            data,
        });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error fetching employee letters",
            "Server error while fetching user letters.",
            { includeError: false, useLog: true }
        );
    }
};

export const getEmployeeLetters = async (req, res) => {
    try {
        const data = await letterService.getEmployeeLetters(req.user?._id, req.params.id);
        return res.status(200).json({
            success: true,
            message: "Employee letters fetched successfully.",
            data,
        });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error fetching employee letters",
            "Server error while fetching employee letters.",
            { includeError: false, useLog: true }
        );
    }
};

export const updateLetterStatus = async (req, res) => {
    try {
        const { normalized, updatedLetter } = await letterService.updateLetterStatus(
            req.user,
            req.params.id,
            req.body
        );
        return res.status(200).json({
            success: true,
            message: `Letter ${normalized} successfully.`,
            data: updatedLetter,
        });
    } catch (err) {
        return handleError(res, err, "Update letter status error", "Failed to update letter status.", {
            includeError: false,
            useLog: true,
        });
    }
};
