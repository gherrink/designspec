import { defineConfig, transforms } from 'designspec';
import { figmaSource } from 'designspec/figma';
import { mdxEmitter } from 'designspec/mdx';
import { styleDictionaryEmitter } from 'designspec/style-dictionary';

export default defineConfig({
  source: figmaSource({
    fileId: process.env.FIGMA_FILE_ID!,
    token: process.env.FIGMA_TOKEN!,
  }),

  emitters: [
    mdxEmitter({
      outDir: 'specs/components',
    }),
    styleDictionaryEmitter({
      sourceDir: 'tokens/source',
      sdConfig: './style-dictionary.config.cjs',
    }),
  ],

  // Transforms run in order. Each is a pure function (Ir, ctx) => Ir.
  // The built-ins below are commented examples — uncomment and adjust as needed.
  pipeline: [
    // Skip components prefixed with "_" or "."— treat them as Figma-internal scaffolding.
    transforms.filter({
      components: (c) => !/^[._]/.test(c.source.figmaName),
    }),

    // Normalize Figma names like "Btn/Primary" → "Button" with variant tone=primary.
    // Comment out if your designers already use clean PascalCase names.
    // transforms.rename({
    //   components: (n) => n.replace(/^Btn\//, 'Button'),
    // }),

    // Add code-only annotations the designers haven't (or can't) put in Figma.
    // transforms.annotate({
    //   components: {
    //     Button: {
    //       slotHints: { label: 'Use Title Case for button labels.' },
    //     },
    //   },
    // }),
  ],
});
