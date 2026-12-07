import { loadReviewEditor } from '#lib/server/review-editor.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => loadReviewEditor();
