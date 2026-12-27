import type {
  APIError,
  APIErrorResponse,
  APIInfoData,
  APIInfoResponse,
  HealthData,
  HealthResponse,
} from '@briefready/shared-types';
import { z } from 'zod';

export const apiErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  statusCode: z.number().int().min(400).max(599),
  requestId: z.string().min(1).optional(),
}) satisfies z.ZodType<APIError>;

export const apiErrorResponseSchema = z.object({
  success: z.literal(false),
  error: apiErrorSchema,
}) satisfies z.ZodType<APIErrorResponse>;

export const healthDataSchema = z.object({
  status: z.literal('healthy'),
  service: z.literal('briefready-api'),
}) satisfies z.ZodType<HealthData>;

export const healthResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().min(1),
  data: healthDataSchema,
}) satisfies z.ZodType<HealthResponse>;

export const apiInfoDataSchema = z.object({
  name: z.literal('BriefReady API'),
  version: z.string().min(1),
  endpoints: z.object({
    health: z.literal('/api/health'),
  }),
}) satisfies z.ZodType<APIInfoData>;

export const apiInfoResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().min(1),
  data: apiInfoDataSchema,
}) satisfies z.ZodType<APIInfoResponse>;
