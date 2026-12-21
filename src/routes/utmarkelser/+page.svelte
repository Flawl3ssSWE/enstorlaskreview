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

{#snippet winner(review: PageProps['data']['awards'][number]['winners'][number], featured = false)}
	<a
		class={featured
			? 'group relative block overflow-hidden rounded-2xl bg-black'
			: 'flex items-center gap-3 rounded-xl py-2 hover:text-accent'}
		href={resolve('/[slug]', { slug: review.slug }) + '/'}
	>
		<div
			class={featured
				? 'transition-transform duration-300 motion-safe:group-hover:scale-105'
				: 'w-16 shrink-0 overflow-hidden rounded-xl'}
		>
			<ReviewImage
				src={`${getBasePath()}/images/${review.image}`}
				alt=""
				square
				sizes={featured
					? '(min-width: 1152px) 352px, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw'
					: '64px'}
				priority={false}
				focusX={review.focusX}
				focusY={review.focusY}
				zoom={review.zoom}
			/>
		</div>
		<span
			class={featured
				? 'absolute inset-x-0 bottom-0 flex items-end gap-3 bg-gradient-to-t from-black/95 via-black/65 to-transparent px-5 pt-20 pb-5 text-on-photo'
				: 'contents'}
		>
			<span class="min-w-0 flex-1 wrap-anywhere"
				><strong class:text-xl={featured}>{review.name}</strong>
				<span class="block text-sm {featured ? 'text-on-photo/85' : 'text-muted'}"
					>{capitalizeAuthorName(review.author)}</span
				>
			</span>
			<ArrowUpRight class="shrink-0" size={featured ? 24 : 18} aria-hidden="true" />
		</span>
	</a>
{/snippet}

<div class="page-shell">
	<h1 class="text-3xl font-semibold text-ink sm:text-4xl">Utmärkelser</h1>
	<p class="mt-3 text-secondary">Alla som uppfyller kraven delar på titeln.</p>
	<div class="mt-8 grid gap-x-5 sm:grid-cols-2 lg:grid-cols-3">
		{#each awards.filter((award) => award.winners.length) as { name, rule, winners } (name)}
			<section class="row-span-4 mb-8 grid min-w-0 grid-rows-subgrid gap-y-0 text-ink">
				<h2 class="flex items-center gap-3 text-xl font-semibold">
					<Trophy class="shrink-0 text-accent" size={22} aria-hidden="true" />{name}
				</h2>
				<p class="mt-1 mb-3 text-secondary">{rule}</p>
				{@render winner(winners[0], true)}
				{#if winners.length > 1}
					<details class="self-start">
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
		<div class="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
			{#each open as award (award.name)}
				<section class="rounded-2xl border border-dashed border-line p-5">
					<h3 class="text-lg font-semibold text-ink">{award.name}</h3>
					<p class="mt-2 text-sm text-secondary">{award.rule}</p>
				</section>
			{/each}
		</div>
	{/if}
</div>
