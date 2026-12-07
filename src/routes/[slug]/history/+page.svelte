<script lang="ts">
	import { usePublicationDay } from '#lib/client/publication-day.js';
	import { isPublished } from '#lib/content/publication.js';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
	const day = usePublicationDay();
	const published = $derived(isPublished(data, day()));
</script>

<svelte:head>
	{#if published}<meta http-equiv="refresh" content={`0;url=${data.historyUrl}`} />{/if}
</svelte:head>
<section class="mx-auto max-w-4xl px-4 py-12">
	<h1 class="text-3xl font-semibold text-ink">Ändringshistorik på GitHub</h1>
	{#if published}
		<a class="mt-4 inline-block text-secondary underline" href={data.historyUrl}
			>Visa ändringshistorik på GitHub</a
		>
	{:else}
		<p class="mt-4 text-secondary">
			Publiceras <time datetime={data.publishOn}>{data.publishOn}</time>.
		</p>
	{/if}
</section>
