import { z } from "zod";

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const honeypot = z.string().max(0).optional();

export const waitlistSchema = z.strictObject({
  email,
  consent: z.literal(true),
  website: honeypot,
});

export const contactSchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
  email,
  subject: z.string().trim().min(3).max(150),
  message: z.string().trim().min(10).max(2000),
  website: honeypot,
});

const turnstileToken = z.string().min(1).max(2048).regex(/^\S+$/);
export const waitlistRequestSchema = waitlistSchema.extend({ turnstileToken });
export const contactRequestSchema = contactSchema.extend({ turnstileToken, submissionId: z.uuidv4() });
