<script lang="ts">
	import { untrack } from 'svelte';
	import { usePublicationDay } from '$lib/client/publication-day';
	import { useAdminMode } from '$lib/client/admin-mode';
	import { isPublished } from '$lib/content/publication';
	import { resolve } from '$app/paths';
	import {
		OVERALL_RATING_LEVELS,
		SODA_RATING_METRICS,
		TASTING_EXTRA_METRICS,
		TASTING_MIN_RATING,
		TASTING_PROFILE_METRICS,
		TASTING_RATING_METRICS,
		TASTING_V3_METRICS,
		REVIEW_RATING_METRICS
	} from '$lib/review-metadata';
	import RatingMug from '$lib/components/RatingMug.svelte';
	import ScheduledReviewBadge from '$lib/components/ScheduledReviewBadge.svelte';
	import {
		CALIBRATION_METRICS,
		calibratedScore,
		calibrateOverview,
		defaultCalibrationWeights,
		type CalibrationModel
	} from '$lib/content/score-calibration';
	import { tastingScore } from '$lib/content/soda';
	import { formatAuthors } from '$lib/utils/authors';
	import { ratingFromAverage } from '$lib/utils/ratings';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const day = usePublicationDay();
	const published = $derived(data.reviews.filter((review) => isPublished(review, day())));
	const admin = useAdminMode();
	const visibleReviews = $derived(admin.enabled() ? data.reviews : published);
	let search = $state('');
	let testRatings = $state({ taste: 3, balance: 3, aftertaste: 3, mouthfeel: 3, value: 3 });
	const testOptions = Array.from(
		{ length: 6 - TASTING_MIN_RATING },
		(_, i) => i + TASTING_MIN_RATING
	);
	const testV2 = $derived(tastingScore(testRatings));
	const testV3 = $derived(tastingScore(testRatings, testRatings.value));
	let calibrationModel = $state<CalibrationModel>('v3');
	let modelWeights = $state({
		v3: defaultCalibrationWeights('v3'),
		v2: defaultCalibrationWeights('v2'),
		weighted: defaultCalibrationWeights('weighted')
	});
	const testMetricValues = $derived({
		...Object.fromEntries(
			TASTING_RATING_METRICS.map(({ key }) => [`v2-rating-${key}`, testRatings[key]])
		),
		'v2-extra-value': testRatings.value
	} as Record<string, number>);
	const testModel = $derived(calibrationModel === 'v2' ? 'v2' : 'v3');
	const testScore = $derived(testModel === 'v2' ? testV2 : testV3);
	const testCalibratedScore = $derived(
		calibratedScore(testModel, modelWeights[testModel], (key) => testMetricValues[key]) ?? testScore
	);
	const calibrationMetrics = $derived(CALIBRATION_METRICS[calibrationModel]);
	const weights = $derived(modelWeights[calibrationModel]);
	const weightTotal = $derived(calibrationMetrics.reduce((sum, { key }) => sum + weights[key], 0));
	const calibrated = $derived(
		visibleReviews.map((review) => calibrateOverview(review, calibrationModel, weights))
	);
	const standardExample = $derived(
		calibrationModel === 'weighted' ||
			visibleReviews.some(({ scoreModel }) => scoreModel === calibrationModel)
			? null
			: data.calibrationExamples[calibrationModel]
	);
	const example = $derived(
		standardExample ? calibrateOverview(standardExample, calibrationModel, weights) : null
	);
	let selectedMetric = $state(
		untrack(() =>
			published.some(({ scoreModel }) => scoreModel === 'v2' || scoreModel === 'v3')
				? 'v2-rating-taste'
				: 'taste'
		)
	);
	const tastingMetricGroups = [
		{ label: 'Delbetyg · V2 och V3', prefix: 'rating', metrics: TASTING_RATING_METRICS },
		{ label: 'Smakprofil · V2 och V3', prefix: 'profile', metrics: TASTING_PROFILE_METRICS },
		{
			label: 'Namn, förpackning och prisvärdhet · V2 och V3',
			prefix: 'extra',
			metrics: TASTING_EXTRA_METRICS
		}
	].map(({ label, prefix, metrics }) => ({
		label,
		options: metrics.map(({ key, label }) => ({ key: `v2-${prefix}-${key}`, label }))
	}));
	const metricOptions = [
		...tastingMetricGroups.flatMap(({ options }) => options),
		...SODA_RATING_METRICS.map(({ key, label }) => ({ key, label })),
		{ key: 'sweetnessBalance', label: 'Sötmabalans i formeln' },
		...REVIEW_RATING_METRICS.map(({ key, label }) => ({ key, label }))
	];
	const metricLabel = $derived(metricOptions.find(({ key }) => key === selectedMetric)!.label);
	function metricValue(review: PageProps['data']['reviews'][number]): number | undefined {
		return selectedMetric === 'sweetnessBalance'
			? review.sweetnessBalance
			: review.metrics.find(({ key }) => key === selectedMetric)?.value;
	}
	type SortKey =
		| 'title'
		| 'author'
		| 'model'
		| 'score'
		| 'rating'
		| 'remaining'
		| 'favorite'
		| 'repurchasePotential'
		| 'metrics';
	let sort = $state<SortKey>('score');
	let descending = $state(true);
	const columns: { key: SortKey; label: string; width: number }[] = [
		{ key: 'title', label: 'Recension', width: 17 },
		{ key: 'author', label: 'Recensent', width: 9 },
		{ key: 'model', label: 'Beräkning', width: 10 },
		{ key: 'score', label: 'Poäng', width: 7 },
		{ key: 'rating', label: 'Betyg', width: 8 },
		{ key: 'remaining', label: 'Nästa', width: 11 },
		{ key: 'metrics', label: 'Delbetyg', width: 18 },
		{ key: 'favorite', label: 'Läskfavorit', width: 8 },
		{ key: 'repurchasePotential', label: 'Återköpspotential', width: 12 }
	];
	function sortBy(key: SortKey) {
		descending =
			sort === key
				? !descending
				: ['score', 'rating', 'favorite', 'repurchasePotential', 'metrics'].includes(key);
		sort = key;
	}
	const number = (value: number) => value.toLocaleString('sv-SE', { maximumFractionDigits: 3 });
	const rows = $derived(
		calibrated
			.filter((review) =>
				`${review.title} ${formatAuthors(review.author, review.coAuthors)}`
					.toLocaleLowerCase('sv')
					.includes(search.trim().toLocaleLowerCase('sv'))
			)
			.toSorted((a, b) => {
				const left = sort === 'metrics' ? metricValue(a) : a[sort];
				const right = sort === 'metrics' ? metricValue(b) : b[sort];
				if (left === null || left === undefined)
					return right === null || right === undefined ? a.title.localeCompare(b.title, 'sv') : 1;
				if (right === null || right === undefined) return -1;
				const order =
					typeof left === 'string'
						? left.localeCompare(String(right), 'sv')
						: Number(left) - Number(right);
				return (
					(descending ? -order : order) ||
					a.title.localeCompare(b.title, 'sv') ||
					a.slug.localeCompare(b.slug)
				);
			})
	);
	const bandCounts = $derived(
		OVERALL_RATING_LEVELS.map(
			({ rating }) => rows.filter((review) => review.isSoda && review.rating === rating).length
		)
	);
</script>

<section class="mx-auto w-full max-w-[100rem] space-y-6 px-4 pb-14 pt-8 sm:px-6 sm:pt-10 lg:px-8">
	<header class="space-y-3">
		<h1 class="text-3xl font-semibold text-ink sm:text-4xl">Recensionsöversikt</h1>
		<p class="max-w-3xl text-secondary">
			{admin.enabled() ? 'Publicerade och schemalagda recensioner' : 'Publicerade recensioner'}
			med beräknad poäng och helhetsbetyg.
		</p>
		<a
			href={resolve('/skapa') + '/'}
			class="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm font-semibold text-ink hover:text-accent"
			>Skapa eller redigera recension</a
		>
	</header>

	<section class="glass-panel p-5 sm:p-6" aria-labelledby="thresholds-heading">
		<h2 id="thresholds-heading" class="text-xl font-semibold text-ink">Gränser för helhetsbetyg</h2>
		<div class="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
			{#each OVERALL_RATING_LEVELS as level, index (level.rating)}
				<div class="rounded-xl border border-line p-3" data-rating-band={level.rating}>
					<RatingMug rating={level.rating} />
					<p class="mt-2 font-semibold text-ink">{level.label}</p>
					<p class="mt-2 text-sm text-secondary">
						{number(level.minimum)} till {#if OVERALL_RATING_LEVELS[index + 1]}under {number(
								OVERALL_RATING_LEVELS[index + 1].minimum
							)}{:else}5{/if} poäng
					</p>
					<p class="mt-3 text-lg font-semibold tabular-nums text-ink">
						{bandCounts[index]}
						{bandCounts[index] === 1 ? 'läskrecension' : 'läskrecensioner'}
					</p>
				</div>
			{/each}
		</div>
		<p class="mt-4 text-sm text-muted">
			Antalen gäller läskrecensioner som matchar sökningen. Varje läskrecension räknas separat.
			Poängen visas med upp till tre decimaler. Betyg och avstånd till nästa gräns beräknas före
			avrundning.
		</p>
		<details class="mt-5 border-t border-line pt-2 text-sm text-secondary">
			<summary class="min-h-11 cursor-pointer py-3 font-semibold text-ink">
				Så räknas poängen
			</summary>
			<h3 class="font-semibold text-ink">Så räknas läskmodell V3</h3>
			<p class="mt-2">
				Varje delbetyg sätts på skalan 1–5. Multiplicera varje delbetyg med dess vikt och lägg ihop
				resultaten för att få poängen.
			</p>
			<p class="mt-2 font-semibold tabular-nums text-ink">
				{TASTING_V3_METRICS.map(({ label, weight }) => `${label} × ${number(weight)} %`).join(
					' + '
				)}
			</p>
			<p class="mt-2">
				Smakprofil, namn, förpackning, återköpspotential, läskfavorit och platsbetyg visas som
				separata uppgifter.
			</p>
			<h3 class="mt-4 font-semibold text-ink">Så räknas läskmodell V2</h3>
			<p class="mt-2 font-semibold tabular-nums text-ink">
				{TASTING_RATING_METRICS.map(({ label, weight }) => `${label} × ${weight} %`).join(' + ')}
			</p>
			<details class="mt-4 text-sm text-secondary">
				<summary class="min-h-11 cursor-pointer py-3 font-semibold text-ink">
					Så räknas äldre betyg
				</summary>
				<h3 class="mt-3 font-semibold text-ink">Tidigare viktad läskmodell</h3>
				<p class="mt-2">
					{CALIBRATION_METRICS.weighted
						.map(({ label, weight }) => `${label} × ${number(weight)} %`)
						.join(' + ')}
				</p>
				<p class="mt-3">
					Sötmabalans = sötma ÷ 3 × 5 när sötman är 0–3, annars (5 − sötma) ÷ 2 × 5. Kolsyra räknas
					direkt på skalan 0–5.
				</p>
				<h3 class="mt-4 font-semibold text-ink">Äldre läskmodell</h3>
				<p class="mt-2">
					Recensioner som saknar betyg för passande konsistens använder snittet av smak, kolsyra,
					drickbarhet, hur väl smaken matchar namnet och prisvärdhet.
				</p>
				<h3 class="mt-4 font-semibold text-ink">Platsmodell</h3>
				<p class="mt-2">
					{REVIEW_RATING_METRICS.map(
						({ label, weight }) => `${label} × ${number(weight * 100)} %`
					).join(' + ')}
				</p>
			</details>
		</details>
	</section>

	<details class="glass-panel p-5 sm:p-6">
		<summary class="min-h-11 cursor-pointer py-2 text-xl font-semibold text-ink">
			Testa en egen läsk
		</summary>
		<p class="mt-2 text-sm text-secondary">
			Jämför hur samma läsk bedöms med och utan prisvärdhet. Prova egna vikter under Kalibrera
			poängen.
		</p>
		<div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
			{#each TASTING_V3_METRICS as { key, label } (key)}
				<div class="min-w-0 space-y-2">
					<label class="field-label" for={`test-soda-${key}`}>{label}</label>
					<select id={`test-soda-${key}`} class="field" bind:value={testRatings[key]}>
						{#each testOptions as value (value)}
							<option {value}>{value}</option>
						{/each}
					</select>
				</div>
			{/each}
		</div>
		<div class="mt-4 text-ink" role="status" aria-label="Testläskens resultat" aria-atomic="true">
			<dl class="grid gap-3 sm:grid-cols-3">
				{#each [{ label: 'Standardvikter V3', score: testV3 }, { label: 'Standardvikter V2', score: testV2 }, { label: `Dina ${testModel}-vikter`, score: testCalibratedScore }] as { label, score } (label)}
					<div class="rounded-xl border border-line bg-surface-raised px-4 py-2">
						<dt class="text-sm text-secondary">{label}</dt>
						<dd class="flex flex-wrap items-center gap-x-4 gap-y-2">
							<span class="font-semibold tabular-nums">{number(score)}/5 poäng</span>
							<RatingMug
								rating={ratingFromAverage(score)}
								label={`Helhetsbetyg med ${label.toLocaleLowerCase('sv')}`}
							/>
						</dd>
					</div>
				{/each}
			</dl>
		</div>
	</details>

	<details class="glass-panel p-5 sm:p-6">
		<summary class="min-h-11 cursor-pointer py-2 text-xl font-semibold text-ink">
			Kalibrera poängen
		</summary>
		<label class="mt-3 block max-w-sm space-y-2">
			<span class="field-label">Betygsmodell att kalibrera</span>
			<select class="field" bind:value={calibrationModel}>
				<option value="v3">Läskmodell V3</option>
				<option value="v2">Läskmodell V2</option>
				<option value="weighted">Tidigare viktad läskmodell</option>
			</select>
		</label>
		<p id="calibration-help" class="mt-3 max-w-3xl text-sm text-secondary">
			Prova olika vikter för den valda modellen. Poäng, helhetsbetyg, nästa gräns och antal
			uppdateras i tabellen. Ändringarna gäller under det här besöket.
		</p>
		<p class="mt-3 text-sm text-secondary">
			Summa {number(weightTotal)} %. Vikterna normaliseras till 100 % i beräkningen.
			{#if weightTotal === 0}När alla vikter är 0 används standardvikterna.{/if}
		</p>
		<div class="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each calibrationMetrics as metric (metric.key)}
				<label class="block min-w-0 text-sm text-ink">
					<span class="flex items-center justify-between gap-3">
						<span>{metric.label}</span>
						<span class="tabular-nums">{weights[metric.key]} %</span>
					</span>
					<input
						type="range"
						min="0"
						max="100"
						step={calibrationModel === 'v3' ? 0.5 : 1}
						bind:value={modelWeights[calibrationModel][metric.key]}
						aria-describedby="calibration-help"
						aria-valuetext={`${weights[metric.key]} procent`}
						class="min-h-11 w-full cursor-pointer accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
					/>
				</label>
			{/each}
		</div>
		<button
			type="button"
			onclick={() => (modelWeights[calibrationModel] = defaultCalibrationWeights(calibrationModel))}
			class="mt-4 min-h-11 rounded-full border border-line px-4 text-sm font-semibold text-ink hover:text-accent"
			>Återställ standardvikter</button
		>
		{#if example && standardExample}
			<section
				aria-labelledby="calibration-example-heading"
				class="mt-5 rounded-xl border border-line p-4"
			>
				<h3 id="calibration-example-heading" class="font-semibold text-ink">Räkneexempel</h3>
				<p class="mt-2 text-sm text-secondary">
					Exemplet visas tills det finns publicerade recensioner med den valda modellen.
				</p>
				<dl class="mt-3 grid gap-3 text-sm sm:grid-cols-2">
					<div>
						<dt class="text-secondary">Med standardvikterna</dt>
						<dd class="mt-1 font-semibold tabular-nums text-ink">
							{number(standardExample.score)}/5 · {standardExample.rating}/3 muggar
						</dd>
					</div>
					<div>
						<dt class="text-secondary">Med dina vikter</dt>
						<dd class="mt-1 font-semibold tabular-nums text-ink">
							{number(example.score)}/5 · {example.rating}/3 muggar
						</dd>
					</div>
				</dl>
			</section>
		{/if}
	</details>

	<label class="block max-w-xl space-y-2"
		><span class="field-label">Sök recension eller recensent</span><input
			class="field"
			type="search"
			bind:value={search}
		/></label
	>
	<p class="text-sm text-secondary" role="status">
		Visar {rows.length} av {visibleReviews.length} recensioner. Streck (–) betyder att valt delbetyg
		saknas eller inte ingår i recensionens modell.
	</p>
	<!-- Keyboard users can scroll the full table on narrow screens. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="max-w-full overflow-x-auto rounded-2xl border border-line bg-surface focus-visible:outline-2 focus-visible:outline-accent"
		role="region"
		aria-label="Recensionstabell"
		tabindex="0"
	>
		<table class="w-full min-w-6xl table-fixed text-left text-sm">
			<caption class="sr-only"
				>Recensioner och deras poäng. Klicka på en kolumnrubrik för att sortera.</caption
			>
			<thead class="border-b border-line bg-surface-raised text-secondary"
				><tr>
					{#each columns as column (column.key)}
						<th
							scope="col"
							style:width={`${column.width}%`}
							class="break-words px-3 py-2 align-top font-semibold"
							aria-sort={sort === column.key
								? descending
									? 'descending'
									: 'ascending'
								: undefined}
						>
							{#if column.key === 'metrics'}
								<div class="flex items-center gap-1">
									<select
										class="field h-11 min-h-11! min-w-0 flex-1 px-2 py-2 text-sm"
										aria-label="Välj delbetyg"
										bind:value={selectedMetric}
									>
										{#each tastingMetricGroups as group (group.label)}
											<optgroup label={group.label}>
												{#each group.options as option (option.key)}
													<option value={option.key}>{option.label}</option>
												{/each}
											</optgroup>
										{/each}
										<optgroup label="Äldre läskbetyg"
											>{#each SODA_RATING_METRICS as metric (metric.key)}<option value={metric.key}
													>{metric.label}</option
												>{/each}<option value="sweetnessBalance">Sötmabalans i formeln</option
											></optgroup
										>
										<optgroup label="Platsbetyg"
											>{#each REVIEW_RATING_METRICS as metric (metric.key)}<option
													value={metric.key}>{metric.label}</option
												>{/each}</optgroup
										>
									</select>
									<button
										type="button"
										onclick={() => sortBy('metrics')}
										aria-label={`Sortera efter ${metricLabel}`}
										title={`Sortera efter ${metricLabel}`}
										class="inline-flex size-11 shrink-0 items-center justify-center rounded-sm hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
										><span aria-hidden="true"
											>{sort === 'metrics' ? (descending ? '↓' : '↑') : '↕'}</span
										></button
									>
								</div>
							{:else}
								<button
									type="button"
									onclick={() => {
										sortBy(column.key);
									}}
									class="flex min-h-11 w-full flex-wrap items-center gap-1 rounded-sm text-left hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
								>
									<span>{column.label}</span><span aria-hidden="true"
										>{sort === column.key ? (descending ? '↓' : '↑') : '↕'}</span
									>
								</button>{/if}
						</th>
					{/each}
				</tr></thead
			>
			<tbody class="divide-y divide-line">
				{#each rows as review (review.slug)}
					<tr data-review={review.slug} class="align-top text-secondary">
						<th scope="row" class="break-words p-3 font-semibold"
							><a
								href={resolve('/[slug]', { slug: review.slug }) + '/'}
								class="text-ink underline decoration-line underline-offset-4 hover:text-accent"
								>{review.title}</a
							>
							{#if review.publishOn && !isPublished(review, day())}
								<div class="mt-1"><ScheduledReviewBadge publishOn={review.publishOn} /></div>
							{/if}
						</th>
						<td class="break-words p-3">{formatAuthors(review.author, review.coAuthors)}</td>
						<td class="p-3">{review.model}</td>
						<td
							class="p-3 font-semibold tabular-nums text-ink"
							title={review.score.toLocaleString('sv-SE', { maximumFractionDigits: 15 })}
							>{number(review.score)}<span class="block text-xs font-normal text-muted">av 5</span
							></td
						>
						<td class="p-3 text-ink"><RatingMug rating={review.rating} /></td>
						<td class="p-3 tabular-nums"
							>{#if review.remaining === null}Högsta betyg{:else}{review.remaining < 0.001
									? '<0,001'
									: number(review.remaining)}<span class="block text-xs text-muted"
									>till {review.nextRating}/3</span
								>{/if}</td
						>
						<td class="p-3 tabular-nums" data-metric={selectedMetric}
							>{metricValue(review) === undefined ? '–' : `${number(metricValue(review)!)} / 5`}</td
						>
						<td class="p-3"
							>{review.favorite === undefined ? 'Ej angivet' : review.favorite ? 'Ja' : 'Nej'}</td
						>
						<td class="p-3 tabular-nums"
							>{review.repurchasePotential === undefined
								? 'Ej angivet'
								: `${review.repurchasePotential}/5`}</td
						>
					</tr>
				{:else}<tr
						><td colspan="9" class="p-6 text-center text-muted">Inga recensioner att visa.</td></tr
					>{/each}
			</tbody>
		</table>
	</div>
</section>
