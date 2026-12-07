// Comet Cup Soccer — screenshot setups. One job: put a fresh match into
// a photogenic state for `?shot=start|play|end`, deterministically, by
// stepping the real simulation (no staged props).

import { createMatch, startMatch, stepMatch } from './world.js';

function idleInput() {
  return { up: false, down: false, left: false, right: false, sprint: false, pass: false, shoot: false, autopilot: true };
}

// A few seconds of both sides playing themselves, so the ball is live
// and the players are spread across the pitch.
function autoplayFor(match, seconds) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) stepMatch(match, idleInput(), dt);
  return match;
}

export function applyShot(match, name) {
  const seed = match.seed;
  if (name === 'start') {
    // Title screen over a kickoff formation.
    return match;
  }
  if (name === 'play') {
    const m = createMatch(seed);
    startMatch(m);
    // Play a while, then force a lively moment: Comets 1–0 up, ball with
    // the home forward near the Foxes' box, clock at 1:12.
    autoplayFor(m, 26);
    m.score.home = Math.max(m.score.home, 1);
    m.clock = 72;
    const fw = m.teams.home.players.find((p) => p.role === 'FW');
    const b = m.ball;
    b.owner = fw;
    b.lastTouch = 'home';
    fw.x = 760; fw.y = 300;
    return m;
  }
  if (name === 'end') {
    const m = createMatch(seed);
    startMatch(m);
    autoplayFor(m, 40);
    m.score.home = 2;
    m.score.away = 1;
    m.clock = 0;
    m.phase = 'fulltime';
    m.phaseAt = m.time;
    m.events.push('Full time!');
    return m;
  }
  return match;
}
