export class TrackSeed {
  static random(): string {
    return Math.floor(Math.random() * 0xffffffff).toString(36).toUpperCase();
  }

  static normalize(seed: string | number): string {
    const normalized = String(seed).trim();
    return normalized || TrackSeed.random();
  }

  static createRandom(seed: string | number): () => number {
    let hash = 2166136261;
    for (const character of TrackSeed.normalize(seed)) {
      hash ^= character.charCodeAt(0);
      hash = Math.imul(hash, 16777619);
    }
    return () => {
      hash += 0x6d2b79f5;
      let value = hash;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }
}
