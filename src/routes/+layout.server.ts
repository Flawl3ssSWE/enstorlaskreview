import { publicationDay } from '$lib/content/publication';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => ({ buildDay: publicationDay() });
