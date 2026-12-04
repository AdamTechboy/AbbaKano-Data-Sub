import { env } from '@/server/config/env';
import { VTUProvider } from '@/server/providers/types';
import { SandboxProvider } from '@/server/providers/sandbox';

/**
 * Provider registry.
 *
 * `VTU_PROVIDER` selects the active adapter:
 *   sandbox (default) — deterministic simulator, safe to run without secrets.
 *   <adapter-code>    — a real aggregator adapter you implement with real,
 *                       documented endpoints. See docs/VTU_PROVIDER_SETUP.md.
 *
 * A real adapter file (e.g. vtu-africa.ts) registers itself here once it has
 * been implemented against its OFFICIAL API documentation. Until then the
 * platform runs on the sandbox adapter and the UI clearly labels it.
 */

const registry = new Map<string, VTUProvider>();
registry.set('sandbox', new SandboxProvider());

// Example registration once a real adapter is implemented (do NOT enable
// until the adapter exists and its credentials are configured):
// registry.set('your-aggregator', new YourAggregatorProvider());

export function getVtuProvider(): VTUProvider {
  const code = env.vtuProvider;
  const provider = registry.get(code);
  if (!provider) {
    console.warn(`[providers] Unknown VTU_PROVIDER "${code}", falling back to sandbox.`);
    return registry.get('sandbox')!;
  }
  return provider;
}

export function isSandboxMode(): boolean {
  return getVtuProvider().isSandbox;
}

export function listProviders(): string[] {
  return Array.from(registry.keys());
}
