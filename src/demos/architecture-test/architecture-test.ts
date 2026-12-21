import { foundryFonts } from '@zylem/game-lib/fonts';
import { TEXT_TYPE } from '@zylem/game-lib/entity';
import { createGame, StageManager, type StageBlueprint } from '@zylem/game-lib/core';
import { demoAsset } from '../../assets/manifest';

// Define a stage blueprint
const myStageBlueprint: StageBlueprint = {
  id: 'arch-test-stage',
  name: 'Architecture Test',
  entities: [
    {
      id: 'hello-text',
      type: 'text',
      position: [20, 20],
      data: {
        text: 'Hello Data-Driven World!',
        fontSize: 24,
        fontColor: '#ffedcf',
        backgroundColor: '#251f22',
        screenAnchor: 'top-center',
        screenPosition: [0, 20],
      },
    },
    {
      id: 'test-sprite',
      type: 'sprite',
      position: [0.5, 0.5],
      data: {
        size: { x: 1, y: 1, z: 1 },
        images: [{ name: 'ship', file: demoAsset('general/zylem-ship.png') }],
      },
    },
  ],
};

export default function createDemo() {
  StageManager.registerStaticStage(myStageBlueprint.id, myStageBlueprint);

  const game = createGame({ id: 'arch-test', debug: true });
  game.onSetup(async () => {
    await game.loadStageFromId(myStageBlueprint.id);
    // Keep the blueprint serializable and bind the font to the live entity.
    game.getCurrentStage()?.getEntityByName('hello-text', TEXT_TYPE)?.updateFont(foundryFonts.text);
  });
  return game;
}
