// This is also the order of the Level Builder documents, starting at Stage 3.
export const courses = [
	{ id: 'harbor-approach', name: 'Harbor Approach', background: 'sea.png' },
	{ id: 'copper-coast', name: 'Copper Coast', background: 'sea.png' },
	{ id: 'captains-cove', name: "Captain's Cove", background: 'coast-background.png' },
	{ id: 'lighthouse-pier', name: 'Lighthouse Pier', background: 'coast-background.png' },
	{ id: 'swing-street', name: 'Swing Street', background: 'city-background.png' },
	{ id: 'jazz-row', name: 'Jazz Row', background: 'city-background.png' },
	{ id: 'crown-gardens', name: 'Crown Gardens', background: 'garden-background.png' },
	{ id: 'rose-terrace', name: 'Rose Terrace', background: 'garden-background.png' },
	{ id: 'lunar-lookout', name: 'Lunar Lookout', background: 'moon-background.png' },
	{ id: 'station-deck', name: 'Station Deck', background: 'station-interior.png' },
] as const;

export type Course = typeof courses[number];
