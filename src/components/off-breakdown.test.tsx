import { fireEvent, render, screen } from '@testing-library/react-native';

import type { OffIngredientPart } from '@/domain/off-ingredients';
import { t } from '@/i18n';

import { OffBreakdown } from './off-breakdown';

// Fictitious breakdown (CLAUDE.md rule 7).
const part = (
  position: number,
  text: string | null,
  overrides: Partial<OffIngredientPart> = {},
): OffIngredientPart => ({
  position,
  parentPosition: null,
  depth: 0,
  offId: null,
  text,
  percentEstimate: null,
  inTaxonomy: null,
  ...overrides,
});

const PARTS: OffIngredientPart[] = [
  part(0, 'Tomate', { percentEstimate: 90 }),
  part(1, 'Salsa', { percentEstimate: 6.5 }),
  part(2, 'cebolla', { parentPosition: 1, depth: 1 }),
  part(3, null, { offId: 'en:sugar' }),
];

describe('OffBreakdown (spec 3, US4.2, FR-023)', () => {
  it('shows each part in order, sub-ingredients indented, with the percentage when there is one', async () => {
    await render(<OffBreakdown parts={PARTS} ingredientsText={null} />);
    const rows = screen.getAllByTestId(/^breakdown-part-/);
    expect(rows.map((row) => row.props.accessibilityLabel)).toEqual([
      t('breakdown.partWithPercent', { name: 'Tomate', percent: '90' }),
      t('breakdown.partWithPercent', { name: 'Salsa', percent: '6,5' }),
      'cebolla',
      'sugar',
    ]);
    const indent = (index: number) => {
      const style = [rows[index]!.props.style].flat();
      return style.reduce((left: number, item) => item?.paddingLeft ?? left, 0);
    };
    expect(indent(2)).toBeGreaterThan(indent(1));
    expect(indent(0)).toBe(indent(3));
    expect(screen.getByText(t('product.attribution'))).toBeOnTheScreen();
  });

  it('a tiny estimate reads "< 0,1 %" and a zero estimate shows no percentage, never "0 %"', async () => {
    await render(
      <OffBreakdown
        parts={[
          part(0, 'Sal', { percentEstimate: 0.04 }),
          part(1, 'Lima', { percentEstimate: 0 }),
          part(2, 'Ajo', { percentEstimate: 0.06 }),
        ]}
        ingredientsText={null}
      />,
    );
    const labels = screen
      .getAllByTestId(/^breakdown-part-/)
      .map((row) => row.props.accessibilityLabel as string);
    expect(labels).toEqual([
      t('breakdown.partBelowPercent', { name: 'Sal', percent: '0,1' }),
      'Lima',
      t('breakdown.partWithPercent', { name: 'Ajo', percent: '0,1' }),
    ]);
    expect(labels.join(' ')).not.toMatch(/\b0 %/);
  });

  it('without a breakdown says "Desglose no disponible", with the ingredient text if any', async () => {
    await render(<OffBreakdown parts={null} ingredientsText="Tomate, aceite" />);
    expect(screen.getByText(t('breakdown.unavailable'))).toBeOnTheScreen();
    expect(screen.getByText('Tomate, aceite')).toBeOnTheScreen();
    expect(screen.queryByText(/sin ingredientes/i)).toBeNull();
    expect(screen.getByText(t('product.attribution'))).toBeOnTheScreen();
  });

  it('without a breakdown nor a text it never says the product has no ingredients', async () => {
    await render(<OffBreakdown parts={null} ingredientsText={null} />);
    expect(screen.getByText(t('breakdown.unavailable'))).toBeOnTheScreen();
    expect(screen.queryByText(/sin ingredientes/i)).toBeNull();
  });

  it('offers "Volver a consultar" only when given the action (FR-027)', async () => {
    const onRequery = jest.fn();
    const { rerender } = await render(
      <OffBreakdown parts={null} ingredientsText={null} onRequery={onRequery} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: t('breakdown.requery') }));
    expect(onRequery).toHaveBeenCalledTimes(1);

    await rerender(<OffBreakdown parts={null} ingredientsText={null} />);
    expect(screen.queryByRole('button', { name: t('breakdown.requery') })).toBeNull();
  });
});
