import { openNodeSqlite } from '../../test/node-sqlite-driver';
import { createSqlDriver, type SqlDriver } from './sql-driver';

async function freshDriver(): Promise<SqlDriver> {
  const db = createSqlDriver(openNodeSqlite());
  await db.exec('CREATE TABLE note (label TEXT NOT NULL)');
  return db;
}

async function labels(db: SqlDriver): Promise<string[]> {
  const rows = await db.all<{ label: string }>('SELECT label FROM note ORDER BY rowid');
  return rows.map((row) => row.label);
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve = () => {};
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('createSqlDriver', () => {
  it('runs operations in the order they were requested', async () => {
    const db = await freshDriver();
    await Promise.all([
      db.run('INSERT INTO note (label) VALUES (?)', ['a']),
      db.run('INSERT INTO note (label) VALUES (?)', ['b']),
      db.run('INSERT INTO note (label) VALUES (?)', ['c']),
    ]);
    expect(await labels(db)).toEqual(['a', 'b', 'c']);
  });

  it('commits a transaction and returns its result', async () => {
    const db = await freshDriver();
    const result = await db.transaction(async (tx) => {
      await tx.run('INSERT INTO note (label) VALUES (?)', ['a']);
      await tx.run('INSERT INTO note (label) VALUES (?)', ['b']);
      return 'done';
    });
    expect(result).toBe('done');
    expect(await labels(db)).toEqual(['a', 'b']);
  });

  it('rolls back and rethrows when the transaction body fails', async () => {
    const db = await freshDriver();
    const failure = new Error('boom');
    await expect(
      db.transaction(async (tx) => {
        await tx.run('INSERT INTO note (label) VALUES (?)', ['lost']);
        throw failure;
      }),
    ).rejects.toBe(failure);
    expect(await labels(db)).toEqual([]);
  });

  it('keeps other operations out of a running transaction', async () => {
    const db = await freshDriver();
    const gate = deferred();

    const tx = db.transaction(async (t) => {
      await t.run('INSERT INTO note (label) VALUES (?)', ['inside']);
      await gate.promise;
      throw new Error('rollback');
    });
    // Requested while the transaction is open: it must wait, so the rollback cannot undo it.
    const outside = db.run('INSERT INTO note (label) VALUES (?)', ['outside']);

    gate.resolve();
    await expect(tx).rejects.toThrow('rollback');
    await outside;
    expect(await labels(db)).toEqual(['outside']);
  });

  it('keeps working after a failed operation', async () => {
    const db = await freshDriver();
    await expect(db.run('INSERT INTO missing_table VALUES (1)')).rejects.toThrow();
    await db.run('INSERT INTO note (label) VALUES (?)', ['after']);
    expect(await labels(db)).toEqual(['after']);
  });
});
