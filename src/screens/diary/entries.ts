import type { TimelineEntry } from '@/components/timeline';
import { t } from '@/i18n';
import type { Meal } from '@/storage/repositories/meal-repository';

/** "Desayuno · Café con leche (normal), Tostada con aceite (grande)". */
export function mealToTimelineEntry(meal: Meal): TimelineEntry {
  const foods = meal.items
    .map((item) =>
      item.portion === null
        ? item.name
        : `${item.name} (${t(`portion.${item.portion}`).toLowerCase()})`,
    )
    .join(', ');
  const title = meal.mealType === null ? foods : `${t(`mealType.${meal.mealType}`)} · ${foods}`;
  return {
    id: meal.id,
    kind: 'meal',
    time: { utc: meal.eatenAt.utc, offsetMin: meal.eatenAt.offsetMin },
    title,
  };
}
