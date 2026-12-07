import { HttpError } from '../middleware/error';

const MAX_AMOUNT_CENTS = 99_999_999_999_999;

export const DEFAULT_INVOICE_PREFIX = 'NASURUINV';
export const DEFAULT_QUOTATION_PREFIX = 'NASURUQUO';
export const DEFAULT_NUMBER_FORMAT = '{prefix}-{number}-{year}';
const NUMBER_SEQUENCE_PAD = 6;

/**
 * Builds a document number from the configurable settings template. Supported
 * tokens are {prefix}, {number} (the zero-padded running sequence) and {year}.
 * Replacement happens in a single pass so a prefix that itself contains a token
 * string is inserted literally and never re-expanded. A format missing the
 * {number} token would make numbers collide, so it falls back to the default.
 */
export function formatDocumentNumber(options: {
  format: string;
  prefix: string;
  year: string | number;
  sequence: number | string;
}): string {
  const paddedNumber = String(options.sequence).padStart(NUMBER_SEQUENCE_PAD, '0');
  const year = String(options.year);
  const format = options.format.includes('{number}') ? options.format : DEFAULT_NUMBER_FORMAT;
  return format.replace(/\{(prefix|number|year)\}/g, (_match, token: string) => {
    if (token === 'prefix') return options.prefix;
    if (token === 'number') return paddedNumber;
    return year;
  });
}

export type BillingDocumentType = 'invoice' | 'quotation';
export type BillingDiscountType = 'fixed' | 'percent';
export type BillingDocumentStatus =
  | 'draft'
  | 'sent'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'void'
  | 'accepted'
  | 'declined'
  | 'expired'
  | 'converted';

export interface BillingLineItemInput {
  productId?: string | null;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export interface BillingLineItem extends BillingLineItemInput {
  lineTotal: number;
}

export interface BillingTotals {
  lineItems: BillingLineItem[];
  subtotal: number;
  discountAmount: number;
  shippingAmount: number;
  taxAmount: number;
  totalAmount: number;
}

export interface BillingCompanySnapshot {
  businessName: string;
  logoUrl: string | null;
  phone: string;
  whatsapp: string;
  email: string;
  addressLines: string[];
}

export interface BillingPayment {
  id: string;
  amount: number;
  paymentDate: string;
  method: string;
  reference: string;
  note: string;
  createdAt: string;
}

export interface BillingCustomer {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  taxId: string;
  address: string;
  createdAt: string;
  updatedAt: string;
}

export interface BillingDocument {
  id: string;
  documentType: BillingDocumentType;
  documentNumber: string;
  convertedTo: string | null;
  status: BillingDocumentStatus;
  customerId: string | null;
  clientName: string;
  clientEmail: string | null;
  clientPhone: string | null;
  clientTaxId: string;
  clientReference: string;
  clientAddress: string;
  issueDate: string;
  dueDate: string | null;
  validUntil: string | null;
  currency: 'NGN';
  lineItems: BillingLineItem[];
  subtotal: number;
  discountType: BillingDiscountType;
  discountValue: number;
  discountAmount: number;
  shippingAmount: number;
  taxLabel: string;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  company: BillingCompanySnapshot;
  companyTaxId: string;
  paymentInstructions: string;
  notes: string;
  terms: string;
  payments: BillingPayment[];
  createdAt: string;
  updatedAt: string;
}

function cents(value: number, label: string): number {
  const result = Math.round((value + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(result)) {
    throw new HttpError(400, `${label} exceeds the supported amount.`);
  }
  return result;
}

function amount(value: unknown, label: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`Invalid billing ${label} in database.`);
  return parsed;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function date(value: unknown): string | null {
  if (typeof value === 'string') return value.slice(0, 10);
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString().slice(0, 10);
  return null;
}

function jsonObject(value: unknown): Record<string, unknown> {
  const parsed = typeof value === 'string' ? JSON.parse(value) : value;
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : {};
}

function jsonArray(value: unknown): Record<string, unknown>[] {
  const parsed = typeof value === 'string' ? JSON.parse(value) : value;
  if (!Array.isArray(parsed)) throw new Error('Invalid billing line items in database.');
  return parsed.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('Invalid billing line item in database.');
    }
    return item as Record<string, unknown>;
  });
}

export function calculateBillingTotals(
  input: BillingLineItemInput[],
  discountType: BillingDiscountType,
  discountValue: number,
  shippingAmount: number,
  taxRate: number,
): BillingTotals {
  if (discountType === 'percent' && discountValue > 100) {
    throw new HttpError(400, 'A percentage discount cannot exceed 100%.');
  }

  const lineItems = input.map((item) => ({
    ...item,
    lineTotal: cents(item.quantity * item.unitPrice, 'Line total') / 100,
  }));
  const subtotalCents = lineItems.reduce((sum, item) => sum + cents(item.lineTotal, 'Subtotal'), 0);
  if (!Number.isSafeInteger(subtotalCents) || subtotalCents > MAX_AMOUNT_CENTS) {
    throw new HttpError(400, 'Subtotal exceeds the supported amount.');
  }
  const discountCents =
    discountType === 'percent'
      ? Math.round((subtotalCents / 100) * discountValue)
      : cents(discountValue, 'Discount');

  if (discountCents > subtotalCents) {
    throw new HttpError(400, 'Discount cannot exceed the line-item subtotal.');
  }

  const shippingCents = cents(shippingAmount, 'Shipping amount');
  const taxBaseCents = subtotalCents - discountCents + shippingCents;
  if (!Number.isSafeInteger(taxBaseCents) || taxBaseCents > MAX_AMOUNT_CENTS) {
    throw new HttpError(400, 'Taxable amount exceeds the supported amount.');
  }
  const taxCents = Math.round((taxBaseCents / 100) * taxRate);
  const totalCents = taxBaseCents + taxCents;

  if (
    ![subtotalCents, discountCents, shippingCents, taxCents, totalCents].every(Number.isSafeInteger) ||
    totalCents > MAX_AMOUNT_CENTS
  ) {
    throw new HttpError(400, 'Document total exceeds the supported amount.');
  }

  return {
    lineItems,
    subtotal: subtotalCents / 100,
    discountAmount: discountCents / 100,
    shippingAmount: shippingCents / 100,
    taxAmount: taxCents / 100,
    totalAmount: totalCents / 100,
  };
}

export function createCompanySnapshot(row: Record<string, unknown> | undefined): BillingCompanySnapshot {
  const address = text(row?.address).trim();
  const locality = [row?.city, row?.state, row?.country]
    .map((value) => text(value).trim())
    .filter(Boolean)
    .join(', ');

  return {
    businessName: text(row?.business_name).trim() || 'Nasuru Interiors',
    logoUrl: text(row?.logo_url).trim() || null,
    phone: text(row?.phone).trim(),
    whatsapp: text(row?.whatsapp).trim(),
    email: text(row?.email).trim(),
    addressLines: [address, locality].filter(Boolean),
  };
}

export function mapBillingPayment(row: Record<string, unknown>): BillingPayment {
  return {
    id: String(row.id),
    amount: amount(row.amount, 'payment amount'),
    paymentDate: date(row.payment_date) ?? '',
    method: text(row.method),
    reference: text(row.reference),
    note: text(row.note),
    createdAt: String(row.created_at),
  };
}

export function mapBillingCustomer(row: Record<string, unknown>): BillingCustomer {
  return {
    id: String(row.id),
    name: text(row.name),
    email: typeof row.email === 'string' ? row.email : null,
    phone: typeof row.phone === 'string' ? row.phone : null,
    taxId: text(row.tax_id),
    address: text(row.address),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapBillingDocument(
  row: Record<string, unknown>,
  payments: BillingPayment[] = [],
): BillingDocument {
  const documentType = row.document_type;
  if (documentType !== 'invoice' && documentType !== 'quotation') {
    throw new Error('Invalid billing document type in database.');
  }

  const storedStatus = text(row.status) as BillingDocumentStatus;
  const issueDate = date(row.issue_date) ?? '';
  const dueDate = date(row.due_date);
  const validUntil = date(row.valid_until);
  const amountPaid = amount(row.amount_paid, 'amount paid');
  const totalAmount = amount(row.total_amount, 'total amount');
  const today = new Date().toISOString().slice(0, 10);
  const status =
    documentType === 'invoice' &&
    (storedStatus === 'sent' || storedStatus === 'partially_paid') &&
    dueDate !== null &&
    dueDate < today &&
    amountPaid < totalAmount
      ? 'overdue'
      : documentType === 'quotation' &&
          storedStatus === 'sent' &&
          validUntil !== null &&
          validUntil < today
        ? 'expired'
        : storedStatus;
  const companyData = jsonObject(row.company_snapshot);

  return {
    id: String(row.id),
    documentType,
    documentNumber: text(row.document_number),
    convertedTo: typeof row.converted_to === 'string' ? row.converted_to : null,
    status,
    customerId: typeof row.customer_id === 'string' ? row.customer_id : null,
    clientName: text(row.client_name),
    clientEmail: typeof row.client_email === 'string' ? row.client_email : null,
    clientPhone: typeof row.client_phone === 'string' ? row.client_phone : null,
    clientTaxId: text(row.client_tax_id),
    clientReference: text(row.client_reference),
    clientAddress: text(row.client_address),
    issueDate,
    dueDate,
    validUntil,
    currency: 'NGN',
    lineItems: jsonArray(row.line_items).map((item) => ({
      productId: typeof item.productId === 'string' ? item.productId : null,
      description: text(item.description),
      quantity: amount(item.quantity, 'line quantity'),
      unit: text(item.unit),
      unitPrice: amount(item.unitPrice, 'unit price'),
      lineTotal: amount(item.lineTotal, 'line total'),
    })),
    subtotal: amount(row.subtotal, 'subtotal'),
    discountType: row.discount_type === 'percent' ? 'percent' : 'fixed',
    discountValue: amount(row.discount_value, 'discount value'),
    discountAmount: amount(row.discount_amount, 'discount amount'),
    shippingAmount: amount(row.shipping_amount, 'shipping amount'),
    taxLabel: text(row.tax_label),
    taxRate: amount(row.tax_rate, 'tax rate'),
    taxAmount: amount(row.tax_amount, 'tax amount'),
    totalAmount,
    amountPaid,
    balanceDue: Math.max(0, totalAmount - amountPaid),
    company: {
      businessName: text(companyData.businessName) || 'Nasuru Interiors',
      logoUrl: typeof companyData.logoUrl === 'string' ? companyData.logoUrl : null,
      phone: text(companyData.phone),
      whatsapp: text(companyData.whatsapp),
      email: text(companyData.email),
      addressLines: Array.isArray(companyData.addressLines)
        ? companyData.addressLines.filter((line): line is string => typeof line === 'string')
        : [],
    },
    companyTaxId: text(row.company_tax_id),
    paymentInstructions: text(row.payment_instructions),
    notes: text(row.notes),
    terms: text(row.terms),
    payments,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapBillingSettings(row: Record<string, unknown> | undefined) {
  return {
    taxIdentifier: text(row?.tax_identifier),
    defaultTaxRate: amount(row?.default_tax_rate ?? 0, 'default tax rate'),
    defaultDueDays: amount(row?.default_due_days ?? 14, 'default due days'),
    defaultQuoteValidityDays: amount(row?.default_quote_validity_days ?? 30, 'default quote validity'),
    paymentInstructions: text(row?.payment_instructions),
    defaultTerms: text(row?.default_terms),
    invoicePrefix: text(row?.invoice_prefix) || DEFAULT_INVOICE_PREFIX,
    quotationPrefix: text(row?.quotation_prefix) || DEFAULT_QUOTATION_PREFIX,
    numberFormat: text(row?.number_format) || DEFAULT_NUMBER_FORMAT,
  };
}
