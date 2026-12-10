// Accent folding with an explicit table: String.prototype.normalize is not guaranteed on
// Hermes (research R7). ñ is a separate letter in Spanish and is kept.
const FOLD: Readonly<Record<string, string>> = {
  á: 'a',
  é: 'e',
  í: 'i',
  ó: 'o',
  ú: 'u',
  ü: 'u',
};

/** Trims and collapses whitespace, keeping the user's case and accents (for display). */
export function cleanFoodName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** Key used to compare and suggest foods: case, accents and spacing do not matter. */
export function normalizeFoodName(name: string): string {
  return cleanFoodName(name)
    .toLowerCase()
    .replace(/[áéíóúü]/g, (letter) => FOLD[letter] ?? letter);
}
