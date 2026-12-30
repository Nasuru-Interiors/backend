import { z } from 'zod';

const hex = z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Must be a hex color');

/** Preprocesses empty strings/undefined into null and validates URL or relative path */
const optionalUrl = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z.string().url().or(z.string().startsWith('/')).nullable().optional()
);

/** Preprocesses empty strings/undefined into null */
const optionalString = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z.string().nullable().optional()
);

/** Preprocesses empty strings/undefined/null into number or null */
const optionalNumber = z.preprocess((val) => {
  if (val === '' || val === null || val === undefined) return null;
  const num = Number(val);
  return isNaN(num) ? val : num;
}, z.number().nullable().optional());

const optionalProductText = (max: number) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().max(max).nullable().optional(),
  );

export const articleSchema = z.object({
  title: z.string().min(1).max(200),
  slug: z.string().max(80).optional(),
  excerpt: z.string().max(500).optional().default(''),
  content_html: z.string().optional().default(''),
  cover_image_url: optionalUrl,
  cover_public_id: optionalString,
  meta_title: z.string().max(200).optional().default(''),
  meta_description: z.string().max(320).optional().default(''),
  keywords: z.array(z.string()).optional().default([]),
  status: z.enum(['draft', 'published']).optional().default('draft'),
  featured: z.boolean().optional().default(false),
  author: z.string().max(120).optional(),
  category_ids: z.array(z.string().uuid()).optional().default([]),
});

const productGalleryImageSchema = z.object({
  url: z.string().url().refine((value) => {
    try {
      return new URL(value).protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Product images must use HTTPS.'),
  publicId: optionalString,
  alt: z.string().max(200).optional().default(''),
  category: z.enum(['product', 'installation', 'customer']).optional().default('product'),
  caption: z.string().max(300).optional().default(''),
});

const productSpecificationSchema = z.object({
  name: z.string().trim().min(1).max(80),
  value: z.string().trim().min(1).max(300),
});

const productInstallationVideoSchema = z.string().url().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && [
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'youtu.be',
      'vimeo.com',
      'www.vimeo.com',
      'player.vimeo.com',
    ].includes(url.hostname);
  } catch {
    return false;
  }
}, 'Use a secure YouTube or Vimeo video URL.');

export const productSchema = z.object({
  name: z.string().trim().min(1).max(160),
  size: z.string().trim().min(1).max(100),
  width: z.coerce.number().positive().max(1000),
  length: z.coerce.number().positive().max(1000),
  kind: z.enum(['sheet', 'strip', 'roll']),
  price: optionalNumber.refine((value) => value === undefined || value === null || value >= 0),
  unitName: z.string().trim().min(1).max(40),
  material: optionalProductText(100),
  origin: optionalProductText(100),
  thicknessMm: optionalNumber.refine((value) => value === undefined || value === null || value > 0),
  guide: optionalUrl,
  imageUrl: optionalUrl,
  imagePublicId: optionalString,
  imageAlt: z.string().max(200).optional().default(''),
  galleryImages: z.array(productGalleryImageSchema).max(24).optional().default([]),
  installationVideos: z.array(productInstallationVideoSchema).max(12).optional().default([]),
  specifications: z.array(productSpecificationSchema).max(30).optional().default([]),
  description: z.string().max(3000).optional().default(''),
  active: z.boolean().optional().default(true),
  featured: z.boolean().optional().default(false),
  sortOrder: z.coerce.number().int().min(0).optional().default(0),
});

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid YYYY-MM-DD date.')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, 'Use a valid calendar date.');

const optionalDate = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  dateOnly.nullable().optional(),
);

const optionalEmail = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  z.string().trim().email().max(200).nullable().optional(),
);

export const billingLineItemSchema = z.object({
  productId: z.string().trim().min(1).max(200).nullable().optional().default(null),
  description: z.string().trim().min(1).max(240),
  quantity: z.coerce.number().positive().max(1_000_000),
  unit: z.string().trim().min(1).max(40),
  unitPrice: z.coerce.number().min(0).max(1_000_000_000).multipleOf(0.01),
});

export const billingCustomerSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: optionalEmail,
  phone: optionalProductText(60),
  taxId: z.string().trim().max(100).optional().default(''),
  address: z.string().trim().max(1000).optional().default(''),
});

export const billingDocumentSchema = z
  .object({
    documentType: z.enum(['invoice', 'quotation']),
    customerId: z.string().uuid().nullable().optional().default(null),
    clientName: z.string().trim().min(1).max(200),
    clientEmail: optionalEmail,
    clientPhone: optionalProductText(60),
    clientTaxId: z.string().max(100).optional().default(''),
    clientReference: z.string().max(120).optional().default(''),
    clientAddress: z.string().max(1000).optional().default(''),
    issueDate: dateOnly,
    dueDate: optionalDate,
    validUntil: optionalDate,
    lineItems: z.array(billingLineItemSchema).min(1).max(100),
    discountType: z.enum(['fixed', 'percent']).optional().default('fixed'),
    discountValue: z.coerce.number().min(0).max(1_000_000_000).multipleOf(0.01).optional().default(0),
    shippingAmount: z.coerce.number().min(0).max(1_000_000_000).multipleOf(0.01).optional().default(0),
    taxLabel: z.string().trim().min(1).max(40).optional().default('VAT'),
    taxRate: z.coerce.number().min(0).max(100).multipleOf(0.01).optional().default(0),
    paymentInstructions: z.string().max(3000).optional().default(''),
    notes: z.string().max(2000).optional().default(''),
    terms: z.string().max(3000).optional().default(''),
  })
  .superRefine((document, context) => {
    if (document.discountType === 'percent' && document.discountValue > 100) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discountValue'],
        message: 'A percentage discount cannot exceed 100%.',
      });
    }

    if (document.documentType === 'quotation' && !document.validUntil) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['validUntil'],
        message: 'A quotation must include a valid-until date.',
      });
    }

    if (document.documentType === 'invoice' && document.validUntil) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['validUntil'],
        message: 'Invoices use a due date rather than a quotation validity date.',
      });
    }

    if (document.dueDate && document.dueDate < document.issueDate) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dueDate'],
        message: 'The due date cannot be before the issue date.',
      });
    }

    if (document.validUntil && document.validUntil < document.issueDate) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['validUntil'],
        message: 'The validity date cannot be before the issue date.',
      });
    }
  });

export const billingSettingsSchema = z.object({
  taxIdentifier: z.string().max(100).optional().default(''),
  defaultTaxRate: z.coerce.number().min(0).max(100).multipleOf(0.01),
  defaultDueDays: z.coerce.number().int().min(0).max(365),
  defaultQuoteValidityDays: z.coerce.number().int().min(1).max(365),
  paymentInstructions: z.string().max(3000).optional().default(''),
  defaultTerms: z.string().max(3000).optional().default(''),
  invoicePrefix: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[A-Za-z0-9/_-]+$/, 'Use only letters, numbers, hyphen, underscore or slash.')
    .optional()
    .default('NASURUINV'),
  quotationPrefix: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[A-Za-z0-9/_-]+$/, 'Use only letters, numbers, hyphen, underscore or slash.')
    .optional()
    .default('NASURUQUO'),
  numberFormat: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .refine((value) => value.includes('{number}'), 'Number format must include the {number} token.')
    .optional()
    .default('{prefix}-{number}-{year}'),
});

export const billingPaymentSchema = z.object({
  amount: z.coerce.number().positive().max(1_000_000_000).multipleOf(0.01),
  paymentDate: dateOnly,
  method: z.string().trim().min(1).max(40),
  reference: z.string().max(120).optional().default(''),
  note: z.string().max(500).optional().default(''),
});

export const billingStatusSchema = z.object({
  status: z.enum(['sent', 'accepted', 'declined', 'expired', 'void']),
});

export const catalogProductSchema = productSchema.extend({
  id: z.string().trim().min(1).max(80),
});

export const heroSchema = z.object({
  heading: z.string().min(1).max(200),
  subheading: z.string().max(500).optional().default(''),
  cta_label: z.string().max(60).optional().default(''),
  cta_href: z.string().max(200).optional().default(''),
  secondary_cta_label: z.string().max(60).optional().default(''),
  secondary_cta_href: z.string().max(200).optional().default(''),
  background_type: z.enum(['image', 'color']),
  background_color: hex,
  text_color: hex,
  overlay_opacity: z.coerce.number().min(0).max(1),
  image_url: optionalUrl,
  image_public_id: optionalString,
});

export const siteSettingsSchema = z.object({
  business_name: z.string().min(1).max(200),
  tagline: z.string().max(300).optional(),
  logo_url: optionalUrl,
  logo_public_id: optionalString,
  primary_color: hex,
  secondary_color: hex,
  default_hero_color: hex,
  phone: z.string().max(40).optional(),
  whatsapp: z.string().max(40).optional(),
  whatsapp_greeting: z.string().max(300).optional(),
  contact_name: z.string().max(120).optional(),
  contact_phone: z.string().max(40).optional(),
  email: z.string().max(200).optional(),
  address: z.string().max(300).optional(),
  city: z.string().max(120).optional(),
  state: z.string().max(120).optional(),
  country: z.string().max(120).optional(),
  lat: optionalNumber,
  lng: optionalNumber,
  facebook_url: z.string().max(300).optional(),
  instagram_url: z.string().max(300).optional(),
  youtube_url: z.string().max(300).optional(),
  tiktok_url: z.string().max(300).optional(),
  default_meta_title: z.string().max(200).optional(),
  default_meta_description: z.string().max(320).optional(),
  copyright_text: z.string().max(300).optional().default(''),
});

export const carouselSchema = z.object({
  image_url: z.string().url().or(z.string().startsWith('/')).or(z.string().min(1)),
  public_id: optionalString,
  alt: z.string().max(200).optional().default(''),
  caption: z.string().max(300).optional().default(''),
  sort_order: z.coerce.number().int().optional().default(0),
  active: z.boolean().optional().default(true),
});

export const carouselUpdateSchema = carouselSchema.partial();

export const reorderSchema = z.object({
  ids: z.array(z.string().uuid()),
});

export const aboutSchema = z.object({
  headline: z.string().min(1).max(200),
  subheading: z.string().max(300).optional().default(''),
  body_html: z.string().optional().default(''),
  image_url: optionalUrl,
  image_public_id: optionalString,
  stats: z.array(z.object({ label: z.string(), value: z.string() })).optional().default([]),
  team: z
    .array(z.object({ name: z.string(), role: z.string(), image_url: optionalUrl }))
    .optional()
    .default([]),
});

export const categorySchema = z.object({
  name: z.string().min(1).max(120),
  slug: z.string().max(120).optional(),
  description: z.string().max(300).optional().default(''),
});

export const mediaSignSchema = z.object({
  folder: z.string().max(60).optional(),
});

export const mediaDestroySchema = z.object({
  public_id: z.string().min(1),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

// =====================================================================
// Webhook Schemas
// =====================================================================
export const webhookEventSchema = z.enum([
  'article.created',
  'article.updated',
  'article.published',
  'article.unpublished',
  'article.deleted',
  'article.*',
  '*',
]);

export const webhookEndpointSchema = z.object({
  name: z.string().min(1).max(100),
  url: z.string().min(1), // Can be URL or source identifier
  secret: z.string().min(16).max(128).optional(), // Optional on create, we generate if not provided
  events: z.array(webhookEventSchema).optional().default(['article.*']),
  active: z.boolean().optional().default(true),
  description: z.string().max(500).optional(),
  isInbound: z.boolean().optional().default(false), // Differentiate inbound vs outbound
});

export const webhookEndpointUpdateSchema = webhookEndpointSchema.partial();

export const webhookDeliveryQuerySchema = z.object({
  endpoint_id: z.string().uuid().optional(),
  event_type: z.string().optional(),
  status: z.enum(['pending', 'delivered', 'failed']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

export const webhookTestSchema = z.object({
  endpoint_id: z.string().uuid(),
  event_type: webhookEventSchema.optional().default('article.created'),
  payload: z.record(z.unknown()).optional(),
});

