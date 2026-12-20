// This is also the order of the Level Builder documents, starting at Stage 3.
export const courses = [
	{ id: 'harbor-approach', name: 'Harbor Approach', background: 'sea.png' },
] as const;

export type Course = typeof courses[number];
