import { describe, expect, it } from 'vitest';
import { deriveProductFromLineItem } from '../lib/catalog-sync';

describe('deriveProductFromLineItem', () => {
  it('derives a catalog product from a manual line item', () => {
    const product = deriveProductFromLineItem({
      description: 'Custom velvet curtains',
      unit: 'set',
      unitPrice: 45000,
    });

    expect(product).not.toBeNull();
    expect(product).toMatchObject({
      id: 'custom-velvet-curtains',
      name: 'Custom velvet curtains',
      unitName: 'set',
      price: 45000,
      kind: 'sheet',
    });
  });

  it('leaves price null when the unit price is zero or missing', () => {
    expect(deriveProductFromLineItem({ description: 'Consultation', unitPrice: 0 })?.price).toBeNull();
    expect(deriveProductFromLineItem({ description: 'Consultation' })?.price).toBeNull();
  });

  it('defaults the unit name to "piece" when none is given', () => {
    expect(deriveProductFromLineItem({ description: 'Handling fee' })?.unitName).toBe('piece');
  });

  it('returns null when the description cannot form a product id', () => {
    expect(deriveProductFromLineItem({ description: '   ' })).toBeNull();
    expect(deriveProductFromLineItem({ description: '!!!' })).toBeNull();
  });
});
