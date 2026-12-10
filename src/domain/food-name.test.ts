import { cleanFoodName, normalizeFoodName } from './food-name';

describe('normalizeFoodName', () => {
  it('lowercases, trims and collapses inner spaces', () => {
    expect(normalizeFoodName('  Yogur   Natural ')).toBe('yogur natural');
  });

  it('removes accents and diaeresis', () => {
    expect(normalizeFoodName('PLÁTANO')).toBe('platano');
    expect(normalizeFoodName('Té verde con limón')).toBe('te verde con limon');
    expect(normalizeFoodName('Pingüino de azúcar')).toBe('pinguino de azucar');
    expect(normalizeFoodName('Maíz')).toBe('maiz');
    expect(normalizeFoodName('Café')).toBe('cafe');
  });

  it('keeps ñ as a distinct letter', () => {
    expect(normalizeFoodName('Piña')).toBe('piña');
    expect(normalizeFoodName('ÑOQUIS')).toBe('ñoquis');
  });

  it('treats tabs and line breaks as spaces', () => {
    expect(normalizeFoodName('pan\tde\nmolde')).toBe('pan de molde');
  });

  it('matches names that differ only in case, accents or spacing', () => {
    expect(normalizeFoodName('Arroz  con LECHE')).toBe(normalizeFoodName('arroz con léche'));
  });
});

describe('cleanFoodName', () => {
  it('trims and collapses spaces but keeps case and accents', () => {
    expect(cleanFoodName('  Arroz   con Leche ')).toBe('Arroz con Leche');
    expect(cleanFoodName('Piña\tcolada')).toBe('Piña colada');
  });
});
