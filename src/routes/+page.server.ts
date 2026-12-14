import { loadReviews } from '#lib/server/published-reviews.js';
import type { PageServerLoad } from './$types';
export const load: PageServerLoad = async () => ({ bars: await loadReviews() });
