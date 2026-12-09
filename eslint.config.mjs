import tseslint from 'typescript-eslint'

export default tseslint.config(
  {ignores:['math-fonts.ts','node_modules/**','build/**','.plasmo/**']},
  ...tseslint.configs.recommended,
  {rules:{'@typescript-eslint/no-explicit-any':'off','@typescript-eslint/no-unused-vars':['error',{argsIgnorePattern:'^_'}]}},
  {files:['*.mjs'],languageOptions:{globals:{console:'readonly',process:'readonly',Buffer:'readonly'}},rules:{'@typescript-eslint/no-require-imports':'off'}}
)
