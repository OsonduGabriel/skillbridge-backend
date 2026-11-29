import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/user.model.js";
import crypto from "node:crypto";
import { sendVerificationEmail, sendPasswordResetEmail, } from "../config/mailer.js";

const VERIFICATION_CODE_EXPIRY_MINUTES = 10;
const MAX_VERIFICATION_ATTEMPTS = 5;

const hashCode = (code) =>
  crypto.createHash("sha256").update(code).digest("hex");

export const generateToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      role: user.role,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "7d",
    }
  );
};

export const registerUser = async ({ fullName, email, password }) => {
  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await User.findOne({
    where: { email: normalizedEmail },
  });

  if (existingUser) {
    const error = new Error(
      "Email already exists. Please log in or use another email address."
    );
    error.statusCode = 409;
    throw error;
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const code = crypto.randomInt(100000, 1000000).toString();

  const user = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    password: hashedPassword,
    role: "student",
    isVerified: false,
    emailVerificationCodeHash: hashCode(code),
    emailVerificationExpiresAt: new Date(
      Date.now() + VERIFICATION_CODE_EXPIRY_MINUTES * 60 * 1000
    ),
    emailVerificationAttempts: 0,
  });

  try {
    await sendVerificationEmail(normalizedEmail, code);
  } catch (error) {
    // Keep the account and its verification code so a resend
    // workflow can be used if email delivery temporarily fails.
    console.error("Verification email delivery failed:", error.message);
    throw new Error(
      "Account created, but the verification email could not be sent. Please contact support to resend it."
    );
  }

  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    isVerified: user.isVerified,
  };
};


export const resendVerificationCodeService = async (email) => {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({
    where: { email: normalizedEmail },
  });

  // Avoid revealing whether an account exists.
  if (!user || user.isVerified) {
    return {
      message:
        "If the account exists and needs verification, a new code will be sent.",
    };
  }

  const previousState = {
    hash: user.emailVerificationCodeHash,
    expiresAt: user.emailVerificationExpiresAt,
    attempts: user.emailVerificationAttempts,
  };

  const code = crypto.randomInt(100000, 1000000).toString();

  user.emailVerificationCodeHash = hashCode(code);
  user.emailVerificationExpiresAt = new Date(
    Date.now() + VERIFICATION_CODE_EXPIRY_MINUTES * 60 * 1000
  );
  user.emailVerificationAttempts = 0;

  await user.save();

  try {
    await sendVerificationEmail(normalizedEmail, code);
  } catch (error) {
    console.error("Resend verification email failed:", error.message);

    // Restore the previous code if email delivery fails.
    user.emailVerificationCodeHash = previousState.hash;
    user.emailVerificationExpiresAt = previousState.expiresAt;
    user.emailVerificationAttempts = previousState.attempts;

    await user.save();

    throw new Error(
      "Unable to resend verification code. Please try again later."
    );
  }

  return {
    message:
      "If the account exists and needs verification, a new code will be sent.",
  };
};



export const verifyEmailService = async (email, code) => {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({
    where: { email: normalizedEmail },
  });

  if (!user) {
    throw new Error("Invalid or expired verification code");
  }

  // Already verified? Return success instead of throwing an error.
  if (user.isVerified) {
    return {
      message: "Email already verified. You can now log in.",
    };
  }

  if (!user.emailVerificationCodeHash) {
    throw new Error("Invalid or expired verification code");
  }

  if (
    !user.emailVerificationExpiresAt ||
    new Date(user.emailVerificationExpiresAt).getTime() <= Date.now()
  ) {
    throw new Error("Invalid or expired verification code");
  }

  if (user.emailVerificationAttempts >= MAX_VERIFICATION_ATTEMPTS) {
    throw new Error("Too many attempts. Please request a new code.");
  }

  const normalizedCode = String(code).trim();

  user.emailVerificationAttempts += 1;

  if (hashCode(normalizedCode) !== user.emailVerificationCodeHash) {
    await user.save();
    throw new Error("Invalid or expired verification code");
  }

  user.isVerified = true;
  user.emailVerificationCodeHash = null;
  user.emailVerificationExpiresAt = null;
  user.emailVerificationAttempts = 0;

  await user.save();

  return {
    message: "Email verified successfully. You can now log in.",
  };
};




export const loginUser = async ({ email, password }) => {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({
    where: { email: normalizedEmail },
  });

  if (!user) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  const isPasswordValid = await bcrypt.compare(
    password,
    user.password
  );

  if (!isPasswordValid) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  if (user.isVerified !== true) {
    const error = new Error(
      "Please verify your email before logging in"
    );
    error.statusCode = 403;
    throw error;
  }

  const token = generateToken(user);

  return {
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      isVerified: user.isVerified,
    },
    token,
  };
};


const RESET_CODE_EXPIRY_MINUTES = 10;
const MAX_RESET_ATTEMPTS = 5;

const hashResetCode = (code) =>
  crypto.createHash("sha256").update(code).digest("hex");


export const forgotPasswordService = async (email) => {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({
    where: { email: normalizedEmail },
  });

  // Do not reveal whether an account exists.
  if (!user) {
    return {
      message: "If the account exists, a reset code will be sent.",
    };
  }

  const code = crypto.randomInt(100000, 1000000).toString();

  user.passwordResetCodeHash = hashResetCode(code);
  user.passwordResetExpiresAt = new Date(
    Date.now() + RESET_CODE_EXPIRY_MINUTES * 60 * 1000
  );
  user.passwordResetAttempts = 0;

  await user.save();

  try {
    await sendPasswordResetEmail(normalizedEmail, code);
  } catch (error) {
    console.error(
      "Password reset email delivery failed:",
      error.message
    );

    // Invalidate the code if email delivery fails.
    user.passwordResetCodeHash = null;
    user.passwordResetExpiresAt = null;
    user.passwordResetAttempts = 0;

    await user.save();

    throw new Error(
      "Unable to send password reset email. Please try again later."
    );
  }

  return {
    message: "If the account exists, a reset code will be sent.",
  };
};



export const verifyResetCodeService = async (email, code) => {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({
    where: { email: normalizedEmail },
  });

  if (!user || !user.passwordResetCodeHash) {
    throw new Error("Invalid or expired reset code");
  }

  if (
    !user.passwordResetExpiresAt ||
    user.passwordResetExpiresAt.getTime() <= Date.now()
  ) {
    throw new Error("Invalid or expired reset code");
  }

  if (user.passwordResetAttempts >= MAX_RESET_ATTEMPTS) {
    throw new Error("Too many attempts. Request a new reset code.");
  }

  const normalizedCode = String(code).trim();

  if (hashResetCode(normalizedCode) !== user.passwordResetCodeHash) {
    user.passwordResetAttempts += 1;
    await user.save();

    throw new Error("Invalid or expired reset code");
  }

  const resetToken = jwt.sign(
    {
      purpose: "password-reset",
      email: normalizedEmail,
    },
    process.env.JWT_SECRET,
    {
      subject: String(user.id),
      expiresIn: "10m",
    }
  );

  return {
    message: "Reset code verified successfully",
    resetToken,
  };
};


export const resetPasswordService = async ({ email, newPassword, confirmPassword, resetToken, }) => {
  const normalizedEmail = email.trim().toLowerCase();

  if (newPassword !== confirmPassword) {
    throw new Error("New password and confirm password do not match");
  }

  if (newPassword.length < 8) {
    throw new Error("Password must be at least 8 characters long");
  }

  if (!resetToken) {
    throw new Error("Password reset authorization is required");
  }

  let decoded;

  try {
    decoded = jwt.verify(resetToken, process.env.JWT_SECRET);
  } catch {
    throw new Error("Invalid or expired password reset authorization");
  }

  if (
    decoded.purpose !== "password-reset" ||
    decoded.email !== normalizedEmail
  ) {
    throw new Error("Invalid password reset authorization");
  }

  const user = await User.findOne({
    where: { email: normalizedEmail },
  });

  if (!user || String(user.id) !== decoded.sub) {
    throw new Error("Invalid password reset authorization");
  }

  if (
    !user.passwordResetCodeHash ||
    !user.passwordResetExpiresAt ||
    user.passwordResetExpiresAt.getTime() <= Date.now()
  ) {
    throw new Error("Invalid or expired reset authorization");
  }

  user.password = await bcrypt.hash(newPassword, 10);

  user.passwordResetCodeHash = null;
  user.passwordResetExpiresAt = null;
  user.passwordResetAttempts = 0;

  await user.save();

  return {
    message: "Password reset successful",
  };
};
