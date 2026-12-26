import { fileURLToPath, URL } from 'node:url';

import { defineConfig } from 'vitest/config';

// Only opt in stateless suites. New tests and modules that mock imports, change
// globals or depend on a fresh module cache keep per-file process isolation.
const shared = [
  ...[
    'agent-generation-3-sigils', 'agent-guestbook-creative', 'agent-identity-sigils',
    'agent-journal-projection', 'agent-journal', 'agent-kumiko-sigils',
    'agent-sigil-generation-3-palettes-canonical', 'agent-sigil-generation-3-palettes', 'agent-sigils',
    'bot-desk-display', 'censor-reveal', 'concept-practice',
    'discovery', 'github-activity-response', 'knowledge',
    'learning-records', 'navigation-progress', 'operator-phrases',
    'practice-history', 'practice-insights', 'practice-passages',
    'proxy-usage-window', 'rss-feed', 'scrapbook-relations',
    'site-navigation', 'timezone-options', 'typing-feedback',
    'work-records',
    'space-browse-state', 'space-history-ui', 'space-item-intake',
    'space-lanes', 'space-practice', 'space-public-snapshot',
    'space-routes', 'space-tags', 'space-trail',
  ].map(name => `lib/${name}.test.ts`),
  ...[
    'agent-task-equivalents', 'agent-usage-contract', 'antigravity-telemetry',
    'codex-quota-analysis', 'item-search', 'machine-activity',
    'peer-usage-summary', 'pi-luna-telemetry', 'review-overrides',
    'windows-vm', 'worker-outcome-attention',
  ].map(name => `app/lib/${name}.test.ts`),
  ...[
    'direct-usage-panel', 'machine-health-access', 'machine-health-activity',
    'machine-health-dashboard', 'model-usage', 'worker-outcome-attention-panel',
  ].map(name => `components/machine-health/${name}.test.ts`),
  ...[
    'code-display', 'reading-practice-dock', 'space-shell-skeleton',
  ].map(name => `components/space/${name}.test.ts`),
  'components/proxy/lightsail-usage-card.test.ts',
  'components/work/work-deep-dive-practice.test.ts',
];
const exclude = ['tests/e2e/**', 'node_modules/**', '.next/**'];

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('.', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    projects: [
      {
        extends: true,
        test: {
          name: 'shared',
          include: shared,
          exclude,
          pool: 'threads',
          poolOptions: { threads: { singleThread: true, isolate: false } },
        },
      },
      {
        extends: true,
        test: {
          name: 'isolated',
          pool: 'threads',
          include: ['**/*.test.ts'],
          exclude: [...exclude, ...shared],
        },
      },
    ],
  },
});
