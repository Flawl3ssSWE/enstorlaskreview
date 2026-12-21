<script lang="ts">
	import { onDestroy } from 'svelte';
	import { createGitHubClient } from '#lib/utils/github-reviews.js';

	let {
		account,
		connecting = $bindable(),
		onconnect,
		ondisconnect
	}: {
		account: string;
		connecting: boolean;
		onconnect: (login: string, name: string | undefined, credential: string) => void;
		ondisconnect: () => void;
	} = $props();

	let token = $state('');
	let error = $state('');
	let controller: AbortController | undefined;
	onDestroy(() => controller?.abort());

	async function connectGitHub() {
		if (!token.trim() || connecting) return;
		controller = new AbortController();
		connecting = true;
		error = '';
		const credential = token.trim();
		try {
			const { login, firstName } = await createGitHubClient(
				credential,
				controller.signal
			).connect();
			if (controller.signal.aborted) return;
			onconnect(login, firstName, credential);
			token = '';
		} catch (cause) {
			if (!controller.signal.aborted)
				error = cause instanceof Error ? cause.message : 'GitHub kunde inte anslutas.';
		} finally {
			connecting = false;
		}
	}
</script>

{#if account}
	<p>Ansluten som <strong>{account}</strong>.</p>
	<button type="button" class="btn btn-secondary" onclick={ondisconnect}>Koppla från</button>
{:else}
	<div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
		<label for="github-token" class="block min-w-0"
			>GitHub-token
			<input
				id="github-token"
				type="password"
				bind:value={token}
				autocomplete="current-password"
				spellcheck="false"
				class="field mt-2"
			/>
		</label>
		<button
			type="button"
			class="btn btn-secondary justify-self-start"
			disabled={!token.trim() || connecting}
			onclick={connectGitHub}>{connecting ? 'Ansluter…' : 'Anslut till GitHub'}</button
		>
	</div>
{/if}
{#if error}<p role="alert" class="text-accent">{error}</p>{/if}
