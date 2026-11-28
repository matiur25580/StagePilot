import cors from 'cors';
import cookieParser from 'cookie-parser';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/error-handler.js';
import { notFoundHandler } from './middleware/not-found.js';
import { healthRouter } from './routes/health.routes.js';
import { authRouter } from './auth/auth.routes.js';
import { organizationRouter } from './routes/organization.routes.js';
import { authRouter } from './auth/auth.routes.js';
import { organizationRouter } from './routes/organization.routes.js';

export const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
    credentials: true,
  }),
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(cookieParser());
app.use(cookieParser());

app.get('/', (_request, response) => {
  response.status(200).json({
    success: true,
    data: { name: 'StagePilot API', version: 'v1' },
  });
});

app.use('/api/v1/health', healthRouter);
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/organizations', organizationRouter);
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/organizations', organizationRouter);
app.use(notFoundHandler);
app.use(errorHandler);
