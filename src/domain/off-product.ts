/**
 * Product data as Open Food Facts gives it (data-model.md, `off_product`). Every field may be
 * missing: null means "no information", never "does not contain" (constitution VI).
 */
export interface OffProductData {
  barcode: string;
  productName: string | null;
  productNameEs: string | null;
  brands: string | null;
  quantity: string | null;
  ingredientsText: string | null;
  /** Tags such as "en:milk"; [] when Open Food Facts gives an empty list. */
  allergens: string[] | null;
  traces: string[] | null;
}

export interface OffProduct extends OffProductData {
  fetchedAtUtc: number;
}
