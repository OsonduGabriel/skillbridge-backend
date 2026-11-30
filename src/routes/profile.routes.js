/**
 * PROFILE ROUTES DOCUMENTATION
 *
 * Base path: /api/v1/profiles
 * All profile routes require JWT authentication.
 *
 * @swagger
 * tags:
 *   - name: Profile
 *     description: Retrieve and update the authenticated user's profile
 */

/**
 * @swagger
 * /api/v1/profiles/me:
 *   get:
 *     summary: Get my profile
 *     description: Retrieve the authenticated user's account details and associated profile, if one exists.
 *     tags:
 *       - Profile
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Profile retrieved successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ProfileUserResponse'
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: User not found.
 *
 *   put:
 *     summary: Update my profile
 *     description: Create a profile if one does not exist, or update the authenticated user's existing profile. Only the supported profile fields are applied.
 *     tags:
 *       - Profile
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateProfileRequest'
 *     responses:
 *       200:
 *         description: Profile updated successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ProfileResponse'
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: User not found.
 */

/**
 * @swagger
 * /api/v1/profiles/me/image:
 *   post:
 *     summary: Upload my profile image
 *     description: Upload or replace the authenticated user's profile image. Supports JPEG, PNG, and WebP up to 5 MB.
 *     tags:
 *       - Profile
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - image
 *             properties:
 *               image:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Profile image uploaded successfully.
 *       400:
 *         description: No image supplied or unsupported image format.
 *       401:
 *         description: Authentication required.
 *       413:
 *         description: Image exceeds the 5 MB limit.
 *
 *   delete:
 *     summary: Delete my profile image
 *     description: Delete the authenticated user's profile image.
 *     tags:
 *       - Profile
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Profile image deleted successfully.
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: No profile image exists.
 *
 * @swagger
 * /api/v1/profiles/{userId}/image:
 *   get:
 *     summary: Get a user's public profile image
 *     description: Retrieve a user's profile image without authentication.
 *     tags:
 *       - Profile
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: ID of the user whose profile image is requested.
 *     responses:
 *       200:
 *         description: Profile image returned successfully.
 *         content:
 *           image/jpeg:
 *             schema:
 *               type: string
 *               format: binary
 *           image/png:
 *             schema:
 *               type: string
 *               format: binary
 *           image/webp:
 *             schema:
 *               type: string
 *               format: binary
 *       404:
 *         description: Profile image not found.
 */


import express from "express";

import {
    getMyProfile,
    updateMyProfile,
    uploadMyProfileImage,
    getPublicProfileImage,
    deleteMyProfileImage,
} from "../controllers/profile.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import profileImageUpload from "../middleware/profile-image.middleware.js";

const router = express.Router();

// Retrieve and update the authenticated user's profile.
router.get("/me", protect, getMyProfile);
router.put("/me", protect, updateMyProfile);

// Upload a profile image. The form-data field name must be "image".
router.post(
    "/me/image",
    protect,
    profileImageUpload.single("image"),
    uploadMyProfileImage
);

// Publicly retrieve a user's profile image.
router.get("/:userId/image", getPublicProfileImage);

// Delete the authenticated user's profile image.
router.delete("/me/image", protect, deleteMyProfileImage);

export default router;