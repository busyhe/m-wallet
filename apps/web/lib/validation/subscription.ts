import { z } from 'zod'

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u
const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/iu

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year!, month! - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month! - 1 && date.getUTCDate() === day
}

export const CurrencySchema = z.enum(['CNY', 'USD'])
export const SubscriptionCycleSchema = z.enum(['monthly', 'quarterly', 'yearly', 'one-time', 'custom'])

export const BundledServiceSchema = z.object({
  name: z.string().trim().min(1).max(100),
  icon: z.string().max(2048),
  color: z.string().regex(HEX_COLOR_PATTERN)
})

const FormFieldsSchema = z.object({
  name: z.string().trim().min(1).max(100),
  icon: z.string().max(2048),
  price: z.number().finite().positive().max(1_000_000_000),
  currency: CurrencySchema,
  cycle: SubscriptionCycleSchema,
  customCycleDays: z.number().int().positive().max(36_500).optional(),
  startDate: z.string().refine(isValidIsoDate, 'Invalid start date'),
  endDate: z
    .union([z.string().refine(isValidIsoDate, 'Invalid end date'), z.literal('')])
    .transform((value) => value || undefined)
    .optional(),
  description: z.string().max(1800),
  category: z.string().trim().max(100),
  color: z.string().regex(HEX_COLOR_PATTERN),
  bundledServices: z.array(BundledServiceSchema).max(30).optional()
})

function validateCycleAndDates(data: z.infer<typeof FormFieldsSchema>, context: z.RefinementCtx): void {
  if (data.cycle === 'custom' && !data.customCycleDays) {
    context.addIssue({ code: 'custom', path: ['customCycleDays'], message: 'Custom cycle days are required' })
  }
  if (data.endDate && data.endDate < data.startDate) {
    context.addIssue({ code: 'custom', path: ['endDate'], message: 'End date must not precede start date' })
  }
}

export const SubscriptionFormSchema = FormFieldsSchema.superRefine(validateCycleAndDates)

export const SubscriptionSchema = FormFieldsSchema.extend({
  id: z.string().uuid(),
  position: z.number().finite().int().nonnegative()
}).superRefine(validateCycleAndDates)

export const OrderedIdsSchema = z
  .array(z.string().uuid())
  .max(1000)
  .refine((ids) => new Set(ids).size === ids.length, {
    message: 'Duplicate page IDs are not allowed'
  })
