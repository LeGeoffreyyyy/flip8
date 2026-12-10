import fs from 'fs';
import path from 'path';
import type { PlayerStats } from '../src/shared/types.ts';

interface PersistedRoomStats {
  code: string;
  updatedAt: number;
  gameNumber: number;
  stats: PlayerStats[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATS_FILE = path.join(DATA_DIR, 'flip7-stats.json');

let cache: Record<string, PersistedRoomStats> = {};
let writeTimer: ReturnType<typeof setTimeout> | null = null;

export function loadPersistedStats(): void {
  try {
    if (!fs.existsSync(STATS_FILE)) {
      cache = {};
      return;
    }
    const raw = fs.readFileSync(STATS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, PersistedRoomStats>;
    if (parsed && typeof parsed === 'object') {
      const cutoff = Date.now() - 1000 * 60 * 60 * 48; // 48h retention
      const cleaned: Record<string, PersistedRoomStats> = {};
      for (const [code, entry] of Object.entries(parsed)) {
        if (entry && entry.updatedAt > cutoff) {
          cleaned[code] = entry;
        }
      }
      cache = cleaned;
    }
  } catch {
    cache = {};
  }
}

export function getRoomPersistedStats(code: string): PersistedRoomStats | null {
  return cache[code] ?? null;
}

export function saveRoomStats(
  code: string,
  gameNumber: number,
  stats: PlayerStats[]
): void {
  cache[code] = {
    code,
    updatedAt: Date.now(),
    gameNumber,
    stats,
  };

  if (writeTimer) {
    clearTimeout(writeTimer);
  }
  writeTimer = setTimeout(() => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpPath = `${STATS_FILE}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(cache, null, 2), 'utf-8');
      fs.renameSync(tmpPath, STATS_FILE);
    } catch {
      // Ignore disk errors gracefully; in-memory stats remain authoritative
    }
  }, 400);
}
