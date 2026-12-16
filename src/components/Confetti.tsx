import { useEffect, useRef } from 'react';

const COLORS = ['#f3d27a', '#e9b949', '#fdf0c4', '#e0273f', '#c8102e', '#1f7a50', '#fff9ee'];

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spin: number;
  angle: number;
  color: string;
  round: boolean;
}

/** One burst of paper confetti from a point (given as a share of the screen). */
export function Confetti({ originX = 0.5, originY = 0.6 }: { originX?: number; originY?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const power = Math.min(1, Math.max(0.6, height / 900));
    const pieces: Piece[] = Array.from({ length: 90 }, () => {
      const direction = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const speed = (480 + Math.random() * 720) * power;
      return {
        x: width * originX,
        y: height * originY,
        vx: Math.cos(direction) * speed,
        vy: Math.sin(direction) * speed,
        size: 6 + Math.random() * 7,
        spin: (Math.random() - 0.5) * 14,
        angle: Math.random() * Math.PI,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        round: Math.random() < 0.25,
      };
    });

    const started = performance.now();
    let last = started;
    let frame = 0;
    const LIFE = 3400;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const age = now - started;
      ctx.clearRect(0, 0, width, height);
      for (const p of pieces) {
        p.vy += 1500 * dt;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        ctx.globalAlpha = Math.max(0, Math.min(1, (LIFE - age) / 700));
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        }
        ctx.restore();
      }
      if (age < LIFE) frame = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, width, height);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [originX, originY]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 h-full w-full" />;
}
