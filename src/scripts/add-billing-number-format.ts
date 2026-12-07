import { sql } from '../lib/db';

/**
 * Adds the configurable document-number settings to billing_settings:
 *   - invoice_prefix   (default NASURUINV)
 *   - quotation_prefix (default NASURUQUO)
 *   - number_format    (default {prefix}-{number}-{year})
 *
 * Idempotent: safe to run more than once. Existing rows are backfilled with the
 * defaults so previously issued documents keep their stored numbers while new
 * ones follow the configured format.
 */
async function addBillingNumberFormat() {
  console.log('Adding invoice/quotation number format columns to billing_settings...');

  await sql`
    ALTER TABLE public.billing_settings
      ADD COLUMN IF NOT EXISTS invoice_prefix TEXT NOT NULL DEFAULT 'NASURUINV',
      ADD COLUMN IF NOT EXISTS quotation_prefix TEXT NOT NULL DEFAULT 'NASURUQUO',
      ADD COLUMN IF NOT EXISTS number_format TEXT NOT NULL DEFAULT '{prefix}-{number}-{year}';
  `;

  console.log('Document number format columns added successfully!');
}

if (require.main === module) {
  addBillingNumberFormat()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

export { addBillingNumberFormat };
