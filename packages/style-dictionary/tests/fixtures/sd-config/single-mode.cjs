// Single-config (NOT an array) SD config fixture exercising the runner's Array.isArray() branching.
module.exports = {
  usesDtcg: true,
  log: { warnings: 'disabled', verbosity: 'silent' },
  source: ['__SOURCE_DIR__/**/Default.json'],
  platforms: {
    'css-default': {
      transformGroup: 'css',
      buildPath: '__BUILD_DIR__/',
      files: [{
        destination: 'tokens.default.css',
        format: 'css/variables',
        options: { outputReferences: true, selector: ':root' },
      }],
    },
  },
}
