<script lang="ts">
	import { resolve } from '$app/paths';
	import Trophy from '@lucide/svelte/icons/trophy';
	import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
	import { usePublicationDay } from '#lib/client/publication-day.js';
	import { isPublished } from '#lib/content/publication.js';
	import ReviewImage from '#lib/components/ReviewImage.svelte';
	import { getBasePath } from '#lib/utils/site-paths.js';
	import { capitalizeAuthorName } from '#lib/utils/authors.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const day = usePublicationDay();
	const awards = $derived(
		data.awards.map((award) => ({
			...award,
			winners: award.winners.filter((review) => isPublished(review, day()))
		}))
	);
	const open = $derived(awards.filter((award) => !award.winners.length));
</script>

{#snippet winner(review: PageProps['data']['awards'][number]['winners'][number])}
	<a
		class="flex items-center gap-3 rounded-xl py-2 hover:text-accent"
		href={resolve('/[slug]', { slug: review.slug }) + '/'}
	>
		<div class="w-16 shrink-0 overflow-hidden rounded-xl">
			<ReviewImage
				src={`${getBasePath()}/images/${review.image}`}
				alt=""
				square
				sizes="64px"
				priority={false}
				focusX={review.focusX}
				focusY={review.focusY}
				zoom={review.zoom}
			/>
		</div>
		<span class="min-w-0 flex-1 wrap-anywhere"
			><strong>{review.name}</strong><span class="block text-sm text-muted"
				>{capitalizeAuthorName(review.author)}</span
			></span
		>
		<ArrowUpRight size={18} aria-hidden="true" />
	</a>
{/snippet}

<div class="page-shell">
	<h1 class="text-3xl font-semibold text-ink sm:text-4xl">Utmärkelser</h1>
	<p class="mt-3 max-w-prose text-secondary">
		Vilken läsk vill vi alltid ha i kylen? Varje publicerad recension som uppfyller kraven får en
		utmärkelse automatiskt. Flera läsk kan dela på titeln.
	</p>
	<div class="mt-8 grid items-start gap-5 md:grid-cols-2 lg:grid-cols-3">
		{#each awards.filter((award) => award.winners.length) as { name, rule, winners } (name)}
			<section class="glass-panel min-w-0 p-5 text-ink">
				<h2 class="flex items-center gap-3 text-xl font-semibold">
					<Trophy class="shrink-0 text-accent" size={22} aria-hidden="true" />{name}
				</h2>
				<p class="mt-2 mb-3 border-b border-line pb-4 text-sm text-secondary">{rule}</p>
				{@render winner(winners[0])}
				{#if winners.length > 1}
					<details>
						<summary class="cursor-pointer py-3 text-sm font-semibold text-accent"
							>Fler vinnare ({winners.length - 1})</summary
						>
						{#each winners.slice(1) as review (review.slug)}{@render winner(review)}{/each}
					</details>
				{/if}
			</section>
		{/each}
	</div>
	{#if open.length}
		<h2 class="mt-10 text-2xl font-semibold text-ink">Öppna kategorier</h2>
		<div class="mt-4 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
			{#each open as award (award.name)}
				<section class="rounded-2xl border border-dashed border-line p-5">
					<h3 class="text-lg font-semibold text-ink">{award.name}</h3>
					<p class="mt-2 text-sm text-secondary">{award.rule}</p>
				</section>
			{/each}
		</div>
	{/if}
</div>
