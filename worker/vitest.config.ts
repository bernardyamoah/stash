import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// The tests run inside workerd (Miniflare) with the local D1 and R2 bindings from
// wrangler.toml. Nothing remote is touched; outbound fetches are mocked per test.
export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.toml' },
      miniflare: { bindings: { TEST_MIGRATIONS: await readD1Migrations('./migrations'), AI_OFF: '1' } },
    }),
  ],
  test: { setupFiles: ['./test/setup.ts'] },
}));
