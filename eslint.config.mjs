import antfu from '@antfu/eslint-config'

export default antfu({
  type: 'lib',
  typescript: true,
  vue: false,
  react: false,
  ignores: [
    '**/dist',
    '**/node_modules',
    '**/coverage',
    '**/.changeset',
    'pnpm-lock.yaml',
    '.planning/**',
    'docs/**',
  ],
})
