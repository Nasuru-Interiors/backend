import { sql } from './db';
import { slugify } from './slug';

/**
 * Minimal shape of a billing line item that can seed a catalog product.
 * Matches both BillingLineItemInput and the stored (calculated) line item.
 */
export interface LineItemLike {
  productId?: string | null;
  description: string;
  quantity?: number;
  unit?: string;
  unitPrice?: number;
}

export interface DerivedProduct {
  id: string;
  name: string;
  size: string;
  width: number;
  length: number;
  kind: 'sheet' | 'strip' | 'roll';
  price: number | null;
  unitName: string;
}

/**
 * Build the fields for a catalog product from a manually-entered line item.
 * Returns null when the description cannot produce a usable product id.
 *
 * Manual items carry only a description, unit and unit price, so the
 * catalog-required fields (size, dimensions, kind) get safe placeholders.
 * The product is meant to be completed later (e.g. pictures, real size).
 */
export function deriveProductFromLineItem(item: LineItemLike): DerivedProduct | null {
  const name = item.description.trim().slice(0, 160);
  if (!name) return null;

  const id = slugify(item.description);
  if (!id) return null;

  const unitPrice = Number(item.unitPrice);
  const price = Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : null;

  const unitName = (typeof item.unit === 'string' && item.unit.trim() ? item.unit.trim() : 'piece').slice(0, 40);

  return {
    id,
    name,
    size: 'Custom',
    width: 1,
    length: 1,
    kind: 'sheet',
    price,
    unitName,
  };
}

/**
 * Ensure every line item that was added manually (no productId) is saved as a
 * catalog product, then return the line items with their productId linked to
 * the matching product. Existing products are left untouched (ON CONFLICT DO
 * NOTHING), and already-linked line items pass through unchanged.
 *
 * Auto-created products start inactive so they do not appear in the public
 * catalog until an admin completes them (pictures, real dimensions, price).
 */
export async function ensureCatalogProductsForLineItems<T extends LineItemLike>(
  sqlClient: typeof sql,
  items: T[],
): Promise<{ items: T[]; created: number }> {
  let created = 0;
  const result: T[] = [];

  for (const item of items) {
    const existingId = typeof item.productId === 'string' ? item.productId.trim() : '';
    if (existingId) {
      result.push(item);
      continue;
    }

    const product = deriveProductFromLineItem(item);
    if (!product) {
      result.push(item);
      continue;
    }

    const inserted = await sqlClient`
      INSERT INTO public.products (
        id, name, size, width_m, length_m, kind, price, unit_name, active, featured
      ) VALUES (
        ${product.id}, ${product.name}, ${product.size}, ${product.width}, ${product.length},
        ${product.kind}, ${product.price}, ${product.unitName}, false, false
      )
      ON CONFLICT (id) DO NOTHING
      RETURNING id
    `;
    if (inserted.length) created += 1;

    result.push({ ...item, productId: product.id });
  }

  return { items: result, created };
}
