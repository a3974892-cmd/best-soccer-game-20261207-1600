// Comet Cup Soccer — the match simulation: players, ball physics,
// team AI, goals, kickoffs and the match clock. Pure logic, no DOM,
// so it can be stepped headlessly. One job: decide what happens.

import { AI, BALL_R, FORMATION, GOAL, MATCH_SECONDS, PHYSICS, PITCH, PLAYER_R, TEAMS } from './config.js';
import { makeRng, range } from './random.js';

export function makePlayer(team, idx, spot) {
  return {
    team, idx, role: spot.role,
    x: 0, y: 0, vx: 0, vy: 0,
    homeX: 0, homeY: 0,
    stamina: 100, tackleAt: -9, controlled: false,
    kickCooldown: 0,
  };
}

function placeTeam(match, sideKey, mirror) {
  const team = TEAMS[sideKey];
  const players = FORMATION.map((spot, i) => {
    const p = makePlayer(sideKey, i, spot);
    const fx = mirror ? 1 - spot.x : spot.x;
    p.homeX = PITCH.x + fx * PITCH.w;
    p.homeY = PITCH.y + spot.y * PITCH.h;
    p.x = p.homeX; p.y = p.homeY;
    return p;
  });
  match.teams[sideKey] = { ...team, players };
}

export function createMatch(seed = 1) {
  const match = {
    seed,
    rng: makeRng(seed),
    teams: {},
    ball: { x: 0, y: 0, vx: 0, vy: 0, owner: null, lastTouch: 'home' },
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    phase: 'title', // title | play | goal | fulltime
    phaseAt: 0,
    goalScorer: null,
    crowd: 0, // 0..1 excitement, decays
    events: [], // text log for the HUD ticker
    time: 0,
    controlled: null, // the home player the human drives
  };
  placeTeam(match, 'home', false);
  placeTeam(match, 'away', true);
  resetKickoff(match, 'home');
  match.ball.x = PITCH.x + PITCH.w / 2;
  match.ball.y = PITCH.y + PITCH.h / 2;
  return match;
}

export function resetKickoff(match, kickingOff) {
  for (const key of ['home', 'away']) {
    for (const p of match.teams[key].players) {
      p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0;
      p.stamina = Math.min(100, p.stamina + 25);
    }
  }
  const b = match.ball;
  b.x = PITCH.x + PITCH.w / 2;
  b.y = PITCH.y + PITCH.h / 2;
  b.vx = 0; b.vy = 0; b.owner = null;
  const fw = match.teams[kickingOff].players.find((p) => p.role === 'FW');
  fw.x = b.x - TEAMS[kickingOff].side * 26;
  fw.y = b.y;
  match.controlled = match.teams.home.players.find((p) => p.role === 'MF');
}

function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function movePlayer(p, tx, ty, dt, sprint) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) { damp(p, dt); return; }
  const want = sprint && p.stamina > 1 ? PHYSICS.sprintMult : 1;
  const speed = PHYSICS.playerMaxSpeed * want;
  const ax = (dx / d) * PHYSICS.playerAccel;
  const ay = (dy / d) * PHYSICS.playerAccel;
  p.vx += ax * dt; p.vy += ay * dt;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > speed) { p.vx *= speed / sp; p.vy *= speed / sp; }
  if (sprint && sp > 40) p.stamina = Math.max(0, p.stamina - PHYSICS.staminaDrain * dt);
  else p.stamina = Math.min(100, p.stamina + PHYSICS.staminaRegen * dt);
  p.x += p.vx * dt; p.y += p.vy * dt;
}

function damp(p, dt) {
  const k = Math.exp(-PHYSICS.playerFriction * dt);
  p.vx *= k; p.vy *= k;
  p.x += p.vx * dt; p.y += p.vy * dt;
}

function keepOnPitch(p) {
  p.x = clamp(p.x, PITCH.x + PLAYER_R, PITCH.x + PITCH.w - PLAYER_R);
  p.y = clamp(p.y, PITCH.y + PLAYER_R, PITCH.y + PITCH.h - PLAYER_R);
}

function ballOwner(match) {
  return match.ball.owner;
}

function nearestToBall(team, excludeGk) {
  let best = null, bd = 1e9;
  for (const p of team.players) {
    if (excludeGk && p.role === 'GK') continue;
    const d = dist(p.x, p.y, matchBallX, matchBallY);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
let matchBallX = 0, matchBallY = 0;

// The human always drives the home outfield player closest to the ball.
function updateControlled(match) {
  const home = match.teams.home;
  let best = null, bd = 1e9;
  for (const p of home.players) {
    if (p.role === 'GK') continue;
    const d = dist(p.x, p.y, match.ball.x, match.ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  for (const p of home.players) p.controlled = false;
  if (best) { best.controlled = true; match.controlled = best; }
}

function goalTarget(teamKey) {
  // The goal the team attacks: away defends the left goal, home the right.
  const x = teamKey === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  return { x, y: PITCH.y + PITCH.h / 2 };
}

function ownGoalLine(teamKey) {
  const x = teamKey === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  return { x, y: PITCH.y + PITCH.h / 2 };
}

function shoot(match, p, tx, ty, power) {
  const b = match.ball;
  const dx = tx - b.x, dy = ty - b.y;
  const d = Math.hypot(dx, dy) || 1;
  // Aim for the corners as well as the middle: a shot straight at the
  // keeper is saved, one placed wide is not.
  const spread = (match.rng() - 0.5) * 36;
  const nx = dx / d, ny = dy / d;
  const px = -ny * spread, py = nx * spread;
  b.vx = (nx * power + px);
  b.vy = (ny * power + py);
  // The ball leaves the foot at once: put it outside the shooter's reach,
  // or the same step's contact check hands it straight back.
  b.x += nx * (PLAYER_R + BALL_R + 4);
  b.y += ny * (PLAYER_R + BALL_R + 4);
  b.owner = null;
  b.lastTouch = p.team;
  p.kickCooldown = 0.35;
  match.events.push(p.team === 'home' ? 'Shot on goal!' : 'Foxes shoot!');
}

function passBall(match, p) {
  const mates = match.teams[p.team].players.filter((m) => m !== p && m.role !== 'GK');
  if (!mates.length) return;
  // Pass to the teammate most in the direction the player faces (or the
  // most advanced one when standing still).
  const fx = p.vx, fy = p.vy;
  const fLen = Math.hypot(fx, fy) || 1;
  let best = null, bestScore = -1e9;
  for (const m of mates) {
    const dx = m.x - p.x, dy = m.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const align = (dx * fx + dy * fy) / (d * fLen);
    const forward = (m.x - p.x) * (p.team === 'home' ? 1 : -1);
    // Forward progress dominates: a player who just chased back toward
    // their own goal must still pass up the pitch, not behind them.
    const score = forward / 200 + align * 0.9 - d / 900;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  if (!best) return;
  const b = match.ball;
  const dx = best.x - b.x, dy = best.y - b.y;
  const d = Math.hypot(dx, dy) || 1;
  b.vx = (dx / d) * PHYSICS.passPower;
  b.vy = (dy / d) * PHYSICS.passPower;
  // The ball leaves the foot at once: put it outside the passer's reach,
  // or the same step's contact check hands it straight back.
  b.x += (dx / d) * (PLAYER_R + BALL_R + 4);
  b.y += (dy / d) * (PLAYER_R + BALL_R + 4);
  b.owner = null;
  b.lastTouch = p.team;
  p.kickCooldown = 0.3;
}

// AI for one outfield player: chase, support, or hold shape.
function aiOutfield(match, p, dt) {
  const b = match.ball;
  const myGoal = goalTarget(p.team);
  const dBall = dist(p.x, p.y, b.x, b.y);
  const hasBall = b.owner === p;
  const teamHas = b.owner && b.owner.team === p.team;
  const oppHas = b.owner && b.owner.team !== p.team;
  const myTeam = match.teams[p.team];
  const closest = nearestToBall(myTeam, true) === p;

  if (hasBall) {
    // Dribble at the goal; shoot in range; pass if pressed.
    const dGoal = dist(b.x, b.y, myGoal.x, myGoal.y);
    let pressed = false;
    for (const key of ['home', 'away']) {
      if (key === p.team) continue;
      for (const o of match.teams[key].players) {
        if (dist(o.x, o.y, p.x, p.y) < AI.passUnderPressure) pressed = true;
      }
    }
    if (dGoal < AI.shootRange && p.kickCooldown <= 0) {
      shoot(match, p, myGoal.x + (match.rng() - 0.5) * 24, myGoal.y + (match.rng() - 0.5) * GOAL.half * 0.6, PHYSICS.kickPower);
      return;
    }
    if (pressed && p.kickCooldown <= 0) { passBall(match, p); return; }
    movePlayer(p, myGoal.x, myGoal.y + (match.rng() - 0.5) * 30, dt, false);
    return;
  }
  if (!b.owner && closest && dBall < AI.chaseRadius) {
    movePlayer(p, b.x, b.y, dt, dBall > 120);
    return;
  }
  if (oppHas) {
    // Press the ball carrier, or drop into shape.
    const carrier = b.owner;
    if (closest) { movePlayer(p, carrier.x, carrier.y, dt, true); return; }
  }
  // Hold formation, shifted toward the ball.
  const shiftX = (b.x - (PITCH.x + PITCH.w / 2)) * 0.28;
  const shiftY = (b.y - (PITCH.y + PITCH.h / 2)) * 0.28;
  const tx = clamp(p.homeX + shiftX, PITCH.x + 20, PITCH.x + PITCH.w - 20);
  const ty = clamp(p.homeY + shiftY, PITCH.y + 20, PITCH.y + PITCH.h - 20);
  movePlayer(p, tx, ty, dt, false);
}

function aiKeeper(match, p, dt) {
  const b = match.ball;
  if (b.owner === p) {
    // Distribution: roll it out to a teammate, never hold it forever.
    if (p.kickCooldown <= 0) passBall(match, p);
    return;
  }
  const line = ownGoalLine(p.team);
  const dBall = dist(p.x, p.y, b.x, b.y);
  const ballThreat = (p.team === 'home'
    ? b.x < PITCH.x + PITCH.w * 0.28
    : b.x > PITCH.x + PITCH.w * 0.72);
  if (dBall < AI.gkRange && ballThreat) {
    movePlayer(p, b.x, b.y, dt, true);
    return;
  }
  // A loose ball flying at the goal: sprint to where it will cross the
  // line instead of shuffling after it.
  const ballSpeed = Math.hypot(b.vx, b.vy);
  const towardGoal = p.team === 'home' ? b.vx < -250 : b.vx > 250;
  if (!b.owner && ballSpeed > 300 && towardGoal && ballThreat) {
    const t = (line.x - b.x) / (b.vx || 1);
    if (t > 0 && t < 0.6) {
      const iy = clamp(b.y + b.vy * t, PITCH.y + PITCH.h / 2 - GOAL.half, PITCH.y + PITCH.h / 2 + GOAL.half);
      movePlayer(p, line.x + (p.team === 'home' ? -13 : 13), iy, dt, true);
      return;
    }
  }
  // Shuffle along the line, tracking the ball's angle closely.
  const ty = clamp(PITCH.y + PITCH.h / 2 + (b.y - (PITCH.y + PITCH.h / 2)) * 0.65,
    PITCH.y + PITCH.h / 2 - GOAL.half - 10, PITCH.y + PITCH.h / 2 + GOAL.half + 10);
  const tx = line.x + (p.team === 'home' ? -14 : 14);
  movePlayer(p, tx, ty, dt, false);
}

function stepBall(match, dt) {
  const b = match.ball;
  if (b.owner) {
    // Dribble: the ball rides just ahead of its owner — tucked close
    // enough (18px) that a defender standing next to the carrier can
    // still reach it; at the full contact radius (22px) the ball sat
    // exactly out of reach when both players were clamped to one line.
    const o = b.owner;
    const sp = Math.hypot(o.vx, o.vy);
    const nx = sp > 20 ? o.vx / sp : (o.team === 'home' ? 1 : -1);
    const ny = sp > 20 ? o.vy / sp : 0;
    b.x = o.x + nx * (PLAYER_R + BALL_R - 2);
    b.y = o.y + ny * (PLAYER_R + BALL_R - 2);
    b.vx = o.vx * PHYSICS.dribbleStick;
    b.vy = o.vy * PHYSICS.dribbleStick;
    return;
  }
  const k = Math.exp(-PHYSICS.ballFriction * dt);
  b.vx *= k; b.vy *= k;
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > PHYSICS.ballMaxSpeed) { b.vx *= PHYSICS.ballMaxSpeed / sp; b.vy *= PHYSICS.ballMaxSpeed / sp; }
  b.x += b.vx * dt; b.y += b.vy * dt;

  // Walls: bounce everywhere except inside a goal mouth.
  const inMouth = Math.abs(b.y - (PITCH.y + PITCH.h / 2)) < GOAL.half;
  if (b.x - BALL_R < PITCH.x) {
    if (inMouth && b.vx < 0) return; // into the left net: goal handled below
    b.x = PITCH.x + BALL_R; b.vx = Math.abs(b.vx) * 0.55;
  }
  if (b.x + BALL_R > PITCH.x + PITCH.w) {
    if (inMouth && b.vx > 0) return;
    b.x = PITCH.x + PITCH.w - BALL_R; b.vx = -Math.abs(b.vx) * 0.55;
  }
  if (b.y - BALL_R < PITCH.y) { b.y = PITCH.y + BALL_R; b.vy = Math.abs(b.vy) * 0.55; }
  if (b.y + BALL_R > PITCH.y + PITCH.h) { b.y = PITCH.y + PITCH.h - BALL_R; b.vy = -Math.abs(b.vy) * 0.55; }
}

function checkGoal(match) {
  // Returns the SCORING team: home defends the left goal and attacks the
  // right, away the reverse — so a ball in the left net is an away goal.
  const b = match.ball;
  const cy = PITCH.y + PITCH.h / 2;
  if (b.owner) return null;
  if (b.x - BALL_R < PITCH.x - GOAL.depth && Math.abs(b.y - cy) < GOAL.half) return 'away';
  if (b.x + BALL_R > PITCH.x + PITCH.w + GOAL.depth && Math.abs(b.y - cy) < GOAL.half) return 'home';
  return null;
}

function onGoal(match, scoringTeam) {
  match.score[scoringTeam] += 1;
  match.phase = 'goal';
  match.phaseAt = match.time;
  match.goalScorer = scoringTeam;
  match.crowd = 1;
  const name = TEAMS[scoringTeam].short;
  match.events.push(`GOAL! ${name} score — ${match.score.home}–${match.score.away}`);
}

// Contact: a player touching a loose ball takes it; a tackle can win it.
function stepContact(match, dt) {
  const b = match.ball;
  for (const key of ['home', 'away']) {
    for (const p of match.teams[key].players) {
      p.kickCooldown = Math.max(0, p.kickCooldown - dt);
      const d = dist(p.x, p.y, b.x, b.y);
      if (d > PLAYER_R + BALL_R + 2) continue;
      if (!b.owner) {
        // A point-blank rocket cannot be caught clean: it deflects off the
        // player instead, and a deflection can still go in.
        const ballSpeed = Math.hypot(b.vx, b.vy);
        if (ballSpeed > 750) {
          const nx = (b.x - p.x) / (d || 1), ny = (b.y - p.y) / (d || 1);
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx = (b.vx - 2 * dot * nx) * 0.45;
            b.vy = (b.vy - 2 * dot * ny) * 0.45;
            b.x = p.x + nx * (PLAYER_R + BALL_R + 3);
            b.y = p.y + ny * (PLAYER_R + BALL_R + 3);
          }
          continue;
        }
        // Loose ball: first touch wins it, keeper included.
        b.owner = p;
        b.lastTouch = p.team;
        continue;
      }
      if (b.owner === p) continue;
      if (b.owner.team === p.team) continue;
      // Opponent has it: a tackle wins it after the cooldown.
      if (match.time - p.tackleAt > PHYSICS.tackleCooldown) {
        p.tackleAt = match.time;
        b.owner = p;
        b.lastTouch = p.team;
        b.vx = p.vx * 0.4; b.vy = p.vy * 0.4;
      }
    }
  }
}

export function stepMatch(match, input, dt) {
  match.time += dt;
  match.crowd = Math.max(0, match.crowd - dt * 0.25);
  if (match.events.length > 4) match.events.splice(0, match.events.length - 4);

  if (match.phase === 'title' || match.phase === 'fulltime') return;
  if (match.phase === 'goal') {
    if (match.time - match.phaseAt > 2.6) {
      match.phase = 'play';
      resetKickoff(match, match.goalScorer === 'home' ? 'away' : 'home');
    }
    return;
  }

  // Clock runs only in open play.
  match.clock -= dt;
  if (match.clock <= 0) {
    match.clock = 0;
    match.phase = 'fulltime';
    match.phaseAt = match.time;
    match.events.push('Full time!');
    return;
  }

  matchBallX = match.ball.x; matchBallY = match.ball.y;
  updateControlled(match);

  // Human input drives the controlled player — unless the demo autopilot
  // is on, in which case the AI loop below drives everyone, including
  // the controlled player. (Running both would move the controlled
  // player twice a step, about double speed.)
  const c = match.controlled;
  if (c && !input.autopilot) {
    let mx = 0, my = 0;
    if (input.left) mx -= 1;
    if (input.right) mx += 1;
    if (input.up) my -= 1;
    if (input.down) my += 1;
    const len = Math.hypot(mx, my) || 1;
    const sprint = !!input.sprint;
    if (mx || my) {
      const tx = c.x + (mx / len) * 60, ty = c.y + (my / len) * 60;
      movePlayer(c, tx, ty, dt, sprint);
    } else {
      damp(c, dt);
    }
    keepOnPitch(c);
    if (match.ball.owner === c) {
      if (input.pass && c.kickCooldown <= 0) passBall(match, c);
      else if (input.shoot && c.kickCooldown <= 0) {
        const g = goalTarget('home');
        shoot(match, c, g.x + (match.rng() - 0.5) * 50, g.y + (match.rng() - 0.5) * GOAL.half, PHYSICS.kickPower);
      }
    }
  }

  // Everyone else: AI (or autopilot for the human side in demo mode).
  for (const key of ['home', 'away']) {
    for (const p of match.teams[key].players) {
      if (p === match.controlled && !input.autopilot) continue;
      if (p.role === 'GK') aiKeeper(match, p, dt);
      else aiOutfield(match, p, dt);
      keepOnPitch(p);
    }
  }

  stepContact(match, dt);
  stepBall(match, dt);
  const scorer = checkGoal(match);
  if (scorer) onGoal(match, scorer);
}

export function startMatch(match) {
  match.phase = 'play';
  match.phaseAt = match.time;
  match.events.push('Kick off! Comets vs Foxes — 2:00 on the clock.');
}

export function restartMatch(match) {
  const seed = match.seed + 1;
  const fresh = createMatch(seed);
  fresh.phase = 'play';
  fresh.phaseAt = fresh.time;
  return fresh;
}

export function clockText(match) {
  const s = Math.max(0, Math.ceil(match.clock));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function resultText(match) {
  if (match.score.home > match.score.away) return 'COMETS WIN!';
  if (match.score.away > match.score.home) return 'FOXES WIN!';
  return 'IT’S A DRAW';
}
