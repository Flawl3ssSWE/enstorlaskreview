import adapter from '@sveltejs/adapter-static';
import { readdirSync } from 'node:fs';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			preprocess: vitePreprocess(),
			adapter: adapter({ strict: true }),
			paths: { base: (process.env.BASE_PATH ?? '') as '' | `/${string}`, relative: false },
			files: { assets: process.env.REVIEW_STATIC_DIR ?? 'static' },
			prerender: {
				concurrency: 4,
				handleUnseenRoutes: ({ routes }) => {
					const isEmpty = !readdirSync(process.env.REVIEW_CONTENT_DIR ?? 'content/reviews').some(
						(name) => name.endsWith('.json')
					);
					if (
						!isEmpty ||
						routes.some(
							(route) => !['/[slug]', '/[slug]/history', '/images/[filename]'].includes(route)
						)
					) {
						throw new Error(`Routes were not prerendered: ${routes.join(', ')}`);
					}
				}
			},
			csp: {
				mode: 'hash',
				directives: {
					'default-src': ['self'],
					'img-src': ['self', 'data:', 'blob:', 'https://tiles.openfreemap.org'],
					'style-src': ['self', 'unsafe-inline'],
					// Permit the local WebP WASM encoder; JavaScript eval remains disabled.
					'script-src': ['self', 'wasm-unsafe-eval'],
					'connect-src': ['self', 'https://tiles.openfreemap.org', 'https://api.github.com'],
					'font-src': ['self'],
					'worker-src': ['self', 'blob:'],
					'child-src': ['self', 'blob:'],
					'base-uri': ['self'],
					'form-action': ['self'],
					'object-src': ['none']
				}
			}
		})
	],
	// Compile icons with the app so dev re-optimization cannot leave them on a stale Svelte runtime.
	optimizeDeps: { exclude: ['@lucide/svelte'] },
	test: {
		include: ['src/**/*.{test,spec}.{js,ts}'],
		coverage: {
			provider: 'v8',
			thresholds: { statements: 85, branches: 88, functions: 88, lines: 85 },
			reporter: ['text', 'json-summary', 'html'],
			include: ['src/lib/**/*.ts'],
			exclude: ['src/lib/**/*.test.ts', 'src/lib/types/**', 'src/lib/demo/**']
		}
	}
});
