<script lang="ts">
	import ReviewPage from '#lib/components/ReviewPage.svelte';
	import { resolve } from '$app/paths';
	import { usePublicationDay } from '#lib/client/publication-day.js';
	import { isPublished } from '#lib/content/publication.js';
	import { useAdminMode } from '#lib/client/admin-mode.js';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
	const day = usePublicationDay();
	const admin = useAdminMode();
</script>

<svelte:head>
	{#if data.redirectTo !== undefined}<meta
			http-equiv="refresh"
			content={`0;url=${data.redirectTo}`}
		/>{/if}
</svelte:head>

{#if data.redirectTo !== undefined}
	<section class="page-shell space-y-3">
		<h1 class="text-2xl font-semibold text-ink">Recensionen har flyttat</h1>
		<a class="text-accent underline" href={data.redirectTo}>Gå till recensionen</a>
	</section>
{:else if admin.enabled() || isPublished(data.bar, day())}
	<ReviewPage {data} />
{:else}
	<section class="page-shell space-y-3">
		<h1 class="text-2xl font-semibold text-ink">Recensionen är planerad</h1>
		<p class="text-secondary">
			Publiceras <time datetime={data.bar.publishOn}>{data.bar.publishOn}</time>.
		</p>
		<a class="text-accent underline" href={resolve('/')}>Tillbaka till recensioner</a>
	</section>
{/if}
