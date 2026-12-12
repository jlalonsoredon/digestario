import { normalizeFoodName } from './food-name';

/** The two name fields of an Open Food Facts product. */
export interface OffNames {
  productName: string | null;
  productNameEs: string | null;
}

function present(value: string | null): string | null {
  return value !== null && value.trim() !== '' ? value.trim() : null;
}

/** Name proposed for a product: the Spanish one if any, otherwise the general one (FR-011). */
export function proposedOffName(product: OffNames | null): string | null {
  if (product === null) return null;
  return present(product.productNameEs) ?? present(product.productName);
}

/**
 * Whether saving a meal should remember this food name as mine for its code (FR-014): when it
 * differs from the proposed name, when there is no proposed name, or when I already had one.
 */
export function shouldRememberName(
  itemName: string,
  product: OffNames | null,
  existingUserName: string | null,
): boolean {
  if (existingUserName !== null) return true;
  const proposed = proposedOffName(product);
  return proposed === null || normalizeFoodName(proposed) !== normalizeFoodName(itemName);
}
