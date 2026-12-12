import { DomainError } from './errors';

/** Retail formats read by the scanner (spec 2, FR-002). */
export type BarcodeFormat = 'EAN_13' | 'EAN_8' | 'UPC_A' | 'UPC_E';

const LENGTHS: Readonly<Record<BarcodeFormat, number>> = {
  EAN_13: 13,
  EAN_8: 8,
  UPC_A: 12,
  UPC_E: 8,
};

/** GS1 mod-10 check digit of a body: weights 3 and 1, starting with 3 at the right. */
function gs1CheckDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i += 1) {
    const digit = Number(body[body.length - 1 - i]);
    sum += digit * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

function hasValidGs1Check(code: string): boolean {
  return gs1CheckDigit(code.slice(0, -1)) === Number(code[code.length - 1]);
}

/** UPC-E (8 digits, number system 0 or 1) to UPC-A (12 digits), keeping the check digit. */
function expandUpcE(code: string): string | null {
  const system = code[0];
  if (system !== '0' && system !== '1') return null;
  const [d1, d2, d3, d4, d5, d6] = code.slice(1, 7);
  const check = code[7];
  let manufacturerAndProduct: string;
  switch (d6) {
    case '0':
    case '1':
    case '2':
      manufacturerAndProduct = `${d1}${d2}${d6}0000${d3}${d4}${d5}`;
      break;
    case '3':
      manufacturerAndProduct = `${d1}${d2}${d3}00000${d4}${d5}`;
      break;
    case '4':
      manufacturerAndProduct = `${d1}${d2}${d3}${d4}00000${d5}`;
      break;
    default:
      manufacturerAndProduct = `${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  }
  return `${system}${manufacturerAndProduct}${check}`;
}

/** Length, digits and check digit of a code in the given format (FR-008). */
export function isValidCheckDigit(format: BarcodeFormat, code: string): boolean {
  if (code.length !== LENGTHS[format] || !/^\d+$/.test(code)) return false;
  if (format === 'UPC_E') {
    const upcA = expandUpcE(code);
    return upcA !== null && hasValidGs1Check(upcA);
  }
  return hasValidGs1Check(code);
}

/**
 * Code as it is stored (data-model.md): EAN-13 and EAN-8 unchanged, UPC-A and UPC-E as their
 * EAN-13 equivalent (FR-010). Null when the code is not valid for its format.
 */
export function normalizeScanned(format: BarcodeFormat, code: string): string | null {
  if (!isValidCheckDigit(format, code)) return null;
  switch (format) {
    case 'UPC_A':
      return `0${code}`;
    case 'UPC_E':
      return `0${expandUpcE(code) ?? ''}`;
    default:
      return code;
  }
}

/**
 * A code typed by the user, normalized. Spaces are ignored. Eight digits are an EAN-8 when
 * its check digit is right, otherwise a UPC-E (research R4). Throws `barcode.invalid`.
 */
export function parseTypedBarcode(typed: string): string {
  const digits = typed.replace(/\s+/g, '');
  const candidates: BarcodeFormat[] =
    digits.length === 13
      ? ['EAN_13']
      : digits.length === 12
        ? ['UPC_A']
        : digits.length === 8
          ? ['EAN_8', 'UPC_E']
          : [];
  for (const format of candidates) {
    const normalized = normalizeScanned(format, digits);
    if (normalized !== null) return normalized;
  }
  throw new DomainError('barcode.invalid');
}

/** Whether `code` is a barcode as the app stores it: valid EAN-13 or EAN-8 (data-model.md). */
export function isNormalizedBarcode(code: string): boolean {
  if (/^\d{13}$/.test(code)) return isValidCheckDigit('EAN_13', code);
  if (/^\d{8}$/.test(code)) return isValidCheckDigit('EAN_8', code);
  return false;
}
