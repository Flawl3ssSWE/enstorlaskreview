<script lang="ts">
	import { resolve } from '$app/paths';
	import { usePublicationDay } from '#lib/client/publication-day.js';
	import { buildReviewStatistics } from '#lib/content/derived.js';
	import { isPublished } from '#lib/content/publication.js';
	import { formatDrinkNumber, formatDrinkVolume } from '#lib/utils/drink-facts.js';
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
				: '–',
			note: 'Andel favoriter bland recensioner med favoritval'
		},
		{
			label: 'Totalt spenderat',
			value: statistics.priceReviewCount
				? `${formatDecimal(statistics.totalRecordedSpend)} kr`
				: '–',
			note: `${statistics.priceReviewCount} inköp, även på bar`
		},
		{
			label: 'Om allt var på burk',
			value: statistics.totalVolumeMl ? `${formatDecimal(statistics.totalVolumeMl / 330)} st` : '–',
			note: statistics.totalVolumeMl
				? `${formatDrinkVolume(statistics.totalVolumeMl)} läsk omräknat till 33 cl-burkar`
				: 'Ingen volym angiven'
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
		<p class="mt-4 max-w-2xl text-base leading-relaxed text-secondary">
			Favoriter, prisfynd och innehållstoppar. Allt bygger på våra publicerade recensioner.
		</p>
	</div>

	{#if statistics.totalReviews === 0}
		<div
			class="mx-auto mt-8 w-full max-w-6xl rounded-3xl border border-line bg-surface p-8 text-center backdrop-blur-xl"
		>
			<h2 class="text-2xl font-semibold text-ink">Ingen statistik än</h2>
			<p class="mt-3 text-sm leading-relaxed text-secondary">
				Statistiken vaknar till liv när den första recensionen har publicerats.
			</p>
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
						<dd class="mt-1 text-sm leading-relaxed text-muted">{item.note}</dd>
					</div>
				{/each}
			</dl>
		</section>

		<section class="glass-panel mt-6 p-6 sm:p-8" aria-labelledby="records-heading">
			<h2 id="records-heading" class="text-2xl font-semibold text-ink">Betyg och priser</h2>
			<p class="mt-3 max-w-prose text-sm leading-relaxed text-secondary">
				Vi jämför literpris från {statistics.unitPriceReviewCount}
				{statistics.unitPriceReviewCount === 1 ? 'recension' : 'recensioner'} med pris och volym. Reapriser
				och kioskpriser ingår. Vi räknar bort happy hour och recensioner med platsbetyg.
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

		{#if statistics.repurchases.some((group) => group.count)}
			<section class="glass-panel mt-6 p-6 sm:p-8" aria-labelledby="sugar-heading">
				<h2 id="sugar-heading" class="text-2xl font-semibold text-ink">Med eller utan socker?</h2>
				<p class="mt-3 text-sm leading-relaxed text-secondary">
					Vilken läsk köper vi gärna igen? Så ofta fick återköpspotentialen en fyra eller femma.
				</p>
				<dl class="mt-6 grid gap-6 sm:grid-cols-2">
					{#each statistics.repurchases as group (group.label)}
						<div>
							<dt class="font-semibold text-ink">{group.label}</dt>
							{#if group.count}
								<dd class="mt-1 text-sm text-secondary">
									<span class="mr-2 text-2xl font-semibold text-accent">
										{formatDecimal((group.likely / group.count) * 100)} %
									</span>
									{group.likely} av {group.count}
									{group.count === 1 ? 'omdöme' : 'omdömen'}
									<progress
										aria-label={group.label}
										class="mt-3 block h-2 w-full accent-accent"
										value={group.likely}
										max={group.count}
									></progress>
								</dd>
							{:else}
								<dd class="mt-2 text-sm text-muted">Inga omdömen än.</dd>
							{/if}
						</div>
					{/each}
				</dl>
			</section>
		{/if}

		<section class="glass-panel mt-6 p-6 sm:p-8" aria-labelledby="nutrients-heading">
			<h2 id="nutrients-heading" class="text-2xl font-semibold text-ink">Innehållstoppen</h2>
			<p class="mt-3 max-w-prose text-sm leading-relaxed text-secondary">
				Vi jämför alltid per 100 ml, oavsett storlek på burken eller flaskan. Kolhydrater är inte
				samma sak som socker.
			</p>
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
			<h2 id="brands-heading" class="text-2xl font-semibold text-ink">Priser per märke</h2>
			<p class="mt-3 max-w-prose text-sm leading-relaxed text-secondary">
				Jämför märken med samma urval som för literpriserna ovan. Varje jämförbart inköp väger lika
				i snittet. Välj en kolumnrubrik för att sortera. Saknade uppgifter visas sist.
			</p>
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
