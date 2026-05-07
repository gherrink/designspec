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
}, {
  // antfu's pnpm/yaml-enforce-settings injects opinionated pnpm-workspace.yaml
  // settings (shellEmulator: true, trustPolicy: 'no-downgrade'). Those are
  // material behavioural changes that should be a deliberate maintainer
  // decision, not a silent lint:fix side effect. PLAN 01 deliberately wrote a
  // minimal two-line pnpm-workspace.yaml; revisit later if the project chooses
  // to opt in.
  files: ['pnpm-workspace.yaml'],
  rules: {
    'pnpm/yaml-enforce-settings': 'off',
  },
})
