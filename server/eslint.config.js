import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['coverage/**'] },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.node,
    },
    rules: {
      // Express cần đủ tham số (req, res, next) dù không dùng; tên bắt đầu bằng _ là cố ý bỏ qua
      'no-unused-vars': ['error', { argsIgnorePattern: '^(_|next$)', varsIgnorePattern: '^_' }],
    },
  },
];
