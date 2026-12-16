import dotenv from "dotenv";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";

dotenv.config();

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;

const parsePositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const userOrIpKey = (req) => {
  if (req.user?._id) {
    return `user:${req.user._id.toString()}`;
  }
  return ipKeyGenerator(req.ip || "unknown");
};

const createLimiter = ({
  identifier,
  windowMs,
  limit,
  message,
  skipSuccessfulRequests = false,
  keyGenerator,
}) =>
  rateLimit({
    identifier,
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests,
    ...(keyGenerator ? { keyGenerator } : {}),
    skip: () => process.env.RATE_LIMIT_ENABLED === "false",
    message: {
      success: false,
      message,
    },
  });

/**
 * General API limiter across all `/api/*` endpoints.
 */
export const apiLimiter = createLimiter({
  identifier: "api",
  windowMs: parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, FIFTEEN_MINUTES_MS),
  limit: parsePositiveInt(process.env.RATE_LIMIT_MAX, 500),
  message: "Too many requests from this IP, please try again later.",
});

/**
 * Strict limiter for login attempts (counts failed logins only).
 */
export const authLimiter = createLimiter({
  identifier: "auth-login",
  windowMs: parsePositiveInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS, FIFTEEN_MINUTES_MS),
  limit: parsePositiveInt(process.env.AUTH_RATE_LIMIT_MAX, 10),
  skipSuccessfulRequests: true,
  message: "Too many login attempts. Please try again later.",
});

/**
 * Limiter for unauthenticated public website forms and file submissions.
 */
export const publicFormLimiter = createLimiter({
  identifier: "public-form",
  windowMs: parsePositiveInt(process.env.PUBLIC_FORM_RATE_LIMIT_WINDOW_MS, ONE_HOUR_MS),
  limit: parsePositiveInt(process.env.PUBLIC_FORM_RATE_LIMIT_MAX, 10),
  message: "Too many submissions from this IP. Please try again later.",
});

/**
 * Limiter for email broadcast endpoint (keyed per authenticated user).
 */
export const mailLimiter = createLimiter({
  identifier: "mail-broadcast",
  windowMs: parsePositiveInt(process.env.MAIL_RATE_LIMIT_WINDOW_MS, FIFTEEN_MINUTES_MS),
  limit: parsePositiveInt(process.env.MAIL_RATE_LIMIT_MAX, 10),
  keyGenerator: userOrIpKey,
  message: "Too many email broadcast requests. Please wait before sending again.",
});

/**
 * Limiter for feedback, comment, and reaction mutations (keyed per user).
 */
export const feedbackWriteLimiter = createLimiter({
  identifier: "feedback-write",
  windowMs: parsePositiveInt(process.env.FEEDBACK_RATE_LIMIT_WINDOW_MS, FIFTEEN_MINUTES_MS),
  limit: parsePositiveInt(process.env.FEEDBACK_RATE_LIMIT_MAX, 30),
  keyGenerator: userOrIpKey,
  message: "Too many feedback actions. Please slow down and try again shortly.",
});
