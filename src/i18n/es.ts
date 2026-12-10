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
} as const;

export type TextKey = keyof typeof es;
