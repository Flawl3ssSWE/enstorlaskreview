import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { supportsPasskeys } from './passkey.js';
import {
	forgetToken,
	savedTokenInfo,
	saveToken,
	unlockToken,
	updateExpiry
} from './saved-token.js';

vi.mock('$app/paths', () => ({ resolve: () => '/enstorlaskreview/' }));

const storageKey = 'soda-github-v1:/enstorlaskreview';
const token = 'test-token-å';
const expiresOn = '2027-01-31';
const signal = new AbortController().signal;
const records = new Map<string, string>();

beforeEach(() => {
	records.clear();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => records.get(key) ?? null,
		setItem: (key: string, value: string) => records.set(key, value),
		removeItem: (key: string) => records.delete(key)
	});
});

afterEach(() => vi.unstubAllGlobals());

it('round-trips an encrypted token and preserves legacy records when editing expiry', async () => {
	const passphrase = 'test passphrase';
	await saveToken(token, { passphrase }, signal, expiresOn);
	expect(savedTokenInfo()).toEqual({ passkey: false, expiresOn });
	const raw = records.get(storageKey)!;
	expect(raw).not.toContain(token);
	expect(raw).not.toContain(passphrase);
	await expect(unlockToken('wrong', signal)).rejects.toThrow();

	records.set(storageKey, JSON.stringify(JSON.parse(raw).bytes));
	expect(savedTokenInfo()).toEqual({ passkey: false, expiresOn: '' });
	updateExpiry(expiresOn);
	expect(savedTokenInfo()?.expiresOn).toBe(expiresOn);
	updateExpiry('');
	expect(savedTokenInfo()?.expiresOn).toBe('');
	await expect(unlockToken(passphrase, signal)).resolves.toBe(token);
});

it('allows deleting unreadable records and never recreates a missing token on expiry edits', async () => {
	records.set(storageKey, '{');
	expect(savedTokenInfo()).toEqual({ passkey: false, expiresOn: '' });
	forgetToken();
	updateExpiry(expiresOn);
	expect(savedTokenInfo()).toBeUndefined();
	await expect(unlockToken('', signal)).rejects.toThrow('Missing token');
});

it('handles disabled storage', () => {
	vi.stubGlobal('localStorage', {
		getItem: () => {
			throw new Error('disabled');
		}
	});
	expect(savedTokenInfo()).toBeUndefined();
});

describe('passkeys', () => {
	const login = 'editor';
	const create = vi.fn();
	const get = vi.fn();
	class Credential {
		rawId = new Uint8Array([1, 2, 3]).buffer;
		constructor(private readonly output?: ArrayBuffer) {}
		getClientExtensionResults() {
			return { prf: { enabled: true, results: this.output && { first: this.output } } };
		}
	}

	beforeEach(() => {
		const output = crypto.getRandomValues(new Uint8Array(32)).buffer;
		create.mockReset().mockResolvedValue(new Credential(output));
		get.mockReset().mockResolvedValue(new Credential(output));
		vi.stubGlobal('PublicKeyCredential', Credential);
		vi.stubGlobal('window', { isSecureContext: true, PublicKeyCredential: Credential });
		vi.stubGlobal('navigator', { credentials: { create, get } });
	});

	it('allows older providers unless PRF is explicitly unsupported and requires a secure context', async () => {
		expect(await supportsPasskeys()).toBe(true);
		vi.stubGlobal('PublicKeyCredential', {
			getClientCapabilities: async () => ({ 'extension:prf': false })
		});
		expect(await supportsPasskeys()).toBe(false);
		vi.stubGlobal('window', { isSecureContext: false, PublicKeyCredential: Credential });
		expect(await supportsPasskeys()).toBe(false);
	});

	it('unlocks using the registered credential and the same PRF salt', async () => {
		await saveToken(token, { login }, signal, '');
		expect(get).not.toHaveBeenCalled();
		expect(savedTokenInfo()).toEqual({ passkey: true, expiresOn: '' });
		updateExpiry(expiresOn);
		await expect(unlockToken('', signal)).resolves.toBe(token);
		const registration = create.mock.calls[0][0].publicKey;
		expect(registration.authenticatorSelection.userVerification).toBe('required');
		expect(get.mock.calls[0][0]).toMatchObject({
			signal,
			publicKey: {
				userVerification: 'required',
				allowCredentials: [{ type: 'public-key', id: new Uint8Array([1, 2, 3]) }],
				extensions: registration.extensions
			}
		});
	});

	it('requests PRF at authentication when registration omits the result', async () => {
		create.mockResolvedValueOnce(new Credential());
		await saveToken(token, { login }, signal, expiresOn);
		expect(get).toHaveBeenCalledOnce();
		await expect(unlockToken('', signal)).resolves.toBe(token);
	});

	it('does not store a token when the provider returns an invalid PRF result', async () => {
		create.mockResolvedValueOnce(new Credential(new ArrayBuffer(16)));
		await expect(saveToken(token, { login }, signal, '')).rejects.toThrow('PRF unavailable');
		expect(savedTokenInfo()).toBeUndefined();
	});

	it('respects cancellation before writing', async () => {
		const controller = new AbortController();
		const saving = saveToken(token, { login }, controller.signal, '');
		controller.abort();
		await expect(saving).rejects.toMatchObject({ name: 'AbortError' });
		expect(savedTokenInfo()).toBeUndefined();
	});

	it('does not overwrite a concurrent change or return a deleted token', async () => {
		const saving = saveToken(token, { login }, signal, '');
		records.set(storageKey, 'replacement');
		await expect(saving).rejects.toThrow('Storage changed');
		expect(records.get(storageKey)).toBe('replacement');

		await saveToken(token, { login }, signal, '');
		const unlocking = unlockToken('', signal);
		forgetToken();
		await expect(unlocking).rejects.toThrow('Storage changed');
	});
});
