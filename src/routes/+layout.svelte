<script lang="ts">
	import { onMount } from 'svelte';
	import { getBasePath } from '#lib/utils/site-paths.js';
	import Navbar from '../lib/components/Navbar.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { saveAdminMode, setAdminMode, watchAdminMode } from '#lib/client/admin-mode.js';
	import { setPublicationDay, watchPublicationDay } from '#lib/client/publication-day.js';
	import '@fontsource/archivo/latin-500.css';
	import '@fontsource/archivo/latin-600.css';
	import '@fontsource/archivo/latin-700.css';
	import '@fontsource/archivo/latin-800.css';
	import '@fontsource/ibm-plex-sans/latin-400.css';
	import '@fontsource/ibm-plex-sans/latin-500.css';
	import '@fontsource/ibm-plex-sans/latin-600.css';
	import '@fontsource/ibm-plex-sans/latin-700.css';
	import '../app.css';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
	let hydrated = $state(false);
	onMount(() => {
		hydrated = true;
	});

	let adminEnabled = $state(false);
	setAdminMode({
		enabled: () => adminEnabled,
		toggle: () => {
			adminEnabled = !adminEnabled;
			saveAdminMode(adminEnabled);
		}
	});
	watchAdminMode((enabled) => (adminEnabled = enabled));

	let browserDay = $state('');
	setPublicationDay(() => (browserDay > data.buildDay ? browserDay : data.buildDay));
	watchPublicationDay((day) => (browserDay = day));
</script>

<svelte:head>
	<link
		rel="alternate"
		type="application/rss+xml"
		title="En Stor Läsk Review"
		href={`${getBasePath()}/rss.xml`}
	/>
</svelte:head>

<Seo />
<Navbar />

<main class="flex-1" data-hydrated={hydrated}>
	{@render children?.()}
</main>

<footer
	class="flex h-16 flex-none items-center justify-center border-t border-line px-4 text-sm text-muted"
>
	<p class="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-4 text-center">
		<span>
			Se även
			<a
				href="https://enstorstarkreview.se/"
				class="font-semibold text-secondary underline decoration-line underline-offset-4 transition-colors hover:text-accent focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
			>
				En Stor Stark Review
			</a>
		</span>
		<a
			href={`${getBasePath()}/rss.xml`}
			class="font-semibold text-secondary underline decoration-line underline-offset-4 transition-colors hover:text-accent focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
			>RSS-flöde</a
		>
	</p>
</footer>
