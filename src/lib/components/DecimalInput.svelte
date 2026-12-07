<script lang="ts">
	import { untrack } from 'svelte';
	import { parseDecimalInput } from '#lib/utils/decimal.js';

	let {
		id,
		value = $bindable(),
		min,
		max,
		required = false,
		class: inputClass
	}: {
		id: string;
		value?: number;
		min: number;
		max?: number;
		required?: boolean;
		class: string;
	} = $props();

	let input: HTMLInputElement;
	let draft = $state(untrack(() => String(value ?? '')));

	$effect(() => {
		if (value !== parseDecimalInput(untrack(() => draft))) draft = String(value ?? '');
	});

	$effect(() => {
		let message = '';
		const number = parseDecimalInput(draft);
		if (number === undefined && (required || draft !== '')) message = 'Ange ett giltigt tal.';
		else if (number !== undefined && (number < min || (max !== undefined && number > max)))
			message =
				max === undefined
					? `Ange ett tal som är minst ${String(min).replace('.', ',')}.`
					: `Ange ett tal mellan ${min} och ${max}.`;
		input.setCustomValidity(message);
	});
</script>

<input
	{id}
	bind:this={input}
	type="text"
	inputmode="decimal"
	{required}
	value={draft}
	oninput={(event) => {
		draft = event.currentTarget.value;
		value = parseDecimalInput(draft);
	}}
	class={inputClass}
/>
