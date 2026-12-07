// Comet Cup Soccer — entry point: game loop, screen flow and wiring.
// One job: own the loop and connect input, simulation, sound and render.

import { VIEW } from './config.js';
import { attachInput, consumeEdges, createInput } from './input.js';
import { render } from './render.js';
import { applyShot } from './shots.js';
import { createSound, goalSound, kickSound, passSound, whistleSound } from './sound.js';
import { createMatch, restartMatch, startMatch, stepMatch } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.w;
canvas.height = VIEW.h;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1);
const shot = params.get('shot');
let match = createMatch(seed);
if (shot) match = applyShot(match, shot);

const input = createInput();
const sound = createSound();
let lastScore = match.score.home + match.score.away;
let lastPhase = match.phase;

function onAction(code) {
  if (match.phase === 'title' && (code === 'Enter' || code === 'Pointer' || code === 'Space')) {
    startMatch(match);
    whistleSound(sound);
    return;
  }
  if (match.phase === 'fulltime' && code === 'KeyR') {
    match = restartMatch(match);
    lastScore = 0;
    return;
  }
  if (match.phase === 'title' && code === 'KeyR') {
    match = restartMatch(match);
    lastScore = 0;
  }
}
attachInput(input, canvas, onAction);

// Clicking the pitch shoots toward the click when the human has the ball,
// or just starts the match from the title screen.
canvas.addEventListener('pointerdown', () => {
  if (match.phase !== 'play') return;
  const c = match.controlled;
  if (!c || match.ball.owner !== c) return;
  const b = match.ball;
  const dx = input.pointer.x - b.x, dy = input.pointer.y - b.y;
  const d = Math.hypot(dx, dy) || 1;
  b.vx = (dx / d) * 620;
  b.vy = (dy / d) * 620;
  b.x += (dx / d) * 24;
  b.y += (dy / d) * 24;
  b.owner = null;
  b.lastTouch = 'home';
  c.kickCooldown = 0.35;
  kickSound(sound);
});

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  while (acc >= STEP) {
    acc -= STEP;
    const edges = consumeEdges(input);
    const hadBall = match.ball.owner;
    stepMatch(match, { ...input, pass: edges.pass, shoot: edges.shoot }, STEP);
    if (match.ball.owner !== hadBall && match.ball.owner) {
      if (match.ball.owner.team === 'home' && match.controlled === match.ball.owner) kickSound(sound);
    }
    if (edges.pass && match.ball.owner === null) passSound(sound);
    const total = match.score.home + match.score.away;
    if (total > lastScore) { goalSound(sound); lastScore = total; }
    if (match.phase === 'fulltime' && lastPhase !== 'fulltime') whistleSound(sound);
    lastPhase = match.phase;
  }
  render(ctx, match);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
