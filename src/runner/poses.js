// Poses for the vector runner. A pose is a flat object of numbers so any two can be
// blended with lerpPose(). Angles are degrees, "forward positive":
//   th* thigh swing forward · sh* knee bend · ar* upper-arm swing forward · fo* elbow bend
//   lean = torso tilt forward · head = head tilt down · y = body offset (viewBox units, + is down)
//   laptop / crate / eyes / zzz = 0..1 visibility

const { sin, cos, abs, PI } = Math;

// joint pivots in the 120×160 viewBox (see Character.jsx)
export const RIG = {
  hip: [60, 92],
  knee: [60, 119],
  shoulder: [60, 58],
  elbow: [60, 78],
  neck: [60, 50],
};

const BASE = {
  y: 0, lean: 0, head: 0,
  thF: 0, shF: 0, thB: 0, shB: 0,
  arF: 0, foF: 0, arB: 0, foB: 0,
  laptop: 0, crate: 0, eyes: 1, zzz: 0,
};
export const KEYS = Object.keys(BASE);

const blink = (t) => ((t % 4.3) < 0.13 ? 0 : 1);

// running, driven by phase φ (radians), which advances with scroll distance, not time
export function run(phi) {
  const knee = (p) => 14 + 80 * ((1 + cos(p - 0.2)) / 2) ** 3;
  return {
    ...BASE,
    y: 2 - 6 * abs(sin(phi)),
    lean: 11,
    head: -5,
    thF: 40 * sin(phi),
    shF: knee(phi),
    thB: 40 * sin(phi + PI),
    shB: knee(phi + PI),
    arF: -40 * sin(phi),
    foF: 88 + 12 * sin(phi),
    arB: 40 * sin(phi),
    foB: 88 - 12 * sin(phi),
  };
}

export const POSES = {
  idle(t) {
    const b = sin(t * 2.2);
    return { ...BASE, y: b * 0.7, head: sin(t * 0.6) * 3, thF: 4, shF: 3, thB: -4, shB: 4,
      arF: 6 + b, foF: 16, arB: -6 - b, foB: 16, eyes: blink(t) };
  },
  // About: says hi
  wave(t) {
    const b = sin(t * 2.2);
    return { ...BASE, y: b * 0.6, lean: -3, head: -7, thF: 5, shF: 3, thB: -4, shB: 4,
      arF: 112, foF: 42 + 30 * (0.5 + 0.5 * sin(t * 9)), arB: -8, foB: 18, eyes: blink(t) };
  },
  // Skills: sits on a crate, typing on a laptop
  laptop(t) {
    return { ...BASE, y: 27 + sin(t * 2) * 0.4, lean: 5, head: 11 + sin(t * 0.8) * 2,
      thF: 88, shF: 88, thB: 84, shB: 84,
      arF: 50, foF: 62 + 5 * sin(t * 23), arB: 44, foB: 66 + 5 * sin(t * 23 + 1.7),
      laptop: 1, crate: 1, eyes: blink(t) };
  },
  // dozes off after a long time without scrolling
  sleep(t) {
    return { ...BASE, y: 27 + sin(t * 1.3) * 0.8, lean: -4, head: 26,
      thF: 86, shF: 86, thB: 82, shB: 82, arF: 12, foF: 14, arB: 6, foB: 14,
      crate: 1, eyes: 0, zzz: 1 };
  },
  // Contact: presses the big SEND button
  press(t) {
    const p = 0.5 + 0.5 * sin(t * 4.5);
    return { ...BASE, y: 1, lean: 16, head: 2, thF: 14, shF: 10, thB: -12, shB: 14,
      arF: 64 - 10 * p, foF: 8 + 6 * p, arB: -14, foB: 30, eyes: blink(t) };
  },
  // form sent: arms up, little hops
  celebrate(t) {
    return { ...BASE, y: -9 * abs(sin(t * 7)), lean: -4, head: -10, thF: 12, shF: 30, thB: -10, shB: 30,
      arF: 162, foF: 12, arB: 166, foB: 12 };
  },
};

// tucked pose mixed in while hopping over a project card
export const JUMP = { ...BASE, lean: 6, head: -6, thF: 70, shF: 100, thB: 25, shB: 95, arF: 140, foF: 25, arB: -50, foB: 40 };

export function lerpPose(out, a, b, k) {
  for (const key of KEYS) out[key] = a[key] + (b[key] - a[key]) * k;
  return out;
}

export const newPose = () => ({ ...BASE });
