import { createCamera, Perspectives, type createStage } from '@zylem/game-lib/core';
import { createRect, createSprite } from '@zylem/game-lib/entity';
import { getGlobal, globalChange, setGlobal } from '@zylem/game-lib/globals';
import { createCharacterSheet } from './art';
import { characters, getCharacter, zuchonAnimations, type CharacterId } from './characters';
import { cream, gold, ink, label, notice } from './interface';

const columns = 3;
const rows = 2;
const cardWidth = 162;
const cardHeight = 94;
const gapX = 14;
const rowOffsets = [-60, 54] as const;
const selectedFill = '#1b142d';
const idleBorder = '#3b3054';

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

	stage.add(() => label('Heading', 'Choose your Zuchon', 'top-center', 0, 10, 22, ink, gold, 6));
	stage.add(() => {
		const initial = getCharacter(getGlobal<string>('character'));
		const summary = label('Character summary', initial.summary, 'top-center', 0, 50, 13, ink, gold, 5);
		return summary.onUpdate(globalChange<string>('character', id => summary.updateText(getCharacter(id).summary)));
	});
	stage.add(() => notice('top-center', 0, 82));

	characters.forEach((character, index) => {
		const col = index % columns;
		const row = Math.floor(index / columns);
		const dx = (col - 1) * (cardWidth + gapX);
		const dy = rowOffsets[row]!;

		stage.add(() => {
			const isSelected = (id?: string) => getCharacter(id).id === character.id;
			const selected = isSelected(getGlobal<string>('character'));
			const card = createRect({
				name: 'Card ' + character.id,
				width: cardWidth,
				height: cardHeight,
				radius: 6,
				fillColor: selected ? selectedFill : ink,
				strokeColor: selected ? gold : idleBorder,
				strokeWidth: selected ? 3 : 2,
				screenAnchor: 'center',
				screenPosition: [dx, dy],
				zDistance: 20,
			});
			return card
				.hoverArea({ onClick: () => select(character.id) })
				.onUpdate(globalChange<string>('character', id => {
					const active = isSelected(id);
					card.updateRect({
						fillColor: active ? selectedFill : ink,
						strokeColor: active ? gold : idleBorder,
						strokeWidth: active ? 3 : 2,
					});
				}));
		});

		stage.add(() => createSprite({
			name: 'Preview ' + character.id,
			position: { x: dx, y: -dy + 11, z: 0 },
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
				dy + 33,
				13,
				null,
				selected ? gold : cream,
				2,
			);
			return nameText
				.hoverArea({ onClick: () => select(character.id) })
				.onUpdate(globalChange<string>('character', id => {
					nameText.options.fontColor = isSelected(id) ? gold : cream;
					nameText.updateText(character.name);
				}));
		});
	});

	stage.add(() => label('Start', 'Start  ↵', 'bottom-center', 0, -46, 19, gold, ink, 10)
		.hoverArea({ onClick: onStart }));
	stage.add(() => label('Select controls', 'Select  Arrows or WASD    Start  ↵    Duck  ↓ / S    Box  X', 'bottom-center', 0, -10, 12, ink, cream, 4));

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
