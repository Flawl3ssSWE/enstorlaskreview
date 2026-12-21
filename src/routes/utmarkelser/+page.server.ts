import { loadReviews } from '#lib/server/published-reviews.js';
import { isSodaReview, reviewDisplayName } from '#lib/content/soda.js';
import type { PublicReview } from '#lib/types/bar-review.js';
import type { PageServerLoad } from './$types';

const awards = [
	{
		name: 'Kylskåpsklassikern',
		rule: 'En läskfavorit med 5 av 5 i återköpspotential.',
		qualifies: (r) => !!r.favorite && r.repurchasePotential === 5
	},
	{
		name: 'Smakbomben',
		rule: 'Full pott för smaken, 5 av 5.',
		qualifies: (r) => (r.sodaTasting?.ratings.taste ?? r.sodaRatings?.taste) === 5
	},
	{
		name: 'Bubbelraketen',
		rule: 'Kolsyra på högsta nivån i smakprofilen och minst 4 i munkänsla.',
		qualifies: (r) =>
			r.sodaTasting?.profile.carbonation === 5 && r.sodaTasting.ratings.mouthfeel >= 4
	},
	{
		name: 'Snyggast på hyllan',
		rule: 'Både namnet och förpackningen får 5 av 5.',
		qualifies: (r) => r.sodaTasting?.extras.packaging === 5 && r.sodaTasting.extras.name === 5
	},
	{
		name: 'Sista klunken',
		rule: 'Både smaken och eftersmaken får 5 av 5.',
		qualifies: (r) => r.sodaTasting?.ratings.aftertaste === 5 && r.sodaTasting.ratings.taste === 5
	},
	{
		name: 'Noll socker, full pott',
		rule: 'Sockerfri läsk med tre av tre muggar.',
		qualifies: (r) => r.sugarType === 'sugar-free' && r.rating === 3
	}
] satisfies { name: string; rule: string; qualifies: (r: PublicReview) => boolean }[];

export const load: PageServerLoad = async () => {
	const reviews = (await loadReviews()).filter(isSodaReview);
	return {
		awards: awards.map(({ name, rule, qualifies }) => ({
			name,
			rule,
			winners: reviews.filter(qualifies).map((review) => ({
				name: reviewDisplayName(review),
				author: review.author,
				slug: review.slug,
				publishOn: review.publishOn,
				image: review.image,
				focusX: review.imageFocusX,
				focusY: review.imageFocusY,
				zoom: review.imageZoom
			}))
		}))
	};
};
