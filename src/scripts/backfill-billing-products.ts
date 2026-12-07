import { sql } from '../lib/db';
import {
  ensureCatalogProductsForLineItems,
  deriveProductFromLineItem,
  LineItemLike,
} from '../lib/catalog-sync';

const DRY_RUN = process.argv.includes('--dry-run');

/**
 * Backfill the catalog with a product for every line item on existing
 * invoices and quotations that was entered manually (no productId) and does
 * not already exist as a product.
 *
 * Products are created inactive with placeholder size/dimensions so they can
 * be completed (pictures, real details) from the admin catalog. Stored
 * documents are left untouched — only the products table is written.
 * Safe to run repeatedly: existing products are skipped (ON CONFLICT).
 */
async function backfillBillingProducts() {
  console.log(
    DRY_RUN
      ? 'DRY RUN — scanning invoices and quotations; no products will be created.'
      : 'Scanning invoices and quotations for manual line items...',
  );

  const rows = await sql`
    SELECT id, document_number, line_items
    FROM public.billing_documents
    ORDER BY created_at ASC
  `;

  let documentsScanned = 0;
  let manualItems = 0;
  let productsCreated = 0;
  const wouldCreateIds = new Set<string>();

  for (const row of rows) {
    documentsScanned += 1;

    const raw = (row as Record<string, unknown>).line_items;
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) continue;

    const items = parsed as LineItemLike[];
    const manual = items.filter(
      (item) =>
        !(typeof item.productId === 'string' && item.productId.trim()) &&
        deriveProductFromLineItem(item) !== null,
    );
    manualItems += manual.length;

    if (DRY_RUN) {
      manual.forEach((item) => {
        const product = deriveProductFromLineItem(item);
        if (product) wouldCreateIds.add(product.id);
      });
      continue;
    }

    const { created } = await ensureCatalogProductsForLineItems(sql, items);
    if (created) {
      productsCreated += created;
      console.log(
        `  ${String((row as Record<string, unknown>).document_number)}: created ${created} product(s)`,
      );
    }
  }

  console.log('---');
  console.log(`Documents scanned:       ${documentsScanned}`);
  console.log(`Manual line items found: ${manualItems}`);
  if (DRY_RUN) {
    console.log(`Distinct products that would be created: ${wouldCreateIds.size}`);
    console.log('No changes were made. Re-run without --dry-run to apply.');
  } else {
    console.log(`New products created:    ${productsCreated}`);
    console.log('Done. New products are inactive — add pictures/details in the admin catalog.');
  }
}

if (require.main === module) {
  backfillBillingProducts()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Backfill failed:', err);
      process.exit(1);
    });
}
