import { publicationDay } from '#lib/content/publication.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => ({ buildDay: publicationDay() });
