import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { t } from '@/i18n';

import { openNodeSqlite } from '../../test/node-sqlite-driver';
import { DatabaseProvider, useDatabase } from './database-context';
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
