import { dirname } from 'path';
import { fileURLToPath } from 'url';
import { FlatCompat } from '@eslint/eslintrc';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends('next/core-web-vitals'),
  {
    rules: {
      // Allow plain <img> tags for external dynamic attachment URLs (local /uploads & Azure Blob SAS).
      '@next/next/no-img-element': 'off',
    },
  },
];

export default eslintConfig;
