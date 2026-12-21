import { getBasePath } from '#lib/utils/site-paths.js';

const storageKey = () => `soda-github-v1:${getBasePath()}`;
const encoder = new TextEncoder();

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>) {
	const material = await crypto.subtle.importKey(
		'raw',
		encoder.encode(passphrase),
		'PBKDF2',
		false,
		['deriveKey']
	);
	return crypto.subtle.deriveKey(
		{ name: 'PBKDF2', salt, iterations: 600_000, hash: 'SHA-256' },
		material,
		{ name: 'AES-GCM', length: 256 },
		false,
		['encrypt', 'decrypt']
	);
}

export function hasSavedToken() {
	try {
		return localStorage.getItem(storageKey()) !== null;
	} catch {
		return false;
	}
}

export function forgetToken() {
	localStorage.removeItem(storageKey());
}

export async function saveToken(token: string, passphrase: string, signal: AbortSignal) {
	const salt = crypto.getRandomValues(new Uint8Array(16));
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const key = await deriveKey(passphrase, salt);
	const encrypted = await crypto.subtle.encrypt(
		{ name: 'AES-GCM', iv },
		key,
		encoder.encode(token)
	);
	signal.throwIfAborted();
	localStorage.setItem(
		storageKey(),
		JSON.stringify([...salt, ...iv, ...new Uint8Array(encrypted)])
	);
}

export async function unlockToken(passphrase: string) {
	const bytes = new Uint8Array(JSON.parse(localStorage.getItem(storageKey()) ?? '[]'));
	const key = await deriveKey(passphrase, bytes.slice(0, 16));
	const decrypted = await crypto.subtle.decrypt(
		{ name: 'AES-GCM', iv: bytes.slice(16, 28) },
		key,
		bytes.slice(28)
	);
	return new TextDecoder().decode(decrypted);
}
