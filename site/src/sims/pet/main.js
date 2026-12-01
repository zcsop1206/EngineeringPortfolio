// "Pet the arm": the touch demo from the BME445 talk, mounted on /pet/.
// Ported from gamejam/pet_demo/touch_sim.html (same model as pet_demo.py: encoder deflection -> adaptive
// leaky integrate-and-fire neuron). Input is press / no press only: click and rub back and forth = pet,
// a quick click = poke, click and hold = hold. The arm is the SO-101 itself in 3D (scene3d.js, the official
// URDF and meshes); the flat 2.5D drawing below stays as the fallback when WebGL is unavailable.
import { createArm } from './scene3d.js';
import manifest from './so101.json';
import binUrl from './so101.bin?url';

export function mount(root) {
  root.querySelectorAll("button[disabled]").forEach((b) => (b.disabled = false));


// ---------------------------------------------------------------- model constants (same as pet_demo.py)
const DEAD = 2.5, CONTACT_ON = 1.5, CONTACT_OFF = 0.6, RELEASE_S = 0.08;
const POKE_S = 25, POKE_RISE_S = 0.15, POKE_MIN_DUR = 0.03, POKE_MAX_DUR = 0.16, POKE_MIN_PEAK = 8;
const POKE_ISOLATION = 0.8, STRONG = 4, HOLD_S = 1.2, STROKE_MIN_DUR = 0.15, STROKE_MIN_SPIKES = 1;
const PET_STROKES = 2, PET_GAP = [0.2, 2.0], PET_WINDOW = 4;
const TAU_M = 0.03, TAU_A = 1.5, THETA0 = 1, D_THETA = 0.35, TAU_W = 0.8, W_FRAC = 0.92, GAIN = 1.6, REFRACTORY = 0.006;
const HP_TAU = 3.0, ENC_NOISE = 0.05, SETTLE_S = 0.4, VMAX = 240, VIS_GAIN = 6;
const J = ["pan", "lift", "elbow", "wflex", "wroll", "grip"];
// sim geometry convention (degrees): lift = upper arm from vertical, elbow/wflex relative, grip 0-100 %
const HOME = { pan: 0, lift: 12, elbow: 78, wflex: -18, wroll: 0, grip: 18 };
const WAG  = { pan: 0, lift: -14, elbow: 150, wflex: -95, wroll: 0, grip: 30 };
const LIMITS = { pan: [-100, 100], lift: [-60, 70], elbow: [0, 160], wflex: [-110, 100], wroll: [-170, 170], grip: [2, 98] };

const MAP = { "--ink": "--text", "--grid": "--rule", "--panel": "--code-bg", "--trace": "--pet-mem", "--thresh": "--pet-thr",
  "--spike": "--pet-spk", "--metal": "--pet-metal", "--servo": "--pet-servo", "--good": "--text", "--alert": "--text", "--f-mono": "--font-mono" };
const css = n => getComputedStyle(root).getPropertyValue(MAP[n] || n).trim();
const $ = sel => root.querySelector(sel);
const dummy = () => document.createElement("span");
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sign = x => (x >= 0 ? 1 : -1);
const minjerk = u => { u = clamp(u, 0, 1); return u * u * u * (10 - 15 * u + 6 * u * u); };
const rad = d => d * Math.PI / 180;
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

// ---------------------------------------------------------------- adaptive LIF neuron
class Neuron {
  constructor(gain = GAIN) { this.v = 0; this.a = 0; this.w = 0; this.last = -1; this.gain = gain; }
  get theta() { return THETA0 + this.a; }
  step(s, t0, dt) {
    const out = [], n = Math.max(1, Math.round(dt / 0.001)), h = dt / n;
    const dm = Math.exp(-h / TAU_M), da = Math.exp(-h / TAU_A), dw = Math.exp(-h / TAU_W), u = this.gain * s;
    for (let k = 0; k < n; k++) {
      const tk = t0 + (k + 1) * h;
      this.a *= da; this.w = W_FRAC * u + (this.w - W_FRAC * u) * dw;
      if (tk - this.last < REFRACTORY) { this.v = 0; continue; }
      const drive = u - this.w; this.v = drive + (this.v - drive) * dm;
      if (this.v >= this.theta) { out.push(tk); this.v = 0; this.a += D_THETA; this.last = tk; }
    }
    return out;
  }
}

// ---------------------------------------------------------------- reflex + perception (same rules as pet_demo.py)
class Detector {
  constructor() { this.reset(0); }
  reset(t) { Object.assign(this, { contact: false, cStart: t, cPeak: 0, cSpikes: 0, cDir: 0, below: null,
    tQuiet: t, prevStrongEnd: -1e9, strokes: [], label: "" }); }
  step(t, s, nsp, dir) {
    if (s < CONTACT_ON && !this.contact) this.tQuiet = t;
    if (s >= POKE_S && t - this.tQuiet <= POKE_RISE_S) { const d = sign(dir); this.reset(t); return ["poke", d, 1]; }
    if (!this.contact && s > CONTACT_ON) Object.assign(this, { contact: true, cStart: t, cPeak: 0, cSpikes: 0, cDir: 0, below: null });
    if (!this.contact) { this.label = ""; return null; }
    this.cPeak = Math.max(this.cPeak, s); this.cSpikes += nsp; this.cDir += dir;
    const dur = t - this.cStart;
    this.label = dur > HOLD_S ? "adapted" : "touch";
    if (s < CONTACT_OFF) { this.below ??= t; if (t - this.below < RELEASE_S) return null; }
    else { this.below = null; return null; }
    this.contact = false;
    const isolated = this.cStart - this.prevStrongEnd >= POKE_ISOLATION;
    if (this.cPeak >= STRONG) this.prevStrongEnd = t;
    if (dur >= POKE_MIN_DUR && dur <= POKE_MAX_DUR && this.cPeak >= POKE_MIN_PEAK && isolated) {
      const d = sign(this.cDir); this.reset(t); return ["poke", d, 1]; }
    if (dur >= STROKE_MIN_DUR && dur <= HOLD_S && this.cSpikes >= STROKE_MIN_SPIKES && this.cPeak < POKE_S)
      this.strokes.push([this.cStart, this.cSpikes, this.cDir]);
    this.strokes = this.strokes.filter(x => t - x[0] <= PET_WINDOW);
    if (this.strokes.length >= PET_STROKES) {
      const r = this.strokes.slice(-PET_STROKES);
      const gaps = r.slice(1).map((x, i) => x[0] - r[i][0]);
      if (gaps.every(g => g >= PET_GAP[0] && g <= PET_GAP[1])) {
        const d = sign(r.reduce((a, x) => a + x[2], 0));
        const exc = clamp(r.reduce((a, x) => a + x[1], 0) / 8, 0.6, 1.3);
        this.reset(t); return ["pet", d, exc]; }
    }
    return null;
  }
}

// ---------------------------------------------------------------- behaviour scripts
class Script {
  constructor(name, start) { this.name = name; this.end = { ...start }; this.T = 0; this.segs = []; this.vmax = 0; this.lag = 0; }
  move(target, dur) { const a = { ...this.end }, b = { ...this.end, ...target }, t0 = this.T;
    this.segs.push([t0, dur, tau => { const k = minjerk(tau / dur), p = {}; for (const j of J) p[j] = a[j] + (b[j] - a[j]) * k; return p; }]);
    this.end = b; this.T += dur; return this; }
  hold(dur) { return this.move({}, dur); }
  osc(dur, amps, hz, ramp = 0.25) { const base = { ...this.end };
    this.segs.push([this.T, dur, tau => { const env = Math.min(1, tau / ramp) * Math.min(1, (dur - tau) / (0.6 * dur)), p = { ...base };
      for (const [j, [amp, ph]] of Object.entries(amps)) p[j] += amp * env * Math.sin(2 * Math.PI * hz * tau + ph); return p; }]);
    this.T += dur; return this; }
  at(t) { for (const [t0, dur, f] of this.segs) if (t < t0 + dur) return f(t - t0); return null; }
}
const petScript = (cur, d, exc) => new Script("Pet → lean in + wag", cur)
  .move({ wflex: HOME.wflex - d * 12, wroll: 14, lift: HOME.lift + 7 }, 0.6)
  .osc(1.4, { wroll: [6, 0] }, 1.5)
  .move(WAG, 0.9)
  .osc(3.0, { pan: [14 * exc, 0], wflex: [0.35 * 14 * exc, -Math.PI / 2] }, 1.8)
  .move(HOME, 1.1);
const flinchScript = (cur, away) => {   // snap away from the poke, overshoot and shudder, freeze, then creep back
  const dq = recoilFor(cur, away || backDir(cur), 0.6 * view.sc);
  const pose = k => { const p = {}; for (const j in dq) p[j] = cur[j] + dq[j] * k; return p; };
  const sc = new Script("Poke → flinch", cur); sc.vmax = 1500; sc.lag = 0.012;   // fast servos for the reflex
  return sc.move({ ...pose(1.3), grip: 98 }, 0.1)                  // recoil hard past the mark, gripper snaps open
    .move(pose(1), 0.1)                                              // rebound
    .osc(0.45, { lift: [3, 0], elbow: [-4, 0.9], wflex: [7, 1.7], wroll: [6, 0.4] }, 12, 0.015)   // shudder
    .osc(0.8, { wflex: [1.2, 0], lift: [0.6, 1] }, 6, 0.05)         // wary freeze, still trembling
    .move({ ...pose(0.55), grip: 55 }, 1.0)                          // creeps back
    .move(HOME, 1.5);
};

// ---------------------------------------------------------------- state
const S = {
  t: 0, mode: "settle", modeT0: 0, script: null, scriptT0: 0,
  cmd: { ...HOME }, q: { ...HOME },            // commanded and actual joint angles
  defl: Object.fromEntries(J.map(j => [j, 0])), base: Object.fromEntries(J.map(j => [j, 0])),
  neuron: new Neuron(), det: new Detector(), spikes: [], hist: [], event: "", eventT: -9,
  skin: false, taxels: Array.from({ length: 9 }, () => new Neuron(1.0)), taxelSpikes: Array.from({ length: 9 }, () => []),
  sound: false, hold: false, virtual: [],      // scripted touches from buttons/keys
};
window.petSim = S;   // for poking at it from the console
const pointer = { down: false, part: null, t0: 0, x: 0, y: 0, vx: 0, vy: 0, lastX: 0, lastY: 0, lastT: 0, uv: [0, 0] };

// ---------------------------------------------------------------- touch -> joint deflection (degrees)
// A press pushes the touched link 0.3 deg; a jab adds a 0.6 deg spike that dies in ~50 ms; dragging adds
// up to 0.6 deg in the drag direction. Real SO-101 joints moved ~0.3-0.5 deg under a hand.
const PART_JOINTS = { grip: ["wflex", "wroll"], fore: ["elbow", "pan"], upper: ["lift", "pan"], base: ["pan", "pan"] };
function touchDeflection(t) {
  const d = Object.fromEntries(J.map(j => [j, 0]));
  const add = (part, press, jab, dragV, dragH) => {
    const [flexJ, sideJ] = PART_JOINTS[part];
    const dir = Math.abs(dragV) > 0.02 ? sign(dragV) : 1;   // the push goes the way the hand moves
    d[flexJ] += dir * (press + jab + Math.abs(dragV)); d[sideJ] += dragH;
    if (part === "grip") d.grip += 0.5 * press;
  };
  if (pointer.down && pointer.part) {
    // press = steady 0.3 deg push; jab = onset transient; rubbing adds up to 0.45 deg that flips sign with each
    // change of direction, so every stroke of a back-and-forth rub is a fresh push (a burst of spikes)
    const age = t - pointer.t0, sp = Math.hypot(pointer.vx, pointer.vy), e = Math.min(1, sp / 250);
    const lead = Math.abs(pointer.vx) > Math.abs(pointer.vy) ? sign(pointer.vx) : -sign(pointer.vy);
    add(pointer.part, 0.3, 0.6 * Math.exp(-age / 0.05), lead * 0.45 * e, 0.25 * sign(pointer.vx) * e);
  }
  for (const v of S.virtual) {
    const u = t - v.t0; if (u < 0 || u > v.dur) continue;
    if (v.kind === "stroke") { const e = Math.sin(Math.PI * u / v.dur); add("grip", 0.3 * e, 0, 0.45 * e, 0.25 * v.dir * e); }
    if (v.kind === "poke") add("grip", 0.3, 0.6 * Math.exp(-u / 0.05), 0, 0);
  }
  S.virtual = S.virtual.filter(v => t - v.t0 <= v.dur + 0.05);
  if (S.hold) add("grip", 0.32, 0, 0, 0);
  return d;
}

// ---------------------------------------------------------------- simulation step
function step(dt) {
  const t0 = S.t; S.t += dt; const t = S.t;
  const defl = touchDeflection(t); S.defl = defl;
  let s = 0, spikes = [], target;
  const idle = () => { const p = { ...HOME }; if (!reduceMotion) p.lift += 1.2 * Math.sin(2 * Math.PI * 0.22 * t); return p; };

  if (S.mode === "acting") {
    target = S.script.at(t - S.scriptT0);
    if (!target) { S.mode = "settle"; S.modeT0 = t; target = idle(); }
    spikes = S.neuron.step(0, t0, dt);                    // efference copy: own motion is not touch
  } else if (S.mode === "settle") {
    target = idle(); spikes = S.neuron.step(0, t0, dt);
    if (t - S.modeT0 > SETTLE_S) { for (const j of J) S.base[j] = defl[j]; S.det.reset(t); S.mode = "idle"; }
  } else {
    target = idle();
    for (const j of J) {                                   // encoder reading, relaxing baseline (receptor adaptation)
      const meas = defl[j] + 0.02 * gauss();
      const dev = meas - S.base[j];
      S.base[j] += Math.min(1, dt / (HP_TAU * (S.det.contact ? 4 : 1))) * (meas - S.base[j]);  // slower while touched
      s += Math.max(0, Math.abs(dev) / ENC_NOISE - DEAD);
    }
    spikes = S.neuron.step(s, t0, dt);
    S.det.step(t, s, spikes.length, defl.wflex);       // contact bookkeeping only: the gesture rules decide pet/poke/hold
  }
  // velocity-limited command, then servo lag
  const act = S.mode === "acting" ? S.script : null, lim = ((act && act.vmax) || VMAX) * dt, lag = (act && act.lag) || 0.04;
  for (const j of J) {
    const g = clamp(target[j], ...LIMITS[j]);
    S.cmd[j] += clamp(g - S.cmd[j], -lim, lim);
    S.q[j] += Math.min(1, dt / lag) * (S.cmd[j] - S.q[j]);
  }
  for (const x of spikes) { S.spikes.push(x); click(); }
  S.spikes = S.spikes.filter(x => t - x < 8.5);
  S.hist.push([t, s, S.neuron.v, S.neuron.theta, S.det.contact ? 1 : 0]);
  while (S.hist.length && t - S.hist[0][0] > 8.5) S.hist.shift();

  // skin: 3x3 adaptive taxels, driven only while the gripper pad is touched
  if (S.skin) {
    let cell = null, press = 0;
    if (pointer.down && pointer.part === "grip") { cell = pointer.uv; press = 0.3 + 0.6 * Math.exp(-(t - pointer.t0) / 0.05) + Math.min(0.6, Math.hypot(pointer.vx, pointer.vy) * 0.0009); }
    else if (S.hold || S.virtual.length) { cell = [0, 0]; press = Math.abs(defl.wflex); }
    for (let i = 0; i < 9; i++) {
      const cx = (i % 3) - 1, cy = Math.floor(i / 3) - 1;
      let drive = 0;
      if (cell) { const dd = Math.hypot(cx - cell[0] * 1.5, cy - cell[1] * 1.5); drive = Math.max(0, press / ENC_NOISE - DEAD) * Math.exp(-dd * dd / 0.7); }
      for (const x of S.taxels[i].step(drive * 0.6, t0, dt)) S.taxelSpikes[i].push(x);
      S.taxelSpikes[i] = S.taxelSpikes[i].filter(x => t - x < 0.5);
    }
  }
}

// ---------------------------------------------------------------- arm drawing (2.5D: arm plane rotated by pan, seen from 3/4)
const armCv = $('[data-role="arm"]'), actx = armCv.getContext("2d");
let view = { cx: 0, cy: 0, sc: 1 }, pts = {};
const YAW = rad(32), PITCH = rad(14);
function proj(r, z, panDeg) {
  const p = rad(panDeg), x = r * Math.cos(p), y = r * Math.sin(p);
  const xv = x * Math.cos(YAW) + y * Math.sin(YAW), yv = -x * Math.sin(YAW) + y * Math.cos(YAW);
  return [view.cx + view.sc * xv, view.cy - view.sc * (z * Math.cos(PITCH) - yv * Math.sin(PITCH))];
}
// sim angles (degrees; lift from vertical, elbow and wrist relative, grip 0-100 %) -> URDF joint angles (radians).
// Offsets from the URDF zero pose: upper arm 14 deg forward of vertical, forearm 74 deg on from it, gripper 5 deg on.
const toUrdf = q => ({ shoulder_pan: rad(q.pan), shoulder_lift: rad(q.lift - 14), elbow_flex: rad(q.elbow - 74),
  wrist_flex: rad(q.wflex - 5), wrist_roll: rad(q.wroll), gripper: rad(q.grip) });
const glCv = $('[data-role="arm3d"]');
let arm3d = null;
const armColors = () => arm3d?.colors({ bg: css("--panel"), printed: css("--metal"), servo: css("--servo"), grid: css("--grid") });
if (glCv) createArm(glCv, { manifest, binUrl }).then(a => { arm3d = a; fit2(); armColors(); root.classList.add("sim-3d"); })
  .catch(() => { glCv.hidden = true; });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => armColors());
function drawArm() {
  const W = armCv.width, H = armCv.height, dpr = devicePixelRatio || 1;
  actx.clearRect(0, 0, W, H);
  view = { cx: W * 0.34, cy: H * 0.78, sc: Math.min(W, H) * 0.24 };
  const q = {}; for (const j of J) q[j] = S.q[j] + (j === "grip" ? 6 : VIS_GAIN) * S.defl[j];
  if (arm3d) {
    pts = { S0: true, gripC: arm3d.render(toUrdf(q)), gripAng: 0, q };
    if (pointer.down && pointer.part) {
      actx.strokeStyle = css("--spike"); actx.lineWidth = 2 * dpr; actx.beginPath();
      actx.arc(pointer.x, pointer.y, 16 * dpr, 0, Math.PI * 2); actx.stroke();
    }
    return;
  }
  const L1 = 1.15, L2 = 1.25, L3 = 0.5, LF = 0.62, BASEH = 0.42;
  // link chain in the arm plane (r forward, z up)
  const a1 = rad(q.lift), a2 = a1 + rad(q.elbow), a3 = a2 + rad(q.wflex);
  const P0 = [0, BASEH], P1 = [P0[0] + L1 * Math.sin(a1), P0[1] + L1 * Math.cos(a1)];
  const P2 = [P1[0] + L2 * Math.sin(a2), P1[1] + L2 * Math.cos(a2)], P3 = [P2[0] + L3 * Math.sin(a3), P2[1] + L3 * Math.cos(a3)];
  const S0 = proj(...P0, q.pan), S1 = proj(...P1, q.pan), S2 = proj(...P2, q.pan), S3 = proj(...P3, q.pan);
  pts = { S0, S1, S2, S3, a3, pan: q.pan, P3, q };

  // floor grid
  actx.strokeStyle = css("--grid"); actx.lineWidth = 1 * dpr;
  for (let i = -4; i <= 4; i++) {
    let a = proj(i * 0.6, 0, 0), b = proj(i * 0.6, 0, 90); // radial-ish lines
    actx.beginPath(); a = proj(-2.4, 0, 0); b = proj(2.4, 0, 0);
    const o1 = proj(i * 0.6, 0, 90), o2 = proj(i * 0.6, 0, -90);
    actx.moveTo(...proj(-2.4, 0, 0).map((v, k) => v + (o1[k] - view[k ? "cy" : "cx"])));
    actx.lineTo(...proj(2.4, 0, 0).map((v, k) => v + (o1[k] - view[k ? "cy" : "cx"]))); actx.stroke();
    actx.beginPath();
    const p1 = proj(i * 0.6, 0, 0); const e1 = proj(2.4, 0, 90), e2 = proj(2.4, 0, -90);
    actx.moveTo(p1[0] + (e1[0] - view.cx), p1[1] + (e1[1] - view.cy)); actx.lineTo(p1[0] + (e2[0] - view.cx), p1[1] + (e2[1] - view.cy)); actx.stroke();
  }
  // base: cylinder with a pan dial
  const ink = css("--ink"), metal = css("--metal"), servo = css("--servo");
  const bw = view.sc * 0.55, bh = view.sc * BASEH * Math.cos(PITCH), ey = bw * 0.32;
  const bx = view.cx, by = view.cy;
  actx.fillStyle = servo; actx.strokeStyle = ink; actx.lineWidth = 1.5 * dpr;
  actx.beginPath(); actx.ellipse(bx, by, bw, ey, 0, 0, Math.PI); actx.lineTo(bx - bw, by - bh);
  actx.ellipse(bx, by - bh, bw, ey, 0, Math.PI, 0, true); actx.closePath(); actx.fill();
  actx.fillStyle = metal; actx.beginPath(); actx.ellipse(bx, by - bh, bw, ey, 0, 0, Math.PI * 2); actx.fill(); actx.stroke();
  const pd = rad(q.pan) - YAW + Math.PI / 2; // pan pointer on the top face
  actx.strokeStyle = css("--thresh"); actx.lineWidth = 3 * dpr; actx.beginPath();
  actx.moveTo(bx, by - bh); actx.lineTo(bx + Math.sin(pd) * bw * 0.85, by - bh - Math.cos(pd) * ey * 0.85); actx.stroke();

  // links: thick metal bars with servo bodies at the joints
  const bar = (A, B, w) => { actx.lineCap = "round"; actx.strokeStyle = ink; actx.lineWidth = (w + 3) * dpr;
    actx.beginPath(); actx.moveTo(...A); actx.lineTo(...B); actx.stroke();
    actx.strokeStyle = metal; actx.lineWidth = w * dpr; actx.beginPath(); actx.moveTo(...A); actx.lineTo(...B); actx.stroke(); };
  const servoBox = (P, ang, s) => { actx.save(); actx.translate(...P); actx.rotate(ang);
    actx.fillStyle = servo; actx.strokeStyle = ink; actx.lineWidth = 1.5 * dpr;
    const w = s * 1.25, h = s * 0.9; actx.beginPath(); actx.roundRect(-w / 2, -h / 2, w, h, 4 * dpr); actx.fill(); actx.stroke();
    actx.fillStyle = metal; actx.beginPath(); actx.arc(0, 0, s * 0.22, 0, Math.PI * 2); actx.fill(); actx.restore(); };
  const lw = view.sc * 0.11 / dpr * dpr;
  servoBox(S0, 0, view.sc * 0.3);
  bar(S0, S1, view.sc * 0.13 / dpr);
  servoBox(S1, Math.atan2(S2[1] - S1[1], S2[0] - S1[0]), view.sc * 0.27);
  bar(S1, S2, view.sc * 0.12 / dpr);
  servoBox(S2, Math.atan2(S3[1] - S2[1], S3[0] - S2[0]), view.sc * 0.24);
  bar(S2, S3, view.sc * 0.1 / dpr);
  // gripper: two jaws; wrist roll squeezes their visible spread
  const ang = Math.atan2(S3[1] - S2[1], S3[0] - S2[0]);
  const spread = (0.08 + 0.22 * q.grip / 100) * Math.max(0.25, Math.abs(Math.cos(rad(q.wroll)))) * view.sc;
  const jl = LF * view.sc * 0.9;
  actx.save(); actx.translate(...S3); actx.rotate(ang);
  actx.fillStyle = servo; actx.strokeStyle = ink; actx.lineWidth = 1.5 * dpr;
  actx.beginPath(); actx.roundRect(-view.sc * 0.08, -view.sc * 0.17, view.sc * 0.22, view.sc * 0.34, 4 * dpr); actx.fill(); actx.stroke();
  for (const s of [-1, 1]) {
    actx.beginPath(); actx.moveTo(view.sc * 0.12, s * spread * 0.5);
    actx.lineTo(view.sc * 0.12 + jl, s * (spread * 0.5 + view.sc * 0.02)); actx.lineTo(view.sc * 0.12 + jl, s * (spread * 0.5 + view.sc * 0.09));
    actx.lineTo(view.sc * 0.12, s * (spread * 0.5 + view.sc * 0.11)); actx.closePath();
    actx.fillStyle = metal; actx.fill(); actx.stroke();
  }
  // skin pad on the fixed jaw
  if (S.skin) {
    const cs = view.sc * 0.085;
    for (let i = 0; i < 9; i++) {
      const cx = (i % 3) - 1, cy = Math.floor(i / 3) - 1, r = S.taxelSpikes[i].length * 2;
      actx.fillStyle = mix(css("--panel"), css("--spike"), Math.min(1, r / 60));
      actx.fillRect(view.sc * 0.12 + jl * 0.5 + cx * cs * 1.15 - cs / 2, spread * 0.5 + view.sc * 0.13 + cy * cs * 0.55, cs, cs * 0.5);
    }
  }
  actx.restore();
  pts.gripC = [S3[0] + Math.cos(ang) * jl * 0.6, S3[1] + Math.sin(ang) * jl * 0.6]; pts.gripAng = ang;

  // touch marker
  if (pointer.down && pointer.part) {
    actx.strokeStyle = css("--spike"); actx.lineWidth = 2 * dpr; actx.beginPath();
    actx.arc(pointer.x, pointer.y, 16 * dpr, 0, Math.PI * 2); actx.stroke();
  }
}
function mix(a, b, k) { const pa = rgb(a), pb = rgb(b); return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * k)).join(",")})`; }
function rgb(c) { c = c.replace("#", ""); if (c.length === 3) c = [...c].map(x => x + x).join(""); return [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); }

// ---------------------------------------------------------------- flinch geometry: the gripper on screen for a pose
function tipRZ(q) {
  const a1 = rad(q.lift), a2 = a1 + rad(q.elbow), a3 = a2 + rad(q.wflex), g = 0.5 + 0.62 * 0.55;
  return [1.15 * Math.sin(a1) + 1.25 * Math.sin(a2) + g * Math.sin(a3), 0.42 + 1.15 * Math.cos(a1) + 1.25 * Math.cos(a2) + g * Math.cos(a3)];
}
function tipScreen(q) { return arm3d ? arm3d.tipScreen(toUrdf(q)) : proj(...tipRZ(q), q.pan); }
function backDir(q) {                      // screen direction of "straight back and a little up" from the gripper
  if (arm3d) return arm3d.backDir(toUrdf(q));
  const [r, z] = tipRZ(q), a = proj(r, z, q.pan), b = proj(r - 1, z + 0.35, q.pan), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
}
function recoilFor(cur, away, amp) {   // joint offsets that carry the gripper `amp` px along screen direction `away`
  const JS = ["pan", "lift", "elbow", "wflex"], W = [0.35, 1, 1, 0.8], q = { ...cur }, p0 = tipScreen(q);
  const goal = [p0[0] + away[0] * amp, p0[1] + away[1] * amp];
  for (let it = 0; it < 6; it++) {                                   // damped least squares, numeric Jacobian (px per deg)
    const p = tipScreen(q), e = [goal[0] - p[0], goal[1] - p[1]];
    const Jc = JS.map(j => { const p2 = tipScreen({ ...q, [j]: q[j] + 1 }); return [p2[0] - p[0], p2[1] - p[1]]; });
    let a = 1, b = 0, c = 1;
    Jc.forEach((g, i) => { a += W[i] * g[0] * g[0]; b += W[i] * g[0] * g[1]; c += W[i] * g[1] * g[1]; });
    const det = a * c - b * b, y0 = (c * e[0] - b * e[1]) / det, y1 = (a * e[1] - b * e[0]) / det;
    JS.forEach((j, i) => { q[j] = clamp(q[j] + clamp(W[i] * (Jc[i][0] * y0 + Jc[i][1] * y1), -12, 12), ...LIMITS[j]); });
  }
  const out = {}; for (const j of JS) out[j] = clamp(q[j] - cur[j], -45, 45); return out;
}

// ---------------------------------------------------------------- pointer: which link did you touch?
function segDist(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1;
  const u = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L, 0, 1); return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy); }
function hitPart(x, y) {
  if (!pts.S0) return null;
  const p = [x, y], r = view.sc * 0.28;
  const g = segDist(p, pts.S3, pts.gripC) < r * 1.2 || Math.hypot(x - pts.gripC[0], y - pts.gripC[1]) < r * 1.3 || segDist(p, pts.S2, pts.S3) < r;
  if (g) return "grip";
  if (segDist(p, pts.S1, pts.S2) < r) return "fore";
  if (segDist(p, pts.S0, pts.S1) < r) return "upper";
  if (Math.hypot(x - view.cx, y - view.cy) < view.sc * 0.7) return "base";
  return null;
}
function evPos(e) { const r = armCv.getBoundingClientRect(), d = devicePixelRatio || 1; return [(e.clientX - r.left) * d, (e.clientY - r.top) * d]; }
// ---------------------------------------------------------------- gestures: press / no-press + pointer position only
// pet  = pressed and rubbing back and forth: >= 2 direction reversals, each leg > REV_PX, within REV_WIN ms
// poke = quick press and release (< POKE_MS, moved < POKE_PX); decided only on release
// hold = pressed and still (within HOLD_PX) for > HOLD_MS; lasts until release
const GEST = { REV_PX: 12, REV_WIN: 1500, PET_REVS: 2, REV_MERGE: 120, POKE_MS: 300, POKE_PX: 10, HOLD_MS: 600, HOLD_PX: 14 };
const G = { down: false, t0: 0, x0: 0, y0: 0, px: 0, py: 0, maxD: 0, sx: 0, sy: 0, stillT: 0, cls: "", holdT: 0, revs: [], ax: null, ay: null };
S.gesture = G; S.where = () => ({ gripC: pts.gripC, sc: view.sc });   // console/test hook
const newAxis = v => ({ dir: 0, ext: v });
function axisStep(a, v) {          // true when motion on this axis turns back by more than REV_PX from its furthest point
  if (!a.dir) { if (Math.abs(v - a.ext) >= GEST.REV_PX) { a.dir = sign(v - a.ext); a.ext = v; } return false; }
  if ((v - a.ext) * a.dir > 0) { a.ext = v; return false; }
  if ((a.ext - v) * a.dir >= GEST.REV_PX) { a.dir = -a.dir; a.ext = v; return true; }
  return false;
}
const liveRevs = now => (G.revs = G.revs.filter(x => now - x <= GEST.REV_WIN));
function addReversal(now) {
  liveRevs(now);
  if (G.revs.length && now - G.revs[G.revs.length - 1] < GEST.REV_MERGE) return;   // x and y turning together = one
  G.revs.push(now);
  if (G.revs.length >= GEST.PET_REVS && !(S.mode === "acting" && S.event === "pet")) {
    const n = S.spikes.filter(x => S.t - x <= GEST.REV_WIN / 1000).length;
    fire("pet", 1, clamp(n / 8, 0.6, 1.3)); G.revs = [];
    if (G.down) G.cls = "pet";
  }
}
function fire(kind, d, exc) {
  S.script = kind === "poke" ? flinchScript(S.cmd, d) : petScript(S.cmd, d, exc);
  S.mode = "acting"; S.scriptT0 = S.t; S.event = kind; S.eventT = S.t;
}
function pokeAway(x, y) {          // unit screen vector from the press point through the gripper; null = straight back
  if (!pts.gripC) return null;
  const dx = pts.gripC[0] - x, dy = pts.gripC[1] - y, L = Math.hypot(dx, dy);
  return L < 0.12 * view.sc ? null : [dx / L, dy / L];
}
function gestureTick(now) {        // hold is decided by elapsed time, so it is checked every frame
  if (G.down && (G.cls === "" || (G.cls === "pet" && S.mode !== "acting")) &&
      now - G.t0 >= GEST.HOLD_MS && now - G.stillT >= GEST.HOLD_MS) { G.cls = "hold"; G.holdT = now; }
}
const holdOn = now => (G.down && G.cls === "hold") || (S.hold && now - S.holdT0 >= GEST.HOLD_MS);
armCv.addEventListener("contextmenu", e => e.preventDefault());   // two-finger tap / right click: nothing
armCv.addEventListener("pointerdown", e => {
  if (e.button !== 0) return;                                       // primary press only
  const [x, y] = evPos(e), now = e.timeStamp || performance.now(), d = devicePixelRatio || 1;   // anywhere on the stage touches the gripper
  try { armCv.setPointerCapture(e.pointerId); } catch {}
  Object.assign(pointer, { down: true, part: "grip", t0: S.t, x, y, lastX: x, lastY: y, lastT: now, vx: 0, vy: 0 });
  Object.assign(G, { down: true, t0: now, px: x, py: y, x0: x / d, y0: y / d, maxD: 0, sx: x / d, sy: y / d, stillT: now,
    cls: "", revs: [], ax: newAxis(x / d), ay: newAxis(y / d) });
  updateUV(); armCv.classList.add("touching"); if (S.sound) unlockAudio();   // creating audio here would stall the first press
});
armCv.addEventListener("pointermove", e => {
  if (!pointer.down) return; const [x, y] = evPos(e), now = e.timeStamp || performance.now(), dt = Math.max(1, now - pointer.lastT) / 1000, d = devicePixelRatio || 1;
  const vx = (x - pointer.lastX) / d / dt, vy = (y - pointer.lastY) / d / dt;
  pointer.vx += 0.35 * (vx - pointer.vx); pointer.vy += 0.35 * (vy - pointer.vy);
  Object.assign(pointer, { x, y, lastX: x, lastY: y, lastT: now }); updateUV();
  const cx = x / d, cy = y / d;
  G.maxD = Math.max(G.maxD, Math.hypot(cx - G.x0, cy - G.y0));
  if (Math.hypot(cx - G.sx, cy - G.sy) > GEST.HOLD_PX) { G.sx = cx; G.sy = cy; G.stillT = now; }
  const rx = axisStep(G.ax, cx), ry = axisStep(G.ay, cy);
  if (rx || ry) addReversal(now);
});
const up = e => {
  if (!pointer.down) return;
  const now = e.timeStamp || performance.now();   // event time, so a busy main thread cannot stretch a click
  if (e.type === "pointerup" && G.cls === "" && now - G.t0 < GEST.POKE_MS && G.maxD < GEST.POKE_PX) fire("poke", pokeAway(G.px, G.py));
  pointer.down = false; pointer.part = null; G.down = false; G.cls = ""; armCv.classList.remove("touching");
};
armCv.addEventListener("pointerup", up); armCv.addEventListener("pointercancel", up);
function updateUV() { if (!pts.gripC) return; const dx = pointer.x - pts.gripC[0], dy = pointer.y - pts.gripC[1];
  const c = Math.cos(pts.gripAng), s = Math.sin(pts.gripAng), u = (dx * c + dy * s) / (view.sc * 0.4), w = (-dx * s + dy * c) / (view.sc * 0.3);
  pointer.uv = [clamp(u, -1, 1), clamp(w, -1, 1)]; }
// pointer velocity decays when the mouse stops moving
setInterval(() => { if (pointer.down && performance.now() - pointer.lastT > 40) { pointer.vx *= 0.6; pointer.vy *= 0.6; } }, 30);

// ---------------------------------------------------------------- buttons and keys
const bHold = $('[data-act="hold"]'), bSkin = document.createElement("button"), bSound = $('[data-act="sound"]');
// keys and buttons follow the same rules: P = one stroke of a rub (two within 1.5 s = pet), K = a quick click
// (the flinch fires on its "release", 0.12 s later), H = press and hold (reads as hold after HOLD_MS)
const doStroke = () => { unlockAudio(); S.virtual.push({ kind: "stroke", t0: S.t, dur: 0.45, dir: Math.random() < 0.5 ? -1 : 1 });
  setTimeout(() => addReversal(performance.now()), 450); };
const doPoke = () => { unlockAudio(); S.virtual.push({ kind: "poke", t0: S.t, dur: 0.08 }); setTimeout(() => fire("poke", null), 120); };
const toggle = (btn, key) => { S[key] = !S[key]; btn.setAttribute("aria-pressed", String(S[key])); };
$('[data-act="pet"]').onclick = () => { doStroke(); setTimeout(doStroke, 550); };
$('[data-act="poke"]').onclick = doPoke;
bHold.onclick = () => { unlockAudio(); toggle(bHold, "hold"); S.holdT0 = performance.now(); };

bSound.onclick = () => { toggle(bSound, "sound"); unlockAudio(); };
addEventListener("keydown", e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === "p") doStroke(); else if (k === "k") doPoke(); else if (k === "h") bHold.click();
  else if (k === "m") bSound.click();
});

// ---------------------------------------------------------------- spike clicks (Web Audio; starts after a click)
let ac = null, lastClick = 0;
function unlockAudio() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { ac = null; } } ac?.resume?.(); }
function click() {
  if (!S.sound || !ac) return; const now = ac.currentTime; if (now - lastClick < 0.012) return; lastClick = now;
  const o = ac.createOscillator(), g = ac.createGain(); o.type = "square"; o.frequency.value = 1900;
  g.gain.setValueAtTime(0.18, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);
  o.connect(g).connect(ac.destination); o.start(now); o.stop(now + 0.015);
}

// ---------------------------------------------------------------- scopes
const cSig = $('[data-role="touch"]'), cNeu = $('[data-role="neuron"]'), cRas = $('[data-role="spikes"]'), pad = null;
function scope(cv, draw) { const c = cv.getContext("2d"), W = cv.width, H = cv.height; c.clearRect(0, 0, W, H);
  c.strokeStyle = css("--grid"); c.lineWidth = 1; for (let i = 1; i < 8; i++) { const x = W * i / 8; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
  draw(c, W, H); }
function trace(c, W, H, idx, ymax, color, lw, t1) {
  c.strokeStyle = color; c.lineWidth = lw; c.beginPath(); let first = true;
  for (const h of S.hist) { const x = W * (1 - (t1 - h[0]) / 8), y = H - 4 - (H - 8) * clamp(h[idx] / ymax, 0, 1);
    if (first) { c.moveTo(x, y); first = false; } else c.lineTo(x, y); } c.stroke(); }
function drawScopes() {
  const t1 = S.t, d = devicePixelRatio || 1;
  const smax = Math.max(12, ...S.hist.map(h => h[1])) * 1.1;
  scope(cSig, (c, W, H) => {
    c.fillStyle = mix(css("--panel"), css("--muted"), 0.18);
    for (const h of S.hist) if (h[4]) { const x = W * (1 - (t1 - h[0]) / 8); c.fillRect(x, 0, Math.max(1, W / 8 / 30), H); }
    const y = H - 4 - (H - 8) * CONTACT_ON / smax; c.strokeStyle = css("--muted"); c.setLineDash([3 * d, 3 * d]);
    c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); c.setLineDash([]);
    trace(c, W, H, 1, smax, css("--pet-touch"), 2 * d, t1); });
  const nmax = Math.max(3, ...S.hist.map(h => h[3])) * 1.1;
  scope(cNeu, (c, W, H) => { trace(c, W, H, 3, nmax, css("--thresh"), 1.5 * d, t1); trace(c, W, H, 2, nmax, css("--trace"), 1.8 * d, t1); });
  scope(cRas, (c, W, H) => { c.strokeStyle = css("--spike"); c.lineWidth = 1.5 * d;
    for (const x0 of S.spikes) { const x = W * (1 - (t1 - x0) / 8); c.beginPath(); c.moveTo(x, H * 0.15); c.lineTo(x, H * 0.85); c.stroke(); } });
  if (S.skin) { const c = pad.getContext("2d"), W = pad.width, cs = W / 3; c.clearRect(0, 0, W, W);
    for (let i = 0; i < 9; i++) { const r = S.taxelSpikes[i].length * 2;
      c.fillStyle = mix(css("--panel"), css("--spike"), Math.min(1, r / 60)); c.fillRect((i % 3) * cs + 2, Math.floor(i / 3) * cs + 2, cs - 4, cs - 4);
      c.fillStyle = css("--ink"); c.font = `500 ${11}px ${css("--f-mono")}`; c.textAlign = "center"; c.fillText(`${r} Hz`, (i % 3) * cs + cs / 2, Math.floor(i / 3) * cs + cs / 2 + 4); } }
}

// ---------------------------------------------------------------- state panel
const elLabel = $('[data-role="state"]'), elNote = dummy(), elRate = dummy(), elStrokes = dummy(), elTone = dummy();
const NOTES = {
  settle: ["Re-zeroing", "--muted", "Hands off for a moment while the encoder baseline settles."],
  idle: ["Listening", "--ink", "Joints are <b>soft</b>, like resting muscle tone, so a touch really moves them and the <b>magnetic encoders</b> feel it. This is proprioception, not skin."],
  touch: ["Touch", "--trace", "Encoder deflection works as a receptor potential: the harder the push, the faster the neuron fires (<b>rate coding</b>)."],
  hold: ["Hold", "--trace", "A steady press: the push on the joints stays constant, so the neuron fires a burst and then slows down."],
  holdAdapted: ["Hold → adapted", "--thresh", "Steady touch: the neuron falls silent. <b>Spike-frequency adaptation</b>, like Na⁺ inactivation in rapidly adapting afferents, the same behaviour as the memristor neuron in Xie et al. 2022."],
  pet: ["Pet → lean in + wag", "--good", "Rubbing back and forth: each stroke is a fresh push on the joints, so the neuron fires a <b>burst per stroke</b>. Two strokes within 1.5 s read as stroking, the affective touch that C-tactile afferents prefer. It leans in, nuzzles, folds its elbow and wags."],
  poke: ["Poke → flinch", "--alert", "A quick, isolated jab triggers a <b>reflex</b>: it snaps away from where it was poked without waiting for a pattern, like the withdrawal reflex arc, then eases back warily."],
  acting: [null, null, "<b>Efference copy:</b> touch sensing is switched off while it moves, so it doesn't feel itself."],
};
function updatePanel() {
  const now = performance.now(), r = S.spikes.filter(x => S.t - x < 0.5).length * 2;
  let key;
  if (S.mode === "acting") key = NOTES[S.event] ? S.event : "pet";
  else if (holdOn(now)) { const since = G.down && G.cls === "hold" ? G.holdT : S.holdT0 + GEST.HOLD_MS; key = r === 0 && now - since > 300 ? "holdAdapted" : "hold"; }
  else if (S.mode === "settle") key = "settle";
  else if (G.down || S.hold || S.virtual.length) key = "touch";
  else key = "idle";
  let [label, color, note] = NOTES[key];
  if (S.mode === "acting") note = NOTES[key][2] + " " + NOTES.acting[2];
  if (elLabel.textContent !== label) elLabel.textContent = label;
  if (elNote.innerHTML !== note) elNote.innerHTML = note;
  elRate.textContent = `firing ${String(r).padStart(3, " ")} Hz`;
  elStrokes.textContent = `strokes ${Math.min(liveRevs(now).length, GEST.PET_REVS)}/${GEST.PET_REVS}`;
  elTone.textContent = `tone: ${S.mode === "acting" ? "stiff" : "soft"}`;
}

// ---------------------------------------------------------------- sizing and main loop
function fit2() { const d = devicePixelRatio || 1;
  { const r = armCv.getBoundingClientRect(); armCv.width = Math.round(r.width * d); armCv.height = Math.round(r.height * d);
    arm3d?.resize(armCv.width, armCv.height); }
  for (const cv of [cSig, cNeu, cRas]) { const r = cv.getBoundingClientRect(); cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); } }
new ResizeObserver(fit2).observe(root); fit2();
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
let last = performance.now();
// warm start so the first frame already shows a settled trace
for (let i = 0; i < 120; i++) step(1 / 120);
function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  gestureTick(performance.now());
  while (dt > 0) { const h = Math.min(dt, 1 / 120); step(h); dt -= h; }
  drawArm(); drawScopes(); updatePanel(); requestAnimationFrame(frame);
}
drawArm(); drawScopes(); updatePanel(); requestAnimationFrame(frame);

}
