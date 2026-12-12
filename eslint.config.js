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
  {
    // Build scripts print their result; they never handle diary data.
    files: ['scripts/**'],
    rules: { 'no-console': 'off' },
  },
  {
    // Domain logic is pure TypeScript, separate from UI and storage (constitution VIII).
    files: ['src/domain/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-*', 'expo', 'expo-*', '@expo/*', '@/storage/*', '@/app/*'],
              message: 'src/domain must stay pure TypeScript (no React, Expo or storage).',
            },
          ],
        },
      ],
    },
  },
  {
    // The only network call is the Open Food Facts lookup, in src/network (constitution I).
    files: ['src/**', 'modules/**'],
    ignores: ['src/network/**'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'].map((name) => ({
          name,
          message: 'Network access is only allowed in src/network (constitution I).',
        })),
      ],
    },
  },
]);
