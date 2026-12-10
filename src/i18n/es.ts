// Castilian Spanish UI texts. Parameters use {name} placeholders.
// Never say "causa", "intolerante" or similar: the app does not diagnose (constitution III).
export const es = {
  'app.name': 'Digestario',

  'common.loading': 'Cargando…',

  'storage.openError.title': 'No se puede abrir el diario',
  'storage.openError.body':
    'Tus datos están protegidos y la app no ha podido abrirlos de forma segura. Cierra la app y vuelve a abrirla.',

  'diary.today': 'Hoy',
  'diary.yesterday': 'Ayer',
  'diary.previousDay': 'Día anterior',
  'diary.nextDay': 'Día siguiente',
  'diary.empty': 'No hay nada anotado este día.',
  'diary.loadError': 'No se ha podido cargar este día.',

  'date.long': '{weekday}, {day} de {month} de {year}',
  'date.weekday.0': 'domingo',
  'date.weekday.1': 'lunes',
  'date.weekday.2': 'martes',
  'date.weekday.3': 'miércoles',
  'date.weekday.4': 'jueves',
  'date.weekday.5': 'viernes',
  'date.weekday.6': 'sábado',
  'date.month.1': 'enero',
  'date.month.2': 'febrero',
  'date.month.3': 'marzo',
  'date.month.4': 'abril',
  'date.month.5': 'mayo',
  'date.month.6': 'junio',
  'date.month.7': 'julio',
  'date.month.8': 'agosto',
  'date.month.9': 'septiembre',
  'date.month.10': 'octubre',
  'date.month.11': 'noviembre',
  'date.month.12': 'diciembre',
  'time.hourMinute': '{hour}:{minute}',

  'validation.tooLong': 'Máximo {max} caracteres',
  'validation.counter': '{count}/{max}',

  'diary.addMeal': 'Añadir toma',

  'mealForm.title': 'Nueva toma',
  'mealForm.when': 'Fecha y hora',
  'mealForm.date': 'Fecha',
  'mealForm.time': 'Hora',
  'mealForm.type': 'Tipo de toma',
  'mealForm.type.none': 'Sin tipo',
  'mealForm.foods': 'Alimentos y bebidas',
  'mealForm.foodName': 'Alimento {number}',
  'mealForm.foodPlaceholder': 'Escribe un alimento o bebida',
  'mealForm.portion': 'Ración',
  'mealForm.addFood': 'Añadir alimento',
  'mealForm.removeFood': 'Quitar alimento {number}',
  'mealForm.suggestions': 'Alimentos anotados antes',
  'mealForm.notes': 'Notas (opcional)',
  'mealForm.save': 'Guardar',
  'mealForm.cancel': 'Cancelar',
  'mealForm.saveError': 'No se ha podido guardar. Lo escrito se conserva; inténtalo de nuevo.',

  'mealType.breakfast': 'Desayuno',
  'mealType.mid_morning': 'Media mañana',
  'mealType.lunch': 'Comida',
  'mealType.afternoon_snack': 'Merienda',
  'mealType.dinner': 'Cena',
  'mealType.snack': 'Picoteo',

  'portion.small': 'Pequeña',
  'portion.normal': 'Normal',
  'portion.large': 'Grande',

  'error.time.inFuture': 'La hora no puede ser posterior a la actual.',
  'error.meal.noItems': 'Añade al menos un alimento.',
  'error.meal.itemNameEmpty': 'Escribe el nombre del alimento o quita su ración.',
  'error.meal.itemNameTooLong': 'El nombre del alimento admite como máximo 100 caracteres.',
  'error.meal.notesTooLong': 'Las notas admiten como máximo 1000 caracteres.',
  'error.symptom.otherDescriptionRequired': 'Describe brevemente la molestia.',
  'error.symptom.otherDescriptionTooLong': 'La descripción admite como máximo 60 caracteres.',
  'error.symptom.intensityOutOfRange': 'La intensidad va de 0 a 10.',
  'error.symptom.endNotAfterStart': 'El final debe ser posterior al inicio.',
  'error.symptom.durationTooLong': 'Un síntoma puede durar como máximo 72 horas.',
  'error.symptom.notesTooLong': 'Las notas admiten como máximo 1000 caracteres.',
  'error.day.hasSymptoms': 'Este día tiene síntomas anotados.',
} as const;

export type TextKey = keyof typeof es;
