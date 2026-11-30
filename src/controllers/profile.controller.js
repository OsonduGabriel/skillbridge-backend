import Profile from "../models/profile.model.js";
import {
  uploadProfileImage,
  getProfileImage,
  deleteProfileImage,
} from "../services/profile-image-storage.service.js";
import { getProfileByUserId, updateProfile, upsertMyProfile as upsertMyProfileService, } from "../services/profile.service.js";
import { profileSchema } from "../validators/profile.validator.js";


export const getMyProfile = async (req, res, next) => {
  try {
    const profile = await getProfileByUserId(req.user.id);

    res.status(200).json({
      success: true,
      message: "Profile retrieved successfully",
      data: profile,
    });
  } catch (error) {
    next(error);
  }
};


export const updateMyProfile = async (req, res, next) => {
  try {
    const validation = profileSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid profile data.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const profile = await updateProfile(
      req.user.id,
      validation.data
    );

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      data: profile,
    });
  } catch (error) {
    next(error);
  }
};


// PUT /api/v1/users/me/profile
export const upsertMyProfile = async (req, res) => {
  try {
    const validation = profileSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid profile data.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    // Use the authenticated user's ID from the JWT.
    const profile = await upsertMyProfileService(
      req.user.id,
      validation.data
    );

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "User account not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile saved successfully.",
      data: {
        profile,
      },
    });
  } catch (error) {
    console.error("Save profile error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to save profile.",
    });
  }
};


const isValidUserId = (userId) => {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    userId
  );
};

// POST /api/v1/profiles/me/image
// Upload or replace the authenticated user's profile image.
export const uploadMyProfileImage = async (req, res, next) => {
  let newFileKey;

  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a profile image to upload.",
      });
    }

    const userId = req.user.id;

    const [profile] = await Profile.findOrCreate({
      where: { userId },
      defaults: { userId },
    });

    const oldFileKey = profile.profileImage;

    // Upload the new image to R2.
    newFileKey = await uploadProfileImage(req.file, userId);

    // Update the database with the new storage key.
    await profile.update({ profileImage: newFileKey });
    // Delete the old image only after the database update succeeds.
    if (oldFileKey && oldFileKey !== newFileKey) {
      await deleteProfileImage(oldFileKey).catch((cleanupError) => {
        console.error("Old profile image cleanup failed:", cleanupError);
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile image uploaded successfully.",
      data: {
        profileImage: newFileKey,
        imageUrl: `/api/v1/profiles/${userId}/image`,
      },
    });
  } catch (error) {
    // Clean up an uploaded image if a later operation fails.
    if (newFileKey) {
      await deleteProfileImage(newFileKey).catch((cleanupError) => {
        console.error("Profile image cleanup failed:", cleanupError);
      });
    }

    next(error);
  }
};

// GET /api/v1/profiles/:userId/image
// Publicly retrieve a user's profile image.
export const getPublicProfileImage = async (req, res, next) => {
  try {
    const { userId } = req.params;

    if (!isValidUserId(userId)) {
      return res.status(404).json({
        success: false,
        message: "Profile image not found.",
      });
    }

    const profile = await Profile.findOne({
      where: { userId },
      attributes: ["profileImage"],
    });

    if (!profile?.profileImage) {
      return res.status(404).json({
        success: false,
        message: "Profile image not found.",
      });
    }

    const image = await getProfileImage(profile.profileImage);

    if (!image) {
      return res.status(404).json({
        success: false,
        message: "Profile image not found.",
      });
    }

    let imageBuffer;

    if (Buffer.isBuffer(image.body)) {
      imageBuffer = image.body;
    } else if (typeof image.body.transformToByteArray === "function") {
      imageBuffer = Buffer.from(
        await image.body.transformToByteArray()
      );
    } else if (typeof image.body.arrayBuffer === "function") {
      imageBuffer = Buffer.from(
        await image.body.arrayBuffer()
      );
    } else {
      throw new Error("Unsupported profile image response body.");
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowedTypes.includes(image.contentType)) {
      throw new Error("Invalid stored profile image content type.");
    }

    res.set({
      "Content-Type": image.contentType,
      "Content-Length": String(imageBuffer.length),
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    });

    return res.status(200).send(imageBuffer);
  } catch (error) {
    next(error);
  }
};

// DELETE /api/v1/profiles/me/image
// Delete the authenticated user's profile image.
export const deleteMyProfileImage = async (req, res, next) => {
  try {
    const profile = await Profile.findOne({
      where: { userId: req.user.id },
    });

    if (!profile?.profileImage) {
      return res.status(404).json({
        success: false,
        message: "You do not have a profile image.",
      });
    }

    const oldFileKey = profile.profileImage;

    // Clear the database reference first.
    await profile.update({ profileImage: null });

    // Attempt storage cleanup after the database update.
    await deleteProfileImage(oldFileKey).catch((cleanupError) => {
      console.error("Profile image deletion from R2 failed:", cleanupError);
    });

    return res.status(200).json({
      success: true,
      message: "Profile image deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};
