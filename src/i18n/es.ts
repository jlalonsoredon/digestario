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
  'duration.hoursMinutes': '{hours} h {minutes} min',
  'duration.hours': '{hours} h',
  'duration.minutes': '{minutes} min',

  'validation.tooLong': 'Máximo {max} caracteres',
  'validation.counter': '{count}/{max}',

  'diary.addMeal': 'Añadir toma',

  'mealForm.title': 'Nueva toma',
  'mealForm.editTitle': 'Editar toma',
  'mealForm.delete': 'Eliminar toma',
  'mealForm.deleteQuestion': '¿Eliminar esta toma? Se borrará para siempre.',
  'mealForm.removeLastQuestion':
    'Una toma necesita al menos un alimento. ¿Quieres eliminar la toma entera?',
  'mealForm.deleteConfirm': 'Eliminar la toma',
  'mealForm.deleteError': 'No se ha podido eliminar. Inténtalo de nuevo.',
  'mealForm.hideSuggestion': 'Dejar de sugerir «{name}»',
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
  'mealForm.scan': 'Escanear el alimento {number}',
  'mealForm.scanShort': 'Escanear',
  'mealForm.searching': 'Buscando…',
  'mealForm.scanNotFound': 'Open Food Facts no tiene el nombre de este producto. Escríbelo tú.',
  'mealForm.scanFailed':
    'No se ha podido consultar Open Food Facts. Escribe el nombre o vuelve a intentarlo.',
  'mealForm.scanNoLookup':
    'Este código no está en el móvil y las consultas a Open Food Facts están desactivadas. Escribe el nombre.',
  'mealForm.retry': 'Reintentar la consulta del alimento {number}',
  'mealForm.retryShort': 'Reintentar',

  'scanner.title': 'Escanear código de barras',
  'scanner.hint': 'Apunta al código de barras del envase.',
  'scanner.permissionWhy':
    'La cámara se usa solo para leer el código de barras en el móvil. No se guardan ni se envían imágenes.',
  'scanner.allowCamera': 'Usar la cámara',
  'scanner.permissionDenied':
    'Sin permiso de cámara no se puede escanear. Puedes darlo en los ajustes de Android o escribir el código.',
  'scanner.openSettings': 'Abrir ajustes',
  'scanner.typeCode': 'Escribir el código',
  'scanner.cameraUnavailable': 'No se puede usar la cámara. Puedes escribir el código.',
  'scanner.cancel': 'Cancelar',

  'manualEntry.title': 'Escribir el código',
  'manualEntry.field': 'Código de barras',
  'manualEntry.hint': 'Los números que hay debajo de las barras: 8, 12 o 13 cifras.',
  'manualEntry.use': 'Usar el código',
  'manualEntry.back': 'Volver',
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

  'diary.addSymptom': 'Añadir síntoma',
  'diary.symptom.intensity': 'intensidad {value}',
  'diary.symptom.ongoing': 'en curso',
  'diary.symptom.autoClosed': 'cerrado automáticamente',

  'diary.settings': 'Ajustes',
  'diary.goToDate': 'Ir a una fecha',

  'confirm.cancel': 'Cancelar',

  'day.status.with_symptoms': 'Día con síntomas',
  'day.status.symptom_free': 'Día sin molestias',
  'day.status.no_data': 'Sin datos de molestias',
  'day.mark': 'Marcar sin molestias',
  'day.unmark': 'Quitar la marca',
  'day.cannotMark': 'Un día con síntomas anotados no se puede marcar como sin molestias.',
  'day.markError': 'No se ha podido cambiar la marca. Inténtalo de nuevo.',

  'settings.title': 'Ajustes',
  'settings.deleteAll': 'Borrar todos mis datos',
  'settings.back': 'Volver',
  'settings.notice': 'Ver el aviso inicial',
  'settings.lookups': 'Consultar productos en Open Food Facts',
  'settings.lookupsHint':
    'Al escanear un código que no está en el móvil, se envía ese código a Open Food Facts para obtener el nombre del producto.',
  'settings.lookupsError': 'No se ha podido guardar el cambio. Inténtalo de nuevo.',
  'settings.dataSources': 'Fuentes de datos',

  'lookupNotice.title': 'Consultar el producto',
  'lookupNotice.what':
    'Para obtener el nombre del producto, la app envía el código de barras a Open Food Facts, una base de datos abierta de alimentos. Solo se envía el código y el nombre de la app; nada de tu diario.',
  'lookupNotice.server':
    'Como en cualquier conexión a internet, su servidor ve la dirección de tu conexión.',
  'lookupNotice.choice':
    'Si no quieres, escribes el nombre a mano. Puedes cambiarlo cuando quieras en Ajustes.',
  'lookupNotice.accept': 'Consultar',
  'lookupNotice.reject': 'No consultar',
  'lookupNotice.saveError': 'No se ha podido guardar tu respuesta. Inténtalo de nuevo.',

  'dataSources.title': 'Fuentes de datos',
  'dataSources.origin':
    'Los nombres y datos de productos escaneados vienen de Open Food Facts, una base de datos abierta y colaborativa de alimentos.',
  'dataSources.licence':
    'Sus datos están disponibles bajo la Open Database License (ODbL). Digestario los guarda aparte de lo que anotas tú.',
  'dataSources.sent':
    'Al consultar un producto solo se envían el código de barras y el nombre de la app. Las consultas se pueden desactivar en Ajustes.',
  'dataSources.kept':
    'Los productos consultados y los nombres que das a los códigos se guardan cifrados en este móvil, aunque elimines las tomas que los usan, hasta que hagas el borrado completo.',
  'dataSources.website': 'Visitar la web de Open Food Facts',
  'dataSources.back': 'Volver',

  'notice.title': 'Antes de empezar',
  'notice.diary':
    'Digestario es un diario personal para anotar lo que comes y bebes y las molestias digestivas que notas. Te ayuda a ordenar esa información para comentarla con tu médico o dietista.',
  'notice.noDiagnosis':
    'Digestario no diagnostica, no trata ninguna enfermedad ni recomienda dietas. No sustituye la consulta con un profesional sanitario.',
  'notice.privacy':
    'Tus datos se guardan solo en este móvil y cifrados. No se envían a ningún servidor ni se comparten con nadie. Puedes borrarlos todos cuando quieras desde los ajustes.',
  'notice.accept': 'Entendido, empezar',
  'notice.back': 'Volver',
  'notice.acceptError': 'No se ha podido guardar. Inténtalo de nuevo.',

  'deleteAll.title': 'Borrar todos mis datos',
  'deleteAll.explanation':
    'Se borrarán para siempre todas tus tomas, síntomas, días sin molestias y sugerencias de alimentos. No se puede deshacer ni recuperar.',
  'deleteAll.instruction': 'Para confirmar, escribe BORRAR en mayúsculas.',
  'deleteAll.inputLabel': 'Palabra de confirmación',
  'deleteAll.confirm': 'Borrar todo',
  'deleteAll.cancel': 'Cancelar',
  'deleteAll.inProgress': 'Borrando…',
  'deleteAll.error': 'No se ha podido terminar el borrado. Inténtalo de nuevo.',

  'symptomForm.title': 'Nuevo síntoma',
  'symptomForm.editTitle': 'Editar síntoma',
  'symptomForm.delete': 'Eliminar síntoma',
  'symptomForm.deleteQuestion': '¿Eliminar este síntoma? Se borrará para siempre.',
  'symptomForm.deleteConfirm': 'Eliminar el síntoma',
  'symptomForm.deleteError': 'No se ha podido eliminar. Inténtalo de nuevo.',
  'symptomForm.type': 'Tipo de síntoma',
  'symptomForm.type.none': 'Elige el tipo',
  'symptomForm.otherDescription': 'Descripción breve',
  'symptomForm.start': 'Inicio',
  'symptomForm.intensity': 'Intensidad (0 = nada, 10 = máxima)',
  'symptomForm.end': 'Fin',
  'symptomForm.end.ongoing': 'En curso',
  'symptomForm.end.at': 'Hora de fin',
  'symptomForm.end.duration': 'Duración',
  'symptomForm.endTime': 'Fin',
  'symptomForm.hours': 'Horas',
  'symptomForm.minutes': 'Minutos',
  'symptomForm.autoClosedNotice':
    'La app cerró este síntoma a las 10 horas porque seguía en curso. Si terminó antes o después, corrige el fin.',
  'symptomForm.notes': 'Notas (opcional)',
  'symptomForm.save': 'Guardar',
  'symptomForm.cancel': 'Cancelar',
  'symptomForm.symptomFreeConflict':
    'Este día está marcado como sin molestias. Si guardas el síntoma, se quitará la marca.',
  'symptomForm.symptomFreeConfirm': 'Guardar y quitar la marca',
  'symptomForm.symptomFreeCancel': 'No guardar',
  'symptomForm.saveError': 'No se ha podido guardar. Lo escrito se conserva; inténtalo de nuevo.',

  'symptomType.abdominal_pain': 'Dolor abdominal',
  'symptomType.bloating': 'Hinchazón',
  'symptomType.gas': 'Gases',
  'symptomType.diarrhea': 'Diarrea',
  'symptomType.constipation': 'Estreñimiento',
  'symptomType.nausea': 'Náuseas',
  'symptomType.vomiting': 'Vómitos',
  'symptomType.heartburn_reflux': 'Ardor o reflujo',
  'symptomType.other': 'Otro',

  'portion.small': 'Pequeña',
  'portion.normal': 'Normal',
  'portion.large': 'Grande',

  'error.time.inFuture': 'La hora no puede ser posterior a la actual.',
  'error.meal.noItems': 'Añade al menos un alimento.',
  'error.meal.itemNameEmpty': 'Escribe el nombre del alimento o quita su ración.',
  'error.meal.itemNameTooLong': 'El nombre del alimento admite como máximo 100 caracteres.',
  'error.meal.notesTooLong': 'Las notas admiten como máximo 1000 caracteres.',
  'error.symptom.typeRequired': 'Elige el tipo de síntoma.',
  'error.symptom.intensityRequired': 'Indica la intensidad, de 0 a 10.',
  'error.symptom.otherDescriptionRequired': 'Describe brevemente la molestia.',
  'error.symptom.otherDescriptionTooLong': 'La descripción admite como máximo 60 caracteres.',
  'error.symptom.intensityOutOfRange': 'La intensidad va de 0 a 10.',
  'error.symptom.endNotAfterStart': 'El final debe ser posterior al inicio.',
  'error.symptom.durationTooLong': 'Un síntoma puede durar como máximo 72 horas.',
  'error.symptom.notesTooLong': 'Las notas admiten como máximo 1000 caracteres.',
  'error.day.hasSymptoms':
    'No se puede marcar como sin molestias: este día tiene síntomas que empezaron ese día.',
  'error.day.inFuture': 'No se puede marcar un día que aún no ha llegado.',
  'error.symptom.dayMarkedSymptomFree': 'Este día está marcado como sin molestias.',
  'error.barcode.invalid':
    'El código no es válido. Revisa los números: deben ser 8, 12 o 13 y el último es de control.',
} as const;

export type TextKey = keyof typeof es;
