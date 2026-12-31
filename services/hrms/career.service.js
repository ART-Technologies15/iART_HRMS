import * as careerRepo from "../../repositories/hrms/career.repository.js";
import * as websiteRepo from "../../repositories/hrms/website.repository.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { isValidObjectId, parseJsonOrThrow, uploadSingleFileToS3 } from "../../utils/request.js";
import { AppError } from "../../utils/AppError.js";

const parseCreateArray = (value) => {
    if (!value) return [];
    if (Array.isArray(value)) return value;
    if (typeof value === "string") {
        try {
            const parsed = JSON.parse(value);
            if (Array.isArray(parsed)) return parsed;
            return [value];
        } catch {
            return value
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean);
        }
    }
    return [];
};

const parseUpdateArray = (value, fallback) => {
    if (value === undefined) return fallback;
    if (Array.isArray(value)) return value;
    if (typeof value === "string") {
        try {
            const parsed = JSON.parse(value);
            if (Array.isArray(parsed)) return parsed;
        } catch {
            // fall through to comma split
        }
        return value
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean);
    }
    return fallback;
};

/**
 * Shared query implementation for both `getWebsiteOpportunities` (internal)
 * and `getOpportunities` (public), preserving exact per-route defaults and projections.
 */
const queryOpportunities = async (
    queryParams = {},
    { defaultLimit = 10, publicCareerProjection = false } = {}
) => {
    const {
        type,
        page = 1,
        limit = defaultLimit,
        search = "",
        category = "",
        subCategory = "",
        status = "",
        internshipType = "",
        experience = "",
    } = queryParams;

    const normalizedType = type?.trim().toLowerCase();
    if (!normalizedType || !["training", "career", "internship"].includes(normalizedType)) {
        throw new AppError(
            "Invalid type. Type must be 'training', 'career', or 'internship'.",
            400
        );
    }

    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.max(Number(limit) || 10, 1);
    const skip = (pageNumber - 1) * limitNumber;
    const searchValue = String(search).trim();

    if (normalizedType === "training") {
        const query = {};
        if (searchValue) {
            const searchRegex = { $regex: searchValue, $options: "i" };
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
        if (String(category).trim()) {
            query.category = { $regex: String(category).trim(), $options: "i" };
        }
        if (String(subCategory).trim()) {
            query.subCategory = { $regex: String(subCategory).trim(), $options: "i" };
        }
        if (String(experience).trim()) {
            query.experience = String(experience).trim();
        }
        if (String(status).trim()) {
            query.status = String(status).trim();
        }

        const [total, data] = await Promise.all([
            websiteRepo.countTraining(query),
            websiteRepo.findTrainingPaginated(query, { skip, limit: limitNumber }),
        ]);

        return {
            type: "training",
            data,
            pagination: buildPaginationMeta(total, pageNumber, limitNumber),
        };
    }

    const query = {};
    if (searchValue) {
        const searchRegex = { $regex: searchValue, $options: "i" };
        query.$or = [
            { title: searchRegex },
            { category: searchRegex },
            { subCategory: searchRegex },
            { description: searchRegex },
            { location: searchRegex },
        ];
    }

    query.opportunityType = normalizedType === "internship" ? "internship" : "job";

    if (
        String(internshipType).trim() &&
        ["paid", "unpaid"].includes(String(internshipType).trim().toLowerCase())
    ) {
        query.internshipType = String(internshipType).trim().toLowerCase();
    }
    if (String(category).trim()) {
        query.category = { $regex: String(category).trim(), $options: "i" };
    }
    if (String(subCategory).trim()) {
        query.subCategory = { $regex: String(subCategory).trim(), $options: "i" };
    }
    if (String(status).trim()) {
        query.status = String(status).trim();
    }

    const options = publicCareerProjection
        ? {
            select: "title opportunityType internshipType category subCategory description salary vacancies",
            skip,
            limit: limitNumber,
        }
        : {
            populate: [
                { path: "createdBy", select: "name email role employeeId" },
                { path: "updatedBy", select: "name email role employeeId" },
            ],
            skip,
            limit: limitNumber,
        };

    const [total, data] = await Promise.all([
        careerRepo.countPosts(query),
        careerRepo.findPostsPaginated(query, options),
    ]);

    return {
        type: normalizedType,
        data,
        pagination: buildPaginationMeta(total, pageNumber, limitNumber),
    };
};

export const createCareerPost = async (actor, body) => {
    const {
        title,
        opportunityType,
        internshipType,
        category,
        subCategory,
        description,
        responsibilities,
        requirements,
        skills,
        salary,
        duration,
        location,
        workMode,
        vacancies,
        applicationDeadline,
        isActive,
        status,
    } = body;

    const requiredFields = { title, opportunityType, category, subCategory, description };
    const missingFields = Object.entries(requiredFields)
        .filter(([, value]) =>
            value === undefined || value === null || (typeof value === "string" && !value.trim())
        )
        .map(([key]) => key);

    if (missingFields.length > 0) {
        throw new AppError(`Missing required fields: ${missingFields.join(", ")}`, 400);
    }

    if (!["job", "internship"].includes(opportunityType)) {
        throw new AppError("Opportunity type must be either job or internship.", 400);
    }

    if (opportunityType === "internship" && !["paid", "unpaid"].includes(internshipType)) {
        throw new AppError("Internship type is required and must be either paid or unpaid.", 400);
    }

    let parsedSalary = {
        min: null,
        max: null,
        currency: "INR",
        period: "monthly",
        displayText: "",
    };

    if (salary) {
        parsedSalary = parseJsonOrThrow(salary, "Invalid salary format.");
    }

    if (opportunityType === "internship") {
        parsedSalary = {
            min: null,
            max: null,
            currency: "INR",
            period: "monthly",
            displayText: "",
        };
    }

    let parsedDuration = { value: null, unit: "months" };
    if (duration) {
        parsedDuration = parseJsonOrThrow(duration, "Invalid duration format.");
    }

    const parsedVacancies = vacancies !== undefined ? Number(vacancies) : 1;
    if (!Number.isInteger(parsedVacancies) || parsedVacancies < 1) {
        throw new AppError("Vacancies must be a positive integer.", 400);
    }

    let parsedDeadline = null;
    if (applicationDeadline) {
        parsedDeadline = new Date(applicationDeadline);
        if (Number.isNaN(parsedDeadline.getTime())) {
            throw new AppError("Invalid application deadline.", 400);
        }
    }

    const finalStatus = status || "draft";
    if (!["draft", "published", "closed", "archived"].includes(finalStatus)) {
        throw new AppError("Invalid career post status.", 400);
    }

    return careerRepo.createPost({
        title: title.trim(),
        opportunityType,
        internshipType: opportunityType === "internship" ? internshipType : undefined,
        category: category.trim(),
        subCategory: subCategory.trim(),
        description: description.trim(),
        responsibilities: parseCreateArray(responsibilities),
        requirements: parseCreateArray(requirements),
        skills: parseCreateArray(skills),
        salary: parsedSalary,
        duration: parsedDuration,
        location: location?.trim() || "Remote",
        workMode: workMode || "onsite",
        vacancies: parsedVacancies,
        applicationDeadline: parsedDeadline,
        isActive: typeof isActive === "boolean" ? isActive : true,
        status: finalStatus,
        publishedAt: finalStatus === "published" ? new Date() : null,
        createdBy: actor._id || actor.id,
        updatedBy: null,
    });
};

export const updateCareerPost = async (actor, id, body) => {
    const careerPost = await careerRepo.findPostById(id);
    if (!careerPost) throw new AppError("Career post not found.", 404);

    const {
        title,
        opportunityType,
        internshipType,
        category,
        subCategory,
        description,
        responsibilities,
        requirements,
        skills,
        salary,
        duration,
        location,
        workMode,
        vacancies,
        applicationDeadline,
        isActive,
        status,
    } = body;

    const finalOpportunityType = opportunityType || careerPost.opportunityType;
    if (!["job", "internship"].includes(finalOpportunityType)) {
        throw new AppError("Invalid opportunity type.", 400);
    }

    if (finalOpportunityType === "internship") {
        const finalInternshipType = internshipType || careerPost.internshipType;
        if (!["paid", "unpaid"].includes(finalInternshipType)) {
            throw new AppError("Internship type must be paid or unpaid.", 400);
        }
    }

    careerPost.title = title?.trim() || careerPost.title;
    careerPost.opportunityType = finalOpportunityType;
    careerPost.internshipType =
        finalOpportunityType === "internship"
            ? internshipType || careerPost.internshipType
            : undefined;
    careerPost.category = category?.trim() || careerPost.category;
    careerPost.subCategory = subCategory?.trim() || careerPost.subCategory;
    careerPost.description = description?.trim() || careerPost.description;
    careerPost.responsibilities = parseUpdateArray(responsibilities, careerPost.responsibilities);
    careerPost.requirements = parseUpdateArray(requirements, careerPost.requirements);
    careerPost.skills = parseUpdateArray(skills, careerPost.skills);

    if (salary !== undefined) {
        careerPost.salary = typeof salary === "string" ? JSON.parse(salary) : salary;
    }
    if (duration !== undefined) {
        careerPost.duration = typeof duration === "string" ? JSON.parse(duration) : duration;
    }
    if (location !== undefined) careerPost.location = location.trim();
    if (workMode !== undefined) careerPost.workMode = workMode;

    if (vacancies !== undefined) {
        const parsedVacancies = Number(vacancies);
        if (!Number.isInteger(parsedVacancies) || parsedVacancies < 1) {
            throw new AppError("Vacancies must be a positive integer.", 400);
        }
        careerPost.vacancies = parsedVacancies;
    }

    if (applicationDeadline !== undefined) {
        careerPost.applicationDeadline = applicationDeadline ? new Date(applicationDeadline) : null;
    }

    if (isActive !== undefined) {
        careerPost.isActive = isActive === true || isActive === "true";
    }

    if (status !== undefined) {
        if (!["draft", "published", "closed", "archived"].includes(status)) {
            throw new AppError("Invalid career post status.", 400);
        }
        careerPost.status = status;
        if (status === "published" && !careerPost.publishedAt) {
            careerPost.publishedAt = new Date();
        }
        if (status === "closed" && !careerPost.closedAt) {
            careerPost.closedAt = new Date();
        }
    }

    careerPost.updatedBy = actor._id || actor.id;
    await careerPost.save();
    return careerPost;
};

export const closeCareerPost = async (actor, id) => {
    const careerPost = await careerRepo.findPostById(id);
    if (!careerPost) throw new AppError("Career post not found.", 404);

    careerPost.status = "closed";
    careerPost.isActive = false;
    careerPost.closedAt = new Date();
    careerPost.updatedBy = actor._id || actor.id;
    await careerPost.save();
    return careerPost;
};

export const getAllCareerPosts = async (queryParams = {}) => {
    const {
        page = 1,
        limit = 10,
        search = "",
        opportunityType = "",
        category = "",
        status = "",
        isActive,
    } = queryParams;

    const pageNumber = Math.max(Number(page), 1);
    const limitNumber = Math.max(Number(limit), 1);
    const skip = (pageNumber - 1) * limitNumber;

    const query = {};
    if (String(search).trim()) {
        const s = String(search).trim();
        query.$or = [
            { title: { $regex: s, $options: "i" } },
            { category: { $regex: s, $options: "i" } },
            { subCategory: { $regex: s, $options: "i" } },
            { description: { $regex: s, $options: "i" } },
        ];
    }
    if (opportunityType && ["job", "internship"].includes(opportunityType)) {
        query.opportunityType = opportunityType;
    }
    if (String(category).trim()) {
        query.category = { $regex: String(category).trim(), $options: "i" };
    }
    if (status && ["draft", "published", "closed", "archived"].includes(status)) {
        query.status = status;
    }
    if (isActive !== undefined) {
        query.isActive = isActive === "true";
    }

    const [total, careerPosts] = await Promise.all([
        careerRepo.countPosts(query),
        careerRepo.findPostsPaginated(query, {
            populate: [
                { path: "createdBy", select: "name email role" },
                { path: "updatedBy", select: "name email role" },
            ],
            skip,
            limit: limitNumber,
        }),
    ]);

    return {
        careerPosts,
        pagination: buildPaginationMeta(total, pageNumber, limitNumber),
    };
};

export const getWebsiteOpportunities = (queryParams) =>
    queryOpportunities(queryParams, { defaultLimit: 10, publicCareerProjection: false });

export const getPublicOpportunities = (queryParams) =>
    queryOpportunities(queryParams, { defaultLimit: 50, publicCareerProjection: true });

export const getCareerPostById = async (id) => {
    if (!isValidObjectId(id)) throw new AppError("Invalid career post ID.", 400);

    const careerPost = await careerRepo.findPostById(id, {
        populate: [
            { path: "createdBy", select: "name email role employeeId" },
            { path: "updatedBy", select: "name email role employeeId" },
        ],
        lean: true,
    });

    if (!careerPost) throw new AppError("Career post not found.", 404);

    const applications = await careerRepo.findApplicationsByPost(id);
    return {
        careerPost,
        applications,
        totalApplications: applications.length,
    };
};

export const getOpportunityDetails = async (id) => {
    if (!id) throw new AppError("Opportunity ID is required.", 400);
    if (!isValidObjectId(id)) throw new AppError("Invalid opportunity ID.", 400);

    const opportunity = await careerRepo.findPostById(id, {
        select: "-createdBy -updatedBy -createdAt -updatedAt -__v",
    });

    if (!opportunity) throw new AppError("Opportunity not found.", 404);
    return opportunity;
};

export const updateCareerApplicationStatus = async (actor, id, { status, note = "" }) => {
    if (!id) throw new AppError("Application ID is required", 400);
    if (!isValidObjectId(id)) throw new AppError("Invalid application ID", 400);

    const allowedStatuses = [
        "new",
        "reviewing",
        "shortlisted",
        "interview",
        "selected",
        "rejected",
        "withdrawn",
    ];
    if (!status) throw new AppError("Status is required", 400);
    if (!allowedStatuses.includes(status)) {
        throw new AppError(
            `Invalid status. Allowed statuses are: ${allowedStatuses.join(", ")}`,
            400
        );
    }

    const application = await careerRepo.findApplicationById(id);
    if (!application) throw new AppError("Career application not found", 404);

    if (application.status === status) {
        throw new AppError(`Application is already '${status}'`, 400);
    }

    application.statusHistory.push({
        status,
        changedBy: actor?._id || actor?.id || null,
        changedAt: new Date(),
        note: typeof note === "string" ? note.trim() : "",
    });

    await application.save();

    return careerRepo.findApplicationById(id, {
        populate: [
            { path: "careerPost", select: "title opportunityType category subCategory location workMode" },
            { path: "assignedTo", select: "name email role employeeId" },
            { path: "reviewedBy", select: "name email role employeeId" },
            { path: "statusHistory.changedBy", select: "name email role employeeId" },
        ],
        lean: true,
    });
};

export const applyForCareer = async (body, files = {}) => {
    const {
        careerPostId,
        fullName,
        email,
        phone,
        experience,
        pastExperience,
        linkedinProfile,
        githubProfile,
        portfolio,
        about,
        consent,
        currentLocation,
    } = body;

    if (!careerPostId) throw new AppError("Career post ID is required", 400);
    if (!isValidObjectId(careerPostId)) throw new AppError("Invalid career post ID", 400);
    if (!fullName?.trim()) throw new AppError("Full name is required", 400);
    if (!email?.trim()) throw new AppError("Email is required", 400);
    if (!phone?.trim()) throw new AppError("Phone number is required", 400);
    if (!experience) throw new AppError("Experience is required", 400);

    const hasConsent = consent === true || consent === "true" || consent === 1 || consent === "1";
    if (!hasConsent) throw new AppError("Please provide consent before applying", 400);

    const careerPost = await careerRepo.findPostById(careerPostId);
    if (!careerPost) throw new AppError("Career post not found", 404);

    if (careerPost.status !== "published" || careerPost.isActive !== true) {
        throw new AppError("This career opportunity is not accepting applications", 400);
    }

    if (careerPost.applicationDeadline && new Date() > new Date(careerPost.applicationDeadline)) {
        throw new AppError("The application deadline has passed", 400);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingApplication = await careerRepo.findOneApplication({
        careerPost: careerPost._id,
        email: normalizedEmail,
    });

    if (existingApplication) {
        throw new AppError("You have already applied for this opportunity", 409, {
            applicationId: existingApplication._id,
        });
    }

    let parsedPastExperience = [];
    if (pastExperience) {
        parsedPastExperience = parseJsonOrThrow(pastExperience, "Invalid past experience format");
    }
    if (!Array.isArray(parsedPastExperience)) {
        throw new AppError("Past experience must be an array", 400);
    }

    let parsedCurrentLocation = { city: "", state: "", country: "" };
    if (currentLocation) {
        parsedCurrentLocation = parseJsonOrThrow(currentLocation, "Invalid current location format");
    }

    let resumeData = { fileName: "", fileUrl: "", fileKey: "", uploadedAt: null };
    const resumeFile = files.resume?.[0];
    if (resumeFile) {
        const fileUrl = await uploadSingleFileToS3(resumeFile);
        resumeData = {
            fileName: resumeFile.originalname,
            fileUrl,
            fileKey: "",
            uploadedAt: new Date(),
        };
    }

    const application = await careerRepo.createApplication({
        careerPost: careerPost._id,
        fullName: fullName.trim(),
        email: normalizedEmail,
        phone: phone.trim(),
        experience,
        pastExperience: parsedPastExperience,
        opportunityType: careerPost.opportunityType,
        category: careerPost.category,
        subCategory: careerPost.subCategory,
        linkedinProfile: linkedinProfile?.trim() || "",
        githubProfile: githubProfile?.trim() || "",
        portfolio: portfolio?.trim() || "",
        about: about?.trim() || "",
        resume: resumeData,
        consent: true,
        currentLocation: {
            city: parsedCurrentLocation.city?.trim() || "",
            state: parsedCurrentLocation.state?.trim() || "",
            country: parsedCurrentLocation.country?.trim() || "",
        },
        status: "new",
        statusHistory: [
            {
                status: "new",
                changedBy: null,
                changedAt: new Date(),
                note: "Application submitted",
            },
        ],
    });

    return careerRepo.findApplicationById(application._id, {
        populate: [
            { path: "careerPost", select: "title opportunityType category subCategory location workMode" },
        ],
        lean: true,
    });
};
