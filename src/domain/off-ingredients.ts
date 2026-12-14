/**
 * One element of a product's structured ingredient list as Open Food Facts gives it, flattened
 * in preorder (research R1, R2; data-model.md off_product_ingredient). Every value may be
 * missing: null is "no information", never "does not contain" (constitution VI).
 */
export interface OffIngredientPart {
  /** 0..n-1 in preorder: an ingredient comes right before its sub-ingredients. */
  position: number;
  /** Position of the ingredient this one is part of; null at the first level. */
  parentPosition: number | null;
  /** 0 at the first level. */
  depth: number;
  /** Normalized id, e.g. "en:onion"; also present for unrecognized ingredients. */
  offId: string | null;
  /** As written on the product; not translated. */
  text: string | null;
  /** 0-100. */
  percentEstimate: number | null;
  /** Whether Open Food Facts recognized it. */
  inTaxonomy: boolean | null;
}

/** Levels kept, so that odd data cannot block the screen (research R1). */
export const OFF_BREAKDOWN_MAX_DEPTH = 5;
/** Elements kept per product (research R1). */
export const OFF_BREAKDOWN_MAX_PARTS = 200;

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function percent(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
    ? value
    : null;
}

function taxonomy(value: unknown): boolean | null {
  if (value === 1) return true;
  if (value === 0) return false;
  return null;
}

/**
 * `product.ingredients` → flat list in preorder, or null when there is no usable breakdown
 * (missing field, not a list, empty list or no valid element). Elements with neither id nor
 * text are dropped with their sub-ingredients.
 */
export function parseOffIngredients(raw: unknown): OffIngredientPart[] | null {
  const parts: OffIngredientPart[] = [];

  function visit(list: unknown, parentPosition: number | null, depth: number): void {
    if (!Array.isArray(list) || depth >= OFF_BREAKDOWN_MAX_DEPTH) return;
    for (const element of list) {
      if (parts.length >= OFF_BREAKDOWN_MAX_PARTS) return;
      if (typeof element !== 'object' || element === null || Array.isArray(element)) continue;
      const fields = element as Record<string, unknown>;
      const offId = text(fields.id);
      const label = text(fields.text);
      if (offId === null && label === null) continue;
      const position = parts.length;
      parts.push({
        position,
        parentPosition,
        depth,
        offId,
        text: label,
        percentEstimate: percent(fields.percent_estimate),
        inTaxonomy: taxonomy(fields.is_in_taxonomy),
      });
      visit(fields.ingredients, position, depth + 1);
    }
  }

  visit(raw, null, 0);
  return parts.length === 0 ? null : parts;
}
