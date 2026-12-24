// The left hand under the shotgun's pump, shared by everyone who carries one. It is laid out on the weapon itself (left, up, forward, m): the hand carries on
// from the forearm and crosses under the pump at a slant, palm up. The fingers wrap round the far side slanting forward, the thumb rests along the near side.
import { capsule } from '../kit/sdf.js';

export const unit = (v) => v.map((c) => c / Math.hypot(...v)), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], along = (p, v, d) => p.map((c, i) => c + v[i] * d);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A run of finger bones, tapering from joint to joint. */
export const chain = (pts, r) => pts.slice(1).map((p, i) => capsule(...pts[i], ...p, r[i], r[i + 1]));

// The way round the pump as a finger goes, seen from the front: along the underside, round the lower edge, up the far side and over the top edge
const ROUND = [[0.032, 0.011], [-0.0225, 0.011], [-0.0395, 0.031], [-0.039, 0.064], [-0.031, 0.079]];
function round(s) {
  for (let i = 1; ; i++) {
    const [a, b] = [ROUND[i - 1], ROUND[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= len || i === ROUND.length - 1) return a.map((c, k) => c + (b[k] - c) * (s / len));
    s -= len;
  }
}
/**
 * grip: the middle of a closed fist, in the hand's space. middle: where the middle of the palm goes. points: the way the hand points. slant: how far the fingers lean forward (radians).
 * Returns socket, which says where the hand goes in the form of a weapon's socket, and the joints of the fingers and thumb in the hand's space.
 */
export function underPump(grip, { middle = [0.015, 0.0035, 0.292], points = [-0.7, 0.2, 0.68], slant = 0.76 } = {}) {
  const ahead = unit(points), palm = unit(along([-0.2, 1, 0], ahead, -dot([-0.2, 1, 0], ahead))), inner = cross(palm, ahead), wrist = along(middle, ahead, -0.052);
  const turn = (v) => [-dot(v, palm), -dot(v, ahead), dot(v, inner)], held = (...p) => turn(along(p, wrist, -1));
  // Side to side, how far forward the knuckle is, and length: first finger foremost
  const fingers = [[0.030, 0.002, 1.1, -0.06], [0.0102, 0.004, 1.09, 0], [-0.0102, 0.001, 0.95, 0.03], [-0.0295, -0.005, 0.72, 0.05]].map(([side, out, long, lean]) => {
    const k = along(along(middle, ahead, 0.042 + out), inner, side), a = slant + lean, pts = [held(...along(k, ahead, -0.016))];
    let s = k[0] > ROUND[1][0] ? ROUND[0][0] - k[0] : ROUND[0][0] - ROUND[1][0] + (ROUND[1][0] - k[0]) * 1.54, z = k[2];
    for (const len of [0, 0.040, 0.025, 0.019]) { s += len * long * Math.cos(a); z += len * long * Math.sin(a); pts.push(held(...round(s), z)); }
    return pts;
  });
  const thumb = [[0.041, -0.004, 0.284], [0.0425, 0.024, 0.313], [0.0395, 0.0425, 0.343], [0.037, 0.05, 0.367]].map((p) => held(...p));
  return { socket: { bar: inner, palm, pos: along(along(wrist, palm, -grip[0]), ahead, -grip[1]) }, fingers, thumb, turn };
}
