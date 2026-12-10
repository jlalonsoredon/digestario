# Contrato: capa de almacenamiento

La interfaz y la lógica de dominio solo hablan con estas interfaces. Hay dos implementaciones:
`expo-sqlite` (app) y `node:sqlite` (pruebas). Firmas en TypeScript orientativas; los nombres
definitivos se fijan en las tareas.

## SqlDriver (acceso a SQL)

```ts
interface SqlDriver {
  exec(sql: string): Promise<void>;                       // varias sentencias, sin parámetros
  run(sql: string, params?: SqlValue[]): Promise<void>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  get<T>(sql: string, params?: SqlValue[]): Promise<T | null>;
  transaction<T>(work: (tx: SqlDriver) => Promise<T>): Promise<T>; // BEGIN IMMEDIATE … COMMIT/ROLLBACK, serializada
  close(): Promise<void>;
}
```

Garantías: las operaciones se ejecutan en orden; dentro de `transaction` no entra ninguna otra
operación; si `work` lanza un error se hace `ROLLBACK` y el error se propaga.

## Migraciones

```ts
migrate(db: SqlDriver): Promise<void>; // aplica en orden las pendientes según PRAGMA user_version
```

Cada migración se aplica en su propia transacción junto con la actualización de `user_version`.

## Repositorios

```ts
interface MealRepository {
  create(meal: NewMeal): Promise<Meal>;            // con sus alimentos, en una transacción
  update(meal: Meal): Promise<Meal>;               // reemplaza alimentos; ≥ 1 alimento
  delete(id: MealId): Promise<void>;               // y limpia sugerencias ocultas sin uso
  listByLocalDate(date: LocalDate): Promise<Meal[]>;
}

interface SymptomRepository {
  create(s: NewSymptom): Promise<Symptom>;
  update(s: Symptom): Promise<Symptom>;
  delete(id: SymptomId): Promise<void>;
  listByLocalDate(date: LocalDate): Promise<Symptom[]>;
  autoCloseOverdue(now: Instant): Promise<number>; // FR-016; devuelve cuántos cerró
}

interface DayRepository {
  status(date: LocalDate): Promise<DayStatus>;     // with_symptoms | symptom_free | no_data
  markSymptomFree(date: LocalDate, now: Instant): Promise<void>;   // rechaza si hay síntomas
  unmarkSymptomFree(date: LocalDate): Promise<void>;
}

interface SuggestionRepository {
  search(text: string, limit: number): Promise<string[]>;
  hide(name: string, now: Instant): Promise<void>;
}

interface AppStateRepository {
  noticeAcceptedAt(): Promise<Instant | null>;
  acceptNotice(now: Instant): Promise<void>;
}
```

## Ciclo de vida de la base de datos

```ts
interface DatabaseLifecycle {
  open(): Promise<SqlDriver>;   // completa un borrado pendiente, crea u obtiene la clave,
                                // aplica PRAGMA key, comprueba cipher_version y migra.
                                // Si cipher_version no responde, lanza error y no abre.
  wipeAll(): Promise<void>;     // borrado criptográfico (research R4)
}
```

## Errores

Los errores de validación del dominio llevan un código estable (p. ej. `meal.noItems`,
`time.inFuture`, `symptom.durationTooLong`, `day.hasSymptoms`) que la interfaz traduce con
`src/i18n`. Ningún error incluye datos del usuario en su mensaje (FR-034).
