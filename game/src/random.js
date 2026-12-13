// A small seeded random generator (mulberry32) so every maze, key placement and screenshot scene is
// reproducible from one integer seed. Callers get random(), an integer range helper, a pick helper
// and an in-place shuffle; nothing here touches the DOM or the clock.

export function createRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;

  function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function between(min, max) {
    return min + Math.floor(random() * (max - min + 1));
  }

  function pick(list) {
    return list[Math.floor(random() * list.length)];
  }

  function shuffle(list) {
    for (let index = list.length - 1; index > 0; index -= 1) {
      const other = Math.floor(random() * (index + 1));
      const held = list[index];
      list[index] = list[other];
      list[other] = held;
    }
    return list;
  }

  return { random, between, pick, shuffle, seed };
}

/** A stable string hash, used to turn a seed and a name into the integer a scene starts from. */
export function hashSeed(text) {
  let hash = 2166136261 >>> 0;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}
