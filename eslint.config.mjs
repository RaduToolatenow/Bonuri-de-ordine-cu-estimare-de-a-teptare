// D-008: the clean code rules of AGENTS.md that a tool can check.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', 'api/src/generated/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-console': 'error',
    },
  },
  {
    // Command-line scripts report to the terminal.
    files: ['api/prisma/seed.ts'],
    rules: { 'no-console': 'off' },
  },
);
