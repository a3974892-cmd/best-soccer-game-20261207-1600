// Comet Cup Soccer — canvas rendering: pitch, goals, crowd, players,
// ball and the scoreboard, plus the title / goal / full-time screens.
// One job: draw the match state. It never changes the state.

import { BALL_R, GOAL, PITCH, PLAYER_R, TEAMS, VIEW } from './config.js';
import { clockText, resultText } from './world.js';

const STRIPES = ['#3da35d', '#379654'];
const LINE = 'rgba(255,255,255,0.85)';

export function drawCrowd(ctx, match, rng) {
  // Deterministic crowd dots: seeded once per frame from the match seed
  // so the stands do not shimmer. Excitement makes them jump.
  let seed = match.seed * 7919 + 13;
  const next = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const jump = match.crowd * 7;
  for (let i = 0; i < 150; i++) {
    const side = Math.floor(next() * 4);
    let x, y;
    if (side === 0) { x = PITCH.x + next() * PITCH.w; y = 18 + next() * 52; }
    else if (side === 1) { x = PITCH.x + next() * PITCH.w; y = PITCH.y + PITCH.h + 14 + next() * 46; }
    else if (side === 2) { x = 12 + next() * 34; y = PITCH.y + next() * PITCH.h; }
    else { x = PITCH.x + PITCH.w + 12 + next() * 34; y = PITCH.y + next() * PITCH.h; }
    const bob = next() < match.crowd ? -jump * next() : 0;
    const colors = ['#f5d76e', '#e67e22', '#ecf0f1', '#8e44ad', '#16a085', '#c0392b'];
    ctx.fillStyle = colors[Math.floor(next() * colors.length)];
    ctx.beginPath();
    ctx.arc(x, y + bob, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  void rng;
}

function drawPitch(ctx) {
  // Mown stripes.
  const stripeW = PITCH.w / 12;
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = STRIPES[i % 2];
    ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.h);
  }
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = LINE;
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 120), PITCH.y + 90, 120, PITCH.h - 180);
    ctx.strokeRect(Math.min(x0, x0 + dir * 48), PITCH.y + 150, 48, PITCH.h - 300);
    ctx.beginPath();
    ctx.arc(x0 + dir * 84, PITCH.y + PITCH.h / 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs.
  for (const [cx, cy] of [
    [PITCH.x, PITCH.y], [PITCH.x + PITCH.w, PITCH.y],
    [PITCH.x, PITCH.y + PITCH.h], [PITCH.x + PITCH.w, PITCH.y + PITCH.h],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  const cy = PITCH.y + PITCH.h / 2;
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? -1 : 1;
    // Net: white mesh on a dark frame.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(x0, x0 + dir * GOAL.depth), cy - GOAL.half, GOAL.depth, GOAL.half * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(Math.min(x0, x0 + dir * GOAL.depth), cy - GOAL.half, GOAL.depth, GOAL.half * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x0 + dir * (GOAL.depth * i / 4), cy - GOAL.half);
      ctx.lineTo(x0 + dir * (GOAL.depth * i / 4), cy + GOAL.half);
      ctx.stroke();
    }
    for (let i = 1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.min(x0, x0 + dir * GOAL.depth), cy - GOAL.half + (GOAL.half * 2 * i / 6));
      ctx.lineTo(Math.max(x0, x0 + dir * GOAL.depth), cy - GOAL.half + (GOAL.half * 2 * i / 6));
      ctx.stroke();
    }
  }
}

function drawPlayer(ctx, p, team) {
  // Shadow, then the kit: a circle with a white ring and shirt number.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + 4, PLAYER_R, PLAYER_R * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.color;
  ctx.strokeStyle = p.controlled ? '#ffd94a' : team.trim;
  ctx.lineWidth = p.controlled ? 3.5 : 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Stamina ring for the controlled player.
  if (p.controlled) {
    ctx.strokeStyle = p.stamina > 30 ? '#7dff8a' : '#ff5a4a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 5, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * p.stamina) / 100);
    ctx.stroke();
    // Direction arrow.
    ctx.fillStyle = '#ffd94a';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 12);
    ctx.lineTo(p.x - 6, p.y - PLAYER_R - 4);
    ctx.lineTo(p.x + 6, p.y - PLAYER_R - 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.idx + 1), p.x, p.y + 0.5);
}

function drawBall(ctx, b) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(b.x + 2, b.y + 3, BALL_R, BALL_R * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(b.x, b.y, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // Motion streak when it flies.
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > 350) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x - (b.vx / sp) * 22, b.y - (b.vy / sp) * 22);
    ctx.lineTo(b.x - (b.vx / sp) * 6, b.y - (b.vy / sp) * 6);
    ctx.stroke();
  }
}

function drawScoreboard(ctx, match) {
  const { home, away } = match.teams;
  ctx.fillStyle = 'rgba(10,20,14,0.88)';
  roundRect(ctx, 250, 8, 460, 64, 10);
  ctx.fill();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = home.color;
  ctx.fillText(home.short, 330, 30);
  ctx.fillStyle = away.color;
  ctx.fillText(away.short, 630, 30);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${match.score.home}  –  ${match.score.away}`, 480, 32);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = '#cfe8d4';
  ctx.fillText(`⏱ ${clockText(match)}   •   2:00 match`, 480, 58);
  // Stamina bar for the controlled player.
  const c = match.controlled;
  if (c && match.phase === 'play') {
    ctx.fillStyle = 'rgba(10,20,14,0.88)';
    roundRect(ctx, 20, 8, 150, 40, 8);
    ctx.fill();
    ctx.fillStyle = '#cfe8d4';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SPRINT', 30, 20);
    ctx.fillStyle = '#222';
    ctx.fillRect(30, 26, 130, 8);
    ctx.fillStyle = c.stamina > 30 ? '#7dff8a' : '#ff5a4a';
    ctx.fillRect(30, 26, 130 * (c.stamina / 100), 8);
  }
  // Event ticker.
  const last = match.events[match.events.length - 1];
  if (last) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#eaf6ec';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(last, 940, 26);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function overlay(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(8,16,10,0.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accent || '#ffffff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(title, VIEW.w / 2, VIEW.h / 2 - 70);
  ctx.fillStyle = '#eaf6ec';
  ctx.font = '20px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW.w / 2, VIEW.h / 2 - 6 + i * 32));
}

export function render(ctx, match) {
  // Surroundings, then pitch, then actors, then HUD and screens.
  ctx.fillStyle = '#12351f';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawCrowd(ctx, match);
  drawPitch(ctx);
  drawGoals(ctx);
  const b = match.ball;
  for (const key of ['home', 'away']) {
    for (const p of match.teams[key].players) drawPlayer(ctx, p, match.teams[key]);
  }
  drawBall(ctx, b);
  drawScoreboard(ctx, match);

  if (match.phase === 'title') {
    overlay(ctx, 'COMET CUP SOCCER', [
      'Azure Comets vs Crimson Foxes — 5-a-side, 2:00 on the clock.',
      'Move: WASD / arrows   •   Sprint: Shift (watch stamina)',
      'Pass: Space   •   Shoot: Z or click where you want the shot',
      '',
      'Press Enter or click to kick off',
    ], '#ffd94a');
  } else if (match.phase === 'goal') {
    const scorer = TEAMS[match.goalScorer];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(8,16,10,0.55)';
    ctx.fillRect(0, VIEW.h / 2 - 70, VIEW.w, 110);
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('GOAL!', VIEW.w / 2, VIEW.h / 2 - 18);
    ctx.fillStyle = '#ffffff';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(`${scorer.name}  —  ${match.score.home} : ${match.score.away}`, VIEW.w / 2, VIEW.h / 2 + 30);
  } else if (match.phase === 'fulltime') {
    overlay(ctx, 'FULL TIME', [
      `${TEAMS.home.short} ${match.score.home}  –  ${match.score.away} ${TEAMS.away.short}`,
      resultText(match),
      '',
      'Press R to play again',
    ], '#ffffff');
  }
}
