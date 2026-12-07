<script lang="ts">
	import { untrack } from 'svelte';
	import { parsePriceInput, isValidBeerPriceKr } from '#lib/utils/price.js';
	import { DRINK_VOLUMES_ML } from '#lib/review-metadata.js';
	import { formatDrinkVolume } from '#lib/utils/drink-facts.js';
	import DecimalInput from '#lib/components/DecimalInput.svelte';
	let {
		volumeMl = $bindable(),
		beerPriceKr = $bindable(),
		isOnSale = $bindable(false),
		isKioskPrice = $bindable(false),
		prefix,
		volumeRevision = 0,
		required = false,
		referencePrice,
		children
	}: {
		volumeMl?: number;
		beerPriceKr?: number;
		isOnSale?: boolean;
		isKioskPrice?: boolean;
		prefix: string;
		volumeRevision?: number;
		required?: boolean;
		referencePrice?: string;
		children?: import('svelte').Snippet;
	} = $props();
	let priceInput = $state('');
	$effect(() => {
		if (!Object.is(beerPriceKr, parsePriceInput(untrack(() => priceInput))))
			priceInput = beerPriceKr === undefined ? '' : String(beerPriceKr).replace('.', ',');
	});
	function updatePrice(event: Event) {
		priceInput = (event.currentTarget as HTMLInputElement).value;
		beerPriceKr = parsePriceInput(priceInput);
	}
	let customVolumeRevision = $state<number>();
	const selectedVolume = $derived(
		customVolumeRevision === volumeRevision ||
			(volumeMl !== undefined && !DRINK_VOLUMES_ML.some((value) => value === volumeMl))
			? 'custom'
			: String(volumeMl ?? '')
	);
	function selectVolume(event: Event) {
		const value = (event.currentTarget as HTMLSelectElement).value;
		customVolumeRevision = value === 'custom' ? volumeRevision : undefined;
		volumeMl = value === '' || value === 'custom' ? undefined : Number(value);
	}
	let volumeElement: HTMLSelectElement;
	$effect(() => {
		volumeElement?.setCustomValidity(required && !selectedVolume ? 'Välj en volym.' : '');
	});
	let priceElement: HTMLInputElement;
	$effect(() => {
		priceElement?.setCustomValidity(
			(required && beerPriceKr === undefined) ||
				(beerPriceKr !== undefined && !isValidBeerPriceKr(beerPriceKr))
				? 'Ange ett pris mellan 1 och 999 kr med högst en decimal.'
				: ''
		);
	});
	const inputClass = 'field mt-2';
</script>

<div class="grid gap-5 sm:grid-cols-2">
	<div>
		<label for={`${prefix}-volume`}
			>Volym{required ? '' : ' (valfritt)'}
			<select
				id={`${prefix}-volume`}
				bind:this={volumeElement}
				{required}
				value={selectedVolume}
				onchange={selectVolume}
				class={inputClass}
			>
				<option value="">Ej angiven</option>
				{#each DRINK_VOLUMES_ML as volume}<option value={String(volume)}
						>{formatDrinkVolume(volume)}</option
					>{/each}
				<option value="custom">Annan volym</option>
			</select>
		</label>
		{#if selectedVolume === 'custom'}
			<label class="mt-3 block" for={`${prefix}-volume-custom`}
				>Egen volym i ml
				{#key volumeRevision}
					<DecimalInput
						id={`${prefix}-volume-custom`}
						min={0.01}
						required
						bind:value={
							() => volumeMl,
							(value) => {
								customVolumeRevision = volumeRevision;
								volumeMl = value;
							}
						}
						class={inputClass}
					/>
				{/key}
			</label>
		{/if}
	</div>
	{#if children}<div class="space-y-3">{@render children()}</div>{/if}
	<div>
		<div class="flex items-baseline gap-2">
			<label for={`${prefix}-price`}>Pris i kronor{required ? '' : ' (valfritt)'}</label>
			{#if referencePrice}
				<span
					id={`${prefix}-reference-price`}
					class="shrink-0 whitespace-nowrap rounded-md bg-accent-soft px-1.5 text-xs leading-5 tabular-nums text-ink"
					>Jämförelse {referencePrice}</span
				>
			{/if}
		</div>
		<input
			id={`${prefix}-price`}
			bind:this={priceElement}
			{required}
			aria-describedby={referencePrice ? `${prefix}-reference-price` : undefined}
			type="text"
			inputmode="decimal"
			value={priceInput}
			oninput={updatePrice}
			placeholder="12,5"
			class={inputClass}
		/>
	</div>
	<div class="flex flex-wrap gap-x-4 sm:pt-8">
		<label class="flex min-h-11 items-center gap-2">
			<input type="checkbox" bind:checked={isOnSale} class="size-5 accent-ember" />
			Köpt på rea
		</label>
		<label class="flex min-h-11 items-center gap-2">
			<input type="checkbox" bind:checked={isKioskPrice} class="size-5 accent-ember" />
			Köpt i kiosk
		</label>
	</div>
</div>
