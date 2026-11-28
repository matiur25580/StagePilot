import 'dotenv/config';
import { z } from 'zod';

const DEVELOPMENT_ACCESS_SECRET = 'stagepilot-development-access-secret-change-me';
const DEVELOPMENT_REFRESH_SECRET = 'stagepilot-development-refresh-secret-change-me';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    HOST: z.string().default('0.0.0.0'),
    MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/stagepilot'),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    JWT_ACCESS_SECRET: z.string().min(32).default(DEVELOPMENT_ACCESS_SECRET),
    JWT_REFRESH_SECRET: z.string().min(32).default(DEVELOPMENT_REFRESH_SECRET),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    COOKIE_SECURE: z.enum(['true', 'false']).default('false'),
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV === 'production') {
      if (value.JWT_ACCESS_SECRET === DEVELOPMENT_ACCESS_SECRET) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ['JWT_ACCESS_SECRET'], message: 'A unique production secret is required.' });
      }
      if (value.JWT_REFRESH_SECRET === DEVELOPMENT_REFRESH_SECRET) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ['JWT_REFRESH_SECRET'], message: 'A unique production secret is required.' });
      }
      if (value.COOKIE_SECURE !== 'true') {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ['COOKIE_SECURE'], message: 'Secure cookies must be enabled in production.' });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid environment configuration:\n${details.join('\n')}`);
}

export const env = parsed.data;
