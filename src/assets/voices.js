// What the raiders shout to one another, in Russian, and the noises they make when they are hit. Four men were recorded, and each raider keeps one of those voices for everything he says.
import * as THREE from 'three';

/** What each of these is in Russian, and what makes him say it. */
export const LINES = {
  contact: 'Контакт!', there: 'Вон он!', see: 'Вижу цель!', // he has seen you
  who: 'Кто стрелял?!', // something hit near him, out of nowhere
  fire: 'Огонь по нему!', press: 'Дави его, дави!', round: 'Обходи его слева!', // shooting, and coming on
  cover: 'Прикрой меня!', reload: 'Перезаряжаю!', // running for it, and down behind something after shooting
  frag: 'Бросаю гранату!', down: 'Граната! Ложись!', // one of theirs on its way, and one of yours
  dead: 'Нашего убили!', wounded: 'Я ранен!', hit: 'Зацепило!', // a man lost, and hit himself
};
const CRIES = [3, 1, 5, 3], VOICES = CRIES.length; // how many cries there are of each voice. Their files are numbered one voice after another
const OWNS = 0.1; // for each cry he has of his own, how likely he is to use one of those and not a grunt that would suit any of them
const LONE = new Set(['contact', 'there', 'see', 'who', 'down', 'wounded', 'hit']); // what a man says even with nobody left to hear it
const QUIET = 2.4, AGAIN = 12, OWN = 6; // seconds after one shout before another; before the same words again; before the same man again

export function createVoices({ sound = null, men }) {
  const said = {}, queue = [], pick = (list) => list[Math.floor(Math.random() * list.length)]; let now = 0, quiet = 0;
  const say = (m, name, most = {}) => { m.mouth ??= new THREE.Vector3(); m.mouth.copy(m.inst.core()); return sound.play(name, m.mouth, { pitch: m.pitch, follow: true, ...most }); };
  return {
    /** The next voice in turn, for a new man. */
    voice: (n) => n % VOICES,
    /** Has him shout one of these, if nobody else has just been shouting. chance: how likely he is to bother. wait: seconds from now. urgent: whoever else is shouting. */
    shout(m, lines, { chance = 1, wait = 0, urgent = false } = {}) { if (sound && Math.random() < chance && queue.length < 6) queue.push({ m, life: m.life, lines: [].concat(lines), at: now + wait, urgent }); },
    /** A shot or a blow has hurt him. */
    cry(m) {
      if (!sound || now < (m.cried ?? 0) || m.winded > now) return; this.hush(m); m.cried = now + 0.55; m.spoke = now;
      const own = CRIES[m.voice]; m.word = Math.random() < own * OWNS ? say(m, 'raider-cry', { among: [CRIES.slice(0, m.voice).reduce((a, b) => a + b, 0), own] }) : say(m, 'raider-hurt'); if (Math.random() < 0.16) this.shout(m, ['wounded', 'hit'], { wait: 0.8 + Math.random() * 0.5 });
    },
    /** Whether he has the breath: not just after an explosion. */
    free: (m) => !(m.winded > now),
    /** That was the end of him. */
    die(m) { if (!sound) return; this.hush(m); say(m, 'raider-dying'); },
    /** Cuts him short. An explosion leaves nobody the breath to cry out. */
    hush(m, time = 0) { sound?.hush(m.word); m.word = null; for (let i = queue.length; i--; ) if (queue[i].m === m) queue.splice(i, 1); if (time) m.winded = m.spoke = now + time; },
    update(dt) {
      now += dt; quiet -= dt;
      for (const m of men) if (m.alive && m.word) { if (m.word.over || now - m.spoke > 2) m.word = null; else m.mouth.copy(m.inst.core()); }
      for (let i = queue.length; i--; ) {
        const { m, life, lines, at, urgent } = queue[i]; if (now < at) continue; queue.splice(i, 1);
        if (!m.alive || m.life !== life || !men.includes(m) || (!urgent && (quiet > 0 || now - (m.spoke ?? -99) < OWN))) continue;
        const alone = !men.some((o) => o !== m && o.alive), left = lines.filter((l) => (!alone || LONE.has(l)) && now - (said[l] ?? -99) > (urgent ? 1.5 : AGAIN)); if (!left.length) continue;
        const line = pick(left); said[line] = m.spoke = now; quiet = QUIET + Math.random() * 1.4; m.word = say(m, `ru-${line}`, { among: [m.voice, 1] });
      }
    },
    reset() { queue.length = 0; quiet = 0; },
  };
}
