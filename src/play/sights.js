// How he looks at things: through his own eyes or from behind him, closer when he steadies his aim, and through the glass when it is the sniper rifle.
import { scoped } from '../assets/kinds.js';
import * as THREE from 'three';

const GLASS = 12; // what the scope shows, degrees top to bottom
/**
 * inst(): the character, or null. chase: from createChase. may(): whether he is being played at all. first(): whether that is through his eyes. alive(): whether he is up.
 * relax(): the controller should forget it was asked to steady. manning(): he is at a heavy weapon, where a closer look is through field glasses. still: the lens when nobody is being followed, degrees.
 */
export function createSights({ camera, chase, inst, may, first, alive, relax = () => {}, manning = () => false, still = 36 }) {
  let zooming = false, near = 0, zoom = 0, scope = 0, drift = 0; // zoom: how far he has steadied his aim, 0 to 1. scope: how far he is into the sniper rifle's scope. drift: his breathing, which moves the scope a little
  let gripped = null, slamming = false; // the gun he had, or was reaching for, a moment ago; and whether he was hitting somebody with it
  /** The sniper rifle is in his hands, so steadying the aim brings the scope up, from third person as well. */
  const hasGlass = () => scoped(inst()?.weapon) && !inst().changing;
  const seeing = () => may() && (first() || ((zooming || scope > 0.02) && hasGlass())) && !!inst()?.gait && alive();
  const fov = () => (inst()?.view ? THREE.MathUtils.lerp(64 - (22 + 22 * near) * zoom, GLASS, scope) : chase.on ? 48 - (14 + 14 * near) * zoom : still);
  return {
    get zoom() { return zoom; }, get scope() { return scope; }, get steadying() { return zooming; }, steady(on) { zooming = on; }, seeing, fov,
    /** Steadying the aim brings the view a little closer. Taking up another gun ends that, however he came by it, and so does hitting somebody with the one he has: he has to ask for it again. */
    update(dt) {
      const him = inst(), gun = him?.wanted ?? him?.weapon, slam = him?.acting === 'check'; if (gun !== gripped || (slam && !slamming)) { zooming = false; relax(); } gripped = gun; slamming = slam;
      const to = zooming && chase.on ? 1 : 0; near += ((manning() ? 1 : 0) - near) * (1 - Math.exp(-dt * 6));
      zoom += (to - zoom) * (1 - Math.exp(-dt * 10)); if (Math.abs(to - zoom) < 0.004) zoom = to;
      // Through the glass only once it is up to his eye. When he puts it away the glass goes at once, but not between one frame and the next
      const glass = him?.view && hasGlass() ? THREE.MathUtils.smoothstep(zoom * him.raised, 0.62, 0.96) : 0; scope = him?.view && seeing() ? Math.max(glass, scope - dt * 8) : 0;
      if (scope) { drift += dt * (1 + him.gait.move); const k = scope * (0.0011 + 0.0032 * him.gait.move) * (1 - 0.45 * him.gait.ducked); chase.waver = [k * (Math.sin(drift * 0.83) + 0.45 * Math.sin(drift * 2.1 + 1)), k * (Math.sin(drift * 1.27 + 2) + 0.4 * Math.sin(drift * 2.9))]; } else chase.waver = [0, -0.17 * (him?.stooped ?? 0)]; // or he looks down at what he is picking up
      chase.slow = (1 - (0.45 + 0.2 * near) * zoom) * (1 - 0.55 * scope); const now = fov(); if (now !== camera.fov) { camera.fov = now; camera.updateProjectionMatrix(); }
    },
    /** Whose eyes, as things stand. Says whether they are his. */
    settle() {
      const him = inst(), eyes = seeing();
      if (him?.gait && !!him.view !== eyes) { him.aimAt(null); him.view = eyes ? { yaw: chase.yaw, pitch: chase.pitch, steady: 0, low: false, lob: 0, block: 0 } : null; }
      if (him?.view) Object.assign(him.view, { yaw: chase.yaw, pitch: chase.pitch, steady: zoom });
      if (him?.gait) him.object.visible = scope < 0.45; // his own arms and rifle would only be a blur in front of the glass
      return eyes;
    },
  };
}
