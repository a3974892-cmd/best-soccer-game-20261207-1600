// Comet Cup Soccer — keyboard and mouse input. One job: turn key and
// pointer events into a small, plain input state the simulation reads.

export function createInput() {
  return {
    up: false, down: false, left: false, right: false,
    sprint: false,
    pass: false, shoot: false, // edge-triggered: true for one step only
    autopilot: false,
    pointer: { x: 0, y: 0, clicked: false },
    anyKey: false,
  };
}

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
};

export function attachInput(input, canvas, onAction) {
  window.addEventListener('keydown', (e) => {
    const name = KEYMAP[e.code];
    if (name) { input[name] = true; e.preventDefault(); }
    if (e.code === 'Space' || e.code === 'KeyX') { input.pass = true; e.preventDefault(); }
    if (e.code === 'KeyZ' || e.code === 'Enter') { input.shoot = true; e.preventDefault(); }
    input.anyKey = true;
    if (onAction) onAction(e.code);
  });
  window.addEventListener('keyup', (e) => {
    const name = KEYMAP[e.code];
    if (name) input[name] = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.pointer.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.pointer.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.pointer.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.pointer.y = (e.clientY - r.top) * (canvas.height / r.height);
    input.pointer.clicked = true;
    input.anyKey = true;
    if (onAction) onAction('Pointer');
  });
  // Losing focus must not leave a key stuck down.
  window.addEventListener('blur', () => {
    for (const k of ['up', 'down', 'left', 'right', 'sprint']) input[k] = false;
  });
}

// Called once per simulation step: edge-triggered actions fire once.
export function consumeEdges(input) {
  const edges = { pass: input.pass, shoot: input.shoot, clicked: input.pointer.clicked };
  input.pass = false;
  input.shoot = false;
  input.pointer.clicked = false;
  return edges;
}
