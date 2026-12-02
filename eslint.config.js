// @ts-check

import eslint from '@eslint/js'
import tanstackQuery from '@tanstack/eslint-plugin-query'
import { defineConfig } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

/** @type {import('eslint').Linter.Config} */
const disableTypeChecked = tseslint.configs.disableTypeChecked

export default defineConfig(
  {
    ignores: ['dist/', 'src/api/generated/', '.worktrees/', '.wrangler/', '.local/'],
  },
  eslint.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: [
            'eslint.config.js',
            'public/runtime-config.js',
            'scripts/check-boundaries.mjs',
            'scripts/normalize-generated-api.mjs',
          ],
          defaultProject: 'tsconfig.node.json',
        },
      },
    },
  },
  reactHooks.configs.flat.recommended,
  ...tanstackQuery.configs['flat/recommended'],
  {
    ...disableTypeChecked,
    files: ['scripts/**/*.mjs', 'mock/**/*.mjs'],
    languageOptions: {
      ...disableTypeChecked.languageOptions,
      globals: {
        Buffer: 'readonly',
        console: 'readonly',
        process: 'readonly',
        URL: 'readonly',
      },
    },
  },
  {
    plugins: {
      'react-refresh': reactRefresh,
    },
    rules: {
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['src/components/ui/**/*.tsx'],
    rules: {
      '@typescript-eslint/consistent-type-definitions': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'off',
      'react-refresh/only-export-components': 'off',
    },
  },
)
