import path from "path";
import * as websiteRepo from "../../repositories/hrms/website.repository.js";
import MailService from "./mailService.js";
import { uploadToS3 } from "../../utils/s3Upload/s3.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { parseJsonOrThrow } from "../../utils/request.js";
import { AppError } from "../../utils/AppError.js";

export const getWebsiteContacts = async ({ page = 1, limit = 10, search = "" } = {}) => {
    const pageNumber = Math.max(Number(page), 1);
    const limitNumber = Math.max(Number(limit), 1);
    const skip = (pageNumber - 1) * limitNumber;

    const query = {};
    if (String(search).trim()) {
        const s = String(search).trim();
        query.$or = [
            { name: { $regex: s, $options: "i" } },
            { email: { $regex: s, $options: "i" } },
            { phone: { $regex: s, $options: "i" } },
            { service: { $regex: s, $options: "i" } },
            { budget: { $regex: s, $options: "i" } },
        ];
    }

    const [total, contacts] = await Promise.all([
        websiteRepo.countContacts(query),
        websiteRepo.findContactsPaginated(query, { skip, limit: limitNumber }),
    ]);

    return {
        contacts,
        pagination: buildPaginationMeta(total, pageNumber, limitNumber),
    };
};

export const getWebsiteTraining = async (queryParams = {}) => {
    const {
        page = 1,
        limit = 10,
        search = "",
        status = "",
        category = "",
        subCategory = "",
        experience = "",
    } = queryParams;

    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.max(Number(limit) || 10, 1);
    const skip = (pageNumber - 1) * limitNumber;

    const query = {};
    if (String(search).trim()) {
        const searchRegex = { $regex: String(search).trim(), $options: "i" };
        query.$or = [
            { fullName: searchRegex },
            { email: searchRegex },
            { phone: searchRegex },
            { category: searchRegex },
            { subCategory: searchRegex },
            { experience: searchRegex },
            { about: searchRegex },
        ];
    }
    if (String(status).trim()) query.status = String(status).trim();
    if (String(category).trim()) query.category = { $regex: String(category).trim(), $options: "i" };
    if (String(subCategory).trim()) {
        query.subCategory = { $regex: String(subCategory).trim(), $options: "i" };
    }
    if (String(experience).trim()) query.experience = String(experience).trim();

    const [total, enquiries] = await Promise.all([
        websiteRepo.countTraining(query),
        websiteRepo.findTrainingPaginated(query, { skip, limit: limitNumber }),
    ]);

    return {
        enquiries,
        pagination: buildPaginationMeta(total, pageNumber, limitNumber),
    };
};

export const submitWebsiteContact = async ({ name, email, phone, service, budget, message }) => {
    const newContact = await websiteRepo.createContact({
        name,
        email,
        phone,
        service,
        budget,
        message,
    });

    Promise.allSettled([
        MailService.sendContactUsNotification(newContact),
        MailService.sendContactUsSelfNotification(newContact),
    ]).then((results) => {
        results.forEach((r) => {
            if (r.status === "rejected") {
                console.error("Contact Us mail dispatch failed:", r.reason);
            }
        });
    });

    return newContact;
};

export const submitWebsiteTraining = async (body = {}, files = {}) => {
    const {
        fullName,
        email,
        phone,
        experience,
        category,
        subCategory,
        duration,
        linkedinProfile,
        githubProfile,
        portfolio,
        about,
        consent,
    } = body;

    const requiredFields = {
        fullName,
        email,
        phone,
        experience,
        category,
        subCategory,
        duration,
        consent,
    };

    const missingFields = Object.entries(requiredFields)
        .filter(([, value]) => {
            if (value === undefined || value === null) return true;
            if (typeof value === "string" && !value.trim()) return true;
            return false;
        })
        .map(([key]) => key);

    if (missingFields.length > 0) {
        throw new AppError(`Missing required fields: ${missingFields.join(", ")}`, 400);
    }

    const isConsent = consent === true || consent === "true" || consent === 1 || consent === "1";
    if (!isConsent) {
        throw new AppError("You must provide consent before submitting the enquiry.", 400);
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
        throw new AppError("Please provide a valid email address.", 400);
    }

    const parsedDuration = parseJsonOrThrow(duration, "Invalid duration format.");

    if (
        !parsedDuration ||
        parsedDuration.value === undefined ||
        parsedDuration.value === null ||
        !parsedDuration.unit
    ) {
        throw new AppError("Training duration is required.", 400);
    }

    const durationValue = Number(parsedDuration.value);
    if (!Number.isFinite(durationValue) || durationValue <= 0) {
        throw new AppError("Training duration must be greater than 0.", 400);
    }

    if (!["days", "weeks", "months"].includes(parsedDuration.unit)) {
        throw new AppError(
            "Invalid duration unit. Allowed values are days, weeks, or months.",
            400
        );
    }

    let resume = { fileName: "", fileUrl: "", fileKey: "", uploadedAt: null };
    if (files.resume?.length) {
        const file = files.resume[0];
        const MAX_FILE_SIZE = 50 * 1024 * 1024;
        if (file.size > MAX_FILE_SIZE) {
            throw new AppError("Resume file size must not exceed 50 MB.", 400);
        }

        const allowedMimeTypes = [
            "application/pdf",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/octet-stream",
        ];
        const allowedExtensions = [".pdf", ".doc", ".docx"];
        const extension = path.extname(file.originalname).toLowerCase();

        if (!allowedExtensions.includes(extension) || !allowedMimeTypes.includes(file.mimetype)) {
            throw new AppError("Only PDF, DOC, and DOCX files are allowed.", 400);
        }

        const uploaded = await uploadToS3(file.buffer, file.originalname, file.mimetype);
        let fileKey = uploaded?.Key || "";
        if (!fileKey && uploaded?.Location) {
            try {
                fileKey = new URL(uploaded.Location).pathname.replace(/^\/+/, "");
            } catch (error) {
                console.error("Unable to extract S3 file key:", error);
            }
        }

        resume = {
            fileName: file.originalname,
            fileUrl: uploaded?.Location || "",
            fileKey,
            uploadedAt: new Date(),
        };
    }

    return websiteRepo.createTraining({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        experience,
        opportunityType: "training",
        category: category.trim(),
        subCategory: subCategory.trim(),
        duration: { value: durationValue, unit: parsedDuration.unit },
        linkedinProfile: linkedinProfile?.trim() || "",
        githubProfile: githubProfile?.trim() || "",
        portfolio: portfolio?.trim() || "",
        about: about?.trim() || "",
        resume,
        consent: true,
        status: "new",
        isReviewed: false,
        notes: "",
        assignedTo: null,
        reviewedBy: null,
        reviewedAt: null,
    });
};
