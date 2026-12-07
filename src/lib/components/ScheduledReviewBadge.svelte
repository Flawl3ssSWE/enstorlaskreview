<script lang="ts">
	import { onMount } from 'svelte';
	import { scheduledPublicationTime } from '#lib/content/publication.js';

	let { publishOn }: { publishOn: string } = $props();
	const target = $derived(scheduledPublicationTime(publishOn));
	let now = $state(Date.now());
	const remaining = $derived(Math.max(0, Math.ceil((target - now) / 1000)));
	const days = $derived(Math.floor(remaining / 86400));
	const hours = $derived(Math.floor(remaining / 3600) % 24);
	const minutes = $derived(Math.floor(remaining / 60) % 60);
	const seconds = $derived(remaining % 60);
	const countdown = $derived(
		days > 0
			? `${days} d ${hours} tim ${minutes} min`
			: hours > 0
				? `${hours} tim ${minutes} min`
				: minutes > 0
					? `${minutes} min ${seconds} sek`
					: `${seconds} sek`
	);
	const publicationDate = $derived(
		new Intl.DateTimeFormat('sv-SE', {
			dateStyle: 'long',
			timeStyle: 'short',
			timeZone: 'Europe/Stockholm'
		}).format(target)
	);

	onMount(() => {
		const timer = window.setInterval(() => (now = Date.now()), 1000);
		return () => window.clearInterval(timer);
	});
</script>

<span
	class="inline-flex w-fit flex-wrap items-baseline gap-x-2 rounded-full border border-line bg-accent-soft px-3 py-1 text-xs font-semibold text-accent"
>
	Opublicerad
	<time datetime={new Date(target).toISOString()} title={`Publiceras ${publicationDate}`}>
		{#if remaining}Publiceras om {countdown}{:else}Publiceras nu{/if}
	</time>
</span>
