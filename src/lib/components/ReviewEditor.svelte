<script lang="ts">
	import GitHubConnection from '#lib/components/GitHubConnection.svelte';
	import RatingMug from '#lib/components/RatingMug.svelte';
	import { publicationMessage } from '#lib/utils/github-review-automerge.js';
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import FileUp from '@lucide/svelte/icons/file-up';
	import Plus from '@lucide/svelte/icons/plus';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ImageIcon from '@lucide/svelte/icons/image';
	import Star from '@lucide/svelte/icons/star';
	import ClipboardList from '@lucide/svelte/icons/clipboard-list';
	import Send from '@lucide/svelte/icons/send';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import { getBasePath } from '#lib/utils/site-paths.js';
	import ImagePositionEditor from '#lib/components/ImagePositionEditor.svelte';
	import DrinkAmountFields from '#lib/components/DrinkAmountFields.svelte';
	import DecimalInput from '#lib/components/DecimalInput.svelte';
	import NutrientInput from '#lib/components/NutrientInput.svelte';
	import ContainerSelect from '#lib/components/ContainerSelect.svelte';
	import AutomaticField from '#lib/components/AutomaticField.svelte';
	import HelpTip from '#lib/components/HelpTip.svelte';
	import RatingInputs from '#lib/components/RatingInputs.svelte';
	import {
		SERVING_METHODS,
		SERVING_TEMPERATURES,
		SODA_RATING_METRICS,
		TASTING_PROFILE_METRICS,
		TASTING_RATING_METRICS,
		TASTING_OTHER_METRICS,
		TASTING_VALUE_METRIC,
		TASTING_MIN_RATING,
		TASTING_REPURCHASE_POTENTIAL_LABELS,
		ADDITIONAL_VENUE_RATING_KEYS,
		LEGACY_VENUE_RATING_METRICS,
		TASTING_VENUE_RATING_METRICS,
		VENUE_RATING_METRICS,
		REPURCHASE_POTENTIAL_LABELS
	} from '#lib/review-metadata.js';
	import { previousSlugsForEdit } from '#lib/content/review-slugs.js';
	import { validateReview } from '#lib/content/validation.js';
	import { prepareReviewSubmission, submissionKey } from '#lib/content/submission.js';
	import {
		createGitHubClient,
		createReviewPublication,
		publishReview,
		loadCurrentGitHubReview,
		publicationCompareUrl,
		type ReviewPublication
	} from '#lib/utils/github-reviews.js';
	import {
		suggestBrand,
		suggestContainer,
		suggestIce,
		suggestReviewSlug,
		suggestSodaId,
		suggestionValue
	} from '#lib/utils/review-suggestions.js';
	import { nutrientAmounts, suggestDrinkTypes } from '#lib/utils/drink-facts.js';
	import { isSodaReview, reviewDisplayName, sodaScore, tastingScore } from '#lib/content/soda.js';
	import { fullSodaName, normalizeSodaName } from '#lib/utils/review-name.js';
	import { priceGuidance } from '#lib/utils/price-guidance.js';
	import { formatBeerPrice } from '#lib/utils/price.js';
	import { ratingFromAverage } from '#lib/utils/ratings.js';
	import { decodeReviewImage } from '#lib/utils/image-upload.js';
	import { encodeReviewWebp } from '#lib/utils/image-encode.js';
	import type {
		DrinkContainer,
		SodaRatingValues,
		SodaTasting,
		VenueRatingValues,
		ReviewContent
	} from '#lib/types/bar-review.js';
	import type { ReviewEditorData } from '#lib/types/review-editor.js';
	let { data, wizard: initialWizard = true }: { data: ReviewEditorData; wizard?: boolean } =
		$props();
	let wizard = $state(untrack(() => initialWizard));
	// File selection and GitHub actions need their browser handlers before accepting input.
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	let toolsOpen = $state(false);
	const steps = ['Bild', 'Data', 'Smak', 'Skicka recension'];
	const stepIcons = [ImageIcon, ClipboardList, Star, Send];
	let step = $state(0);
	let editorForm: HTMLFormElement;
	async function goToStep(next: number) {
		step = next;
		await tick();
		const heading = editorForm.querySelector<HTMLElement>(`[data-step="${step}"] h2`);
		heading?.focus();
		heading?.scrollIntoView({ block: 'start' });
	}
	function revealInvalidField(field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
		let parent = field.parentElement;
		while (parent && parent !== editorForm) {
			if (parent instanceof HTMLDetailsElement) parent.open = true;
			parent = parent.parentElement;
		}
		field.closest('[role="radiogroup"]')?.scrollIntoView({ block: 'center' });
		field.focus();
		field.reportValidity();
	}
	function validateImage() {
		imageError = imageBusy
			? 'Vänta tills bilden är klar.'
			: !image && !existingReview
				? 'Välj en bild till recensionen.'
				: imageError;
		return !imageBusy && (!!existingReview || !!image) && !imageError;
	}
	function nextStep() {
		if (step === 0 && !validateImage()) return;
		const section = editorForm.querySelector(`[data-step="${step}"]`);
		const invalid = section?.querySelector<
			HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
		>('input:invalid, select:invalid, textarea:invalid');
		if (invalid) {
			revealInvalidField(invalid);
			return;
		}
		void goToStep(Math.min(steps.length - 1, step + 1));
	}
	let selectedReview = $state('');
	let importedReview = $state<ReviewContent>();
	let reviewFileInput: HTMLInputElement;
	let importError = $state('');
	let importSelection = 0;
	const existingReview = $derived(
		importedReview ?? data.reviews.find((product) => product.slug === selectedReview)
	);
	let referenceSlug = $state('');
	let referenceSearch = $state('');
	const referenceReviews = $derived(
		data.reviews.filter(({ slug }) => slug !== existingReview?.slug)
	);
	const referenceReview = $derived(referenceReviews.find(({ slug }) => slug === referenceSlug));
	const referenceQuery = $derived(normalizeSodaName(referenceSearch));
	const referenceMatches = $derived.by(() => {
		if (!referenceQuery) return referenceReviews;
		const terms = referenceQuery.split(' ');
		return referenceReviews.filter((review) => {
			const name = normalizeSodaName(
				[reviewDisplayName(review), review.author, ...(review.coAuthors ?? [])].join(' ')
			);
			return terms.every((term) => name.includes(term));
		});
	});
	const referencePrice = $derived(formatBeerPrice(referenceReview?.beerPriceKr) ?? undefined);
	const referenceTasting = $derived(referenceReview?.sodaTasting);
	const referenceLegacy = $derived(referenceReview?.sodaRatings);
	let copyFields = $state<string[]>([]);
	let copyNotice = $state('');
	let sodaRatings = $state<SodaRatingValues>();
	const minimumRating = $derived(sodaRatings ? 0 : TASTING_MIN_RATING);
	const repurchaseLabels = $derived(
		sodaRatings ? REPURCHASE_POTENTIAL_LABELS : TASTING_REPURCHASE_POTENTIAL_LABELS
	);
	let favorite = $state(false);
	let repurchasePotential = $state<number>();
	let repurchaseElement: HTMLSelectElement;
	$effect(() => {
		repurchaseElement?.setCustomValidity(
			validRating(repurchasePotential) ? '' : `Välj återköpspotential från ${minimumRating} till 5.`
		);
	});
	let title = $state('');
	let publishOn = $state('');
	let changeUrl = $state(false);
	let customSlug = $state('');
	const brands = $derived([
		...new Set(data.reviews.flatMap(({ beerBrand }) => (beerBrand ? [beerBrand] : [])))
	]);
	const authors = $derived([
		...new Set([
			'Anton',
			...data.reviews.flatMap((review) => [review.author, ...(review.coAuthors ?? [])])
		])
	]);
	let energyOverride = $state<boolean | null>();
	let caffeineMgPer100Ml = $state<number>();
	let caffeineMgPerContainer = $state<number>();
	let carbohydrateGPer100Ml = $state<number>();
	let carbohydrateGPerContainer = $state<number>();
	let proteinGPer100Ml = $state<number>();
	let proteinGPerContainer = $state<number>();
	let isElectrolyteDrink = $state<boolean>();
	let proteinOverride = $state<boolean | null>();
	let sugarOverride = $state<ReviewContent['sugarType'] | null>();
	let loadedSources = $state<Record<string, string | undefined>>({});
	let servingMethods = $state<NonNullable<ReviewContent['servingMethods']>>([]);
	let servingTemperature = $state<ReviewContent['servingTemperature']>();
	let iceOverride = $state<boolean | null>();
	const temperatureRequired = $derived(
		!existingReview || existingReview.servingTemperature !== undefined
	);
	const iceRequired = $derived(!existingReview || existingReview.servedWithIce !== undefined);
	const nutritionSource = $derived(
		JSON.stringify([carbohydrateGPer100Ml, carbohydrateGPerContainer])
	);
	const caffeineSource = $derived(JSON.stringify([caffeineMgPer100Ml, caffeineMgPerContainer]));
	const proteinSource = $derived(JSON.stringify([proteinGPer100Ml, proteinGPerContainer]));
	const servingSource = $derived(JSON.stringify(servingMethods));
	const servedWithIce = $derived(
		suggestionValue(suggestIce(servingMethods), iceOverride, loadedSources.ice, servingSource) ??
			undefined
	);
	function isAutomatic(key: string, override: unknown, source: string) {
		return (
			override === undefined || (loadedSources[key] !== undefined && loadedSources[key] !== source)
		);
	}
	let brandOverride = $state<string>();
	const brand = $derived(
		suggestionValue(
			suggestBrand(title, brands, data.reviews),
			brandOverride,
			loadedSources.brand,
			title
		)
	);
	const sodaId = $derived(existingReview?.sodaId ?? suggestSodaId(title, brand, data.reviews));
	let suggestedAuthor = $state('Anton');
	let authorOverride = $state<string>();
	const author = $derived(authorOverride ?? suggestedAuthor);
	const suggestedSlug = $derived(suggestReviewSlug(title, brand, author));
	const slug = $derived(existingReview ? customSlug : customSlug || suggestedSlug);
	let githubBaseline = $state<ReviewContent>();
	const baseline = $derived(
		githubBaseline ?? data.reviews.find((item) => item.slug === existingReview?.slug)
	);
	const filename = $derived(`${slug}.json`);
	let volumeMl = $state<number>();
	let volumeRevision = $state(0);
	let containerOverride = $state<DrinkContainer | null>();
	const container = $derived(
		suggestionValue(
			suggestContainer(volumeMl),
			containerOverride,
			loadedSources.container,
			String(volumeMl)
		) ?? undefined
	);
	let customContainer = $state<string>();
	let description = $state('');
	let location = $state('');
	let price = $state<number>();
	let isOnSale = $state(false);
	let isKioskPrice = $state(false);
	const suggestedTypes = $derived(
		suggestDrinkTypes({
			caffeineMgPer100Ml,
			caffeineMgPerContainer,
			carbohydrateGPer100Ml,
			carbohydrateGPerContainer,
			proteinGPer100Ml,
			proteinGPerContainer
		})
	);
	const isEnergyDrink = $derived(
		suggestionValue(
			suggestedTypes.isEnergyDrink,
			energyOverride,
			loadedSources.energy,
			caffeineSource
		) ?? false
	);
	const isProteinDrink = $derived(
		suggestionValue(
			suggestedTypes.isProteinDrink,
			proteinOverride,
			loadedSources.protein,
			proteinSource
		) ?? false
	);
	const sugarType = $derived(
		suggestionValue(
			suggestedTypes.sugarType ?? 'sugar-free',
			sugarOverride,
			loadedSources.sugar,
			nutritionSource
		) ?? undefined
	);
	function useAutomaticTypes() {
		loadedSources.energy = undefined;
		loadedSources.protein = undefined;
		loadedSources.sugar = undefined;
		energyOverride = undefined;
		proteinOverride = undefined;
		sugarOverride = undefined;
	}
	let reviewRevision = $state(0);
	const copyOptions = $derived.by(() => {
		const source = referenceReview;
		if (!source) return [];
		const caffeine = nutrientAmounts(
			source.caffeineMgPer100Ml,
			source.caffeineMgPerContainer,
			source.volumeMl
		).per100Ml;
		const carbohydrates = nutrientAmounts(
			source.carbohydrateGPer100Ml,
			source.carbohydrateGPerContainer,
			source.volumeMl
		).per100Ml;
		const protein = nutrientAmounts(
			source.proteinGPer100Ml,
			source.proteinGPerContainer,
			source.volumeMl
		).per100Ml;
		return [
			{
				label: 'Märke',
				available: !!source.beerBrand,
				defaultChecked: true,
				apply: () => {
					brandOverride = source.beerBrand;
					loadedSources.brand = undefined;
				}
			},
			{
				label: 'Volym',
				available: source.volumeMl !== undefined,
				defaultChecked: true,
				apply: () => {
					volumeMl = source.volumeMl;
					volumeRevision++;
				}
			},
			{
				label: 'Förpackning',
				available: source.container !== undefined,
				defaultChecked: true,
				apply: () => {
					containerOverride = source.container;
					customContainer = source.customContainer;
					loadedSources.container = undefined;
				}
			},
			{
				label: 'Koffein per 100 ml',
				available: caffeine !== undefined,
				defaultChecked: false,
				apply: () => {
					caffeineMgPer100Ml = caffeine;
					caffeineMgPerContainer = undefined;
				}
			},
			{
				label: 'Kolhydrater per 100 ml',
				available: carbohydrates !== undefined,
				defaultChecked: false,
				apply: () => {
					carbohydrateGPer100Ml = carbohydrates;
					carbohydrateGPerContainer = undefined;
				}
			},
			{
				label: 'Protein per 100 ml',
				available: protein !== undefined,
				defaultChecked: false,
				apply: () => {
					proteinGPer100Ml = protein;
					proteinGPerContainer = undefined;
				}
			}
		].filter(({ available }) => available);
	});
	function selectReference(slug: string) {
		referenceSlug = slug;
		copyFields = copyOptions
			.filter(({ defaultChecked }) => defaultChecked)
			.map(({ label }) => label);
		copyNotice = '';
	}
	function copyProductFacts() {
		const selected = copyOptions.filter(({ label }) => copyFields.includes(label));
		for (const { apply } of selected) apply();
		copyNotice = selected.length ? 'Valda produktuppgifter har kopierats.' : '';
	}
	let latitude = $state<number>();
	let longitude = $state<number>();
	let rateVenue = $state(false);
	const guidance = $derived(
		priceGuidance(
			price,
			volumeMl,
			rateVenue || !!existingReview?.isHappyHourPrice,
			data.reviews,
			existingReview?.slug
		)
	);
	let tastingProfile = $state<Partial<SodaTasting['profile']>>({});
	let tastingRatings = $state<Partial<SodaTasting['ratings']>>({});
	let tastingExtras = $state<Partial<SodaTasting['extras']>>({});
	let hasLegacySuitability = $state(false);
	const legacyMetrics = $derived(
		SODA_RATING_METRICS.filter(({ key }) => key !== 'mouthfeelMatch' || hasLegacySuitability)
	);
	function validRating(value: number | undefined): value is number {
		return value !== undefined && Number.isInteger(value) && value >= minimumRating && value <= 5;
	}
	const previewScore = $derived.by(() => {
		if (sodaRatings) {
			return legacyMetrics.every(({ key }) => validRating(sodaRatings?.[key]))
				? sodaScore(sodaRatings)
				: undefined;
		}
		return TASTING_RATING_METRICS.every(({ key }) => validRating(tastingRatings[key])) &&
			validRating(tastingExtras.value)
			? tastingScore(tastingRatings as SodaTasting['ratings'], tastingExtras.value)
			: undefined;
	});
	const previewRating = $derived(
		previewScore === undefined ? undefined : ratingFromAverage(previewScore)
	);
	const defaultVenueRatings = Object.fromEntries(
		LEGACY_VENUE_RATING_METRICS.map(({ key }) => [key, 3])
	) as VenueRatingValues;
	let venueRatings = $state<Partial<VenueRatingValues>>({ ...defaultVenueRatings });
	let includeAdditionalVenueRatings = $state(true);
	const venueMetrics = $derived(
		(sodaRatings ? VENUE_RATING_METRICS : TASTING_VENUE_RATING_METRICS).filter(
			({ key }) =>
				includeAdditionalVenueRatings ||
				!ADDITIONAL_VENUE_RATING_KEYS.some((additional) => additional === key)
		)
	);
	let image = $state<Blob>();
	let preview = $state('');
	let imageFocusX = $state(50);
	let imageFocusY = $state(50);
	let imageZoom = $state(1);
	const previewSrc = $derived(
		preview ||
			(existingReview && data.reviews.some(({ image }) => image === existingReview.image)
				? `${getBasePath()}/images/${existingReview.image}`
				: '')
	);
	let imageBusy = $state(false);
	let imageError = $state('');
	let error = $state('');
	let notice = $state('');
	let selection = 0;
	let imageVersion = $state('');
	const imageName = $derived(
		image && existingReview
			? `${slug}-${imageVersion}.webp`
			: (existingReview?.image ?? `${slug}.webp`)
	);
	let githubAccount = $state('');
	let tokenExpiry = $state('');
	let reportedExpiry = $state(false);
	let connectedToken = '';
	let connecting = $state(false);
	let publishing = $state(false);
	let publication = $state<ReviewPublication>();
	let publicationUrl = $state('');
	let comparisonUrl = $state('');
	let publicationProgress = $state('');
	let githubError = $state('');
	let githubController: AbortController | undefined;
	let githubGeneration = 0;
	function disconnectGitHub() {
		githubGeneration++;
		githubController?.abort();
		githubController = undefined;
		connectedToken = '';
		githubAccount = '';
		connecting = false;
		publishing = false;
		githubError = '';
	}
	function connected(login: string, firstName: string | undefined, credential: string) {
		githubController = new AbortController();
		githubError = '';
		githubAccount = login;
		connectedToken = credential;
		suggestedAuthor = firstName ?? '';
	}
	const inputClass = 'field mt-2';
	const panelClass = 'glass-panel space-y-5 p-3 sm:p-7';
	const sectionClass = $derived(wizard ? 'space-y-5 p-3 sm:p-7' : panelClass);
	onDestroy(() => {
		disconnectGitHub();
		selection++;
		importSelection++;
		if (preview) URL.revokeObjectURL(preview);
	});
	async function selectImage(event: Event) {
		const current = ++selection;
		const file = (event.target as HTMLInputElement).files?.[0];
		if (preview) URL.revokeObjectURL(preview);
		preview = '';
		image = undefined;
		imageError = '';
		notice = '';
		imageBusy = !!file;
		if (!file) return;
		try {
			const bitmap = await decodeReviewImage(file);
			let blob: Blob | null = null;
			try {
				if (current !== selection) return;
				const canvas = document.createElement('canvas');
				const context = canvas.getContext('2d');
				if (!context) throw new Error('Bilden kunde inte behandlas.');
				let scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
				while (true) {
					canvas.width = Math.max(1, Math.round(bitmap.width * scale));
					canvas.height = Math.max(1, Math.round(bitmap.height * scale));
					context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
					for (const quality of [0.82, 0.7, 0.6]) {
						blob = await encodeReviewWebp(canvas, quality);
						if (current !== selection) return;
						if (blob.size <= 500 * 1024) break;
					}
					if (blob && blob.size <= 500 * 1024) break;
					if (Math.max(canvas.width, canvas.height) <= 128)
						throw new Error('Bilden kunde inte komprimeras. Välj en annan bild.');
					scale *= 0.8;
				}
			} finally {
				bitmap.close();
			}
			if (!blob || current !== selection) return;
			imageVersion = Date.now().toString();
			image = blob;
			preview = URL.createObjectURL(blob);
		} catch (cause) {
			if (current === selection)
				imageError =
					cause instanceof Error && !(cause instanceof DOMException)
						? cause.message
						: 'Bilden kunde inte läsas. Välj en giltig JPEG-, PNG-, WebP-, HEIC- eller HEIF-bild.';
		} finally {
			if (current === selection) imageBusy = false;
		}
	}
	function download(blob: Blob, filename: string) {
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = filename;
		document.body.append(link);
		link.click();
		link.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}
	async function importReview(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		const current = ++importSelection;
		importError = '';
		try {
			if (!file.name.endsWith('.json') || file.size > 256 * 1024)
				throw new Error('Välj en JSON-fil på högst 256 KiB.');
			const { rating: _rating, ...review } = validateReview(
				JSON.parse(await file.text()),
				file.name
			);
			if (!isSodaReview(review))
				throw new Error('Formuläret kan bara redigera läskrecensioner med läskbetyg.');
			if (current !== importSelection) return;
			selectedReview = '';
			importedReview = review;
			loadReview();
			notice = `Recensionen ${reviewDisplayName(review)} är inläst. Redigera och ladda ner den uppdaterade JSON-filen.`;
		} catch (cause) {
			if (current !== importSelection) return;
			importError =
				cause instanceof SyntaxError
					? 'Filen innehåller inte giltig JSON.'
					: cause instanceof Error && !(cause instanceof DOMException)
						? cause.message
						: 'Recensionen kunde inte läsas in.';
		}
	}
	function selectPublishedReview() {
		importSelection++;
		importedReview = undefined;
		importError = '';
		loadReview();
	}
	function startNewReview() {
		step = 0;
		selectedReview = '';
		selectPublishedReview();
	}
	async function reloadGitHubReview() {
		if (!existingReview || !connectedToken || connecting || publishing) return;
		const slug = existingReview.slug;
		const generation = githubGeneration;
		connecting = true;
		githubError = '';
		try {
			const review = await loadCurrentGitHubReview(
				createGitHubClient(connectedToken, githubController?.signal),
				slug
			);
			if (generation !== githubGeneration) return;
			importSelection++;
			selectedReview = '';
			importedReview = review;
			loadReview(review);
			notice =
				'Den aktuella recensionen från GitHub är inläst. Gör dina ändringar och skicka igen.';
		} catch (cause) {
			if (generation === githubGeneration)
				githubError =
					cause instanceof Error ? cause.message : 'Recensionen kunde inte laddas från GitHub.';
		} finally {
			if (generation === githubGeneration) connecting = false;
		}
	}
	function loadReview(baseline?: ReviewContent) {
		referenceSearch = '';
		selectReference('');
		changeUrl = false;
		githubBaseline = baseline;
		publication = undefined;
		publicationUrl = '';
		comparisonUrl = '';
		publicationProgress = '';
		githubError = '';
		reviewRevision++;
		volumeRevision++;
		const product = existingReview;
		loadedSources = {};
		if (!product) {
			imageFocusX = 50;
			imageFocusY = 50;
			imageZoom = 1;
			title = '';
			publishOn = '';
			customSlug = '';
			brandOverride = undefined;
			location = '';
			price = undefined;
			isOnSale = false;
			isKioskPrice = false;
			volumeMl = undefined;
			energyOverride = undefined;
			caffeineMgPer100Ml = undefined;
			caffeineMgPerContainer = undefined;
			carbohydrateGPer100Ml = undefined;
			carbohydrateGPerContainer = undefined;
			proteinGPer100Ml = undefined;
			proteinGPerContainer = undefined;
			proteinOverride = undefined;
			isElectrolyteDrink = undefined;
			sugarOverride = undefined;
			servingMethods = [];
			servingTemperature = undefined;
			iceOverride = undefined;
			latitude = undefined;
			longitude = undefined;
			authorOverride = undefined;
			if (!githubAccount) suggestedAuthor = 'Anton';
			containerOverride = undefined;
			customContainer = undefined;
			description = '';
			favorite = false;
			repurchasePotential = undefined;
			rateVenue = false;
			venueRatings = { ...defaultVenueRatings };
			includeAdditionalVenueRatings = true;
			sodaRatings = undefined;
			hasLegacySuitability = false;
			tastingProfile = {};
			tastingRatings = {};
			tastingExtras = {};
			image = undefined;
			if (preview) URL.revokeObjectURL(preview);
			preview = '';
			selection++;
			imageBusy = false;
			imageError = '';
			error = '';
			notice = '';
			return;
		}
		imageFocusX = product.imageFocusX ?? 50;
		imageFocusY = product.imageFocusY ?? 50;
		imageZoom = product.imageZoom ?? 1;
		title = product.title;
		publishOn = product.publishOn ?? '';
		customSlug = product.slug;
		brandOverride = product.beerBrand ?? '';
		location = product.location;
		price = product.beerPriceKr;
		isOnSale = product.isOnSale ?? false;
		isKioskPrice = product.isKioskPrice ?? false;
		energyOverride = product.isEnergyDrink ?? null;
		caffeineMgPer100Ml = product.caffeineMgPer100Ml;
		caffeineMgPerContainer = product.caffeineMgPerContainer;
		carbohydrateGPer100Ml = product.carbohydrateGPer100Ml;
		carbohydrateGPerContainer = product.carbohydrateGPerContainer;
		proteinGPer100Ml = product.proteinGPer100Ml;
		proteinGPerContainer = product.proteinGPerContainer;
		proteinOverride = product.isProteinDrink ?? null;
		isElectrolyteDrink = product.isElectrolyteDrink;
		sugarOverride = product.sugarType ?? null;
		servingMethods = [...(product.servingMethods ?? [])];
		servingTemperature = product.servingTemperature;
		iceOverride = product.servedWithIce ?? null;
		latitude = product.latitude;
		longitude = product.longitude;
		authorOverride = product.author;
		containerOverride = product.container ?? null;
		customContainer = product.customContainer;
		volumeMl = product.volumeMl;
		description = product.description;
		favorite = product.favorite ?? false;
		repurchasePotential = product.repurchasePotential;
		sodaRatings = product.sodaRatings && { ...product.sodaRatings };
		hasLegacySuitability = product.sodaRatings?.mouthfeelMatch !== undefined;
		tastingProfile = { ...product.sodaTasting?.profile };
		tastingRatings = { ...product.sodaTasting?.ratings };
		tastingExtras = { ...product.sodaTasting?.extras };
		rateVenue = !!product.venueRatings;
		venueRatings = { ...(product.venueRatings ?? defaultVenueRatings) };
		includeAdditionalVenueRatings =
			!product.venueRatings ||
			ADDITIONAL_VENUE_RATING_KEYS.every((key) => product.venueRatings?.[key] !== undefined);
		loadedSources = {
			brand: product.beerBrand === undefined ? title : undefined,
			container: product.container === undefined ? String(volumeMl) : undefined,
			ice: product.servedWithIce === undefined ? JSON.stringify(servingMethods) : undefined,
			sugar:
				product.sugarType === undefined
					? JSON.stringify([carbohydrateGPer100Ml, carbohydrateGPerContainer])
					: undefined,
			energy:
				product.isEnergyDrink === undefined
					? JSON.stringify([caffeineMgPer100Ml, caffeineMgPerContainer])
					: undefined,
			protein:
				product.isProteinDrink === undefined
					? JSON.stringify([proteinGPer100Ml, proteinGPerContainer])
					: undefined
		};
		image = undefined;
		if (preview) URL.revokeObjectURL(preview);
		preview = '';
		selection++;
		imageBusy = false;
		imageError = '';
		error = '';
		notice = '';
		if (wizard) step = 0;
	}
	async function prepareSubmission() {
		if (!validateImage()) {
			await goToStep(0);
			editorForm.querySelector<HTMLInputElement>('#image')?.focus();
			return;
		}
		const invalid = editorForm.querySelector<
			HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
		>('input:invalid, select:invalid, textarea:invalid');
		if (invalid) {
			publishing = false;
			if (wizard) {
				const section = invalid.closest<HTMLElement>('[data-step]');
				await goToStep(Number(section?.dataset.step ?? 0));
			}
			revealInvalidField(invalid);
			return;
		}
		if ((!image && !existingReview) || imageBusy)
			throw new Error('Välj en bild och vänta tills den är klar.');
		if (data.existingSlugs.includes(slug.toLowerCase()) && slug !== existingReview?.slug)
			throw new Error('Denna slug används redan. Välj en annan.');
		return prepareReviewSubmission(buildReview(), {
			image,
			baseline,
			editing: !!existingReview
		});
	}
	function buildReview(): ReviewContent {
		const now = new Date().toISOString();
		const source = baseline ?? existingReview;
		const previousSlugs = source && previousSlugsForEdit(source, slug);
		return {
			title: title.trim(),
			...(sodaId ? { sodaId } : {}),
			slug,
			...(previousSlugs ? { previousSlugs } : {}),
			image: imageName,
			location: location.trim(),
			createdAt: existingReview?.createdAt ?? now,
			...(publishOn ? { publishOn } : {}),
			updatedAt: now,
			author: author.trim(),
			description: description.trim(),
			favorite,
			...(existingReview?.recommended !== undefined
				? { recommended: existingReview.recommended }
				: {}),
			...(repurchasePotential !== undefined ? { repurchasePotential } : {}),
			...(sodaRatings
				? { sodaRatings: { ...sodaRatings } }
				: {
						sodaTasting: {
							profile: { ...tastingProfile } as SodaTasting['profile'],
							ratings: { ...tastingRatings } as SodaTasting['ratings'],
							extras: { ...tastingExtras } as SodaTasting['extras']
						}
					}),
			...(container ? { container } : {}),
			...(container === 'Annan' && customContainer !== undefined
				? { customContainer: customContainer.trim() }
				: {}),
			...(volumeMl !== undefined ? { volumeMl } : {}),
			...(rateVenue ? { venueRatings: { ...venueRatings } as VenueRatingValues } : {}),
			...(existingReview?.coAuthors ? { coAuthors: existingReview.coAuthors } : {}),
			...(typeof energyOverride === 'boolean' || isEnergyDrink ? { isEnergyDrink } : {}),
			...(typeof proteinOverride === 'boolean' || isProteinDrink ? { isProteinDrink } : {}),
			...(isElectrolyteDrink !== undefined ? { isElectrolyteDrink } : {}),
			...(sugarType ? { sugarType } : {}),
			...(servingMethods.length ? { servingMethods: [...servingMethods] } : {}),
			...(servingTemperature ? { servingTemperature } : {}),
			...(servedWithIce !== undefined ? { servedWithIce } : {}),
			...(caffeineMgPer100Ml !== undefined ? { caffeineMgPer100Ml } : {}),
			...(caffeineMgPerContainer !== undefined ? { caffeineMgPerContainer } : {}),
			...(carbohydrateGPer100Ml !== undefined ? { carbohydrateGPer100Ml } : {}),
			...(carbohydrateGPerContainer !== undefined ? { carbohydrateGPerContainer } : {}),
			...(proteinGPer100Ml !== undefined ? { proteinGPer100Ml } : {}),
			...(proteinGPerContainer !== undefined ? { proteinGPerContainer } : {}),
			...(brand.trim() ? { beerBrand: brand.trim() } : {}),
			...(price !== undefined ? { beerPriceKr: price } : {}),
			...(isOnSale || existingReview?.isOnSale !== undefined ? { isOnSale } : {}),
			...(isKioskPrice || existingReview?.isKioskPrice !== undefined ? { isKioskPrice } : {}),
			...(latitude !== undefined ? { latitude } : {}),
			...(longitude !== undefined ? { longitude } : {}),
			imageFocusX,
			imageFocusY,
			imageZoom,
			...(existingReview?.isHappyHourPrice !== undefined
				? { isHappyHourPrice: existingReview.isHappyHourPrice }
				: {})
		};
	}
	const publicationMatchesForm = $derived(
		!!publication &&
			publication.input.image === image &&
			submissionKey(publication.input) ===
				submissionKey({ review: buildReview(), json: '', editing: !!existingReview })
	);
	async function exportReview(event: SubmitEvent) {
		event.preventDefault();
		if (publishing || connecting) return;
		if (wizard && step < steps.length - 1) {
			nextStep();
			return;
		}
		const sendToGitHub = (event.submitter as HTMLButtonElement | null)?.value !== 'download';
		error = '';
		notice = '';
		if (sendToGitHub && !connectedToken) {
			githubError = 'Anslut till GitHub innan du skickar recensionen, eller ladda ner filerna.';
			return;
		}
		const generation = githubGeneration;
		// Lock the form before asynchronous validation/formatting snapshots its values.
		if (sendToGitHub) publishing = true;
		try {
			const input = await prepareSubmission();
			if (!input) return;
			if (!sendToGitHub) {
				download(new Blob([input.json], { type: 'application/json' }), `${input.review.slug}.json`);
				notice = image
					? `JSON-filen är klar. Ladda också ner bilden ${imageName}.`
					: 'JSON-filen är klar. Den befintliga bilden används.';
				return;
			}
			if (generation !== githubGeneration) return;
			githubError = '';
			if (
				!publication ||
				submissionKey(publication.input) !== submissionKey(input) ||
				publication.input.image !== input.image
			) {
				publication = createReviewPublication(input);
				publicationUrl = '';
				comparisonUrl = '';
			}
			const job = publication;
			const url = await publishReview(
				createGitHubClient(connectedToken, githubController?.signal),
				job,
				(message) => {
					if (generation === githubGeneration) publicationProgress = message;
				},
				githubAccount,
				data.imageReferences
			);
			if (generation === githubGeneration) {
				publicationUrl = url;
				publicationProgress = publicationMessage(job);
			}
		} catch (cause) {
			if (generation !== githubGeneration) return;
			error = cause instanceof Error ? cause.message : 'Recensionen kunde inte skickas.';
			if (sendToGitHub) {
				publicationProgress = '';
				// Also expose the comparison link when branch creation had an uncertain response.
				if (publication?.commitSha) comparisonUrl = publicationCompareUrl(publication);
			}
		} finally {
			if (generation === githubGeneration) publishing = false;
		}
	}
</script>

{#snippet connection()}
	<GitHubConnection
		account={githubAccount}
		bind:expiresOn={tokenExpiry}
		bind:reported={reportedExpiry}
		getToken={() => connectedToken}
		bind:connecting
		onconnect={connected}
		ondisconnect={disconnectGitHub}
	/>
{/snippet}

<section class="page-shell space-y-6" inert={!ready}>
	<header class="space-y-3">
		<div class="flex items-center justify-between gap-4">
			<h1 class="text-xl font-semibold tracking-tight sm:text-2xl">
				{existingReview ? 'Redigera recension' : 'Skapa recension'}
			</h1>
			<button
				type="button"
				aria-expanded={toolsOpen}
				aria-controls="review-tools"
				disabled={publishing || connecting}
				onclick={() => (toolsOpen = !toolsOpen)}
				class="inline-flex min-h-11 shrink-0 items-center gap-2 px-2 text-sm text-secondary hover:text-ink disabled:opacity-60"
				>Verktyg<ChevronDown
					size={16}
					aria-hidden="true"
					class={toolsOpen ? 'rotate-180' : ''}
				/></button
			>
		</div>
		<div
			id="review-tools"
			hidden={!toolsOpen}
			class="space-y-4 rounded-2xl border border-line bg-surface-raised/40 p-4 sm:p-5"
		>
			<div
				role="group"
				aria-label="Visningsläge"
				class="inline-flex shrink-0 rounded-2xl border border-line bg-surface-raised p-1"
			>
				<button
					type="button"
					aria-label="Skapa steg för steg"
					aria-pressed={wizard}
					disabled={publishing || connecting}
					onclick={() => (wizard = true)}
					class="min-h-11 flex-1 whitespace-nowrap rounded-xl px-3 text-xs font-semibold transition-colors sm:px-4 sm:text-sm disabled:opacity-60 {wizard
						? 'bg-accent-soft text-accent'
						: 'text-muted hover:text-ink'}">Steg för steg</button
				>
				<button
					type="button"
					aria-label="Visa hela formuläret"
					aria-pressed={!wizard}
					disabled={publishing || connecting}
					onclick={() => (wizard = false)}
					class="min-h-11 flex-1 whitespace-nowrap rounded-xl px-3 text-xs font-semibold transition-colors sm:px-4 sm:text-sm disabled:opacity-60 {!wizard
						? 'bg-accent-soft text-accent'
						: 'text-muted hover:text-ink'}">Hela formuläret</button
				>
			</div>
			<div class="space-y-3">
				<div class="grid items-end gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
					{#if data.reviews.length}
						<label class="block min-w-0 text-sm font-medium text-secondary" for="existing-product"
							>Redigera en befintlig recension
							<select
								id="existing-product"
								disabled={publishing || connecting}
								bind:value={selectedReview}
								onchange={selectPublishedReview}
								class="field mt-2 text-ink"
							>
								<option value="">Ny recension</option>
								{#each data.reviews as product}<option value={product.slug}
										>{reviewDisplayName(product)} – {product.author}</option
									>{/each}
							</select>
						</label>
					{/if}
					<div class="flex flex-wrap items-center gap-2">
						<button
							type="button"
							disabled={publishing || connecting}
							onclick={() => reviewFileInput.click()}
							class="btn btn-secondary"
							><FileUp size={18} aria-hidden="true" />Ladda in recension från JSON</button
						>
						{#if existingReview}<button
								type="button"
								disabled={publishing || connecting}
								onclick={startNewReview}
								class="btn btn-secondary"
								><Plus size={18} aria-hidden="true" />Skapa ny recension</button
							>{/if}
						<input
							disabled={publishing || connecting}
							bind:this={reviewFileInput}
							type="file"
							accept=".json,application/json"
							aria-label="Recensionens JSON-fil"
							onchange={importReview}
							class="hidden"
						/>
					</div>
				</div>
				{#if importError}<p role="alert" class="text-sm text-accent">{importError}</p>{/if}
				{#if importedReview}<p class="break-words text-sm text-secondary">
						Inläst fil: {importedReview.slug}.json
					</p>{/if}
			</div>
			<div class="grid gap-x-6 border-t border-line pt-2 sm:grid-cols-[minmax(0,1fr)_auto]">
				<details class="min-w-0 space-y-3 text-sm text-muted">
					<summary class="min-h-11 cursor-pointer py-3 text-secondary hover:text-ink"
						>Hjälp med formuläret</summary
					>
					<p class="text-sm text-muted">
						Ladda in en tidigare sparad JSON-fil eller välj en publicerad recension nedan.
					</p>
					<p class="text-sm text-muted">
						Formuläret och bilderna behandlas i din webbläsare. Bara när du skickar en PR överförs
						recensionen till GitHub. Formuläret sparas inte när du lämnar sidan.
					</p>
					<p class="text-sm text-muted">
						Välj en JPEG-, PNG-, WebP-, HEIC- eller HEIF-bild på högst 10 MiB. Bilden roteras,
						skalas till högst 1 600 pixlar och komprimeras till WebP på högst 500 KiB. Originalets
						metadata, inklusive GPS-position, tas bort.
					</p>
					<p id="image-position-help" class="text-sm text-muted">
						Dra bilden för att justera utsnittet som visas i recensionen och på recensionskortet. Du
						kan också använda piltangenterna när bilden är markerad, och hålla Skift för större
						steg. Zooma för att kunna flytta bilden mer. Originalbilden behålls.
					</p>
					<p class="text-sm text-muted">Markdown för rubriker, listor och fetstil går bra.</p>
					<p class="text-sm text-muted">
						Hur drack du drycken? Kombinera till exempel Glas och Sugrör. Förpackning är vad drycken
						såldes i.
					</p>
					<p class="text-sm text-muted">
						Välj Elektrolytdryck enligt etiketten. Det kan kombineras med övriga dryckstyper.
					</p>
					<p class="text-sm text-muted">
						Dryckstyp fylls i automatiskt: koffein över 0 ger Energidryck, protein över 0 ger
						Proteindryck och kolhydrater över 0 föreslår Sockrad. 0 g kolhydrater föreslår
						Sockerfri. Tomma kolhydratvärden föreslår Sockerfri. Du kan ändra valen enligt
						etiketten; koffein finns även i vanlig läsk och kolhydrater är inte alltid socker.
					</p>
					<p>
						Välj volym innan du byter mellan näringsvärden per 100 ml och per förpackning. Utan
						volym kan värdet inte räknas om.
					</p>
				</details>
				<p class="text-xs text-muted sm:py-3">Formuläret sparas inte när du lämnar sidan.</p>
			</div>
		</div>
	</header>
	<noscript><p>Aktivera JavaScript för att skapa och ladda ner recensioner.</p></noscript>
	{#if wizard}
		<nav
			aria-label="Recensionens steg"
			class="grid w-fit max-w-full grid-cols-2 items-center gap-2 rounded-3xl bg-surface/95 p-3 sm:flex sm:flex-wrap"
		>
			{#each steps as label, index}
				{@const Icon = stepIcons[index]}
				<button
					type="button"
					aria-label={`${index + 1}. ${label}`}
					aria-current={step === index ? 'step' : undefined}
					disabled={publishing || connecting}
					onclick={() => goToStep(index)}
					class="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition-colors sm:px-4 sm:text-sm disabled:cursor-not-allowed disabled:opacity-60 {step ===
					index
						? 'border-ember bg-ember text-white'
						: 'border-line bg-surface/80 text-secondary hover:bg-accent-soft hover:text-accent'}"
				>
					<Icon size={15} strokeWidth={1.75} aria-hidden="true" />{index + 1}. {index ===
					steps.length - 1
						? 'Skicka'
						: label}
				</button>
			{/each}
		</nav>
		<p role="status" class="sr-only">Steg {step + 1} av {steps.length}: {steps[step]}</p>
	{/if}
	<form bind:this={editorForm} onsubmit={exportReview} novalidate>
		<fieldset disabled={!ready || publishing || connecting} class="min-w-0">
			{#if referenceReviews.length && (!wizard || step === 1 || step === 2)}
				<details class="glass-panel mb-4 px-4 sm:px-5">
					<summary class="min-h-11 cursor-pointer py-3 font-semibold">
						Jämför med en tidigare recension{referenceReview
							? ` · ${reviewDisplayName(referenceReview)}`
							: ''}
					</summary>
					<div class="space-y-3 pb-4">
						<label class="block space-y-2" for="reference-search">
							<span>Sök recensioner</span>
							<input
								id="reference-search"
								type="search"
								class="field"
								placeholder="Namn, märke eller recensent"
								aria-controls="reference-review"
								bind:value={referenceSearch}
								onkeydown={(event) => {
									if (event.key === 'Enter') event.preventDefault();
								}}
							/>
						</label>
						<p role="status" class="text-sm text-secondary">
							{#if referenceQuery && referenceMatches.length === 0}
								Inga recensioner matchar sökningen.
							{:else if referenceQuery}
								{referenceMatches.length} {referenceMatches.length === 1 ? 'träff' : 'träffar'}
							{/if}
						</p>
						<label class="block" for="reference-review">Recension att jämföra med</label>
						<select
							id="reference-review"
							class="field"
							value={referenceSlug}
							onchange={(event) => selectReference(event.currentTarget.value)}
						>
							<option value="">Ingen jämförelse</option>
							{#if referenceReview && !referenceMatches.includes(referenceReview)}
								<optgroup label="Aktuell jämförelse">
									<option value={referenceReview.slug}
										>{reviewDisplayName(referenceReview)} – {referenceReview.author}</option
									>
								</optgroup>
							{/if}
							{#each referenceMatches as review (review.slug)}
								<option value={review.slug}>{reviewDisplayName(review)} – {review.author}</option>
							{/each}
						</select>
						{#if referenceReview}
							<p class="text-sm text-secondary">
								Tidigare poäng visas bredvid de betyg som går att jämföra.
								{#if referenceLegacy}Den valda recensionen använder skalan 0–5.{/if}
								{#if copyOptions.length}Kopiering ersätter de uppgifter du väljer nedan.{/if}
							</p>
							{#if copyOptions.length}
								<fieldset class="flex flex-wrap gap-x-5 gap-y-1">
									<legend class="font-semibold">Produktuppgifter att kopiera</legend>
									{#each copyOptions as { label } (label)}
										<label class="flex min-h-11 items-center gap-2 text-sm">
											<input
												type="checkbox"
												class="size-5 accent-ember"
												value={label}
												bind:group={copyFields}
											/>
											{label}
										</label>
									{/each}
								</fieldset>
								<button
									type="button"
									class="btn btn-secondary"
									disabled={!copyFields.length}
									onclick={copyProductFacts}
								>
									Kopiera produktuppgifter
								</button>
								<p role="status" class="text-sm text-secondary">{copyNotice}</p>
							{/if}
						{/if}
					</div>
				</details>
			{/if}
			<div class={wizard ? 'glass-panel' : 'space-y-6'}>
				<section class={sectionClass} data-step="0" hidden={wizard && step !== 0}>
					<h2 tabindex="-1" class="scroll-mt-32 text-xl font-semibold">Bild</h2>
					{#if !wizard || step === 0}
						<div class="space-y-2">
							{#if !githubAccount}
								<p class="text-sm text-secondary">
									Anslut för att fylla i ditt förnamn från GitHub.
									{#if wizard}Du kan också vänta till sista steget.{/if}
								</p>
							{/if}
							{@render connection()}
						</div>
					{/if}
					<label class="block" for="image"
						>Bild till recensionen<input
							id="image"
							type="file"
							accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
							onchange={selectImage}
							class={inputClass}
						/></label
					>
					{#if imageBusy}<p role="status">Behandlar bilden…</p>{/if}
					{#if imageError}<p role="alert" class="text-accent">{imageError}</p>{/if}
					{#if image}<p class="text-sm text-muted">
							Komprimerad bild: {Math.ceil(image.size / 1024)} KiB (WebP).
						</p>{/if}
					{#if importedReview && !previewSrc}<p class="text-sm text-muted">
							Välj bilden {importedReview.image} för att förhandsvisa den. Du kan behålla bildens filnamn
							när du laddar ner JSON-filen utan att välja en ny bild.
						</p>{/if}
					{#if previewSrc}
						<div class="space-y-4">
							<h3 class="font-semibold text-ink">Så visas bilden i recensionen</h3>
							<ImagePositionEditor
								src={previewSrc}
								bind:focusX={imageFocusX}
								bind:focusY={imageFocusY}
								zoom={imageZoom}
							/>
							<label class="block" for="image-zoom">
								Zoom: {Math.round(imageZoom * 100)} %
								<input
									id="image-zoom"
									type="range"
									min="1"
									max="3"
									step="0.05"
									bind:value={imageZoom}
									aria-describedby="image-position-help"
									class="mt-2 block w-full accent-ember"
								/>
							</label>
							<button
								type="button"
								class="rounded-full border border-line px-4 py-2 text-sm text-secondary"
								onclick={() => {
									imageFocusX = 50;
									imageFocusY = 50;
								}}>Centrera bilden</button
							>
							<button
								type="button"
								class="rounded-full border border-line px-4 py-2 text-sm text-secondary"
								onclick={() => {
									imageZoom = 1;
									imageFocusX = 50;
									imageFocusY = 50;
								}}>Återställ utsnitt</button
							>
						</div>
					{/if}
				</section>
				<section class={sectionClass} data-step="1" hidden={wizard && step !== 1}>
					<h2 tabindex="-1" class="scroll-mt-32 text-xl font-semibold">Data</h2>
					<p id="automatic-field-help" class="sr-only">Automatiskt förslag. Du kan ändra värdet.</p>
					<div
						class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-end sm:gap-x-3"
					>
						<AutomaticField
							active={isAutomatic('brand', brandOverride, title) && !!brand}
							field="Märke"
							kind="input"
						>
							<label for="brand"
								>Märke<input
									id="brand"
									required={!existingReview || !!existingReview.beerBrand}
									pattern=".*\S.*"
									data-automatic={isAutomatic('brand', brandOverride, title) && !!brand}
									aria-describedby={isAutomatic('brand', brandOverride, title) && !!brand
										? 'automatic-field-help'
										: undefined}
									maxlength="100"
									value={brand}
									oninput={(event) => {
										brandOverride = event.currentTarget.value;
										loadedSources.brand = undefined;
									}}
									list="review-brands"
									class={inputClass}
								/></label
							>
						</AutomaticField>
						<span
							aria-hidden="true"
							class="grid size-6 place-items-center justify-self-center rounded-full bg-accent-soft font-semibold leading-none text-accent sm:mb-2"
							>+</span
						>
						<div>
							<div class="flex items-center gap-1">
								<label for="title">Läskens namn / rubrik</label>
								<HelpTip
									label="Läskens namn"
									id="soda-name-help"
									text="Märke och namn visas tillsammans och används för filnamnet och för att länka recensioner av samma läsk."
								/>
							</div>
							<input
								id="title"
								required
								aria-describedby="soda-name-help"
								maxlength="200"
								bind:value={title}
								class={inputClass}
								placeholder="Till exempel Hallonsoda"
							/>
						</div>
					</div>
					<label class="block" for="author"
						>Författare<input
							id="author"
							list="review-authors"
							required
							maxlength="100"
							bind:value={() => author, (value) => (authorOverride = value)}
							class={inputClass}
						/></label
					>
					{#key existingReview?.slug ?? ''}
						<DrinkAmountFields
							bind:volumeMl
							{volumeRevision}
							bind:beerPriceKr={price}
							{referencePrice}
							bind:isOnSale
							bind:isKioskPrice
							prefix="review-1"
							required
						>
							<ContainerSelect
								id="container"
								suggested={isAutomatic('container', containerOverride, String(volumeMl)) &&
									!!container}
								value={container}
								onchange={(value) => {
									containerOverride = value || null;
									loadedSources.container = undefined;
									if (value !== 'Annan') customContainer = undefined;
								}}
								required
								bind:customValue={customContainer}
							/></DrinkAmountFields
						>
					{/key}
					<fieldset class="space-y-3">
						<legend class="font-semibold">Serveringsmetod (valfritt, välj flera)</legend>
						<div class="flex flex-wrap gap-x-5 gap-y-2">
							{#each SERVING_METHODS as method}
								<label class="flex min-h-11 items-center gap-2"
									><input
										type="checkbox"
										value={method}
										bind:group={servingMethods}
										class="size-5 accent-ember"
									/>{method}</label
								>
							{/each}
						</div>
					</fieldset>
					<div class="grid gap-5 sm:grid-cols-2">
						<div>
							<label for="serving-temperature">Serveringstemperatur</label>
							<select
								id="serving-temperature"
								required={temperatureRequired}
								bind:value={
									() => servingTemperature ?? '',
									(value) => (servingTemperature = value || undefined)
								}
								class={inputClass}
							>
								<option value="">{temperatureRequired ? 'Välj temperatur' : 'Ej angiven'}</option>
								{#each SERVING_TEMPERATURES as temperature}<option value={temperature}
										>{temperature}</option
									>{/each}
							</select>
						</div>
						<AutomaticField
							active={isAutomatic('ice', iceOverride, servingSource) && servedWithIce !== undefined}
							field="Is"
							kind="select"
						>
							<label for="served-with-ice">Is</label>
							<select
								id="served-with-ice"
								required={iceRequired}
								data-automatic={isAutomatic('ice', iceOverride, servingSource) &&
									servedWithIce !== undefined}
								aria-describedby={isAutomatic('ice', iceOverride, servingSource) &&
								servedWithIce !== undefined
									? 'automatic-field-help'
									: undefined}
								value={servedWithIce ?? ''}
								onchange={(event) => {
									iceOverride =
										event.currentTarget.value === 'true'
											? true
											: event.currentTarget.value === 'false'
												? false
												: null;
									loadedSources.ice = undefined;
								}}
								class={inputClass}
							>
								<option value="">{iceRequired ? 'Välj med eller utan is' : 'Ej angivet'}</option>
								<option value={true}>Med is</option>
								<option value={false}>Utan is</option>
							</select>
						</AutomaticField>
					</div>
					{#key reviewRevision}
						<NutrientInput
							label="Koffein"
							unit="mg"
							prefix="caffeine"
							required={isEnergyDrink}
							{volumeMl}
							bind:per100Ml={caffeineMgPer100Ml}
							bind:perContainer={caffeineMgPerContainer}
						/>
						<NutrientInput
							label="Kolhydrater"
							unit="g"
							prefix="carbohydrate"
							{volumeMl}
							bind:per100Ml={carbohydrateGPer100Ml}
							bind:perContainer={carbohydrateGPerContainer}
						/>
						<NutrientInput
							label="Protein"
							unit="g"
							prefix="protein"
							{volumeMl}
							bind:per100Ml={proteinGPer100Ml}
							bind:perContainer={proteinGPerContainer}
						/>
					{/key}
					<div role="group" aria-label="Dryckstyper" class="flex flex-wrap gap-x-6 gap-y-2">
						<label class="inline-flex min-h-11 items-center gap-3 whitespace-nowrap"
							><input
								type="checkbox"
								checked={isEnergyDrink}
								data-automatic={isEnergyDrink &&
									isAutomatic('energy', energyOverride, caffeineSource)}
								aria-describedby={isEnergyDrink &&
								isAutomatic('energy', energyOverride, caffeineSource)
									? 'automatic-field-help'
									: undefined}
								onchange={(event) => {
									energyOverride = event.currentTarget.checked;
									loadedSources.energy = undefined;
								}}
								class="size-5 accent-ember"
							/>Energidryck</label
						>
						<label class="inline-flex min-h-11 items-center gap-3 whitespace-nowrap"
							><input
								type="checkbox"
								checked={isProteinDrink}
								data-automatic={isProteinDrink &&
									isAutomatic('protein', proteinOverride, proteinSource)}
								aria-describedby={isProteinDrink &&
								isAutomatic('protein', proteinOverride, proteinSource)
									? 'automatic-field-help'
									: undefined}
								onchange={(event) => {
									proteinOverride = event.currentTarget.checked;
									loadedSources.protein = undefined;
								}}
								class="size-5 accent-ember"
							/>Proteindryck</label
						>
						<label class="inline-flex min-h-11 items-center gap-3 whitespace-nowrap">
							<input
								type="checkbox"
								checked={isElectrolyteDrink ?? false}
								onchange={(event) => (isElectrolyteDrink = event.currentTarget.checked)}
								class="size-5 accent-ember"
							/>Elektrolytdryck
						</label>
					</div>
					<AutomaticField
						active={isAutomatic('sugar', sugarOverride, nutritionSource) && !!sugarType}
						field="Socker"
						kind="select"
					>
						<label class="block" for="sugar-type"
							>Socker (valfritt)
							<select
								id="sugar-type"
								data-automatic={isAutomatic('sugar', sugarOverride, nutritionSource) && !!sugarType}
								aria-describedby={isAutomatic('sugar', sugarOverride, nutritionSource) &&
								!!sugarType
									? 'automatic-field-help'
									: undefined}
								value={sugarType ?? ''}
								onchange={(event) => {
									sugarOverride = event.currentTarget.value
										? (event.currentTarget.value as ReviewContent['sugarType'])
										: null;
									loadedSources.sugar = undefined;
								}}
								class={inputClass}
							>
								<option value="">Ej angivet</option>
								<option value="sugar-free">Sockerfri</option>
								<option value="sugared">Sockrad</option>
							</select>
						</label>
					</AutomaticField>
					<button
						type="button"
						onclick={useAutomaticTypes}
						class="text-sm text-accent underline underline-offset-4"
						>Använd automatiska dryckstyper</button
					>
					<details class="space-y-5">
						<summary>Stället (valfritt)</summary>
						<label class="block" for="location"
							>Plats / adress<input
								id="location"
								maxlength="300"
								bind:value={location}
								class={inputClass}
							/></label
						>
						<label class="flex items-center gap-3"
							><input
								type="checkbox"
								bind:checked={rateVenue}
								class="size-5 accent-ember"
							/>Betygsätt stället också</label
						>
						<p class="text-sm text-muted">
							Platsbetygen visas separat och påverkar inte läskens helhetsbetyg.
						</p>
						{#if rateVenue}
							<RatingInputs
								metrics={venueMetrics}
								minimum={minimumRating}
								bind:values={venueRatings}
								prefix="venue"
							/>
							{#if !includeAdditionalVenueRatings}
								<button
									type="button"
									class="btn btn-secondary"
									onclick={() => (includeAdditionalVenueRatings = true)}
									>Lägg till kvalitet, prisvärdhet och barhoppotential</button
								>
							{/if}
						{/if}
						<details>
							<summary class="cursor-pointer text-secondary"
								>Koordinater för kartan (valfritt)</summary
							>
							<p class="mt-3 text-sm text-muted">
								Ange båda koordinaterna manuellt för att visa platsen på kartan.
							</p>
							<div class="mt-4 grid gap-5 sm:grid-cols-2">
								{#key reviewRevision}
									<label for="latitude">
										Latitud<DecimalInput
											id="latitude"
											min={-90}
											max={90}
											bind:value={latitude}
											class={inputClass}
										/>
									</label>
									<label for="longitude">
										Longitud<DecimalInput
											id="longitude"
											min={-180}
											max={180}
											bind:value={longitude}
											class={inputClass}
										/>
									</label>
								{/key}
							</div>
						</details>
					</details>
					<details class="space-y-5">
						<summary>Avancerade inställningar</summary>
						{#if existingReview}
							<label class="flex items-center gap-2">
								<input
									type="checkbox"
									class="size-5 accent-ember"
									checked={changeUrl}
									onchange={(event) => {
										changeUrl = event.currentTarget.checked;
										if (!changeUrl && existingReview) customSlug = existingReview.slug;
									}}
								/>
								Ändra webbadress
							</label>
						{/if}
						<label class="block" for="slug"
							>Slug<input
								id="slug"
								readonly={!!existingReview && !changeUrl}
								required={changeUrl}
								maxlength="160"
								bind:value={customSlug}
								placeholder={suggestedSlug || 'hallonsoda-anton'}
								class={inputClass}
								aria-describedby="slug-help"
							/></label
						>
						<p id="slug-help" class="text-sm text-muted">
							{#if existingReview}Filnamn: {filename}.
								{#if changeUrl && slug && slug !== existingReview.slug}
									Den gamla adressen leder vidare till {getBasePath()}/{slug}/. Vid manuell
									publicering ersätter du {existingReview.slug}.json med {filename}.
								{/if}
							{:else}Lämna tomt för automatiskt filnamn: {slug
									? filename
									: 'marke-hallonsoda-anton.json'}.{/if}
						</p>
					</details>
					<datalist id="review-brands"
						>{#each brands as name}<option value={name}></option>{/each}</datalist
					>
					<datalist id="review-authors"
						>{#each authors as name}<option value={name}></option>{/each}</datalist
					>
					<button
						type="button"
						class="btn btn-secondary"
						onclick={() => {
							loadedSources = {};
							brandOverride = undefined;
							containerOverride = undefined;
							customContainer = undefined;
							iceOverride = undefined;
							useAutomaticTypes();
						}}>Återställ automatiska förslag</button
					>
				</section>
				<section class={sectionClass} data-step="2" hidden={wizard && step !== 2}>
					<h2 tabindex="-1" class="scroll-mt-32 text-xl font-semibold">Smak</h2>
					<div
						role="status"
						aria-label="Förhandsvisning av totalbetyg"
						aria-live="polite"
						aria-atomic="true"
						class="rounded-2xl border border-accent/30 bg-surface-raised p-3 sm:p-5"
					>
						<p class="text-sm font-semibold text-secondary">Recensionens totalbetyg</p>
						{#if previewScore !== undefined && previewRating !== undefined}
							<div class="mt-2 text-2xl text-accent">
								<RatingMug rating={previewRating} large />
							</div>
							<p class="mt-2 text-sm text-secondary">
								Viktad poäng: {previewScore.toLocaleString('sv-SE', {
									maximumFractionDigits: sodaRatings ? 2 : 3
								})}/5
							</p>
						{:else}
							<p class="mt-2 text-sm text-secondary">
								Fyll i alla {sodaRatings ? 'läskbetyg' : 'delbetyg'} med heltal mellan {minimumRating}
								och 5 för att se totalbetyget.
							</p>
						{/if}
					</div>
					{#if sodaRatings}
						<p class="text-sm text-secondary">
							Den här recensionen använder sin ursprungliga betygsmodell.
						</p>
						<RatingInputs
							metrics={legacyMetrics}
							{guidance}
							bind:values={sodaRatings}
							referenceValues={referenceLegacy ?? {
								taste: referenceTasting?.ratings.taste,
								carbonation: referenceTasting?.profile.carbonation,
								value: referenceTasting?.extras.value
							}}
							prefix="soda"
							minimum={0}
						/>
					{:else}
						<fieldset class="space-y-3">
							<legend class="font-semibold">Smakprofil</legend>
							<p class="text-sm text-secondary">
								Ange hur tydligt varje egenskap märks. En femma betyder hög intensitet.
							</p>
							<RatingInputs
								metrics={TASTING_PROFILE_METRICS}
								bind:values={tastingProfile}
								referenceValues={referenceTasting?.profile ?? {
									carbonation: referenceLegacy?.carbonation
								}}
								prefix="profile"
							/>
						</fieldset>
						<fieldset class="space-y-3">
							<legend class="font-semibold">Delbetyg</legend>
							<p class="text-sm text-secondary">
								Bedöm själva drycken. 1 är svagt, 3 är bra och 5 är utmärkt.
							</p>
							<RatingInputs
								metrics={TASTING_RATING_METRICS.map((metric) => ({
									...metric,
									description: `${metric.description} ${metric.weight.toLocaleString('sv-SE')} % av helhetsbetyget.`
								}))}
								bind:values={tastingRatings}
								referenceValues={referenceTasting?.ratings ?? { taste: referenceLegacy?.taste }}
								prefix="tasting"
							/>
							<RatingInputs
								metrics={[
									{
										...TASTING_VALUE_METRIC,
										description: `${TASTING_VALUE_METRIC.description} ${TASTING_VALUE_METRIC.weight} % av helhetsbetyget.`
									}
								]}
								bind:values={tastingExtras}
								referenceValues={referenceTasting?.extras ?? referenceLegacy}
								{guidance}
								prefix="extra"
							/>
						</fieldset>
						<fieldset class="space-y-3">
							<legend class="font-semibold">Övriga betyg</legend>
							<p class="text-sm text-secondary">Visas separat från helhetsbetyget.</p>
							<RatingInputs
								metrics={TASTING_OTHER_METRICS}
								bind:values={tastingExtras}
								referenceValues={referenceTasting?.extras}
								prefix="extra"
							/>
						</fieldset>
					{/if}
					<label class="flex items-center gap-3"
						><input type="checkbox" bind:checked={favorite} class="size-5 accent-ember" />Jag väljer
						den här läsken som en läskfavorit</label
					>
					<p class="text-sm text-muted">
						En läskfavorit är en läsk du aktivt väljer framför andra, inte bara tycker är värd att
						prova.
					</p>
					<div>
						<label class="block" for="repurchase-potential">Återköpspotential</label>
						<span class="flex items-baseline gap-2">
							<select
								id="repurchase-potential"
								bind:this={repurchaseElement}
								required
								bind:value={repurchasePotential}
								class={`${inputClass} min-w-0`}
								aria-describedby={referenceReview?.repurchasePotential === undefined
									? 'repurchase-potential-help'
									: 'repurchase-potential-help repurchase-potential-reference'}
							>
								<option value="">Välj återköpspotential</option>
								{#each repurchaseLabels as label, index}
									{@const score = index + minimumRating}
									<option value={score}>{score}/5 – {label}</option>
								{/each}
							</select>
							{#if referenceReview?.repurchasePotential !== undefined}
								<span
									id="repurchase-potential-reference"
									class="shrink-0 rounded-md bg-accent-soft px-1.5 text-xs leading-5 tabular-nums text-ink"
								>
									<span class="sr-only">Jämförelse: </span>{referenceReview.repurchasePotential}/5
								</span>
							{/if}
						</span>
					</div>
					<p id="repurchase-potential-help" class="text-sm text-muted">
						Hur gärna köper du läsken igen? Påverkar inte helhetsbetyget.
					</p>
					<label class="block" for="description"
						>Fri text<textarea
							id="description"
							rows="8"
							required
							maxlength="50000"
							bind:value={description}
							class={inputClass}
							placeholder="Beskriv smaken och din upplevelse…"
						></textarea></label
					>
				</section>
				<section class={sectionClass} data-step="3" hidden={wizard && step !== 3}>
					<h2 tabindex="-1" class="scroll-mt-32 text-xl font-semibold">Skicka recension</h2>
					<div
						role="group"
						aria-label="Sammanfattning"
						class="rounded-2xl border border-accent/30 bg-surface-raised p-4"
					>
						<div class="flex items-center justify-between gap-3">
							<div class="min-w-0 wrap-anywhere">
								<h3 class="font-semibold">{fullSodaName(title, brand) || 'Namn saknas'}</h3>
								<p class="text-sm text-secondary">
									{[
										author.trim() || 'Författare saknas',
										volumeMl ? `${volumeMl} ml` : '',
										formatBeerPrice(price)
									]
										.filter(Boolean)
										.join(' · ')}
								</p>
							</div>
							{#if previewRating !== undefined}
								<span class="text-xl text-accent"><RatingMug rating={previewRating} /></span>
							{/if}
						</div>
						{#if previewScore !== undefined}
							<p class="mt-2 text-sm text-secondary">
								Viktad poäng: {previewScore.toLocaleString('sv-SE', {
									maximumFractionDigits: sodaRatings ? 2 : 3
								})}/5
							</p>
						{:else}
							<p class="mt-2 text-sm text-secondary">
								Fyll i delbetygen under Smak för att se helhetsbetyget.
							</p>
						{/if}
					</div>
					<details open={!wizard || !!publishOn} class="space-y-2">
						<summary class="cursor-pointer text-sm font-medium"
							>{publishOn ? `Publiceras ${publishOn}` : 'Schemalägg publicering'}</summary
						>
						<label for="publish-on" class="block">Publicera senare (valfritt)</label>
						<input
							id="publish-on"
							type="date"
							bind:value={publishOn}
							aria-describedby="publish-on-help"
							class="field max-w-xs"
						/>
						<p id="publish-on-help" class="text-sm text-secondary">
							Välj dag i svensk tid. Lämna tomt för att visa recensionen direkt efter nästa
							driftsättning.
						</p>
					</details>
					{#if wizard && step === 3}
						{@render connection()}
					{/if}
					{#if githubAccount && existingReview}
						<p class="text-sm text-secondary">
							Ladda ner dina ändringar först. Inläsning från GitHub ersätter formulärets innehåll.
						</p>
						<button type="button" class="btn btn-secondary" onclick={reloadGitHubReview}
							>Ladda aktuell recension från GitHub</button
						>
					{/if}
					{#if githubError}<p role="alert" class="text-accent">{githubError}</p>{/if}
					{#if publicationProgress && (publishing || publicationMatchesForm)}<p
							role="status"
							class="text-secondary"
						>
							{publicationProgress}
						</p>{/if}
					{#if publicationUrl && publicationMatchesForm}<a
							class="btn btn-secondary"
							href={publicationUrl}
							target="_blank"
							rel="noopener noreferrer">Öppna PR</a
						>{/if}
					{#if comparisonUrl && !publicationUrl && publicationMatchesForm}<a
							class="btn btn-secondary"
							href={comparisonUrl}
							target="_blank"
							rel="noopener noreferrer">Öppna grenen på GitHub</a
						>
						<p class="text-secondary">
							Försök skicka igen för att återanvända samma gren, eller öppna länken för att skapa PR
							på GitHub.
						</p>{/if}
					{#if error}<p role="alert" class="text-accent">{error}</p>{/if}
					{#if notice}<p role="status" class="text-secondary">{notice}</p>{/if}
					<p class="text-sm text-secondary">
						Filerna blir offentliga på GitHub när du skickar dem.
					</p>
					<div class="flex flex-wrap gap-3">
						<button
							type="submit"
							name="action"
							value="github"
							disabled={imageBusy || publishing || !githubAccount}
							class="btn btn-primary">{publishing ? 'Skickar…' : 'Skicka som PR'}</button
						>
						<button
							type="submit"
							name="action"
							value="download"
							disabled={imageBusy}
							class="btn btn-secondary">Ladda ner JSON</button
						><button
							type="button"
							disabled={!image || imageBusy || !slug}
							onclick={() => image && download(image, imageName)}
							class="rounded-full border border-line px-5 py-3 font-semibold disabled:opacity-50"
							>Ladda ner bild</button
						>
					</div>
					<details class="space-y-3 text-sm text-muted">
						<summary class="cursor-pointer">Hjälp med publicering</summary>
						<p class="text-secondary">
							Skicka recensionen och bilden till GitHub som en pull request. Efter granskning och
							merge byggs sajten automatiskt.
						</p>
						<p class="text-secondary text-sm">
							Använd en repositorybegränsad token med Contents och Pull requests: läs och skriv.
						</p>
						<p class="text-secondary text-sm">
							Du kan också ladda ner filerna utan GitHub-token. Lägg JSON i <code
								>content/reviews/</code
							>
							och bilden i <code>content/reviews/images/</code> för manuell publicering.
						</p>
					</details>
				</section>
				{#if wizard}
					<div
						class="sticky bottom-0 z-20 flex justify-end gap-2 rounded-b-3xl border-t border-line bg-surface/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-7 sm:py-4"
					>
						{#if step > 0}<button
								type="button"
								onclick={() => goToStep(step - 1)}
								class="btn btn-secondary flex-1 sm:flex-none"
								><ArrowLeft size={16} aria-hidden="true" />Föregående</button
							>{/if}
						{#if step < steps.length - 1}<button
								type="button"
								onclick={nextStep}
								class="btn btn-primary flex-1 sm:flex-none"
								>Nästa<ArrowRight size={16} aria-hidden="true" /></button
							>{/if}
					</div>
				{/if}
			</div>
		</fieldset>
	</form>
</section>
