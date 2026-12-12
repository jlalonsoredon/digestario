import { proposedOffName, shouldRememberName } from './product-name';

describe('name proposed from Open Food Facts (FR-011)', () => {
  it('prefers the Spanish name', () => {
    expect(proposedOffName({ productName: 'Plain yogurt', productNameEs: 'Yogur natural' })).toBe(
      'Yogur natural',
    );
  });

  it('falls back to the general name when the Spanish one is missing or blank', () => {
    expect(proposedOffName({ productName: 'Test crackers', productNameEs: null })).toBe(
      'Test crackers',
    );
    expect(proposedOffName({ productName: 'Test crackers', productNameEs: '   ' })).toBe(
      'Test crackers',
    );
  });

  it('gives no name when the product has none', () => {
    expect(proposedOffName({ productName: null, productNameEs: null })).toBeNull();
    expect(proposedOffName({ productName: ' ', productNameEs: '' })).toBeNull();
    expect(proposedOffName(null)).toBeNull();
  });
});

describe('remembering my name for a code (FR-014)', () => {
  const product = { productName: 'Plain yogurt', productNameEs: 'Yogur natural' };

  it('remembers a name that differs from the proposed one', () => {
    expect(shouldRememberName('Yogur', product, null)).toBe(true);
  });

  it('remembers a name when there is no Open Food Facts product', () => {
    expect(shouldRememberName('Galletas de prueba', null, null)).toBe(true);
  });

  it('always updates an existing name of mine, even back to the proposed one', () => {
    expect(shouldRememberName('Yogur natural', product, 'Yogur')).toBe(true);
  });

  it('remembers nothing when the name is the proposed one and I had none', () => {
    expect(shouldRememberName('Yogur natural', product, null)).toBe(false);
    // Case, accents and spacing do not make it a different name.
    expect(shouldRememberName('  yogur  NATURAL ', product, null)).toBe(false);
  });
});
