/// <reference types="node" />
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createMemoryKeyStore } from '../../test/memory-key-store';
import { openNodeSqlite } from '../../test/node-sqlite-driver';
import {
  lentilsRecipe,
  scannedIngredient,
  stewWithProductRecipe,
  typedIngredient,
} from '../../test/recipe-builders';
import { createLoadDish } from '../services/load-dish';
import { DATABASE_KEY_NAME, type KeyStore, WIPE_PENDING_NAME } from './key-store';
import { createDatabaseLifecycle, type LifecycleDeps } from './lifecycle';
import { MIGRATIONS } from './migrations';
import { createRepositories } from './repositories';
import type { RawSqlConnection, SqlDriver } from './sql-driver';

class Crash extends Error {}

/**
 * A database file on disk (node:sqlite, which ignores PRAGMA key) plus a secure store.
 * `crashAt(step)` makes that wipe step fail as if the app died: every open handle is closed
 * and the step does not happen.
 */
function device() {
  const dir = mkdtempSync(join(tmpdir(), 'digestario-'));
  const file = join(dir, 'digestario.db');
  const handles = new Set<RawSqlConnection>();
  const keyStore = createMemoryKeyStore();
  const steps: string[] = [];
  let crashStep: string | null = null;
  let seed = 0;

  function step(name: string) {
    if (crashStep === name) {
      crashStep = null;
      for (const handle of handles) void handle.close();
      handles.clear();
      throw new Crash(name);
    }
    steps.push(name);
  }

  const trackedStore: KeyStore = {
    get: (name) => keyStore.get(name),
    async set(name, value) {
      if (name === WIPE_PENDING_NAME) step('mark');
      await keyStore.set(name, value);
    },
    async delete(name) {
      step(name === WIPE_PENDING_NAME ? 'unmark' : 'deleteKey');
      await keyStore.delete(name);
    },
  };

  const deps: LifecycleDeps = {
    keyStore: trackedStore,
    randomBytes: async (count) => {
      seed += 1;
      return Uint8Array.from({ length: count }, () => seed);
    },
    async openConnection() {
      const raw = openNodeSqlite(file);
      handles.add(raw);
      return {
        ...raw,
        get: async (sql, params) =>
          /^PRAGMA cipher_version/i.test(sql.trim())
            ? ({ cipher_version: 'test' } as never)
            : raw.get(sql, params),
        close: async () => {
          step('close');
          handles.delete(raw);
          await raw.close();
        },
      };
    },
    databaseExists: async () => existsSync(file),
    async deleteDatabase() {
      step('deleteFile');
      rmSync(file, { force: true });
    },
  };

  return {
    deps,
    keyStore,
    steps,
    file,
    crashAt: (name: string) => {
      crashStep = name;
    },
    cleanup: () => {
      for (const handle of handles) void handle.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

const NOW = Date.parse('2026-12-10T20:00:00Z');

// Fictitious records (CLAUDE.md rule 7).
async function fillWithData(db: SqlDriver) {
  let n = 0;
  const repos = createRepositories(db, { newId: () => `id-${++n}`, now: () => NOW });
  await repos.meals.create({
    eatenAt: { utc: NOW - 3_600_000, tz: 'Europe/Madrid', offsetMin: 60 },
    mealType: 'dinner',
    items: [{ name: 'Sopa de prueba', portion: 'normal' }],
    notes: '',
  });
  await repos.symptoms.create({
    type: 'gas',
    otherDescription: '',
    startedAt: { utc: NOW - 1_800_000, tz: 'Europe/Madrid', offsetMin: 60 },
    intensity: 3,
    end: { kind: 'ongoing' },
    notes: '',
  });
  await repos.days.markSymptomFree('2026-12-09', '2026-12-10');
  await db.run('INSERT INTO app_state (key, value) VALUES (?, ?)', [
    'notice_accepted_at_utc',
    String(NOW),
  ]);
}

async function counts(db: SqlDriver) {
  const count = async (table: string) =>
    (await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))?.n;
  return {
    meals: await count('meal'),
    items: await count('meal_item'),
    symptoms: await count('symptom'),
    state: await count('app_state'),
    marks: await count('symptom_free_day'),
    suggestions: (
      await createRepositories(db, { newId: () => 'x', now: () => NOW }).suggestions.search(
        'sopa',
        5,
      )
    ).length,
  };
}

const EMPTY = { meals: 0, items: 0, symptoms: 0, state: 0, marks: 0, suggestions: 0 };
const FULL = { meals: 1, items: 1, symptoms: 1, state: 1, marks: 1, suggestions: 1 };

describe('DatabaseLifecycle.wipeAll (FR-028 to FR-030)', () => {
  let current: ReturnType<typeof device>;
  beforeEach(() => {
    current = device();
  });
  afterEach(() => current.cleanup());

  it('follows the order of research R4 and leaves a fresh empty database with a new key', async () => {
    const lifecycle = createDatabaseLifecycle(current.deps);
    const db = await lifecycle.open();
    await fillWithData(db);
    const oldKey = current.keyStore.entries.get(DATABASE_KEY_NAME);

    await lifecycle.wipeAll(db);

    expect(current.steps).toEqual(['mark', 'close', 'deleteKey', 'deleteFile', 'unmark']);
    expect(current.keyStore.entries.has(DATABASE_KEY_NAME)).toBe(false);
    expect(current.keyStore.entries.has(WIPE_PENDING_NAME)).toBe(false);
    expect(existsSync(current.file)).toBe(false);

    const reopened = await lifecycle.open();
    expect(await counts(reopened)).toEqual(EMPTY);
    expect(current.keyStore.entries.get(DATABASE_KEY_NAME)).not.toBe(oldKey);
    await reopened.close();
  });

  it('deletes nothing if the app dies before the wipe is marked', async () => {
    const db = await createDatabaseLifecycle(current.deps).open();
    await fillWithData(db);
    current.crashAt('mark');
    await expect(createDatabaseLifecycle(current.deps).wipeAll(db)).rejects.toBeInstanceOf(Crash);

    const reopened = await createDatabaseLifecycle(current.deps).open();
    expect(await counts(reopened)).toEqual(FULL);
    await reopened.close();
  });

  it.each(['close', 'deleteKey', 'deleteFile', 'unmark'])(
    'finishes the wipe on the next opening if the app dies at "%s"',
    async (step) => {
      const db = await createDatabaseLifecycle(current.deps).open();
      await fillWithData(db);
      const oldKey = current.keyStore.entries.get(DATABASE_KEY_NAME);
      current.crashAt(step);
      await expect(createDatabaseLifecycle(current.deps).wipeAll(db)).rejects.toBeInstanceOf(Crash);

      const reopened = await createDatabaseLifecycle(current.deps).open();
      expect(await counts(reopened)).toEqual(EMPTY);
      expect(current.keyStore.entries.get(DATABASE_KEY_NAME)).not.toBe(oldKey);
      expect(current.keyStore.entries.has(WIPE_PENDING_NAME)).toBe(false);
      await reopened.close();
    },
  );

  it('discards a database file whose key is gone instead of opening it', async () => {
    const db = await createDatabaseLifecycle(current.deps).open();
    await fillWithData(db);
    await db.close();
    current.keyStore.entries.delete(DATABASE_KEY_NAME);

    const reopened = await createDatabaseLifecycle(current.deps).open();
    expect(await counts(reopened)).toEqual(EMPTY);
    await reopened.close();
  });
});

describe('DatabaseLifecycle.wipeAll · product data (spec 2, FR-033, SC-006)', () => {
  // Fictitious code in the GS1 internal range 200-299.
  const CODE = '2000000000015';
  let current: ReturnType<typeof device>;
  beforeEach(() => {
    current = device();
  });
  afterEach(() => current.cleanup());

  async function fillWithProducts(db: SqlDriver) {
    let n = 0;
    const repos = createRepositories(db, { newId: () => `p-${++n}`, now: () => NOW });
    await repos.offProducts.save({
      barcode: CODE,
      productName: 'Plain yogurt',
      productNameEs: 'Yogur natural de prueba',
      brands: 'Marca Ficticia',
      quantity: null,
      ingredientsText: null,
      allergens: ['en:milk'],
      traces: [],
    });
    await repos.meals.create({
      eatenAt: { utc: NOW - 3_600_000, tz: 'Europe/Madrid', offsetMin: 60 },
      mealType: null,
      items: [{ name: 'Mi yogur', portion: null, barcode: CODE }], // remembered as my name
      notes: '',
    });
    await repos.appState.setLookupPreference('enabled');
  }

  async function productCounts(db: SqlDriver) {
    const count = async (sql: string) => (await db.get<{ n: number }>(sql))?.n;
    return {
      products: await count('SELECT COUNT(*) AS n FROM off_product'),
      names: await count('SELECT COUNT(*) AS n FROM barcode_name'),
      linked: await count('SELECT COUNT(*) AS n FROM meal_item WHERE barcode IS NOT NULL'),
      lookupAnswer: await count("SELECT COUNT(*) AS n FROM app_state WHERE key = 'off_lookups'"),
    };
  }

  const NONE = { products: 0, names: 0, linked: 0, lookupAnswer: 0 };

  it('removes products, my names and the answer to the lookup notice', async () => {
    const lifecycle = createDatabaseLifecycle(current.deps);
    const db = await lifecycle.open();
    await fillWithProducts(db);
    expect(await productCounts(db)).toEqual({ products: 1, names: 1, linked: 1, lookupAnswer: 1 });

    await lifecycle.wipeAll(db);

    const reopened = await lifecycle.open();
    expect(await productCounts(reopened)).toEqual(NONE);
    const repos = createRepositories(reopened, { newId: () => 'x', now: () => NOW });
    expect(await repos.appState.lookupPreference()).toBeNull(); // the notice is shown again
    await reopened.close();
  });

  it.each(['close', 'deleteKey', 'deleteFile', 'unmark'])(
    'also removes them when an interrupted wipe (at "%s") is finished on reopening',
    async (step) => {
      const db = await createDatabaseLifecycle(current.deps).open();
      await fillWithProducts(db);
      current.crashAt(step);
      await expect(createDatabaseLifecycle(current.deps).wipeAll(db)).rejects.toBeInstanceOf(Crash);

      const reopened = await createDatabaseLifecycle(current.deps).open();
      expect(await productCounts(reopened)).toEqual(NONE);
      await reopened.close();
    },
  );
});

describe('DatabaseLifecycle.wipeAll · recipes (spec 3, FR-031, SC-006)', () => {
  // Fictitious recipe data; the code is in the GS1 internal range 200-299.
  const CODE = '2000000000053';
  const TABLES = [
    'recipe',
    'ingredient',
    'recipe_ingredient',
    'meal_item_ingredient',
    'meal_item_ingredient_off',
    'meal_item_ingredient_off_part',
    'off_product_ingredient',
  ];
  let current: ReturnType<typeof device>;
  beforeEach(() => {
    current = device();
  });
  afterEach(() => current.cleanup());

  async function fillWithRecipes(db: SqlDriver) {
    let n = 0;
    const repos = createRepositories(db, { newId: () => `r-${++n}`, now: () => NOW });
    await repos.offProducts.save({
      barcode: CODE,
      productName: 'Tomate frito de prueba',
      productNameEs: null,
      brands: null,
      quantity: null,
      ingredientsText: 'Tomate, aceite',
      allergens: [],
      traces: null,
      breakdown: [
        {
          position: 0,
          parentPosition: null,
          depth: 0,
          offId: 'en:tomato',
          text: 'Tomate',
          percentEstimate: 90,
          inTaxonomy: true,
        },
      ],
    });
    const stew = await repos.recipes.create(
      stewWithProductRecipe({
        ingredients: [
          typedIngredient('Garbanzos', 250),
          scannedIngredient('Tomate frito de prueba', CODE),
        ],
      }),
    );
    const archived = await repos.recipes.create(lentilsRecipe());
    await db.run('UPDATE recipe SET archived_at_utc = ? WHERE id = ?', [NOW, archived.id]);
    await db.run("UPDATE ingredient SET archived_at_utc = ? WHERE name = 'Ajo'", [NOW]);
    const dish = await createLoadDish(repos)(stew.id);
    await repos.meals.create({
      eatenAt: { utc: NOW - 3_600_000, tz: 'Europe/Madrid', offsetMin: 60 },
      mealType: null,
      items: [{ name: 'Guiso de prueba', portion: 'normal', dish }],
      notes: '',
    });
  }

  async function recipeCounts(db: SqlDriver) {
    const counts: Record<string, number | undefined> = {};
    for (const table of TABLES) {
      counts[table] = (await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))?.n;
    }
    return counts;
  }

  const NONE = Object.fromEntries(TABLES.map((table) => [table, 0]));

  it('leaves the seven recipe tables empty and the database at the latest version', async () => {
    const lifecycle = createDatabaseLifecycle(current.deps);
    const db = await lifecycle.open();
    await fillWithRecipes(db);
    const before = await recipeCounts(db);
    for (const table of TABLES) expect(before[table]).toBeGreaterThan(0);

    await lifecycle.wipeAll(db);

    const reopened = await lifecycle.open();
    expect(await recipeCounts(reopened)).toEqual(NONE);
    expect(await reopened.get('PRAGMA user_version')).toEqual({ user_version: MIGRATIONS.length });
    await reopened.close();
  });

  it.each(['close', 'deleteKey', 'deleteFile', 'unmark'])(
    'also removes them when an interrupted wipe (at "%s") is finished on reopening',
    async (step) => {
      const db = await createDatabaseLifecycle(current.deps).open();
      await fillWithRecipes(db);
      current.crashAt(step);
      await expect(createDatabaseLifecycle(current.deps).wipeAll(db)).rejects.toBeInstanceOf(Crash);

      const reopened = await createDatabaseLifecycle(current.deps).open();
      expect(await recipeCounts(reopened)).toEqual(NONE);
      await reopened.close();
    },
  );
});
