import { DomainError } from './errors';
import { isValidCheckDigit, normalizeScanned, parseTypedBarcode } from './barcode';

// Codes use the GS1 internal-use prefix 2xx or made-up UPC-E bodies; none is a real product.
const EAN13 = '2000000000015';
const EAN8 = '20000004';
const UPCA = '200000000011';
// A UPC-E whose digits are not also a valid EAN-8 (research R4).
const UPCE = '01234505';
const UPCE_AS_EAN13 = '0012000003455';

describe('check digits (FR-008)', () => {
  it.each([
    ['EAN_13', EAN13],
    ['EAN_8', EAN8],
    ['UPC_A', UPCA],
    ['UPC_E', UPCE],
  ] as const)('accepts a valid %s', (format, code) => {
    expect(isValidCheckDigit(format, code)).toBe(true);
  });

  it.each([
    ['EAN_13', '2000000000016'],
    ['EAN_8', '20000005'],
    ['UPC_A', '200000000012'],
    ['UPC_E', '01234506'],
  ] as const)('rejects a wrong check digit in %s', (format, code) => {
    expect(isValidCheckDigit(format, code)).toBe(false);
  });

  it.each([
    ['EAN_13', '200000000001'],
    ['EAN_8', '2000000'],
    ['UPC_A', '2000000000115'],
    ['UPC_E', '0123450'],
    ['EAN_13', '20000000000a5'],
  ] as const)('rejects the wrong length or characters for %s (%s)', (format, code) => {
    expect(isValidCheckDigit(format, code)).toBe(false);
  });

  it('rejects a UPC-E whose number system is not 0 or 1', () => {
    expect(isValidCheckDigit('UPC_E', '21234505')).toBe(false);
  });
});

describe('normalizing scanned codes (FR-010)', () => {
  it('keeps EAN-13 and EAN-8 as they are', () => {
    expect(normalizeScanned('EAN_13', EAN13)).toBe(EAN13);
    expect(normalizeScanned('EAN_8', EAN8)).toBe(EAN8);
  });

  it('turns UPC-A into its EAN-13 equivalent', () => {
    expect(normalizeScanned('UPC_A', UPCA)).toBe(`0${UPCA}`);
  });

  it.each([
    ['01234505', '0012000003455'],
    ['01234514', '0012100003454'],
    ['01234523', '0012200003453'],
    ['01234531', '0012300000451'],
    ['01234543', '0012340000053'],
    ['01234558', '0012345000058'],
    ['01234596', '0012345000096'],
    ['11234562', '0112345000062'],
  ])('expands UPC-E %s to EAN-13 %s', (upce, ean13) => {
    expect(normalizeScanned('UPC_E', upce)).toBe(ean13);
  });

  it('returns null for an invalid scanned code', () => {
    expect(normalizeScanned('EAN_13', '2000000000016')).toBeNull();
    expect(normalizeScanned('EAN_13', '12345')).toBeNull();
  });
});

describe('typed codes (FR-008, FR-009, research R4)', () => {
  it('accepts 13 digits as EAN-13 and 12 as UPC-A', () => {
    expect(parseTypedBarcode(EAN13)).toBe(EAN13);
    expect(parseTypedBarcode(UPCA)).toBe(`0${UPCA}`);
  });

  it('ignores spaces around and between digits', () => {
    expect(parseTypedBarcode(' 2 000000 000015 ')).toBe(EAN13);
  });

  it('reads 8 digits as EAN-8 when the EAN-8 check digit is right', () => {
    expect(parseTypedBarcode(EAN8)).toBe(EAN8);
    // These digits are valid both ways; EAN-8 wins.
    expect(parseTypedBarcode('01234565')).toBe('01234565');
  });

  it('reads 8 digits as UPC-E when they are not a valid EAN-8', () => {
    expect(isValidCheckDigit('EAN_8', UPCE)).toBe(false);
    expect(parseTypedBarcode(UPCE)).toBe(UPCE_AS_EAN13);
  });

  it.each([
    '',
    '123',
    '2000000000016',
    '20000005',
    '2000-0000-0001',
    'abcdefghijklm',
    '12345678901234',
  ])('rejects %p with barcode.invalid', (typed) => {
    expect(() => parseTypedBarcode(typed)).toThrow(new DomainError('barcode.invalid'));
  });
});
