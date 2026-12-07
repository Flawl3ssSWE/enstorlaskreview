<script lang="ts">
	let {
		rating,
		label = 'Helhetsbetyg',
		large = false,
		words = false
	}: { rating: number; label?: string; large?: boolean; words?: boolean } = $props();
	const fill = $derived(Math.max(0, Math.min(3, rating)) / 3);
</script>

<span
	class="inline-flex shrink-0 items-center gap-1.5 tabular-nums"
	role="img"
	aria-label={`${label} ${rating} av 3`}
>
	<svg viewBox="0 0 48 64" class={large ? 'h-16 w-12' : 'h-10 w-7'} fill="none" aria-hidden="true">
		<g transform="rotate(20 30 17)">
			<path d="M27 20V3h6v17Z" fill="var(--color-surface-raised)" />
			<path d="M27 7h6v3h-6zM27 12h6v3h-6z" fill="var(--color-accent)" />
			<path d="M27 20V3h6v17" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" />
		</g>
		<path d="M10.5 22 15 56h18l4.5-34Z" fill="var(--color-surface-raised)" />
		<polygon
			points={`${15 - 4.5 * fill},${56 - 34 * fill} ${33 + 4.5 * fill},${56 - 34 * fill} 33,56 15,56`}
			fill="var(--color-accent)"
		/>
		<path
			d="M10.5 22 15 56h18l4.5-34"
			stroke="currentColor"
			stroke-width="2.5"
			stroke-linejoin="round"
		/>
		<path
			d="M8 17h32v5H8Z"
			fill="var(--color-surface-raised)"
			stroke="currentColor"
			stroke-width="2.5"
			stroke-linejoin="round"
		/>
	</svg>
	<span aria-hidden="true" class="font-semibold whitespace-nowrap"
		>{rating}{words ? ' av 3' : '/3'}</span
	>
</span>
