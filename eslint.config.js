import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

const unused = { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }

export default defineConfig([
  globalIgnores(['dist', '.vercel/**', 'archive/**', 'test-results/**', 'playwright-report/**', 'api/_lib/generated/*.mjs']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
    },
  },
  {
    files: ['**/*.mjs'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
    rules: { 'no-unused-vars': ['error', unused] },
  },
  {
    // These scripts also contain functions that run inside a browser page.
    files: ['scripts/benchmark-member.mjs', 'scripts/verify-screen.mjs'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs['recommended-latest'],
    ],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', unused],
      // Existing findings are counted in eslint-suppressions.json; new ones fail.
      'react-hooks/exhaustive-deps': 'error',
      // Input validation deliberately matches control characters.
      'no-control-regex': 'off',
    },
  },
  {
    files: ['**/*.{js,jsx,mjs,ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['@supabase/*', 'supabase'],
          message: 'Helix uses Neon for data, authentication and storage. See AGENTS.md.',
        }],
      }],
    },
  },
])
