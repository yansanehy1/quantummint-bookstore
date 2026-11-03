const { z } = require('zod');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120, 'Name too long'),
  email: z.string().trim().email('Invalid email format').max(255),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  // Project-memory convention: phone_number + OTP. We require the phone_number here,
  // and also accept optional referral_code (a-z A-Z 0-9).
  phone_number: z
    .string()
    .trim()
    .min(6, 'Phone number is too short')
    .max(32, 'Phone number is too long')
    // Allow optional + prefix, digits, hyphens, spaces, parentheses.
    .regex(/^\+?[0-9][0-9\s\-().]{4,31}$/, 'Invalid phone number format'),
  referral_code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{3,32}$/, 'Invalid referral code format')
    .optional()
    .or(z.null()),
  role: z.enum(['learner', 'seller', 'admin', 'support']).optional().default('learner'),
});

const loginSchema = z.object({
  email: z.string().trim().email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
});

const phoneSchema = z.object({
  phone_number: z
    .string()
    .trim()
    .min(6, 'Phone number is too short')
    .max(32, 'Phone number is too long')
    .regex(/^\+?[0-9][0-9\s\-().]{4,31}$/, 'Invalid phone number format'),
});

const otpVerifySchema = z.object({
  phone_number: z
    .string()
    .trim()
    .min(6, 'Phone number is too short')
    .max(32, 'Phone number is too long')
    .regex(/^\+?[0-9][0-9\s\-().]{4,31}$/, 'Invalid phone number format'),
  otp: z
    .string()
    .trim()
    .min(4, 'OTP is too short')
    .max(12, 'OTP is too long')
    .regex(/^[A-Za-z0-9]+$/, 'OTP must be alphanumeric'),
});

module.exports = {
  registerSchema,
  loginSchema,
  phoneSchema,
  otpVerifySchema,
};
