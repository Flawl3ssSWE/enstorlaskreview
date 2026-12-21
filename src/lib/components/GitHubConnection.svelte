<script lang="ts">
	import { forgetToken, savedMethod, saveToken, unlockToken } from '#lib/client/saved-token.js';
	import { supportsPasskeys } from '#lib/client/passkey.js';
	import { onMount, onDestroy } from 'svelte';
	import { createGitHubClient } from '#lib/utils/github-reviews.js';

	let {
		account,
		getToken,
		connecting = $bindable(),
		onconnect,
		ondisconnect
	}: {
		account: string;
		getToken: () => string;
		connecting: boolean;
		onconnect: (login: string, name: string | undefined, credential: string) => void;
		ondisconnect: () => void;
	} = $props();

	let token = $state('');
	let error = $state('');
	let saved = $state<ReturnType<typeof savedMethod>>();
	let passkeys = $state(false);
	let saving = $state(false);
	let remember = $state(false);
	let phrase = $state('');
	const ready = $derived(
		saved
			? saved === 'passkey' || !!phrase
			: !!token.trim() && (!remember || phrase.trim().length >= 12)
	);
	onMount(() => {
		saved = savedMethod();
		void supportsPasskeys().then((supported) => {
			passkeys = supported;
		});
	});

	function forget() {
		error = '';
		phrase = '';
		remember = false;
		if (account) ondisconnect();
		if (!saved) return;
		try {
			forgetToken();
			saved = undefined;
		} catch {
			error =
				'Det gick inte att radera den sparade nyckeln. Rensa webbplatsens data i webbläsaren.';
		}
	}
	let controller: AbortController | undefined;
	onDestroy(() => controller?.abort());

	async function enablePasskey() {
		if (!account || connecting || saved === 'passkey') return;
		controller = new AbortController();
		connecting = true;
		saving = true;
		error = '';
		try {
			await saveToken(getToken(), { login: account }, controller.signal);
			saved = 'passkey';
		} catch {
			error = 'Kunde inte spara med passkey. Försök igen eller använd lösenfras.';
		} finally {
			connecting = false;
			saving = false;
		}
	}

	async function connectGitHub() {
		if (!ready || connecting) return;
		controller = new AbortController();
		connecting = true;
		error = '';
		try {
			let credential = token.trim();
			if (saved) {
				try {
					credential = await unlockToken(phrase, controller.signal);
				} catch {
					error =
						saved === 'passkey'
							? 'Kunde inte låsa upp med passkey. Försök igen eller radera den sparade nyckeln och anslut på nytt.'
							: 'Kunde inte låsa upp. Kontrollera lösenfrasen eller radera den sparade nyckeln.';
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
					await saveToken(credential, { passphrase: phrase }, controller.signal);
					saved = 'passphrase';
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
	<div class="flex flex-wrap gap-2">
		{#if passkeys && saved !== 'passkey'}
			<button type="button" class="btn btn-primary" disabled={connecting} onclick={enablePasskey}>
				{saving ? 'Sparar…' : saved ? 'Byt till passkey' : 'Spara med passkey'}
			</button>
		{/if}
		<button type="button" class="btn btn-secondary" onclick={forget}>Koppla från</button>
	</div>
	{#if passkeys && saved !== 'passkey'}
		<p class="text-sm text-muted">
			{saved
				? 'Passkey ersätter lösenfrasen på den här enheten.'
				: 'Lås upp nästa gång med till exempel Face ID eller fingeravtryck.'}
		</p>
	{:else if saved === 'passkey'}
		<p class="text-sm text-muted">Sparad med passkey i den här webbläsaren.</p>
	{/if}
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
					><input type="checkbox" bind:checked={remember} /> Spara med lösenfras</label
				>
			</div>
		{/if}
		{#if saved === 'passphrase' || (!saved && remember)}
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
				>{connecting
					? 'Ansluter…'
					: saved === 'passkey'
						? 'Anslut med passkey'
						: saved
							? 'Lås upp och anslut'
							: 'Anslut till GitHub'}</button
			>
			{#if saved}<button type="button" class="btn btn-secondary" onclick={forget}
					>Radera sparad nyckel</button
				>{/if}
		</div>
	</fieldset>
{/if}
{#if error}<p role="alert" class="text-accent">{error}</p>{/if}
