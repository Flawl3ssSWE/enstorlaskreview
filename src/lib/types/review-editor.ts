import type { ReviewContent } from './bar-review';

export interface ReviewImageReference {
	filename: string;
	sha: string;
	image: string;
}

export interface ReviewEditorData {
	existingSlugs: string[];
	reviews: ReviewContent[];
	imageReferences: ReviewImageReference[];
}
