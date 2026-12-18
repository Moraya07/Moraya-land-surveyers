import { z } from 'zod';

/** The 10 service pages of the website, plus "other". Keep in step with the website's services list. */
export const LEAD_SERVICES = [
  'boundary-survey',
  'topographic-survey',
  'contour-mapping',
  'road-survey',
  'pipeline-survey',
  'water-supply-irrigation-survey',
  'construction-survey',
  'dgps-total-station-survey',
  'plot-sub-division',
  'drone-survey',
  'other',
] as const;

/** An empty string or null counts as "not given". */
const blankToUndefined = (value: unknown) =>
  value === '' || value === null ? undefined : value;

const optionalText = (max: number) =>
  z.preprocess(blankToUndefined, z.string().trim().max(max).optional()).transform(
    (value) => (value === '' ? undefined : value),
  );

const phoneSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s-]/g, ''))
  .refine((value) => /^(?:\+?91|0)?[6-9]\d{9}$/.test(value), {
    message: 'Enter a valid 10-digit Indian mobile number.',
  })
  // Stored as +91XXXXXXXXXX.
  .transform((value) => `+91${value.slice(-10)}`);

export const createLeadSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(80, 'Name is too long.'),
  phone: phoneSchema,
  email: z.preprocess(
    blankToUndefined,
    z.string().trim().toLowerCase().max(120, 'Email is too long.').email('Enter a valid email.').optional(),
  ),
  company: optionalText(120),
  service: z.enum(LEAD_SERVICES, { errorMap: () => ({ message: 'Choose a service.' }) }),
  location: z.string().trim().min(2, 'Enter the project location.').max(120, 'Location is too long.'),
  message: optionalText(2000),
  sourcePage: optionalText(200),
  utm: z
    .object({
      source: optionalText(80),
      medium: optionalText(80),
      campaign: optionalText(80),
    })
    .optional(),
  // Honeypot: real visitors never see this field. Checked in the route before validation.
  website: z.string().optional(),
  // Required only when TURNSTILE_SECRET_KEY is set.
  turnstileToken: z.preprocess(blankToUndefined, z.string().max(2048).optional()),
});

export type CreateLeadInput = z.output<typeof createLeadSchema>;
