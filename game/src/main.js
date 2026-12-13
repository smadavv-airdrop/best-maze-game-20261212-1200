// The page's entry point: finds the canvas, builds the game, wires the keyboard and runs the frame
// loop. A `?shot=` query renders one of the screenshot scenes and stops, so the shots the entry
// hands in are frames of this same code; with no query the game plays from its title screen.
import { createGame, SCREEN_PLAY, SCREEN_TITLE } from './game.js';
import { createRenderer, drawFrame, drawTitle, drawEnd, drawPause } from './render.js';
import { buildShot, SHOTS } from './shots.js';
import { wakeAudio } from './audio.js';

const canvas = document.querySelector('#game');
const renderer = createRenderer(canvas);
const params = new URLSearchParams(globalThis.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') ?? '7') || 7;

function fitToWindow() {
  const scale = Math.min(globalThis.innerWidth / canvas.width, globalThis.innerHeight / canvas.height);
  canvas.style.width = `${Math.round(canvas.width * scale)}px`;
  canvas.style.height = `${Math.round(canvas.height * scale)}px`;
}

globalThis.addEventListener('resize', fitToWindow);
fitToWindow();

if (shot !== null && SHOTS.includes(shot)) {
  // A screenshot scene: play the real rules forward to a fixed state, draw it once, then stop.
  const game = buildShot(shot, seed);
  const state = game.state;
  if (state.screen === SCREEN_TITLE) drawTitle(renderer, 1.6);
  else if (state.screen === 'end') drawEnd(renderer, state, 1.2);
  else drawFrame(renderer, state, 1.9);
  document.body.dataset.shot = shot;
} else {
  const game = createGame();
  let last = performance.now();
  let accumulator = 0;

  function frame(now) {
    const elapsed = Math.min(0.05, (now - last) / 1000);
    last = now;
    accumulator += elapsed;
    while (accumulator >= 1 / 120) {
      game.update(1 / 120);
      accumulator -= 1 / 120;
    }
    const state = game.state;
    if (state.screen === SCREEN_TITLE) drawTitle(renderer, elapsed);
    else if (state.screen === SCREEN_PLAY) {
      drawFrame(renderer, state, elapsed);
      if (state.paused) drawPause(renderer);
    } else drawEnd(renderer, state, elapsed);
    requestAnimationFrame(frame);
  }

  globalThis.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    wakeAudio();
    game.press(event.code);
  });

  canvas.addEventListener('pointerdown', () => {
    wakeAudio();
    if (game.state.screen !== SCREEN_PLAY) game.press('Enter');
  });

  requestAnimationFrame(frame);
}
