import type { Ir } from '@designspec/core'

/**
 * ADR-0010 D10-09 worked-example IR fixture — Section-Dark-CTA-Card.
 *
 * Phase 08.2 / Plan 05 Task 5.3 / D-37. This is the calibration target the
 * smoketest reverify (Plan 07 / D-41) compares the sandbox output against.
 *
 * Tree shape per ADR-0010 lines 230-235:
 *   - Root element flow=column, gap=lg, padding=xl, background.section.dark token.
 *   - Child 1: Text bound to `title` prop (color text.inverse token).
 *   - Child 2: Text bound to `subtitle` prop (color text.inverse-muted token).
 *   - Child 3: Button instance with literal text + icon overrides AND a
 *     background.section.dark → action.primary.background token attached
 *     (per ADR D10-09 line 234 — the Button instance carries its own token
 *     binding distinct from the parent's background token).
 *
 * Naming: `Section / Dark / CTA Card` Figma name → `Section-Dark-CTA-Card`
 * normalized form (D-09 / D10-02). Hyphen-separated PascalCase per the
 * normalizer's slash → hyphen pass; preserved verbatim by the walker
 * (D-22..D-30).
 *
 * Composition derivation (D-32): the `Button` InstanceNode in the tree
 * yields the alpha-sorted dedup-via-Set value `composition: [Button]`.
 */
export const sectionDarkCtaCard = {
  source: {
    fileId: 'fixture-section-dark-cta-card',
    fileName: 'Section Dark CTA Card Fixture',
    fileVersion: '1',
    pulledAt: '2026-05-15T00:00:00.000Z',
    designspecVersion: '0.1.0',
  },
  tokens: [],
  components: [
    {
      id: 'cmp-section-dark-cta-card',
      name: 'Section-Dark-CTA-Card',
      source: {
        figmaKey: 'figma-key-section-dark-cta-card',
        figmaName: 'Section / Dark / CTA Card',
        nodeId: '180:0',
      },
      props: [
        { kind: 'text', name: 'subtitle', default: 'Nutze unsere Plattform als Wachstumsfundament für deine Vision.' },
        { kind: 'text', name: 'title', default: 'Entwickle deine Strategie, nicht nur deine Marke.' },
      ],
      slots: [],
      // Flat roll-up — Plan 04 derives composition from tree at emit time
      // (D-32). tokensUsed is the ## Tokens table source per D8-27/D8-28.
      tokensUsed: [
        { property: 'background', tokenName: 'background.section.dark' },
      ],
      variants: null,
      notes: [],
      // ADR-0010 D10-09 worked example — Section-Dark-CTA-Card composition.
      tree: {
        kind: 'element',
        id: '180:0',
        name: 'Section-Dark-CTA-Card',
        style: {
          flow: 'column',
          gap: { token: 'lg' },
          padding: {
            top: { token: 'xl' },
            right: { token: 'xl' },
            bottom: { token: 'xl' },
            left: { token: 'xl' },
          },
        },
        tokens: [{ property: 'background', tokenName: 'background.section.dark' }],
        children: [
          {
            kind: 'text',
            id: '180:1',
            name: 'Title',
            boundProp: 'title',
            tokens: [{ property: 'color', tokenName: 'text.inverse' }],
          },
          {
            kind: 'text',
            id: '180:2',
            name: 'Subtitle',
            boundProp: 'subtitle',
            tokens: [{ property: 'color', tokenName: 'text.inverse-muted' }],
          },
          {
            kind: 'instance',
            id: '180:3',
            name: 'Button',
            componentName: 'Button',
            overrides: {
              icon: 'chevron-left',
              text: 'Jetzt Strategie festlegen',
            },
            tokens: [{ property: 'background', tokenName: 'action.primary.background' }],
          },
        ],
      },
    },
  ],
} satisfies Ir
