import { fillRating, fillTasting, openEditorTools } from './review-editor-helpers';
import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import fixture from './fixtures/content/testsoda.json' with { type: 'json' };

const token = 'fake-browser-test-token';
const prUrl = 'https://github.com/Flawl3ssSWE/enstorlaskreview/pull/123';

async function mockGitHub(
	page: Page,
	options: {
		expiration?: string;
		rejectAuth?: boolean;
		failPr?: boolean;
		stale?: boolean;
		executable?: boolean;
		trusted?: boolean;
		failAutoMerge?: boolean;
		additionalReviews?: number;
		sharedImage?: boolean;
	} = {}
) {
	const writes: { path: string; body: Record<string, unknown> }[] = [];
	const reviewReads: string[] = [];
	const gitBlobSha = (bytes: Buffer) =>
		createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
	const fixtureBytes = options.stale
		? Buffer.from(JSON.stringify({ ...fixture, description: 'Ändrat på GitHub' }))
		: await readFile('tests/fixtures/content/testsoda.json');
	const reviews = new Map([
		[gitBlobSha(fixtureBytes), { slug: fixture.slug, bytes: fixtureBytes }]
	]);
	if (options.sharedImage) {
		const bytes = await readFile('tests/fixtures/content/schemalagd-testlask.json');
		reviews.set(gitBlobSha(bytes), { slug: 'schemalagd-testlask', bytes });
	}
	for (let i = 0; i < (options.additionalReviews ?? 0); i++) {
		const slug = `extra-testlask-${i}`;
		const bytes = Buffer.from(JSON.stringify({ ...fixture, slug }));
		reviews.set(gitBlobSha(bytes), { slug, bytes });
	}
	let branchExists = false;
	let prExists = false;
	let failPr = options.failPr;
	let failAutoMerge = options.failAutoMerge;
	let reviewPath = '';
	let imagePath = '';
	await page.route('https://api.github.com/**', async (route) => {
		const request = route.request();
		const path = new URL(request.url()).pathname;
		const headers = {
			...(options.expiration && path === '/user'
				? {
						'Access-Control-Expose-Headers': 'GitHub-Authentication-Token-Expiration',
						'GitHub-Authentication-Token-Expiration': options.expiration
					}
				: {}),
			'access-control-allow-origin': '*',
			'access-control-allow-methods': 'GET, POST, OPTIONS',
			'access-control-allow-headers': 'authorization, content-type, accept, x-github-api-version'
		};
		if (request.method() === 'OPTIONS') {
			await route.fulfill({ status: 204, headers });
			return;
		}
		expect(request.headers().authorization).toBe(`Bearer ${token}`);
		const respond = (json: unknown, status = 200) => route.fulfill({ json, status, headers });
		const body = request.method() === 'POST' ? request.postDataJSON() : undefined;
		if (body) {
			expect(JSON.stringify(body)).not.toContain(token);
			writes.push({ path, body });
		}
		if (path === '/user')
			return respond(
				{ login: options.trusted ? 'Flawl3ssSWE' : 'TestReviewer', name: 'Lisa Svensson' },
				options.rejectAuth ? 401 : 200
			);
		if (path.endsWith('/pulls/123'))
			return respond({
				number: 123,
				node_id: 'PR_node',
				state: 'open',
				draft: false,
				user: { login: 'Flawl3ssSWE' },
				base: { ref: 'main', repo: { full_name: 'Flawl3ssSWE/enstorlaskreview' } },
				head: { sha: 'new-commit', repo: { full_name: 'Flawl3ssSWE/enstorlaskreview' } },
				changed_files: 2,
				auto_merge: null
			});
		if (path.endsWith('/pulls/123/files'))
			return respond([
				{ filename: reviewPath, status: 'added' },
				{ filename: imagePath, status: 'added' }
			]);
		if (path.endsWith('/git/trees/new-commit'))
			return respond({
				truncated: false,
				tree: [
					{ path: reviewPath, mode: '100644', type: 'blob' },
					{ path: imagePath, mode: '100644', type: 'blob' }
				]
			});
		if (path === '/graphql') {
			if (failAutoMerge) {
				failAutoMerge = false;
				return respond({ errors: [{ message: 'Not enabled' }] });
			}
			return respond({
				data: {
					enablePullRequestAutoMerge: { pullRequest: { autoMergeRequest: { enabledAt: 'now' } } }
				}
			});
		}
		if (path.endsWith('/enstorlaskreview')) return respond({ permissions: { push: true } });
		if (path.endsWith('/branches/main'))
			return respond({
				protected: true,
				protection: {
					required_status_checks: {
						contexts: ['build', 'dependency-review', 'review-automerge-policy']
					}
				}
			});
		if (path.endsWith('/git/ref/heads/main')) return respond({ object: { sha: 'parent' } });
		if (path.endsWith('/git/commits/parent')) return respond({ tree: { sha: 'base-tree' } });
		if (path.endsWith('/git/trees/base-tree'))
			return respond({
				truncated: false,
				tree: [
					...Array.from(reviews, ([sha, { slug }]) => ({
						path: `content/reviews/${slug}.json`,
						type: 'blob',
						mode: options.executable ? '100755' : '100644',
						sha
					})),
					{
						path: 'content/reviews/images/test-bar.png',
						type: 'blob',
						mode: options.executable ? '100755' : '100644',
						sha: 'image'
					}
				]
			});
		const record = reviews.get(path.split('/').at(-1) ?? '');
		if (!body && path.includes('/git/blobs/') && record) {
			reviewReads.push(record.slug);
			return respond({
				encoding: 'base64',
				content: record.bytes.toString('base64')
			});
		}
		if (path.endsWith('/git/blobs/image'))
			return respond({
				encoding: 'base64',
				content: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString('base64')
			});
		if (path.endsWith('/git/blobs'))
			return respond({ sha: body.encoding === 'base64' ? 'new-image' : 'new-json' });
		if (path.endsWith('/git/trees')) {
			reviewPath = body.tree[0].path;
			imagePath = body.tree[1]?.path;
			return respond({ sha: 'new-tree' });
		}
		if (path.endsWith('/git/commits')) return respond({ sha: 'new-commit' });
		if (path.includes('/git/ref/heads/reviews/'))
			return respond(
				branchExists ? { object: { sha: 'new-commit' } } : {},
				branchExists ? 200 : 404
			);
		if (path.endsWith('/git/refs')) {
			branchExists = true;
			return respond({ ref: body.ref });
		}
		if (path.endsWith('/pulls') && !body)
			return respond(prExists ? [{ html_url: prUrl, number: 123 }] : []);
		if (path.endsWith('/pulls') && body) {
			if (failPr) {
				failPr = false;
				return respond({}, 403);
			}
			prExists = true;
			return respond({ html_url: prUrl, number: 123 });
		}
		throw new Error(`Unexpected GitHub request: ${path}`);
	});
	return { writes, reviewReads };
}

async function fillReview(page: Page, wizard: boolean) {
	await page.goto(wizard ? 'skapa/wizard/' : 'skapa/');
	await openEditorTools(page);
	if (!wizard)
		await page.getByRole('button', { name: 'Visa hela formuläret', exact: true }).click();
	await page
		.getByLabel('Bild till recensionen')
		.setInputFiles('tests/fixtures/images/test-bar.png');
	await expect(page.getByText('Komprimerad bild:')).toBeVisible();
	if (wizard) await page.getByRole('button', { name: 'Nästa', exact: true }).click();
	await page.getByLabel('Läskens namn / rubrik').fill('Publicerad testläsk');
	await page.getByLabel('Märke', { exact: true }).fill('Testläsk');
	await page.getByLabel('Författare', { exact: true }).fill('Test');
	await page.locator('#review-1-volume').selectOption('330');
	await page.getByLabel('Serveringstemperatur', { exact: true }).selectOption('Kylskåpskall');
	await page.getByLabel('Is', { exact: true }).selectOption('false');
	await page.locator('#review-1-price').fill('20');
	if (wizard) await page.getByRole('button', { name: 'Nästa', exact: true }).click();
	await page.getByLabel('Fri text').fill('Frisk läsk med **tydlig smak**.');
	await fillTasting(page);
	await fillRating(page, 'extra-name', 3);
	await fillRating(page, 'extra-packaging', 3);
	await page.locator('#repurchase-potential').selectOption('3');
	await fillRating(page, 'extra-value', 3);
	if (wizard) await page.getByRole('button', { name: 'Nästa', exact: true }).click();
}

async function connect(page: Page, account = 'TestReviewer') {
	await page.getByLabel('GitHub-token', { exact: true }).fill(token);
	await page.getByRole('button', { name: 'Anslut till GitHub', exact: true }).click();
	await expect(page.getByText('Ansluten som')).toContainText(account);
}

test.describe('before the editor mounts', () => {
	test.use({ javaScriptEnabled: false });

	test('the token field cannot accept credentials yet', async ({ page }) => {
		await page.goto('skapa/');
		await expect(page.locator('#github-token')).toBeDisabled();
	});
});

for (const trusted of [true, false]) {
	test(`first step uses ${trusted ? 'Anton for Flawl3ssSWE' : 'the GitHub first name'} for new reviews only`, async ({
		page
	}) => {
		await mockGitHub(page, { trusted });
		await page.goto('skapa/');
		await connect(page, trusted ? 'Flawl3ssSWE' : 'TestReviewer');
		await page.getByRole('button', { name: '2. Data', exact: true }).click();
		const author = page.getByLabel('Författare', { exact: true });
		await expect(author).toHaveValue(trusted ? 'Anton' : 'Lisa');
		await openEditorTools(page);
		await page.getByLabel('Redigera en befintlig recension').selectOption('testsoda');
		await page.getByRole('button', { name: '2. Data', exact: true }).click();
		await expect(author).toHaveValue(fixture.author);
		await page.getByLabel('Redigera en befintlig recension').selectOption('');
		await page.getByRole('button', { name: '2. Data', exact: true }).click();
		await expect(author).toHaveValue(trusted ? 'Anton' : 'Lisa');
	});
}
for (const wizard of [false, true]) {
	test(`${wizard ? 'wizard' : 'editor'} submits a PR and keeps credentials transient`, async ({
		page
	}) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		const { writes, reviewReads } = await mockGitHub(page, { additionalReviews: 60 });
		await fillReview(page, wizard);
		await connect(page);
		await page.getByRole('button', { name: 'Skicka som PR', exact: true }).click();
		await expect(page.getByRole('link', { name: 'Öppna PR', exact: true })).toHaveAttribute(
			'href',
			prUrl
		);
		expect(reviewReads).toEqual([]);
		const tree = writes.find((item) => item.path.endsWith('/git/trees'))!.body;
		expect(tree.base_tree).toBe('base-tree');
		expect(tree.tree).toHaveLength(2);
		const exported = JSON.parse(
			writes.find((item) => item.body.encoding === 'utf-8')!.body.content as string
		);
		expect(exported).toMatchObject({
			title: 'Publicerad testläsk',
			author: 'Test',
			slug: 'testlask-publicerad-testlask-test',
			image: 'testlask-publicerad-testlask-test.webp'
		});
		expect(JSON.stringify(exported)).not.toContain(token);
		await page.getByRole('button', { name: 'Skicka som PR', exact: true }).click();
		expect(writes.filter((item) => item.path.endsWith('/pulls'))).toHaveLength(1);
		expect(
			await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
		).not.toContain(token);
		await page.getByRole('button', { name: 'Koppla från', exact: true }).click();
		await expect(page.getByLabel('GitHub-token', { exact: true })).toHaveValue('');
		const downloaded = page.waitForEvent('download');
		await page.getByRole('button', { name: 'Ladda ner JSON', exact: true }).click();
		expect(await readFile((await (await downloaded).path())!, 'utf8')).not.toContain(token);
		await page.reload();
		await page.getByRole('button', { name: '4. Skicka recension', exact: true }).click();
		await expect(page.getByLabel('GitHub-token', { exact: true })).toHaveValue('');
		expect(errors).toEqual([]);
	});
}

test('failed PR submission preserves form and retries the same branch', async ({ page }) => {
	const { writes } = await mockGitHub(page, { failPr: true });
	await fillReview(page, false);
	await connect(page);
	await page.getByRole('button', { name: 'Skicka som PR', exact: true }).click();
	await expect(page.getByRole('alert')).toContainText('behörigheter');
	await expect(
		page.getByRole('link', { name: 'Öppna grenen på GitHub', exact: true })
	).toBeVisible();
	await expect(page.getByLabel('Läskens namn / rubrik')).toHaveValue('Publicerad testläsk');
	await page.getByLabel('Fri text').fill('Ändrat efter försöket');
	await expect(page.getByRole('link', { name: 'Öppna grenen på GitHub', exact: true })).toHaveCount(
		0
	);
	await page.getByLabel('Fri text').fill('Frisk läsk med **tydlig smak**.');
	await expect(
		page.getByRole('link', { name: 'Öppna grenen på GitHub', exact: true })
	).toBeVisible();
	await page.getByRole('button', { name: 'Skicka som PR', exact: true }).click();
	await expect(page.getByRole('link', { name: 'Öppna PR', exact: true })).toBeVisible();
	expect(writes.filter((item) => item.path.endsWith('/git/refs'))).toHaveLength(1);
	expect(writes.filter((item) => item.path.endsWith('/git/commits'))).toHaveLength(1);
});

test('invalid credentials leave downloads available', async ({ page }) => {
	const { writes } = await mockGitHub(page, { rejectAuth: true });
	await fillReview(page, false);
	await page.getByLabel('GitHub-token', { exact: true }).fill(token);
	await page.getByRole('button', { name: 'Anslut till GitHub', exact: true }).click();
	await expect(page.getByRole('alert')).toContainText('ogiltig');
	const downloaded = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Ladda ner JSON', exact: true }).click();
	await downloaded;
	await expect(page.getByRole('button', { name: 'Skicka som PR', exact: true })).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Ladda ner bild', exact: true })).toBeEnabled();
	await expect(page.getByRole('alert')).not.toContainText(token);
	await expect(page.getByLabel('GitHub-token')).toHaveAttribute('type', 'password');
	await expect(page.getByLabel('GitHub-token')).toHaveAttribute('autocomplete', 'current-password');
	await expect(page.getByRole('status').filter({ hasText: 'JSON-filen är klar' })).toBeVisible();
	await expect(page.getByLabel('Läskens namn / rubrik')).toHaveValue('Publicerad testläsk');
	expect(writes).toHaveLength(0);
});

test('published edits retain images and stale edits are blocked', async ({ page }) => {
	const { writes, reviewReads } = await mockGitHub(page, {
		stale: true,
		executable: true,
		additionalReviews: 60
	});
	await page.goto('skapa/');
	await openEditorTools(page);
	await page.getByRole('button', { name: 'Visa hela formuläret', exact: true }).click();
	await page.getByText('Stället (valfritt)', { exact: true }).click();
	await page.getByText('Avancerade inställningar', { exact: true }).click();
	await page.getByLabel('Redigera en befintlig recension').selectOption('testsoda');
	await page.getByLabel('Fri text').fill('Min ändring');
	await connect(page);
	await page.getByRole('button', { name: 'Skicka som PR', exact: true }).click();
	await expect(page.getByRole('alert')).toContainText('ändrats eller tagits bort');
	expect(writes).toHaveLength(0);
	expect(reviewReads).toEqual(['testsoda']);
	const retry = await mockGitHub(page, { executable: true, additionalReviews: 60 });
	await page.getByRole('button', { name: 'Skicka som PR', exact: true }).click();
	await expect(page.getByRole('link', { name: 'Öppna PR', exact: true })).toBeVisible();
	expect(retry.reviewReads).toEqual(['testsoda']);
});

test('image replacement uses the build index to preserve an image shared by a scheduled review', async ({
	page
}) => {
	const { writes, reviewReads } = await mockGitHub(page, { sharedImage: true });
	await page.goto('skapa/');
	await openEditorTools(page);
	await page.getByRole('button', { name: 'Visa hela formuläret', exact: true }).click();
	await page.getByLabel('Redigera en befintlig recension').selectOption('testsoda');
	await page
		.getByLabel('Bild till recensionen')
		.setInputFiles('tests/fixtures/images/test-bar.png');
	await expect(page.getByText('Komprimerad bild:')).toBeVisible();
	await connect(page);
	await page.getByRole('button', { name: 'Skicka som PR', exact: true }).click();
	await expect(page.getByRole('link', { name: 'Öppna PR', exact: true })).toBeVisible();
	expect(reviewReads).toEqual(['testsoda']);
	const tree = writes.find((item) => item.path.endsWith('/git/trees'))!.body;
	expect(tree.tree).toHaveLength(2);
	expect(tree.tree).not.toContainEqual(
		expect.objectContaining({ path: 'content/reviews/images/test-bar.png' })
	);
});

for (const wizard of [false, true]) {
	test(`${wizard ? 'wizard' : 'editor'} hides publication status for changed and switched reviews`, async ({
		page
	}) => {
		await mockGitHub(page);
		await fillReview(page, wizard);
		await connect(page);
		await page.getByRole('button', { name: 'Skicka som PR', exact: true }).click();
		const link = page.getByRole('link', { name: 'Öppna PR', exact: true });
		await expect(link).toBeVisible();
		if (wizard) await page.getByRole('button', { name: '2. Data', exact: true }).click();
		await page.getByLabel('Läskens namn / rubrik').fill('Annan läsk');
		if (wizard)
			await page.getByRole('button', { name: '4. Skicka recension', exact: true }).click();
		await expect(link).toHaveCount(0);
		await expect(page.getByText('Din PR är klar.', { exact: false })).toHaveCount(0);
		await page.getByLabel('Redigera en befintlig recension').selectOption('testsoda');
		await expect(link).toHaveCount(0);
		await expect(page.getByText('Din PR är klar.', { exact: false })).toHaveCount(0);
	});
}

test('imports and reloads a current GitHub review before deployment without losing conflict protection', async ({
	page
}) => {
	const { writes, reviewReads } = await mockGitHub(page, {
		stale: true,
		additionalReviews: 60
	});
	await page.goto('skapa/');
	await openEditorTools(page);
	await page.getByRole('button', { name: 'Visa hela formuläret', exact: true }).click();
	await page.getByText('Stället (valfritt)', { exact: true }).click();
	await page.getByText('Avancerade inställningar', { exact: true }).click();
	await page.getByLabel('Recensionens JSON-fil').setInputFiles({
		name: 'testsoda.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify({ ...fixture, description: 'Ändrat på GitHub' }))
	});
	await connect(page);
	await page.getByRole('button', { name: 'Skicka som PR', exact: true }).click();
	await expect(page.getByRole('alert')).toContainText('ändrats eller tagits bort');
	expect(reviewReads.splice(0)).toEqual(['testsoda']);
	await page
		.getByRole('button', { name: 'Ladda aktuell recension från GitHub', exact: true })
		.click();
	await expect(
		page.getByText('Den aktuella recensionen från GitHub är inläst.', { exact: false })
	).toBeVisible();
	await expect(page.getByLabel('Fri text')).toHaveValue('Ändrat på GitHub');
	expect(reviewReads.splice(0)).toEqual(['testsoda']);
	await page.getByLabel('Fri text').fill('Min ändring efter inläsningen');
	await page.getByRole('button', { name: 'Skicka som PR', exact: true }).click();
	await expect(page.getByRole('link', { name: 'Öppna PR', exact: true })).toBeVisible();
	expect(reviewReads).toEqual(['testsoda']);
	const exported = JSON.parse(
		writes.find((item) => item.body.encoding === 'utf-8')!.body.content as string
	);
	expect(exported).toMatchObject({
		description: 'Min ändring efter inläsningen',
		createdAt: fixture.createdAt,
		image: fixture.image
	});
});

for (const wizard of [false, true]) {
	test(`${wizard ? 'wizard' : 'full form'} blocks PR writes without repurchase potential`, async ({
		page
	}) => {
		const { writes } = await mockGitHub(page);
		await fillReview(page, wizard);
		if (wizard) await page.getByRole('button', { name: '3. Smak', exact: true }).click();
		await page.locator('#repurchase-potential').selectOption('');
		if (wizard)
			await page.getByRole('button', { name: '4. Skicka recension', exact: true }).click();
		await connect(page);
		await page.getByRole('button', { name: 'Skicka som PR', exact: true }).click();
		await expect(page.locator('#repurchase-potential')).toBeFocused();
		expect(writes).toHaveLength(0);
		await page.locator('#repurchase-potential').selectOption('5');
		if (wizard)
			await page.getByRole('button', { name: '4. Skicka recension', exact: true }).click();
		await page.getByRole('button', { name: 'Skicka som PR', exact: true }).click();
		await expect(page.getByRole('link', { name: 'Öppna PR', exact: true })).toBeVisible();
	});
}

for (const failAutoMerge of [false, true]) {
	test(`trusted new-review automerge preserves the PR and retries: ${failAutoMerge}`, async ({
		page
	}) => {
		const { writes } = await mockGitHub(page, { trusted: true, failAutoMerge });
		await fillReview(page, false);
		await connect(page, 'Flawl3ssSWE');
		await page.getByRole('button', { name: 'Skicka som PR', exact: true }).click();
		await expect(page.getByRole('link', { name: 'Öppna PR', exact: true })).toHaveAttribute(
			'href',
			prUrl
		);
		if (failAutoMerge) {
			await expect(
				page.getByText('automatisk merge kunde inte aktiveras.', { exact: false })
			).toBeVisible();
			await page.getByRole('button', { name: 'Skicka som PR', exact: true }).click();
		}
		await expect(page.getByText('Automatisk merge är aktiverad', { exact: false })).toBeVisible();
		expect(writes.filter((item) => item.path.endsWith('/pulls'))).toHaveLength(1);
		expect(writes.filter((item) => item.path.endsWith('/git/commits'))).toHaveLength(1);
		expect(writes.filter((item) => item.path === '/graphql').at(-1)?.body.variables).toEqual({
			id: 'PR_node',
			head: 'new-commit'
		});
	});
}

test('saved credentials require a passphrase after reload and are erased on disconnect', async ({
	page
}) => {
	await mockGitHub(page);
	await page.goto('skapa/');
	const phrase = 'fake passphrase for testing';
	const input = page.getByLabel('Lösenfras för GitHub-nyckeln');
	await page.getByLabel('Spara med lösenfras').check();
	await input.fill(phrase);
	await connect(page);
	const storage = await page.evaluate(() => JSON.stringify(localStorage));
	expect(storage).toContain('soda-github-v1');
	expect(storage).not.toContain(token);
	expect(storage).not.toContain(phrase);
	await page.reload();
	await input.fill('wrong');
	const unlock = page.getByRole('button', { name: 'Lås upp och anslut' });
	await unlock.click();
	await expect(page.getByText(/Kunde inte låsa upp/)).toBeVisible();
	await input.fill(phrase);
	await unlock.click();
	await expect(page.getByText('Ansluten som')).toContainText('TestReviewer');
	await page.getByRole('button', { name: 'Koppla från' }).click();
	expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('soda-github-v1');
	await expect(page.getByLabel('GitHub-token', { exact: true })).toHaveValue('');
});

async function virtualPasskey(page: Page) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			ctap2Version: 'ctap2_1',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true,
			hasPrf: true
		}
	});
	await mockGitHub(page);
	// WebAuthn requires a domain name for its relying party.
	await page.goto(`http://localhost:4173${process.env.BASE_PATH ?? ''}/skapa/`);
}

test('a verified passkey unlocks the local token after reload and disconnect removes it', async ({
	page
}) => {
	await virtualPasskey(page);
	await connect(page);
	await page.getByRole('button', { name: 'Spara med passkey' }).click();
	await expect(page.getByText('Sparad med passkey i den här webbläsaren.')).toBeVisible();
	const stored = await page.evaluate(() => JSON.stringify(localStorage));
	expect(stored).toContain('soda-github-v1');
	expect(stored).not.toContain(token);
	await page.reload();
	const unlock = page.getByRole('button', { name: 'Anslut med passkey' });
	await expect(unlock).toBeVisible();
	await expect(page.getByText('Ansluten som')).toHaveCount(0);
	await unlock.click();
	await expect(page.getByText('Ansluten som')).toContainText('TestReviewer');
	await page.getByRole('button', { name: 'Koppla från' }).click();
	await page.reload();
	await expect(page.getByLabel('GitHub-token', { exact: true })).toHaveValue('');
});

test('cancelled passkey migration keeps the passphrase copy until setup succeeds', async ({
	page
}) => {
	await virtualPasskey(page);
	await page.getByLabel('Spara med lösenfras').check();
	const phrase = 'another test passphrase';
	const field = page.getByLabel('Lösenfras för GitHub-nyckeln');
	await field.fill(phrase);
	await connect(page);
	await page.evaluate(() => {
		navigator.credentials.create = async () => {
			throw new DOMException('Cancelled', 'NotAllowedError');
		};
	});
	const migrate = page.getByRole('button', { name: 'Byt till passkey' });
	await migrate.click();
	await expect(page.getByText(/Kunde inte spara med passkey/)).toBeVisible();
	await page.reload();
	await field.fill(phrase);
	await page.getByRole('button', { name: 'Lås upp och anslut' }).click();
	await migrate.click();
	await expect(page.getByText('Sparad med passkey i den här webbläsaren.')).toBeVisible();
	await page.reload();
	await page.evaluate(() => {
		navigator.credentials.get = async () => {
			throw new DOMException('Cancelled', 'NotAllowedError');
		};
	});
	await page.getByRole('button', { name: 'Anslut med passkey' }).click();
	await expect(page.getByText(/Kunde inte låsa upp med passkey/)).toBeVisible();
	await expect(page.getByText('Ansluten som')).toHaveCount(0);
	await page.getByRole('button', { name: 'Radera sparad nyckel' }).click();
	await expect(page.getByLabel('GitHub-token', { exact: true })).toHaveValue('');
});

test('GitHub expiry warns seven days ahead on both wizard steps and clears on disconnect', async ({
	page
}) => {
	await page.clock.setFixedTime(new Date('2099-06-08T12:00:00Z'));
	await mockGitHub(page, { expiration: '2099-06-14 23:00:00 UTC' });
	await page.goto('skapa/');
	await connect(page);
	const warning = page.getByText('Din token går ut om 7 dagar (2099-06-15).');
	await expect(warning).toBeVisible();
	await expect(page.getByRole('link', { name: 'Hantera på GitHub' })).toHaveAttribute(
		'href',
		'https://github.com/settings/personal-access-tokens'
	);
	await page.getByRole('button', { name: '4. Skicka recension' }).click();
	await expect(warning).toBeVisible();
	await page.getByRole('button', { name: 'Koppla från' }).click();
	await expect(warning).toHaveCount(0);
});

test('manual expiry stays with an encrypted token and is visible before unlocking', async ({
	page
}) => {
	await page.clock.setFixedTime(new Date('2099-06-08T12:00:00Z'));
	await mockGitHub(page);
	await page.goto('skapa/');
	await page.getByLabel('Spara med lösenfras').check();
	const phrase = 'fake passphrase for testing';
	await page.getByLabel('Lösenfras för GitHub-nyckeln').fill(phrase);
	await connect(page);
	await page.getByText('Ange utgångsdatum').click();
	const date = page.getByLabel('Utgångsdatum för token');
	await date.fill('2099-06-16');
	await expect(page.getByText('Giltig till 2099-06-16.')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Hantera på GitHub' })).toHaveCount(0);
	await page.clock.setFixedTime(new Date('2099-06-16T10:00:00Z'));
	await page.reload();
	await expect(page.getByText(/Din token går ut i dag/)).toBeVisible();
	await page.getByLabel('Lösenfras för GitHub-nyckeln').fill(phrase);
	await page.getByRole('button', { name: 'Lås upp och anslut' }).click();
	await page.getByText('Ändra utgångsdatum').click();
	await date.fill('');
	await page.reload();
	await expect(page.getByText(/Din token går ut/)).toHaveCount(0);
});
