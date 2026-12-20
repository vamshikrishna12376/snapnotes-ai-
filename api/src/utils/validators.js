const { z } = require('zod');

const registerSchema = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters'),
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address')
    .max(254, 'Email is too long'),
  password: z
    .string({ required_error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters'),
});

const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
  password: z
    .string({ required_error: 'Password is required' })
    .min(1, 'Password is required'),
});

// Normalize tags: trim, lowercase, drop empties, deduplicate, cap at 10.
const tagsSchema = z
  .array(
    z
      .string()
      .trim()
      .toLowerCase()
      .min(1, 'Tag cannot be empty')
      .max(30, 'Tag must be at most 30 characters')
      .regex(/^[a-z0-9][a-z0-9-]*$/, 'Tags can only contain lowercase letters, numbers, and hyphens')
  )
  .max(10, 'You can add up to 10 tags per note')
  .transform((tags) => Array.from(new Set(tags)));

const createNoteSchema = z.object({
  title: z
    .string({ required_error: 'Title is required' })
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must be at most 200 characters'),
  content: z
    .string()
    .max(50000, 'Content is too long (max 50,000 characters)')
    .optional()
    .default(''),
  summary: z
    .string()
    .max(1000, 'Summary is too long')
    .optional(),
  tags: tagsSchema.optional().default([]),
});

const updateNoteSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Title cannot be empty')
      .max(200, 'Title must be at most 200 characters')
      .optional(),
    content: z
      .string()
      .max(50000, 'Content is too long (max 50,000 characters)')
      .optional(),
    summary: z
      .string()
      .max(1000, 'Summary is too long')
      .optional(),
    tags: tagsSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

const listNotesQuerySchema = z.object({
  search: z.string().trim().max(200).optional().default(''),
  tag: z.string().trim().toLowerCase().max(30).optional().default(''),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

module.exports = {
  registerSchema,
  loginSchema,
  createNoteSchema,
  updateNoteSchema,
  listNotesQuerySchema,
};
