import { createCamera, Perspectives, type createStage } from '@zylem/game-lib/core';
import { createSprite } from '@zylem/game-lib/entity';
import { getGlobal, globalChange, setGlobal } from '@zylem/game-lib/globals';
import { createCharacterSheet } from './art';
import { characters, getCharacter, zuchonAnimations, type CharacterId } from './characters';
import { notice } from './interface';
import { addButton, gold, ink, label, panel, surface } from './skin';

const columns = 3;
const rows = 1;
const cardWidth = 162;
const cardHeight = 94;
const gapX = 14;
const rowOffsets = [0] as const;
type Stage = ReturnType<typeof createStage>;

export function createCharacterSelectCamera() {
	return createCamera({
		perspective: Perspectives.Fixed2D, zoom: 432, position: [0, 0, 12], damping: 1, skipDebugOrbit: true,
	});
}

export function setupCharacterSelectStage(stage: Stage, onStart: () => void) {
	function select(id: CharacterId) {
		setGlobal('character', id);
	}

	stage.add(() => panel('Heading panel', 'captain', 'top-center', 0, 4, 340, 48));
	stage.add(() => label('Heading', 'Choose your Zuchon', 'top-center', 0, 5, 32, null, gold));
	stage.add(() => panel('Summary panel', 'pearl', 'top-center', 0, 61, 376, 36));
	stage.add(() => {
		const initial = getCharacter(getGlobal<string>('character'));
		const summary = label('Character summary', initial.summary, 'top-center', 0, 67, 16, null, gold);
		return summary.onUpdate(globalChange<string>('character', id => summary.updateText(getCharacter(id).summary)));
	});
	stage.add(() => notice('top-center', 0, 104));

	characters.forEach((character, index) => {
		const col = index % columns;
		const row = Math.floor(index / columns);
		const dx = (col - 1) * (cardWidth + gapX);
		const dy = rowOffsets[row]!;

		stage.add(() => {
			const isSelected = (id?: string) => getCharacter(id).id === character.id;
			const selected = isSelected(getGlobal<string>('character'));
			const card = panel('Card ' + character.id, selected ? 'ivory' : 'pearl', 'center', dx, dy, cardWidth, cardHeight, 20);
			const refresh = (active: boolean) => {
				card.updateRect({
					...surface(active ? 'ivory' : 'pearl'),
					strokeColor: active ? gold : null, strokeWidth: active ? 3 : 0, radius: 10,
				});
			};
			return card.hoverArea({ onClick: () => select(character.id) })
				.onSetup(() => refresh(isSelected(getGlobal<string>('character'))))
				.onUpdate(globalChange<string>('character', id => refresh(isSelected(id))));
		});

		stage.add(() => createSprite({
			name: 'Preview ' + character.id,
			position: { x: dx, y: -dy + 9, z: 0 },
			sheet: createCharacterSheet(character),
			size: { x: 60, y: 60, z: 1 },
			animations: zuchonAnimations,
		}).onUpdate(({ me, delta }) => {
			const active = getCharacter(getGlobal<string>('character')).id === character.id;
			me.setAnimation(active ? 'run' : 'idle', delta);
		}));

		stage.add(() => {
			const isSelected = (id?: string) => getCharacter(id).id === character.id;
			const selected = isSelected(getGlobal<string>('character'));
			const nameText = label(
				'Name ' + character.id,
				character.name,
				'center',
				dx,
				dy + 28,
				16,
				null,
				selected ? ink : gold,
				2,
			);
			return nameText
				.hoverArea({ onClick: () => select(character.id) })
				.onUpdate(globalChange<string>('character', id => {
					nameText.options.fontColor = isSelected(id) ? ink : gold;
					nameText.updateText(character.name);
				}));
		});
	});

	addButton(stage, {
		name: 'Start', text: 'Start Run', anchor: 'bottom-center', x: 0, y: -66, width: 200, height: 44,
		size: 20, color: 'gold', click: onStart,
	});
	stage.add(() => panel('Controls panel', 'pearl', 'bottom-center', 0, -14, 426, 36));
	stage.add(() => label('Select controls', 'Select  Arrows or WASD    Start  Enter    Duck  ↓ / S    Box  X', 'bottom-center', 0, -21, 16, null, gold));

	let lastX = 0;
	let lastY = 0;
	stage.onSetup(() => {
		lastX = 0;
		lastY = 0;
	});
	stage.onUpdate(({ inputs }) => {
		const x = Math.abs(inputs.p1.axes.Horizontal.value) > 0.5 ? Math.sign(inputs.p1.axes.Horizontal.value) : 0;
		const y = Math.abs(inputs.p1.axes.Vertical.value) > 0.5 ? Math.sign(inputs.p1.axes.Vertical.value) : 0;
		const stepX = x !== 0 && x !== lastX ? x : 0;
		const stepY = y !== 0 && y !== lastY ? y : 0;
		lastX = x;
		lastY = y;
		if (!stepX && !stepY) return;

		const current = characters.findIndex(c => c.id === getCharacter(getGlobal<string>('character')).id);
		const col = ((current % columns) + stepX + columns) % columns;
		const row = (Math.floor(current / columns) + stepY + rows) % rows;
		const next = characters[row * columns + col];
		if (next) select(next.id);
	});
}
