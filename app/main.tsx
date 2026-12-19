import { createRoot } from 'react-dom/client';
import Home from './page';
import './arcade/browser.css';
import './globals.css';
import './game-ui.css';
import './arcade/illustrations.css';
import './arcade/title.css';
import './arcade/title-layout.css';
import './arcade/buttons.css';
import './arcade/field.css';
import './arcade/hud.css';
import './arcade/pads.css';
import './arcade/in-field/signals.css';
import './arcade/in-field/bank.css';
import './arcade/replay.css';
import './arcade/lessons.css';
import './arcade/rehearsal.css';
import './scoreboard/results.css';
import './scoreboard/boot-clue.css';
import './scoreboard/interview.css';
import './quick/choices.css';
import './quick/reveal.css';
import './scoreboard/verdict.css';
import './scoreboard/short-results.css';
import './tour/itinerary.css';
import './tour/route.css';
import './tour/pit.css';
import './panels/shell.css';
import './panels/browse.css';
import './quick/free-play.css';
import './panels/settings.css';
import './panels/scrapbook.css';
import './post/postmark.css';
import './panels/studio.css';

// iOS versions before dynamic viewport units include the address bar in
// 100vh. Keep the pads in the visible area without following pinch zoom.
if (!CSS.supports('height', '100dvh')) {
  const fit = () => {
    const viewport = window.visualViewport;
    const height = viewport?.scale === 1 ? viewport.height : window.innerHeight;
    document.documentElement.style.setProperty(
      '--screen-h',
      Math.floor(height) + 'px',
    );
  };
  fit();
  window.addEventListener('resize', fit);
  window.visualViewport?.addEventListener('resize', fit);
  if (import.meta.hot)
    import.meta.hot.dispose(() => {
      window.removeEventListener('resize', fit);
      window.visualViewport?.removeEventListener('resize', fit);
    });
}

const root = document.getElementById('root');
if (!root) throw new Error('The game root is missing.');
createRoot(root).render(<Home />);
