import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import hooks from 'eslint-plugin-react-hooks'
import refresh from 'eslint-plugin-react-refresh'
import globals from 'globals'

export default tseslint.config(
  // public/_rec-obs holds the OBS overlay assets as served to OBS; they are plain browser scripts.
  { ignores: ['dist', 'temp', 'public/_rec-obs'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['src/**/*.{ts,tsx}'], languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': hooks, 'react-refresh': refresh },
    rules: { ...hooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }] } },
  { files: ['local/**/*.mjs'], languageOptions: { globals: globals.node } },
  { files: ['local/rec-obs/studio/**/*.mjs'], languageOptions: { globals: globals.browser } },
)
