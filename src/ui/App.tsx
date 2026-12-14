import { Component, Show } from 'solid-js';
import { useLocation } from '@solidjs/router';
import type { RouteSectionProps } from '@solidjs/router';
import { ZylemGameElement } from '@zylem/game-lib/web-components';
import {
  registerBuiltInBehaviorSwatchSources,
  registerBuiltInEntityTypes,
} from '@zylem/game-lib/catalog';
import { registerZylemEditor } from '@zylem/editor';
import { BuildLabel } from '@zylem/ui/components';
import { ZYLEM_PACKAGE_VERSIONS } from 'virtual:zylem-versions';
import { isScreenshotModeSearch } from '../screenshot-mode';
import {
  demoViewportStore,
  isMobileLandscapeViewport,
  isMobileShellViewportMode,
} from '../store/demoViewportStore';
import { appStore } from '../store/appStore';
import { editorOverlay } from './App.css';

if (!customElements.get('zylem-game')) {
  customElements.define('zylem-game', ZylemGameElement);
}
registerBuiltInEntityTypes();
registerBuiltInBehaviorSwatchSources();
registerZylemEditor();

declare module 'solid-js' {
  namespace JSX {
    interface IntrinsicElements {
      'zylem-editor': any;
    }
  }
}

const App: Component<RouteSectionProps> = (props) => {
  const location = useLocation();
  const screenshotMode = () => isScreenshotModeSearch(location.search);
  const editorLauncherMode = () =>
    isMobileShellViewportMode(demoViewportStore.viewportControlsMode)
      ? 'hidden'
      : 'floating';

  return (
    <>
      {props.children}
      <Show when={!screenshotMode()}>
        <Show when={!appStore.activeExample || !isMobileLandscapeViewport()}>
          <BuildLabel packages={ZYLEM_PACKAGE_VERSIONS} />
        </Show>
        <zylem-editor
          class={editorOverlay}
          launcher-mode={editorLauncherMode()}
          attr:default-docks={JSON.stringify({ top: ['toolbar'], right: ['main'] })}
        ></zylem-editor>
      </Show>
    </>
  );
};

export default App;
