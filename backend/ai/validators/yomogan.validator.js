import { z } from 'zod';
import { genres, atmospheres, eventTypes, ideals } from '../../src/models/catalog-taxonomy.js';
export const chatInput = z
  .object({
    messages: z
      .array(
        z
          .object({
            role: z.enum(['user', 'assistant']),
            content: z.string().trim().min(1).max(1200),
          })
          .strict(),
      )
      .min(1)
      .max(11),
  })
  .strict()
  .superRefine(({ messages }, ctx) => {
    if (
      messages.at(-1).role !== 'user' ||
      messages.reduce((n, m) => n + m.content.length, 0) > 8000
    )
      ctx.addIssue({
        code: 'custom',
        path: ['messages'],
        message: 'Invalid conversation length or last role',
      });
  });
export const preferenceSchema = z
  .object({
    municipality: z.string().trim().max(120).nullable(),
    province: z.string().trim().max(120).nullable(),
    excludedGenres: z.array(z.enum(genres)).max(5),
    genre: z.enum(genres).nullable(),
    atmosphere: z.enum(atmospheres).nullable(),
    eventType: z.enum(eventTypes).nullable(),
    idealFor: z.enum(ideals).nullable(),
    dressCode: z
      .enum(['CASUAL', 'SMART_CASUAL', 'ELEGANT', 'STREETWEAR', 'NO_DRESS_CODE'])
      .nullable(),
    maxPrice: z.number().min(0).max(10000).nullable(),
    exclusivePrice: z.boolean(),
    groupSize: z.number().int().min(1).max(10),
    age: z.number().int().min(0).max(120).nullable(),
    day: z
      .enum([
        'any',
        'tonight',
        'tomorrow',
        'weekend',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday',
        'sunday',
      ])
      .nullable(),
    date: z.iso.date().nullable(),
  })
  .strict();
function recommendationReply(idSchema, minimum) {
  return z
  .object({
    message: z
      .string()
      .trim()
      .min(1)
      .max(240)
      .regex(/^[^0-9€$£<>"\\\u0000-\u001f]{1,240}$/),
    question: z
      .string()
      .trim()
      .max(120)
      .regex(/^[^0-9€$£<>"\\\u0000-\u001f]{0,120}$/)
      .nullable(),
    recommendations: z
      .array(
        z
          .object({
            id: idSchema,
            reasons: z
              .array(z.enum(['MUSIC', 'ATMOSPHERE', 'PRICE', 'VENUE', 'AUDIENCE', 'TYPE']))
              .min(1)
              .max(3),
          })
          .strict(),
      )
      .min(minimum)
      .max(3),
  })
  .strict();
}
export const replySchema = recommendationReply(z.uuid(), 0);
export const replyForCatalog = ids => recommendationReply(z.enum(ids), 1);

export const conversationSchema = z.object({
  intent: z.enum(['conversation', 'catalog']),
  message: z.string().trim().max(1100),
}).strict().refine(turn => turn.intent === 'catalog' || turn.message.length > 0);
