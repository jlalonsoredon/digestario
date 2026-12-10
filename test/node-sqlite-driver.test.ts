import { openNodeSqlite } from './node-sqlite-driver';

describe('node:sqlite test connection', () => {
  it('runs statements and returns rows with parameters', async () => {
    const db = openNodeSqlite();
    await db.exec('CREATE TABLE item (id TEXT PRIMARY KEY, qty INTEGER)');
    await db.run('INSERT INTO item (id, qty) VALUES (?, ?)', ['a', 2]);
    await db.run('INSERT INTO item (id, qty) VALUES (?, ?)', ['b', null]);

    expect(await db.all('SELECT id, qty FROM item ORDER BY id')).toEqual([
      { id: 'a', qty: 2 },
      { id: 'b', qty: null },
    ]);
    expect(await db.get('SELECT qty FROM item WHERE id = ?', ['a'])).toEqual({ qty: 2 });
    expect(await db.get('SELECT qty FROM item WHERE id = ?', ['zzz'])).toBeNull();
    await db.close();
  });
});
