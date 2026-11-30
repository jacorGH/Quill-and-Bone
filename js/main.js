import { Game } from './game.js';

const $ = (s) => document.querySelector(s);
let g;
try {
  g = new Game();
} catch (e) {
  console.error(e);
  $('#title .menu').innerHTML = `<p class="err">This device couldn’t start the renderer.<br><small>${e.message}</small></p>`;
  throw e;
}
window.game = g; // handy for debugging from the console

function refreshTitle() { $('#btnContinue').classList.toggle('hidden', !g.hasSave()); }
g.refreshTitle = refreshTitle;
refreshTitle();
const begin = (fn) => { g.sound.init(); $('#title').classList.add('hidden'); fn(); };
$('#btnNew').onclick = () => { if (g.hasSave() && !confirm('Start a new journey? Your saved progress will be replaced.')) return; begin(() => g.newGame()); };
$('#btnContinue').onclick = () => begin(() => g.continueGame());

// stop iOS rubber-banding / pinch zoom / double-tap zoom
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (!e.target.closest('.scroll')) e.preventDefault(); }, { passive: false });
document.addEventListener('dblclick', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) g.save(); });

let last = performance.now(), last2 = last;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  try { g.update(dt); g.draw(); if (g.mode === 'play') g.perfTick((now - last2) / 1000); } catch (e) { console.error(e); }
  last2 = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
