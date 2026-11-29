
const authSchema = {
  RegisterRequest: {
    type: "object",
    required: ["fullName", "email", "password"],
    properties: {
      fullName: {
        type: "string",
        example: "Gabriel Osondu",
      },
      email: {
        type: "string",
        format: "email",
        example: "gabriel@example.com",
      },
      password: {
        type: "string",
        format: "password",
        minLength: 8,
        example: "ExamplePassword123!",
      },
    },
    additionalProperties: false,
  },

  ResendVerificationCodeRequest: {
    type: "object",
    required: ["email"],
    properties: {
      email: {
        type: "string",
        format: "email",
        example: "gabriel@example.com",
      },
    },
    additionalProperties: false,
  },

  VerifyEmailRequest: {
    type: "object",
    required: ["email", "code"],
    properties: {
      email: {
        type: "string",
        format: "email",
        example: "gabriel@example.com",
      },
      code: {
        type: "string",
        pattern: "^\\d{6}$",
        example: "123456",
        description: "Six-digit email verification code. Expires after 10 minutes.",
      },
    },
    additionalProperties: false,
  },

  LoginRequest: {
    type: "object",
    required: ["email", "password"],
    properties: {
      email: {
        type: "string",
        format: "email",
        example: "gabriel@example.com",
      },
      password: {
        type: "string",
        format: "password",
        example: "ExamplePassword123!",
      },
    },
    additionalProperties: false,
  },

  ForgotPasswordRequest: {
    type: "object",
    required: ["email"],
    properties: {
      email: {
        type: "string",
        format: "email",
        example: "gabriel@example.com",
      },
    },
    additionalProperties: false,
  },

  VerifyResetCodeRequest: {
    type: "object",
    required: ["email", "code"],
    properties: {
      email: {
        type: "string",
        format: "email",
        example: "gabriel@example.com",
      },
      code: {
        type: "string",
        pattern: "^\\d{6}$",
        example: "123456",
        description: "Six-digit password reset code. Expires after 10 minutes.",
      },
    },
    additionalProperties: false,
  },

  ResetPasswordRequest: {
    type: "object",
    required: ["email", "newPassword", "confirmPassword"],
    properties: {
      email: {
        type: "string",
        format: "email",
        example: "gabriel@example.com",
      },
      newPassword: {
        type: "string",
        format: "password",
        minLength: 8,
        example: "NewSecurePassword123!",
      },
      confirmPassword: {
        type: "string",
        format: "password",
        minLength: 8,
        example: "NewSecurePassword123!",
      },
    },
    additionalProperties: false,
  },

  AuthUser: {
    type: "object",
    required: ["id", "fullName", "email", "role", "isVerified"],
    properties: {
      id: {
        type: "string",
        format: "uuid",
      },
      fullName: {
        type: "string",
        example: "Gabriel Osondu",
      },
      email: {
        type: "string",
        format: "email",
        example: "gabriel@example.com",
      },
      role: {
        type: "string",
        example: "student",
      },
      isVerified: {
        type: "boolean",
        example: true,
      },
    },
  },

  RegisterResponse: {
    type: "object",
    required: ["success", "message", "data"],
    properties: {
      success: {
        type: "boolean",
        example: true,
      },
      message: {
        type: "string",
        example: "Registration successful. Check your email for the six-digit verification code.",
      },
      data: {
        type: "object",
        properties: {
          user: {
            $ref: "#/components/schemas/AuthUser",
          },
        },
      },
    },
  },

  LoginResponse: {
    type: "object",
    required: ["success", "message", "data"],
    properties: {
      success: {
        type: "boolean",
        example: true,
      },
      message: {
        type: "string",
        example: "Login successful",
      },
      data: {
        type: "object",
        required: ["user", "token"],
        properties: {
          user: {
            $ref: "#/components/schemas/AuthUser",
          },
          token: {
            type: "string",
            description: "JWT access token valid for seven days.",
          },
        },
      },
    },
  },

  VerifyResetCodeResponse: {
    type: "object",
    required: ["success", "message", "data"],
    properties: {
      success: {
        type: "boolean",
        example: true,
      },
      message: {
        type: "string",
        example: "Reset code verified successfully",
      },
      data: {
        type: "object",
        required: ["resetToken"],
        properties: {
          resetToken: {
            type: "string",
            description: "Temporary password-reset authorization token valid for 10 minutes. Use it as a Bearer token when resetting the password.",
          },
        },
      },
    },
  },

  AuthMessageResponse: {
    type: "object",
    required: ["success", "message"],
    properties: {
      success: {
        type: "boolean",
        example: true,
      },
      message: {
        type: "string",
        example: "Request processed successfully",
      },
    },
  },
};

export default authSchema;
