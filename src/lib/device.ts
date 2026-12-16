// A random id kept on this phone. The first phone to open a name owns that
// name, so nobody else can open it and peek.
const KEY = 'niec-ss-device';
let memory: string | null = null;

function randomId(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getDeviceId(): string {
  if (memory) return memory;
  try {
    let id = localStorage.getItem(KEY);
    if (!id || id.length < 16) {
      id = randomId();
      localStorage.setItem(KEY, id);
    }
    memory = id;
  } catch {
    memory = randomId(); // storage blocked (private mode): works for this visit only
  }
  return memory;
}

/** Small helpers for remembered settings that must never crash the page. */
export function readSetting(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSetting(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}
