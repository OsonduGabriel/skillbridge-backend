
import multer from "multer";

// Keep profile images in memory before uploading them to R2.
const storage = multer.memoryStorage();

// Only allow supported image formats.
const fileFilter = (req, file, cb) => {
    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp",
    ];

    if (allowedTypes.includes(file.mimetype)) {
        return cb(null, true);
    }

    return cb(
        new Error("Only JPEG, PNG, and WebP images are allowed."),
        false
    );
};

const profileImageUpload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
    },
});

export default profileImageUpload;
