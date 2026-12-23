import { bindings, defineConfig } from 'cf/config';
import * as entrypoint from '@astrojs/cloudflare/entrypoints/server' with { type: 'cf-worker' };

export default defineConfig({
	worker: {
		name: "rafting-ops",
		compatibilityDate: "2026-12-17",
		compatibilityFlags: ['global_fetch_strictly_public'],
		entrypoint,
		env: {
			ASSETS: bindings.assets(),
			// Placeholder ID, fine for local dev. Before deploying, create the database in the EU
			// (see README) and put its real ID here. The region cannot be changed later.
			DB: bindings.d1({ id: '00000000-0000-4000-8000-000000000001' }),
			BETTER_AUTH_SECRET: bindings.secret(),
		},
		observability: {
			enabled: true,
		},
	},
});
