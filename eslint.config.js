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
]);
