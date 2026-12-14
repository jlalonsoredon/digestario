import type { TimelineEntry } from '@/components/timeline';
import { formatDuration, t } from '@/i18n';
import type { Meal } from '@/storage/repositories/meal-repository';
import type { Symptom } from '@/storage/repositories/symptom-repository';

/** "Desayuno · Café con leche (normal), Tostada con aceite (grande)". */
export function mealToTimelineEntry(meal: Meal): TimelineEntry {
  const foods = meal.items
    .map((item) => {
      // FR-019: a dish shows its portion and the "receta" mark, never its ingredients.
      const marks = [
        ...(item.portion === null ? [] : [t(`portion.${item.portion}`).toLowerCase()]),
        ...(item.recipe ? [t('diary.recipeMark')] : []),
        ...(item.recipe?.modified === true ? [t('diary.modifiedMark')] : []),
      ];
      return marks.length === 0 ? item.name : `${item.name} (${marks.join(', ')})`;
    })
    .join(', ');
  const title = meal.mealType === null ? foods : `${t(`mealType.${meal.mealType}`)} · ${foods}`;
  return {
    id: meal.id,
    kind: 'meal',
    time: { utc: meal.eatenAt.utc, offsetMin: meal.eatenAt.offsetMin },
    title,
  };
}

/** "Hinchazón · intensidad 6 · 2 h 30 min", "… · en curso" or "… · cerrado automáticamente". */
export function symptomToTimelineEntry(symptom: Symptom): TimelineEntry {
  const name =
    symptom.type === 'other' && symptom.otherDescription !== null
      ? symptom.otherDescription
      : t(`symptomType.${symptom.type}`);
  const parts = [name, t('diary.symptom.intensity', { value: symptom.intensity })];
  if (symptom.endedAtUtc === null) {
    parts.push(t('diary.symptom.ongoing'));
  } else {
    parts.push(formatDuration(symptom.endedAtUtc - symptom.startedAt.utc));
    if (symptom.autoClosed) parts.push(t('diary.symptom.autoClosed'));
  }
  return {
    id: symptom.id,
    kind: 'symptom',
    time: { utc: symptom.startedAt.utc, offsetMin: symptom.startedAt.offsetMin },
    title: parts.join(' · '),
  };
}
