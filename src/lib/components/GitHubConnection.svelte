<script lang="ts">
	import { forgetToken, hasSavedToken, saveToken, unlockToken } from '#lib/client/saved-token.js';
	import { onMount, onDestroy } from 'svelte';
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
	let saved = $state(false);
	let remember = $state(false);
	let phrase = $state('');
	const ready = $derived(
		saved ? !!phrase : !!token.trim() && (!remember || phrase.trim().length >= 12)
	);
	onMount(() => {
		saved = hasSavedToken();
	});

	function forget() {
		error = '';
		phrase = '';
		remember = false;
		if (account) ondisconnect();
		if (!saved) return;
		try {
			forgetToken();
			saved = false;
		} catch {
			error =
				'Det gick inte att radera den sparade nyckeln. Rensa webbplatsens data i webbläsaren.';
		}
	}
	let controller: AbortController | undefined;
	onDestroy(() => controller?.abort());

	async function connectGitHub() {
		if (!ready || connecting) return;
		controller = new AbortController();
		connecting = true;
		error = '';
		try {
			let credential = token.trim();
			if (saved) {
				try {
					credential = await unlockToken(phrase);
				} catch {
					error = 'Kunde inte låsa upp. Kontrollera lösenfrasen eller radera den sparade nyckeln.';
					return;
				}
				if (controller.signal.aborted) return;
			}

			const { login, firstName } = await createGitHubClient(
				credential,
				controller.signal
			).connect();
			if (controller.signal.aborted) return;
			if (remember && !saved) {
				try {
					await saveToken(credential, phrase, controller.signal);
					saved = true;
				} catch {
					error = 'Ansluten, men nyckeln kunde inte sparas på den här enheten.';
				}
				if (controller.signal.aborted) return;
			}
			phrase = '';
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
	<button type="button" class="btn btn-secondary" onclick={forget}>Koppla från</button>
	{#if saved}<p class="text-sm text-muted">Koppla från för att radera den sparade nyckeln.</p>{/if}
{:else}
	<fieldset disabled={connecting} class="min-w-0 space-y-3">
		{#if !saved}
			<div class="grid gap-3">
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
				<label class="flex items-center gap-2 text-sm"
					><input type="checkbox" bind:checked={remember} /> Spara krypterat på den här enheten</label
				>
			</div>
		{/if}
		{#if saved || remember}
			<label class="block"
				>Lösenfras för GitHub-nyckeln
				<input
					type="password"
					autocomplete={saved ? 'current-password' : 'new-password'}
					bind:value={phrase}
					class="field mt-2"
				/>
			</label>
			{#if !saved}<p class="text-sm text-muted">
					Välj en unik lösenfras på minst 12 tecken. Den behövs för att låsa upp nyckeln nästa gång.
					Spara bara på din egen enhet.
				</p>{/if}
		{/if}
		<div class="flex flex-wrap gap-2">
			<button
				type="button"
				class="btn btn-secondary justify-self-start"
				disabled={!ready || connecting}
				onclick={connectGitHub}
				>{connecting ? 'Ansluter…' : saved ? 'Lås upp och anslut' : 'Anslut till GitHub'}</button
			>
			{#if saved}<button type="button" class="btn btn-secondary" onclick={forget}
					>Radera sparad nyckel</button
				>{/if}
		</div>
	</fieldset>
{/if}
{#if error}<p role="alert" class="text-accent">{error}</p>{/if}
