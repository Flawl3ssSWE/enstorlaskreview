const stockholmDate = new Intl.DateTimeFormat('sv-SE', {
	timeZone: 'Europe/Stockholm',
	dateStyle: 'short'
});
const stockholmOffset = new Intl.DateTimeFormat('sv-SE', {
	timeZone: 'Europe/Stockholm',
	timeZoneName: 'longOffset'
});

type ScheduledReview = { publishOn?: string };
type DatedReview = ScheduledReview & { createdAt: string };

export function publicationDay(now = Date.now()): string {
	return stockholmDate.format(now);
}

export function isPublished(review: ScheduledReview, day: string): boolean {
	return !review.publishOn || review.publishOn <= day;
}

export function isPublicationDate(value: unknown): value is string {
	if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000'))
		return false;
	const time = Date.parse(`${value}T00:00:00Z`);
	return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function scheduledPublicationTime(publishOn: string): number {
	const midnight = `${publishOn}T00:00:00`;
	const timezone = stockholmOffset
		.formatToParts(new Date(`${midnight}Z`))
		.find(({ type }) => type === 'timeZoneName')!.value;
	return Date.parse(`${midnight}${timezone.slice(-6)}`);
}

export function publishedAt({ createdAt, publishOn }: DatedReview): string {
	if (!publishOn) return createdAt;
	const scheduled = scheduledPublicationTime(publishOn);
	return scheduled > Date.parse(createdAt) ? new Date(scheduled).toISOString() : createdAt;
}
