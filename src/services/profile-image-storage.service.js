
import { randomUUID } from "node:crypto";

import {
    S3Client,
    PutObjectCommand,
    GetObjectCommand,
    DeleteObjectCommand,
} from "@aws-sdk/client-s3";

import { getCloudflareEnv } from "../utils/cloudflare-context.js";

// Create an S3-compatible client for Render.
const getR2Client = () => {
    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

    if (!accountId || !accessKeyId || !secretAccessKey) {
        throw new Error("Cloudflare R2 credentials are not configured.");
    }

    return new S3Client({
        region: "auto",
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: {
            accessKeyId,
            secretAccessKey,
        },
    });
};

// Get the configured R2 bucket name.
const getBucketName = () => {
    return process.env.R2_BUCKET_NAME || "skillbridge-cvs";
};

// Ensure operations are restricted to profile-image objects.
const isValidProfileImageKey = (fileKey) => {
    return (
        typeof fileKey === "string" &&
        /^profile-images\/[0-9a-f-]+\/[0-9a-f-]+\.(jpg|png|webp)$/i.test(fileKey)
    );
};

// Generate a safe image extension from the validated MIME type.
const getImageExtension = (mimetype) => {
    const extensions = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
    };

    const extension = extensions[mimetype];

    if (!extension) {
        throw new Error("Unsupported profile image format.");
    }

    return extension;
};

// Upload a profile image to R2.
export const uploadProfileImage = async (file, userId) => {
    if (!file?.buffer || !Buffer.isBuffer(file.buffer)) {
        throw new Error("Profile image buffer is missing.");
    }

    const extension = getImageExtension(file.mimetype);

    const fileKey =
        `profile-images/${userId}/${randomUUID()}.${extension}`;

    const cloudflareEnv = getCloudflareEnv();

    // Cloudflare Workers: use the existing R2 bucket binding.
    if (cloudflareEnv?.CV_BUCKET) {
        await cloudflareEnv.CV_BUCKET.put(fileKey, file.buffer, {
            httpMetadata: {
                contentType: file.mimetype,
            },
            customMetadata: {
                userId: String(userId),
            },
        });

        return fileKey;
    }

    // Do not silently fall back to S3 when running in a Worker.
    if (process.env.CLOUDFLARE_WORKER === "true") {
        throw new Error("Cloudflare R2 bucket binding is unavailable.");
    }

    // Render: use the S3-compatible R2 client.
    const client = getR2Client();

    await client.send(
        new PutObjectCommand({
            Bucket: getBucketName(),
            Key: fileKey,
            Body: file.buffer,
            ContentType: file.mimetype,
            Metadata: {
                userId: String(userId),
            },
        })
    );

    return fileKey;
};

// Retrieve a profile image from R2.
export const getProfileImage = async (fileKey) => {
    const cloudflareEnv = getCloudflareEnv();

    if (!isValidProfileImageKey(fileKey)) {
        return null;
    }
    if (cloudflareEnv?.CV_BUCKET) {
        const object = await cloudflareEnv.CV_BUCKET.get(fileKey);

        if (!object) {
            return null;
        }

        return {
            body: object,
            contentType: object.httpMetadata?.contentType,
            contentLength: object.size,
        };
    }

    if (process.env.CLOUDFLARE_WORKER === "true") {
        throw new Error("Cloudflare R2 bucket binding is unavailable.");
    }

    const client = getR2Client();

    try {
        const object = await client.send(
            new GetObjectCommand({
                Bucket: getBucketName(),
                Key: fileKey,
            })
        );

        return {
            body: object.Body,
            contentType: object.ContentType,
            contentLength: object.ContentLength,
        };
    } catch (error) {
        if (
            error.name === "NoSuchKey" ||
            error.$metadata?.httpStatusCode === 404
        ) {
            return null;
        }

        throw error;
    }
};

// Delete a profile image from R2.
export const deleteProfileImage = async (fileKey) => {

    if (!fileKey) {
        return;
    }

    if (!isValidProfileImageKey(fileKey)) {
        throw new Error("Invalid profile image storage key.");
    }
    const cloudflareEnv = getCloudflareEnv();

    if (cloudflareEnv?.CV_BUCKET) {
        await cloudflareEnv.CV_BUCKET.delete(fileKey);
        return;
    }

    if (process.env.CLOUDFLARE_WORKER === "true") {
        throw new Error("Cloudflare R2 bucket binding is unavailable.");
    }

    const client = getR2Client();

    await client.send(
        new DeleteObjectCommand({
            Bucket: getBucketName(),
            Key: fileKey,
        })
    );
};
