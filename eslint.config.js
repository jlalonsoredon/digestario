// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier/flat');

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    ignores: ['dist/*', 'coverage/*', 'android/*', 'ios/*', '.expo/*', '.claude/*', '.specify/*'],
  },
  {
    rules: {
      // Health data must never reach logs (CLAUDE.md, constitution II).
      'no-console': 'error',
    },
  },
]);
