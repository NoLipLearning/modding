import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', 'artifact/**', 'packages/desktop/server/**', 'packages/godot/{generated,out,.godot}/**', 'prototype/**', '**/test-results/**', '**/playwright-report/**', '.superpowers/**', '.voices-cache/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ['packages/sim/**/*.ts', 'packages/director/**/*.ts', 'packages/shared/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-imports': ['error', { patterns: ['three', 'three/*', '@ci/client'] }],
      'no-restricted-globals': ['error', 'window', 'document'],
    },
  },
  {
    // The desktop app's main process and preload (plan D2): plain Node and Electron.
    files: ['packages/desktop/src/**/*.{js,cjs}'],
    languageOptions: {
      globals: {
        console: 'readonly',
        process: 'readonly',
        require: 'readonly',
        URL: 'readonly',
        Response: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        window: 'readonly',
        document: 'readonly',
      },
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    files: ['tools/**/*.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
  {
    // Node scripts that also run bits of code inside the browser game's page.
    files: ['packages/godot/build/*.mjs'],
    languageOptions: { globals: { Buffer: 'readonly', console: 'readonly', process: 'readonly', setTimeout: 'readonly', window: 'readonly', __ci: 'readonly' } },
  },
  {
    // Reads whatever three.js material or shape it meets.
    files: ['packages/godot/build/sceneExport.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
  {
    files: ['packages/sim/src/**/*.ts'],
    rules: { 'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Use world.rng' }] },
  },
);
