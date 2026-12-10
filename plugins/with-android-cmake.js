// Points the Android build to a CMake whose ninja supports Windows long paths.
// CMake 3.22.1 (the Gradle default) ships ninja 1.10, which fails on paths over
// 260 characters when compiling React Native native code on Windows.
const fs = require('fs');
const path = require('path');
const { withDangerousMod, withProjectBuildGradle } = require('expo/config-plugins');

const DEFAULT_CMAKE_VERSION = '4.1.2';

function resolveCmakeDir() {
  if (process.env.ANDROID_CMAKE_DIR) return process.env.ANDROID_CMAKE_DIR;
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (!sdk) return null;
  const dir = path.join(sdk, 'cmake', DEFAULT_CMAKE_VERSION);
  return fs.existsSync(dir) ? dir : null;
}

// Java .properties escaping for Windows paths.
function escapeProperty(value) {
  return value.replace(/\\/g, '\\\\').replace(/:/g, '\\:');
}

function upsertProperty(content, key, value) {
  const line = `${key}=${escapeProperty(value)}`;
  const pattern = new RegExp(`^${key}=.*$`, 'm');
  if (pattern.test(content)) return content.replace(pattern, line);
  return `${content}${content && !content.endsWith('\n') ? '\n' : ''}${line}\n`;
}

// CMake 4 rejects cmake_minimum_required below 3.5 (expo-sqlite declares 3.4.1).
// CMAKE_POLICY_VERSION_MINIMUM is CMake's documented opt-in for such projects.
const POLICY_MARKER = '// @generated with-android-cmake: CMAKE_POLICY_VERSION_MINIMUM';
const POLICY_BLOCK = `
${POLICY_MARKER}
subprojects { sub ->
  sub.plugins.withId('com.android.library') {
    sub.android.defaultConfig.externalNativeBuild.cmake.arguments '-DCMAKE_POLICY_VERSION_MINIMUM=3.5'
  }
}
`;

function withCmakePolicyMinimum(config) {
  return withProjectBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('[with-android-cmake] Expected a Groovy root build.gradle.');
    }
    if (!cfg.modResults.contents.includes(POLICY_MARKER)) {
      cfg.modResults.contents += POLICY_BLOCK;
    }
    return cfg;
  });
}

function withCmakeDir(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const cmakeDir = resolveCmakeDir();
      if (!cmakeDir) {
        // eslint-disable-next-line no-console
        console.warn(
          `[with-android-cmake] CMake ${DEFAULT_CMAKE_VERSION} not found; set ANDROID_CMAKE_DIR. ` +
            'Native builds on Windows may fail with paths over 260 characters.',
        );
        return cfg;
      }
      const file = path.join(cfg.modRequest.platformProjectRoot, 'local.properties');
      const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      let next = upsertProperty(current, 'cmake.dir', cmakeDir);
      const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
      if (sdk && !/^sdk\.dir=/m.test(next)) next = upsertProperty(next, 'sdk.dir', sdk);
      fs.writeFileSync(file, next);
      return cfg;
    },
  ]);
}

module.exports = function withAndroidCmake(config) {
  return withCmakePolicyMinimum(withCmakeDir(config));
};
