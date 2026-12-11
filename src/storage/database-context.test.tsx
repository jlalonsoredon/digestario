import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus, Text } from 'react-native';

import { t } from '@/i18n';

import { openNodeSqlite } from '../../test/node-sqlite-driver';
import { DatabaseProvider, useDatabase, useDatabaseRevision, useWipeAll } from './database-context';
import { createSqlDriver, type SqlDriver } from './sql-driver';
import { StorageError } from './storage-error';

function Probe() {
  const db = useDatabase();
  return <Text>{db ? 'database ready' : 'no database'}</Text>;
}

describe('DatabaseProvider', () => {
  it('renders its children with the opened database', async () => {
    const driver = createSqlDriver(openNodeSqlite());
    await render(
      <DatabaseProvider open={async () => driver}>
        <Probe />
      </DatabaseProvider>,
    );
    expect(await screen.findByText('database ready')).toBeOnTheScreen();
  });

  it('opens the database only once', async () => {
    const open = jest.fn(async (): Promise<SqlDriver> => createSqlDriver(openNodeSqlite()));
    const tree = (
      <DatabaseProvider open={open}>
        <Probe />
      </DatabaseProvider>
    );
    const { rerender } = await render(tree);
    await screen.findByText('database ready');
    await rerender(tree);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('shows an error screen without technical details when opening fails', async () => {
    await render(
      <DatabaseProvider
        open={async () => {
          throw new StorageError('storage.encryptionUnavailable');
        }}
      >
        <Probe />
      </DatabaseProvider>,
    );
    expect(await screen.findByText(t('storage.openError.title'))).toBeOnTheScreen();
    expect(screen.queryByText('database ready')).toBeNull();
    expect(screen.queryByText(/storage\.encryptionUnavailable/)).toBeNull();
  });
});

describe('DatabaseProvider maintenance (T033)', () => {
  let listeners: ((state: AppStateStatus) => void)[];

  beforeEach(() => {
    listeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      listeners.push(handler as (state: AppStateStatus) => void);
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
  });

  afterEach(() => jest.restoreAllMocks());

  function RevisionProbe() {
    return <Text>{`revision ${useDatabaseRevision()}`}</Text>;
  }

  it('runs the maintenance before showing the app', async () => {
    const driver = createSqlDriver(openNodeSqlite());
    const order: string[] = [];
    const maintain = jest.fn(async (db: SqlDriver) => {
      expect(db).toBe(driver);
      order.push('maintain');
    });
    function Child() {
      order.push('child');
      return <Probe />;
    }
    await render(
      <DatabaseProvider open={async () => driver} maintain={maintain}>
        <Child />
      </DatabaseProvider>,
    );
    await screen.findByText('database ready');
    expect(order[0]).toBe('maintain');
  });

  it('runs it again when the app comes back to the foreground, and bumps the revision', async () => {
    const maintain = jest.fn(async () => {});
    await render(
      <DatabaseProvider open={async () => createSqlDriver(openNodeSqlite())} maintain={maintain}>
        <RevisionProbe />
      </DatabaseProvider>,
    );
    expect(await screen.findByText('revision 0')).toBeOnTheScreen();

    await act(async () => listeners.forEach((listener) => listener('background')));
    expect(maintain).toHaveBeenCalledTimes(1);

    await act(async () => listeners.forEach((listener) => listener('active')));
    expect(maintain).toHaveBeenCalledTimes(2);
    expect(await screen.findByText('revision 1')).toBeOnTheScreen();
  });

  it('still opens the app if the maintenance fails', async () => {
    await render(
      <DatabaseProvider
        open={async () => createSqlDriver(openNodeSqlite())}
        maintain={async () => {
          throw new Error('maintenance failed');
        }}
      >
        <Probe />
      </DatabaseProvider>,
    );
    expect(await screen.findByText('database ready')).toBeOnTheScreen();
  });
});

describe('DatabaseProvider wipe (FR-029)', () => {
  it('wipes the open database and reopens a fresh one', async () => {
    const first = createSqlDriver(openNodeSqlite());
    const second = createSqlDriver(openNodeSqlite());
    const open = jest.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const wipe = jest.fn(async (_db: SqlDriver) => {});
    function Wiper() {
      const db = useDatabase();
      const wipeAll = useWipeAll();
      return (
        <Text accessibilityRole="button" onPress={() => void wipeAll()}>
          {db === first ? 'first' : 'second'}
        </Text>
      );
    }
    await render(
      <DatabaseProvider open={open} wipe={wipe}>
        <Wiper />
      </DatabaseProvider>,
    );
    expect(await screen.findByText('first')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'first' }));

    expect(wipe).toHaveBeenCalledWith(first);
    expect(await screen.findByText('second')).toBeOnTheScreen();
  });
});
