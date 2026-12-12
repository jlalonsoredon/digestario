const {
  applyNoBackupRules,
  DATA_EXTRACTION_RULES_XML,
  FULL_BACKUP_CONTENT_XML,
} = require('./with-no-data-extraction');

const DOMAINS = ['root', 'file', 'database', 'sharedpref', 'external'];

describe('with-no-data-extraction (FR-033, research R5)', () => {
  it('turns backup off and points the app to rules that exclude everything', () => {
    const manifest = {
      manifest: {
        application: [
          {
            $: {
              'android:name': '.MainApplication',
              'android:allowBackup': 'true',
              'android:fullBackupContent': '@xml/secure_store_backup_rules',
              'android:dataExtractionRules': '@xml/secure_store_data_extraction_rules',
            },
          },
        ],
      },
    };
    const app = applyNoBackupRules(manifest).manifest.application[0].$;
    expect(app['android:allowBackup']).toBe('false');
    expect(app['android:fullBackupContent']).toBe('@xml/digestario_full_backup_content');
    expect(app['android:dataExtractionRules']).toBe('@xml/digestario_data_extraction_rules');
  });

  it('excludes every domain from cloud backup and device transfer (Android 12+)', () => {
    const cloud = DATA_EXTRACTION_RULES_XML.match(/<cloud-backup>([\s\S]*?)<\/cloud-backup>/)[1];
    const transfer = DATA_EXTRACTION_RULES_XML.match(
      /<device-transfer>([\s\S]*?)<\/device-transfer>/,
    )[1];
    for (const section of [cloud, transfer]) {
      expect(section).not.toMatch(/<include/);
      for (const domain of DOMAINS) {
        expect(section).toContain(`<exclude domain="${domain}" path="."/>`);
      }
    }
  });

  it('excludes every domain from backup on Android 11 and lower', () => {
    expect(FULL_BACKUP_CONTENT_XML).not.toMatch(/<include/);
    for (const domain of DOMAINS) {
      expect(FULL_BACKUP_CONTENT_XML).toContain(`<exclude domain="${domain}" path="."/>`);
    }
  });
});
