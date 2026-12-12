// Keeps every app file out of Android backups and device transfers (FR-033, research R5).
// android:allowBackup="false" is not enough on Android 12+ for device-to-device transfer,
// and expo-secure-store otherwise adds rules that include shared preferences.
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const DOMAINS = ['root', 'file', 'database', 'sharedpref', 'external'];
const EXCLUDES = DOMAINS.map((domain) => `    <exclude domain="${domain}" path="."/>`).join('\n');

const FULL_BACKUP_NAME = 'digestario_full_backup_content';
const EXTRACTION_NAME = 'digestario_data_extraction_rules';

const FULL_BACKUP_CONTENT_XML = `<?xml version="1.0" encoding="utf-8"?>
<!-- Android 11 and lower: nothing is backed up. -->
<full-backup-content>
${EXCLUDES.replace(/^ {2}/gm, '')}
</full-backup-content>
`;

const DATA_EXTRACTION_RULES_XML = `<?xml version="1.0" encoding="utf-8"?>
<!-- Android 12 and higher: nothing goes to the cloud or to another device. -->
<data-extraction-rules>
  <cloud-backup>
${EXCLUDES}
  </cloud-backup>
  <device-transfer>
${EXCLUDES}
  </device-transfer>
</data-extraction-rules>
`;

function applyNoBackupRules(manifest) {
  const app = manifest.manifest.application[0];
  app.$['android:allowBackup'] = 'false';
  app.$['android:fullBackupContent'] = `@xml/${FULL_BACKUP_NAME}`;
  app.$['android:dataExtractionRules'] = `@xml/${EXTRACTION_NAME}`;
  return manifest;
}

function withNoDataExtraction(config) {
  config = withAndroidManifest(config, (cfg) => {
    cfg.modResults = applyNoBackupRules(cfg.modResults);
    return cfg;
  });
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const dir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${FULL_BACKUP_NAME}.xml`), FULL_BACKUP_CONTENT_XML);
      fs.writeFileSync(path.join(dir, `${EXTRACTION_NAME}.xml`), DATA_EXTRACTION_RULES_XML);
      return cfg;
    },
  ]);
}

module.exports = withNoDataExtraction;
module.exports.applyNoBackupRules = applyNoBackupRules;
module.exports.FULL_BACKUP_CONTENT_XML = FULL_BACKUP_CONTENT_XML;
module.exports.DATA_EXTRACTION_RULES_XML = DATA_EXTRACTION_RULES_XML;
