
/**
 * @swagger
 * tags:
 *   - name: Authentication
 *     description: User registration, email verification, login, and password recovery
 */

/**
 * @swagger
 * /api/v1/auth/register:
 *   post:
 *     tags: [Authentication]
 *     summary: Register a new user
 *     description: Creates a student account and sends a six-digit email verification code. The code expires after 10 minutes.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RegisterRequest'
 *     responses:
 *       201:
 *         description: Registration successful.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/RegisterResponse'
 *       400:
 *         description: Required registration fields are missing or invalid.
 *       409:
 *         description: Email already exists.
 *       500:
 *         description: Registration failed.
 */

/**
 * @swagger
 * /api/v1/auth/resend-verification-code:
 *   post:
 *     tags: [Authentication]
 *     summary: Resend email verification code
 *     description: Sends a new six-digit verification code to an unverified account. The previous code is replaced and the new code expires after 10 minutes.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ResendVerificationCodeRequest'
 *     responses:
 *       200:
 *         description: Verification code request processed.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthMessageResponse'
 *       400:
 *         description: Email is required.
 *       500:
 *         description: Resending verification code failed.
 */

/**
 * @swagger
 * /api/v1/auth/verify-email:
 *   post:
 *     tags: [Authentication]
 *     summary: Verify a user's email address
 *     description: Verifies a newly registered user's email using the six-digit code sent to their email. The code expires after 10 minutes.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/VerifyEmailRequest'
 *     responses:
 *       200:
 *         description: Email verified successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthMessageResponse'
 *       400:
 *         description: Email or verification code is missing or invalid.
 *       500:
 *         description: Email verification failed.
 */

/**
 * @swagger
 * /api/v1/auth/login:
 *   post:
 *     tags: [Authentication]
 *     summary: Log in a user
 *     description: Authenticates a verified user and returns their profile and a JWT access token valid for seven days.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginRequest'
 *     responses:
 *       200:
 *         description: Login successful.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LoginResponse'
 *       400:
 *         description: Email or password is missing.
 *       401:
 *         description: Invalid email or password.
 *       403:
 *         description: Email verification is required before login.
 *       500:
 *         description: Login failed.
 */

/**
 * @swagger
 * /api/v1/auth/forgot-password:
 *   post:
 *     tags: [Authentication]
 *     summary: Request a password reset code
 *     description: Sends a six-digit password reset code to the supplied email address. The code expires after 10 minutes. The response does not reveal whether an account exists.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ForgotPasswordRequest'
 *     responses:
 *       200:
 *         description: Password reset request processed.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthMessageResponse'
 *       400:
 *         description: Email is required.
 *       500:
 *         description: Password reset request failed.
 */

/**
 * @swagger
 * /api/v1/auth/verify-reset-code:
 *   post:
 *     tags: [Authentication]
 *     summary: Verify a password reset code
 *     description: Verifies the six-digit password reset code and returns a temporary reset authorization token valid for 10 minutes.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/VerifyResetCodeRequest'
 *     responses:
 *       200:
 *         description: Reset code verified. A temporary reset token is returned.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/VerifyResetCodeResponse'
 *       400:
 *         description: Email or reset code is missing or invalid.
 *       500:
 *         description: Reset code verification failed.
 */

/**
 * @swagger
 * /api/v1/auth/reset-password:
 *   post:
 *     tags: [Authentication]
 *     summary: Reset a user's password
 *     description: Resets the password after successful reset-code verification. The request body requires email, newPassword, and confirmPassword. The temporary reset token must be supplied in the Authorization header.
 *     parameters:
 *       - in: header
 *         name: Authorization
 *         required: true
 *         description: Temporary reset token returned by the verify-reset-code endpoint. Use the Bearer scheme.
 *         schema:
 *           type: string
 *         example: Bearer eyJhbGciOiJIUzI1NiIs...
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ResetPasswordRequest'
 *     responses:
 *       200:
 *         description: Password reset successful.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthMessageResponse'
 *       400:
 *         description: Required fields are missing, passwords do not match, or password is too short.
 *       401:
 *         description: Reset authorization is missing or invalid.
 *       500:
 *         description: Password reset failed.
 */

import express from "express";
import {
    register,
    resendVerificationCode,
    login,
    forgotPassword,
    verifyResetCode,
    resetPassword,
    verifyEmail,
} from "../controllers/auth.controller.js";

const router = express.Router();

router.post("/register", register);
router.post("/resend-verification-code", resendVerificationCode);
router.post("/verify-email", verifyEmail);
router.post("/login", login);
router.post("/forgot-password", forgotPassword);
router.post("/verify-reset-code", verifyResetCode);
router.post("/reset-password", resetPassword);

export default router;
