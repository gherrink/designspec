// Array-of-configs SD config fixture mirroring defaultSdConfig (D6-16 + RESEARCH Pitfall 1).
// Tests materialize this fixture into a temp dir and rewrite buildPath / source globs before
// invocation. The shape (one config per mode, disjoint source globs) is the canonical SD
// multi-mode pattern documented at https://dbanks.design/blog/dark-mode-with-style-dictionary/.
module.exports = [
  {
    usesDtcg: true,
    log: { warnings: 'disabled', verbosity: 'silent' },
    source: ['__SOURCE_DIR__/**/Light.json'],
    platforms: {
      'css-light': {
        transformGroup: 'css',
        buildPath: '__BUILD_DIR__/',
        files: [{
          destination: 'tokens.light.css',
          format: 'css/variables',
          options: { outputReferences: true, selector: ':root' },
        }],
      },
    },
  },
  {
    usesDtcg: true,
    log: { warnings: 'disabled', verbosity: 'silent' },
    source: ['__SOURCE_DIR__/**/Dark.json'],
    platforms: {
      'css-dark': {
        transformGroup: 'css',
        buildPath: '__BUILD_DIR__/',
        files: [{
          destination: 'tokens.dark.css',
          format: 'css/variables',
          options: { outputReferences: true, selector: '[data-theme="dark"]' },
        }],
      },
    },
  },
]
