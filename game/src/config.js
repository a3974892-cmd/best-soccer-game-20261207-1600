// Comet Cup Soccer — shared constants: pitch, teams, rules.
// One job: every number the rest of the game agrees on lives here.

export const VIEW = { w: 960, h: 640 };
export const PITCH = { x: 60, y: 90, w: 840, h: 460 }; // playable grass
export const GOAL = { half: 70, depth: 26 }; // mouth half-width, net depth
export const MATCH_SECONDS = 120; // a 2:00 match
export const BALL_R = 7;
export const PLAYER_R = 13;
export const TEAMS = {
  home: { name: 'Azure Comets', short: 'COMETS', color: '#2f7fe0', trim: '#bfe0ff', side: -1 },
  away: { name: 'Crimson Foxes', short: 'FOXES', color: '#e04a3a', trim: '#ffd2c8', side: 1 },
};
// Formation spots, as fractions of the pitch (x across, y down) for the
// side attacking to the right; the home side mirrors them.
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.50 },
  { role: 'DF', x: 0.22, y: 0.24 },
  { role: 'DF', x: 0.22, y: 0.76 },
  { role: 'MF', x: 0.46, y: 0.50 },
  { role: 'FW', x: 0.68, y: 0.50 },
];
export const PHYSICS = {
  playerAccel: 1500, // px/s^2
  playerMaxSpeed: 235,
  sprintMult: 1.45,
  playerFriction: 4.2, // exponential damping /s
  ballFriction: 1.15,
  ballMaxSpeed: 900,
  kickPower: 720, // shot speed
  passPower: 430,
  dribbleStick: 0.92, // ball speed kept while dribbling
  tackleCooldown: 0.6,
  staminaDrain: 34, // per second of sprint
  staminaRegen: 16,
};
export const AI = {
  chaseRadius: 320, // how far an outfield AI strays to press
  shootRange: 200, // distance to goal at which AI shoots
  passUnderPressure: 120, // opponent distance that triggers an AI pass
  gkRange: 130, // how far the keeper comes off the line
};
