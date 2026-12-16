// Background music and the reveal chime. Browsers only allow sound after the
// first tap, so the music starts on the visitor's first touch (unless muted).
import { readSetting, writeSetting } from './device';

const MUTE_KEY = 'niec-ss-muted';
const MUSIC_VOLUME = 0.42;

let music: HTMLAudioElement | null = null;
let muted = readSetting(MUTE_KEY) === '1';
let wanted = false; // the visitor has tapped, so music may play
const listeners = new Set<(muted: boolean) => void>();

function getMusic(): HTMLAudioElement {
  if (!music) {
    music = new Audio('/music.mp3');
    music.loop = true;
    music.preload = 'none';
    music.volume = MUSIC_VOLUME;
  }
  return music;
}

export const isMuted = () => muted;

export function onMuteChange(fn: (muted: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function startMusic(): void {
  wanted = true;
  if (!muted) void getMusic().play().catch(() => {});
}

export function setMuted(next: boolean): void {
  muted = next;
  writeSetting(MUTE_KEY, next ? '1' : null);
  if (next) music?.pause();
  else if (wanted) void getMusic().play().catch(() => {});
  listeners.forEach((fn) => fn(muted));
}

/** Sleigh bells while the box shakes, then a sparkle when the lid pops (1.05s in). */
let lastChime = 0;
export function playRevealChime(): void {
  const now = Date.now();
  if (muted || now - lastChime < 800) return;
  lastChime = now;
  const chime = new Audio('/reveal.mp3');
  chime.volume = 0.85;
  void chime.play().catch(() => {});
  if (music) {
    music.volume = 0.16; // step back so the chime is heard
    window.setTimeout(() => {
      if (music) music.volume = MUSIC_VOLUME;
    }, 3600);
  }
}

// Be polite: no music from a tab or app that is in the background.
document.addEventListener('visibilitychange', () => {
  if (!music) return;
  if (document.hidden) music.pause();
  else if (wanted && !muted) void music.play().catch(() => {});
});
