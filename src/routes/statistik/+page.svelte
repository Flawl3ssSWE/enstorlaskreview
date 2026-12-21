<script lang="ts">
	import { resolve } from '$app/paths';
	import { usePublicationDay } from '#lib/client/publication-day.js';
	import { buildReviewStatistics } from '#lib/content/derived.js';
	import { isPublished } from '#lib/content/publication.js';
	import { formatDrinkNumber } from '#lib/utils/drink-facts.js';
	import type { ReviewStatisticProduct } from '#lib/types/review-statistics.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const day = usePublicationDay();
	const statistics = $derived(
		data.reviews && day() > data.buildDay
			? buildReviewStatistics(data.reviews.filter((review) => isPublished(review, day())))
			: data.statistics
	);
	type BrandSort =
		| 'brand'
		| 'reviewCount'
		| 'unitPriceReviewCount'
		| 'averagePricePerLiter'
		| 'averageClPerKrona';
	let brandSort = $state<BrandSort>('brand');
	let brandDescending = $state(false);
	const brandColumns: { key: BrandSort; label: string }[] = [
		{ key: 'brand', label: 'Märke' },
		{ key: 'reviewCount', label: 'Recensioner' },
		{ key: 'unitPriceReviewCount', label: 'Jämförbara priser' },
		{ key: 'averagePricePerLiter', label: 'Literpris (kr/l)' },
		{ key: 'averageClPerKrona', label: 'Läsk per krona (cl/kr)' }
	];
	const sortedBrands = $derived(
		[...statistics.brands].sort((a, b) => {
			const left = a[brandSort];
			const right = b[brandSort];
			if (left === null) return right === null ? a.brand.localeCompare(b.brand, 'sv') : 1;
			if (right === null) return -1;
			const order =
				typeof left === 'string' ? left.localeCompare(String(right), 'sv') : left - Number(right);
			return (brandDescending ? -order : order) || a.brand.localeCompare(b.brand, 'sv');
		})
	);
	function sortBrands(key: BrandSort) {
		brandDescending = brandSort === key ? !brandDescending : false;
		brandSort = key;
	}

	const decimalFormatter = new Intl.NumberFormat('sv-SE', {
		minimumFractionDigits: 0,
		maximumFractionDigits: 1
	});
	const wholeNumberFormatter = new Intl.NumberFormat('sv-SE');

	const formatDecimal = (value: number | null): string =>
		value === null ? '–' : decimalFormatter.format(value);
	const formatWholeNumber = (value: number): string => wholeNumberFormatter.format(value);
	const { sugared, sugarFree } = $derived(statistics.sugarCounts);
	const difference = $derived(Math.abs(sugared - sugarFree));
	const overview = $derived([
		{
			label: 'Recenserade produkter',
			value: formatWholeNumber(statistics.productCount),
			note: `${formatWholeNumber(statistics.totalReviews)} publicerade recensioner · ${statistics.brands.length} märken`
		},
		{
			label: 'Läskfavoriter',
			value: statistics.favoriteReviewCount
				? `${statistics.favoriteCount} av ${statistics.favoriteReviewCount}`
				: '–'
		},
		{
			label: 'Totalt spenderat',
			value: statistics.priceReviewCount
				? `${formatDecimal(statistics.totalRecordedSpend)} kr`
				: '–',
			note: `${statistics.priceReviewCount} inköp`
		},
		{
			label: 'Totalt drucket',
			value: statistics.totalVolumeMl
				? `${formatWholeNumber(statistics.totalVolumeMl / 1000)} l`
				: '–'
		}
	]);
	const rankings = $derived([
		{
			title: 'Lägst literpris',
			products: statistics.bestValueProducts,
			unit: 'kr/l',
			empty: 'Inga jämförbara priser än.'
		},
		{
			title: 'Högst literpris',
			products: statistics.mostExpensiveProducts,
			unit: 'kr/l',
			empty: 'Inga jämförbara priser än.'
		},
		{
			title: 'Högst läskbetyg',
			products: statistics.topRatedProducts,
			unit: '/ 5',
			empty: 'Inga läskbetyg än.'
		}
	]);
</script>

{#snippet products(items: ReviewStatisticProduct[])}
	<ul class="mt-3 space-y-2">
		{#each items as product (product.slug)}
			<li>
				<a
					href={resolve('/[slug]', { slug: product.slug }) + '/'}
					class="font-medium text-secondary underline decoration-line underline-offset-4 hover:text-accent hover:decoration-accent"
					>{product.title}</a
				>
			</li>
		{/each}
	</ul>
{/snippet}

<section class="page-shell">
	<div class="mx-auto w-full max-w-6xl">
		<h1 class="text-balance text-3xl font-semibold leading-tight text-ink sm:text-5xl">
			Läsk i siffror.
		</h1>
	</div>

	{#if statistics.totalReviews === 0}
		<div
			class="mx-auto mt-8 w-full max-w-6xl rounded-3xl border border-line bg-surface p-8 text-center backdrop-blur-xl"
		>
			<h2 class="text-2xl font-semibold text-ink">Ingen statistik än</h2>

			<a
				href={resolve('/')}
				class="mt-6 inline-flex rounded-full border border-line bg-surface-raised px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-secondary transition hover:bg-surface-raised hover:text-ink"
			>
				Till recensionerna
			</a>
		</div>
	{:else}
		<section class="glass-panel mt-8 p-6 sm:p-8" aria-labelledby="overview-heading">
			<h2 id="overview-heading" class="sr-only">Överblick</h2>
			<dl class="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
				{#each overview as item (item.label)}
					<div>
						<dt class="text-sm font-semibold text-secondary">{item.label}</dt>
						<dd class="mt-2 text-3xl font-semibold tabular-nums text-ink">{item.value}</dd>
						{#if item.note}<dd class="mt-1 text-sm text-muted">{item.note}</dd>{/if}
					</div>
				{/each}
			</dl>
		</section>

		<section class="glass-panel mt-6 p-6 sm:p-8" aria-labelledby="records-heading">
			<h2 id="records-heading" class="text-2xl font-semibold text-ink">Betyg och priser</h2>
			<p class="mt-3 max-w-prose text-sm leading-relaxed text-secondary">
				Literpris från {statistics.unitPriceReviewCount} köp, exklusive barpriser.
			</p>
			<div class="mt-6 grid gap-6 md:grid-cols-3">
				{#each rankings as ranking, index (ranking.title)}
					<section aria-labelledby={`ranking-${index}`} class="border-t border-line pt-5">
						<h3 id={`ranking-${index}`} class="text-lg font-semibold text-ink">{ranking.title}</h3>
						{#if ranking.products.length}
							<p class="mt-2 text-2xl font-semibold tabular-nums text-accent">
								{formatDrinkNumber(ranking.products[0].value)}
								{ranking.unit}
							</p>
							{#if ranking.unit === 'kr/l'}
								<p class="mt-1 text-sm text-muted">
									{formatDrinkNumber(100 / ranking.products[0].value)} cl per krona
								</p>
							{/if}
							{@render products(ranking.products)}
						{:else}<p class="mt-3 text-sm text-muted">{ranking.empty}</p>{/if}
					</section>
				{/each}
			</div>
		</section>

		{#if sugared + sugarFree}
			<section class="glass-panel mt-6 p-6 sm:p-8" aria-labelledby="sugar-heading">
				<h2 id="sugar-heading" class="text-2xl font-semibold text-ink">Med eller utan socker?</h2>
				<dl class="mt-5 flex justify-between text-secondary">
					<div>
						<dt>Sockrad</dt>
						<dd class="text-2xl font-semibold tabular-nums text-ink">
							{formatWholeNumber(sugared)}
						</dd>
					</div>
					<div class="text-right">
						<dt>Sockerfri</dt>
						<dd class="text-2xl font-semibold tabular-nums text-ink">
							{formatWholeNumber(sugarFree)}
						</dd>
					</div>
				</dl>
				<div aria-hidden="true" class="mt-2 flex h-3 overflow-hidden rounded-full bg-secondary">
					<div class="bg-accent" style:width={`${(100 * sugared) / (sugared + sugarFree)}%`}></div>
				</div>
				<p class="mt-3 text-sm text-secondary">
					{#if difference}
						{sugared > sugarFree ? 'Sockrad' : 'Sockerfri'} läsk leder med {formatWholeNumber(
							difference
						)}
						{difference === 1 ? 'recension' : 'recensioner'}.
					{:else}Lika många recensioner{/if}
				</p>
			</section>
		{/if}

		<section class="glass-panel mt-6 p-6 sm:p-8" aria-labelledby="nutrients-heading">
			<h2 id="nutrients-heading" class="text-2xl font-semibold text-ink">Innehållstoppen</h2>

			<div class="mt-6 grid gap-6 md:grid-cols-3">
				{#each statistics.nutrients as nutrient (nutrient.key)}
					<section aria-labelledby={`nutrient-${nutrient.key}`} class="border-t border-line pt-5">
						<h3 id={`nutrient-${nutrient.key}`} class="text-lg font-semibold text-ink">
							Mest {nutrient.label.toLowerCase()}
						</h3>
						{#if nutrient.highestPer100Ml.length}
							<p class="mt-2 text-2xl font-semibold tabular-nums text-accent">
								{formatDrinkNumber(nutrient.highestPer100Ml[0].value)}
								{nutrient.unit}/100 ml
							</p>
							<p class="mt-1 text-sm text-muted">
								{nutrient.per100MlCount}
								{nutrient.per100MlCount === 1 ? 'jämförbar recension' : 'jämförbara recensioner'}
							</p>
							{@render products(nutrient.highestPer100Ml)}
						{:else}<p class="mt-2 text-sm text-muted">Inga jämförbara uppgifter än.</p>{/if}
					</section>
				{/each}
			</div>
		</section>
		<section class="glass-panel mt-6 p-6 sm:p-8" aria-labelledby="brands-heading">
			<h2 id="brands-heading" class="text-2xl font-semibold text-ink">Snittpriser per märke</h2>

			{#if sortedBrands.length}
				<!-- Keyboard users need to scroll the wide table. -->
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div
					class="mt-6 max-w-full overflow-x-auto rounded-xl border border-line"
					tabindex="0"
					role="region"
					aria-label="Märkestabell, rulla i sidled vid behov"
				>
					<table class="w-full text-left text-sm">
						<caption class="sr-only"
							>Genomsnittliga priser och volym per krona för varje märke</caption
						>
						<thead class="border-b border-line bg-surface-raised text-secondary">
							<tr>
								{#each brandColumns as column (column.key)}
									<th
										scope="col"
										aria-sort={brandSort === column.key
											? brandDescending
												? 'descending'
												: 'ascending'
											: 'none'}
										class="p-3 font-semibold"
									>
										<button
											type="button"
											class="flex min-h-11 items-center gap-2 rounded-lg text-left hover:text-accent"
											onclick={() => sortBrands(column.key)}
										>
											{column.label}<span aria-hidden="true"
												>{brandSort === column.key ? (brandDescending ? '↓' : '↑') : '↕'}</span
											>
										</button>
									</th>
								{/each}
							</tr>
						</thead>
						<tbody class="divide-y divide-line">
							{#each sortedBrands as brand (brand.brand)}
								<tr>
									<th scope="row" class="p-3 font-semibold text-ink">{brand.brand}</th>
									<td class="p-3 tabular-nums text-secondary"
										>{formatWholeNumber(brand.reviewCount)}</td
									>
									{#each brandColumns.slice(2) as column (column.key)}
										<td class="p-3 tabular-nums text-secondary">
											{formatDecimal(brand[column.key] as number | null)}
										</td>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<p class="mt-4 text-sm text-muted">Inga recensioner med angivet märke än.</p>
			{/if}
		</section>
	{/if}
</section>
