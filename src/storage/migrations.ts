import type { SqlDriver } from './sql-driver';

// Versioned schema (data-model.md). MIGRATIONS[i] takes the database to user_version i + 1.
// Never edit a published migration: add a new one.
// Length limits live in the domain (JavaScript string length); the database checks value lists.
export const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE meal (
    id TEXT PRIMARY KEY NOT NULL,
    eaten_at_utc INTEGER NOT NULL,
    eaten_at_tz TEXT NOT NULL,
    eaten_at_offset_min INTEGER NOT NULL,
    local_date TEXT NOT NULL,
    meal_type TEXT CHECK (meal_type IN
      ('breakfast', 'mid_morning', 'lunch', 'afternoon_snack', 'dinner', 'snack')),
    notes TEXT,
    created_at_utc INTEGER NOT NULL,
    updated_at_utc INTEGER NOT NULL
  );
  CREATE INDEX meal_local_date ON meal (local_date);

  CREATE TABLE meal_item (
    id TEXT PRIMARY KEY NOT NULL,
    meal_id TEXT NOT NULL REFERENCES meal (id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    name TEXT NOT NULL,
    name_normalized TEXT NOT NULL,
    portion TEXT CHECK (portion IN ('small', 'normal', 'large'))
  );
  CREATE INDEX meal_item_meal_id ON meal_item (meal_id);
  CREATE INDEX meal_item_name_normalized ON meal_item (name_normalized);

  CREATE TABLE symptom (
    id TEXT PRIMARY KEY NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('abdominal_pain', 'bloating', 'gas', 'diarrhea',
      'constipation', 'nausea', 'vomiting', 'heartburn_reflux', 'other')),
    other_description TEXT,
    started_at_utc INTEGER NOT NULL,
    started_at_tz TEXT NOT NULL,
    started_at_offset_min INTEGER NOT NULL,
    local_date TEXT NOT NULL,
    intensity INTEGER NOT NULL CHECK (intensity BETWEEN 0 AND 10),
    ended_at_utc INTEGER,
    auto_closed INTEGER NOT NULL DEFAULT 0 CHECK (auto_closed IN (0, 1)),
    notes TEXT,
    created_at_utc INTEGER NOT NULL,
    updated_at_utc INTEGER NOT NULL
  );
  CREATE INDEX symptom_local_date ON symptom (local_date);
  CREATE INDEX symptom_ended_at_utc ON symptom (ended_at_utc);

  CREATE TABLE symptom_free_day (
    local_date TEXT PRIMARY KEY NOT NULL,
    marked_at_utc INTEGER NOT NULL
  );

  CREATE TABLE hidden_food_suggestion (
    name_normalized TEXT PRIMARY KEY NOT NULL,
    hidden_at_utc INTEGER NOT NULL
  );

  CREATE TABLE app_state (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
  // 2 · Spec 2: barcode of a meal food, Open Food Facts products, my names for codes.
  `
  ALTER TABLE meal_item ADD COLUMN barcode TEXT;
  CREATE INDEX meal_item_barcode ON meal_item (barcode);

  CREATE TABLE off_product (
    barcode TEXT PRIMARY KEY NOT NULL,
    product_name TEXT,
    product_name_es TEXT,
    brands TEXT,
    quantity TEXT,
    ingredients_text TEXT,
    allergens_tags TEXT,
    traces_tags TEXT,
    fetched_at_utc INTEGER NOT NULL
  );

  CREATE TABLE barcode_name (
    barcode TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    updated_at_utc INTEGER NOT NULL
  );
  `,
  // 3 · Spec 3: recipes, shared ingredient catalog, dish copies in meals, product breakdowns.
  // References from meals and recipes to recipes and ingredients have no ON DELETE: the
  // database refuses to delete what a record uses (research R5).
  `
  CREATE TABLE recipe (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    name_normalized TEXT NOT NULL,
    final_weight_g REAL CHECK (final_weight_g IS NULL OR final_weight_g > 0),
    notes TEXT,
    archived_at_utc INTEGER,
    created_at_utc INTEGER NOT NULL,
    updated_at_utc INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX recipe_active_name ON recipe (name_normalized)
    WHERE archived_at_utc IS NULL;

  CREATE TABLE ingredient (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    name_normalized TEXT NOT NULL,
    barcode TEXT,
    archived_at_utc INTEGER,
    created_at_utc INTEGER NOT NULL,
    updated_at_utc INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX ingredient_active_name ON ingredient (name_normalized)
    WHERE archived_at_utc IS NULL AND barcode IS NULL;
  CREATE UNIQUE INDEX ingredient_barcode ON ingredient (barcode) WHERE barcode IS NOT NULL;

  CREATE TABLE recipe_ingredient (
    id TEXT PRIMARY KEY NOT NULL,
    recipe_id TEXT NOT NULL REFERENCES recipe (id) ON DELETE CASCADE,
    ingredient_id TEXT NOT NULL REFERENCES ingredient (id),
    position INTEGER NOT NULL,
    quantity REAL CHECK (quantity IS NULL OR quantity > 0),
    unit TEXT CHECK (unit IN ('g', 'ml', 'unit')),
    CHECK ((quantity IS NULL) = (unit IS NULL))
  );
  CREATE INDEX recipe_ingredient_recipe_id ON recipe_ingredient (recipe_id);
  CREATE INDEX recipe_ingredient_ingredient_id ON recipe_ingredient (ingredient_id);

  ALTER TABLE meal_item ADD COLUMN recipe_id TEXT REFERENCES recipe (id);
  ALTER TABLE meal_item ADD COLUMN recipe_final_weight_g REAL;
  ALTER TABLE meal_item ADD COLUMN modified INTEGER NOT NULL DEFAULT 0 CHECK (modified IN (0, 1));
  CREATE INDEX meal_item_recipe_id ON meal_item (recipe_id);

  CREATE TABLE meal_item_ingredient (
    id TEXT PRIMARY KEY NOT NULL,
    meal_item_id TEXT NOT NULL REFERENCES meal_item (id) ON DELETE CASCADE,
    ingredient_id TEXT NOT NULL REFERENCES ingredient (id),
    position INTEGER NOT NULL,
    name TEXT NOT NULL,
    barcode TEXT,
    quantity REAL CHECK (quantity IS NULL OR quantity > 0),
    unit TEXT CHECK (unit IN ('g', 'ml', 'unit')),
    CHECK ((quantity IS NULL) = (unit IS NULL))
  );
  CREATE INDEX meal_item_ingredient_meal_item_id ON meal_item_ingredient (meal_item_id);
  CREATE INDEX meal_item_ingredient_ingredient_id ON meal_item_ingredient (ingredient_id);

  CREATE TABLE meal_item_ingredient_off (
    meal_item_ingredient_id TEXT PRIMARY KEY NOT NULL
      REFERENCES meal_item_ingredient (id) ON DELETE CASCADE,
    ingredients_text TEXT,
    allergens_tags TEXT,
    traces_tags TEXT,
    breakdown_available INTEGER NOT NULL CHECK (breakdown_available IN (0, 1)),
    fetched_at_utc INTEGER NOT NULL
  );

  CREATE TABLE meal_item_ingredient_off_part (
    meal_item_ingredient_id TEXT NOT NULL
      REFERENCES meal_item_ingredient_off (meal_item_ingredient_id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    parent_position INTEGER,
    depth INTEGER NOT NULL,
    off_id TEXT,
    text TEXT,
    percent_estimate REAL,
    in_taxonomy INTEGER CHECK (in_taxonomy IN (0, 1)),
    PRIMARY KEY (meal_item_ingredient_id, position)
  );

  ALTER TABLE off_product ADD COLUMN ingredients_requested INTEGER NOT NULL DEFAULT 0
    CHECK (ingredients_requested IN (0, 1));

  CREATE TABLE off_product_ingredient (
    barcode TEXT NOT NULL REFERENCES off_product (barcode) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    parent_position INTEGER,
    depth INTEGER NOT NULL,
    off_id TEXT,
    text TEXT,
    percent_estimate REAL,
    in_taxonomy INTEGER CHECK (in_taxonomy IN (0, 1)),
    PRIMARY KEY (barcode, position)
  );
  CREATE INDEX off_product_ingredient_barcode ON off_product_ingredient (barcode);
  `,
];

/** Applies pending migrations, up to `to` (default: the latest; a lower one is for tests). */
export async function migrate(db: SqlDriver, options: { to?: number } = {}): Promise<void> {
  const target = Math.min(options.to ?? MIGRATIONS.length, MIGRATIONS.length);
  const row = await db.get<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (let version = current + 1; version <= target; version += 1) {
    const sql = MIGRATIONS[version - 1];
    if (sql === undefined) break;
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.exec(`PRAGMA user_version = ${version}`);
    });
  }
}

/** Per-connection settings plus pending migrations. Run once after the key is applied. */
export async function prepareDatabase(db: SqlDriver): Promise<void> {
  await db.exec('PRAGMA foreign_keys = ON');
  await migrate(db);
}
