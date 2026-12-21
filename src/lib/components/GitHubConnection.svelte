<script lang="ts">
	import {
		forgetToken,
		savedTokenInfo,
		updateExpiry,
		saveToken,
		unlockToken
	} from '#lib/client/saved-token.js';
	import { usePublicationDay } from '#lib/client/publication-day.js';
	import { supportsPasskeys } from '#lib/client/passkey.js';
	import { onMount, onDestroy } from 'svelte';
	import { createGitHubClient } from '#lib/utils/github-reviews.js';

	let {
		account,
		expiresOn = $bindable(),
		reported = $bindable(),
		getToken,
		connecting = $bindable(),
		onconnect,
		ondisconnect
	}: {
		account: string;
		expiresOn: string;
		reported: boolean;
		getToken: () => string;
		connecting: boolean;
		onconnect: (login: string, name: string | undefined, credential: string) => void;
		ondisconnect: () => void;
	} = $props();

	let token = $state('');
	let error = $state('');
	let saved = $state<'passphrase' | 'passkey'>();
	const today = usePublicationDay();
	const days = $derived((Date.parse(expiresOn) - Date.parse(today())) / 86400000);
	function setExpiry(date: string) {
		expiresOn = date;
		if (saved) {
			try {
				updateExpiry(date);
			} catch {
				error = 'Utgångsdatumet kunde inte sparas.';
			}
		}
	}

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
		const info = savedTokenInfo();
		if (info) saved = info.passkey ? 'passkey' : 'passphrase';
		if (!account) expiresOn = info?.expiresOn ?? '';
		void supportsPasskeys().then((supported) => {
			passkeys = supported;
		});
	});

	function forget() {
		error = '';
		phrase = '';
		remember = false;
		expiresOn = '';
		reported = false;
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
			await saveToken(getToken(), { login: account }, controller.signal, expiresOn);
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

			const {
				login,
				firstName,
				expiresOn: githubExpiry
			} = await createGitHubClient(credential, controller.signal).connect();
			if (controller.signal.aborted) return;
			reported = !!githubExpiry;
			if (githubExpiry && githubExpiry !== expiresOn) setExpiry(githubExpiry);
			if (remember && !saved) {
				try {
					await saveToken(credential, { passphrase: phrase }, controller.signal, expiresOn);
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

{#snippet expiration()}
	{#if expiresOn}
		<p role="status" class="text-sm {days <= 7 ? 'font-semibold text-accent' : 'text-muted'}">
			{#if days < 0}Tokenens utgångsdatum har passerat ({expiresOn}).
			{:else if days === 0}Din token går ut i dag ({expiresOn}).
			{:else if days === 1}Din token går ut i morgon ({expiresOn}).
			{:else if days <= 7}Din token går ut om {days} dagar ({expiresOn}).
			{:else}Giltig till {expiresOn}.{/if}
			{#if days <= 7}
				<a
					class="underline underline-offset-2"
					href="https://github.com/settings/personal-access-tokens"
					target="_blank"
					rel="noopener noreferrer">Hantera på GitHub</a
				>
			{/if}
		</p>
	{/if}
{/snippet}
{#if account}
	<p>Ansluten som <strong>{account}</strong>.</p>
	{@render expiration()}
	{#if !reported}
		<details class="text-sm text-secondary">
			<summary class="cursor-pointer"
				>{expiresOn ? 'Ändra utgångsdatum' : 'Ange utgångsdatum'}</summary
			>
			<label class="mt-2 block"
				>Utgångsdatum för token
				<input
					type="date"
					class="field mt-1 max-w-xs"
					value={expiresOn}
					onchange={(event) => setExpiry(event.currentTarget.value)}
				/>
			</label>
		</details>
	{/if}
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
	{@render expiration()}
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
