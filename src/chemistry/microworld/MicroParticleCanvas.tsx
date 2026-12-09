import { useEffect, useRef } from 'react';

export type ParticleSimulationMode = 'equilibrium' | 'electrophoresis' | 'electrolysis';

interface MicroParticleCanvasProps {
  mode: ParticleSimulationMode;
  isPlaying: boolean;
  timeline: number; // 0..1
  // Equilibrium parameters
  temperatureK?: number;
  pressureMult?: number;
  reactantFrac?: number; // 0..1 fraction of particles in reactant state at t
  labelA?: string;
  labelC?: string;
  // Electrophoresis parameters
  netCharge?: number; // -1..+2
  pH?: number;
  pI?: number;
  // Electrolysis parameters
  cathodeLabel?: string;
  anodeLabel?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'A' | 'C';
  seed: number;
}

function createInitialParticles(count: number): Particle[] {
  const list: Particle[] = [];
  for (let i = 0; i < count; i++) {
    // Deterministic spread without noisy jitter on mount
    const rx = ((i * 73 + 19) % 97) / 97;
    const ry = ((i * 41 + 31) % 89) / 89;
    const ang = ((i * 137.5) * Math.PI) / 180;
    list.push({
      x: 0.08 + rx * 0.84,
      y: 0.12 + ry * 0.76,
      vx: Math.cos(ang) * 0.22,
      vy: Math.sin(ang) * 0.22,
      kind: i % 2 === 0 ? 'A' : 'C',
      seed: i,
    });
  }
  return list;
}

export function MicroParticleCanvas({
  mode,
  isPlaying,
  timeline,
  temperatureK = 298,
  pressureMult = 1,
  reactantFrac = 0.5,
  labelA = 'Chất đầu',
  labelC = 'Sản phẩm',
  netCharge = 0,
  pH = 7,
  pI = 6,
}: MicroParticleCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>(createInitialParticles(42));
  const propsRef = useRef({
    mode,
    isPlaying,
    timeline,
    temperatureK,
    pressureMult,
    reactantFrac,
    labelA,
    labelC,
    netCharge,
    pH,
    pI,
  });
  propsRef.current = {
    mode,
    isPlaying,
    timeline,
    temperatureK,
    pressureMult,
    reactantFrac,
    labelA,
    labelC,
    netCharge,
    pH,
    pI,
  };

  const drawFnRef = useRef<((now: number) => void) | null>(null);
  const syncLoopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTime = performance.now();
    let inView = true;

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const p = propsRef.current;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Background dark navy chamber
      ctx.fillStyle = '#040814';
      ctx.fillRect(0, 0, w, h);

      // Subtle lab grid
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = 24; gx < w; gx += 24) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 24; gy < h; gy += 24) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      if (p.mode === 'equilibrium') {
        // Piston compression narrows active horizontal chamber
        const boxRightRatio = Math.max(0.42, Math.min(0.96, 0.96 - (p.pressureMult - 0.5) * 0.18));
        const boxRightX = w * boxRightRatio;
        const tempSpeed = Math.sqrt(Math.max(200, p.temperatureK) / 298);

        // Draw movable piston plate
        ctx.fillStyle = 'rgba(30, 58, 95, 0.75)';
        ctx.fillRect(boxRightX, 6, w - boxRightX - 4, h - 12);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(boxRightX, 6);
        ctx.lineTo(boxRightX, h - 6);
        ctx.stroke();

        ctx.fillStyle = '#94A3B8';
        ctx.font = '10px monospace';
        ctx.fillText(`P=${p.pressureMult.toFixed(1)}×`, Math.min(w - 48, boxRightX + 4), h * 0.52);

        const cutoffIdx = Math.round(particlesRef.current.length * Math.max(0, Math.min(1, p.reactantFrac)));
        const moveScale = p.isPlaying && !reduceMotion ? dt * tempSpeed : 0;

        particlesRef.current.forEach((pt, idx) => {
          if (moveScale > 0) {
            pt.x += pt.vx * moveScale;
            pt.y += pt.vy * moveScale;
            if (pt.x < 0.04) {
              pt.x = 0.04;
              pt.vx = Math.abs(pt.vx);
            }
            if (pt.x > boxRightRatio - 0.04) {
              pt.x = boxRightRatio - 0.04;
              pt.vx = -Math.abs(pt.vx);
            }
            if (pt.y < 0.12) {
              pt.y = 0.12;
              pt.vy = Math.abs(pt.vy);
            }
            if (pt.y > 0.88) {
              pt.y = 0.88;
              pt.vy = -Math.abs(pt.vy);
            }
          }
          const isReactant = idx < cutoffIdx;
          const px = Math.min(boxRightX - 8, Math.max(10, pt.x * w));
          const py = pt.y * h;
          ctx.beginPath();
          ctx.arc(px, py, isReactant ? 4.2 : 5.2, 0, Math.PI * 2);
          ctx.fillStyle = isReactant ? '#22D3EE' : '#34D399';
          ctx.fill();
        });

        // Legend overlay
        ctx.fillStyle = 'rgba(4, 8, 20, 0.8)';
        ctx.fillRect(8, 6, 198, 20);
        ctx.font = '10px monospace';
        ctx.fillStyle = '#22D3EE';
        ctx.fillText(`● ${p.labelA}`, 14, 19);
        ctx.fillStyle = '#34D399';
        ctx.fillText(`● ${p.labelC}`, 108, 19);
      } else if (p.mode === 'electrophoresis') {
        // Left pole = Anode (+), Right pole = Cathode (-)
        ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
        ctx.fillRect(0, 0, 28, h);
        ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
        ctx.fillRect(w - 28, 0, 28, h);

        ctx.font = 'bold 11px monospace';
        ctx.fillStyle = '#FDA4AF';
        ctx.fillText('(+)', 5, 20);
        ctx.fillText('ANOT', 2, h - 10);
        ctx.fillStyle = '#67E8F9';
        ctx.fillText('(−)', w - 23, 20);
        ctx.fillText('CATOT', w - 28, h - 10);

        // Drift velocity towards Cathode (-) if netCharge > 0, towards Anode (+) if netCharge < 0
        const driftSign = Math.abs(p.netCharge) < 0.08 ? 0 : p.netCharge > 0 ? 1 : -1;
        const speedNorm = Math.min(1, Math.abs(p.netCharge)) * 0.22;

        particlesRef.current.slice(0, 24).forEach((pt, idx) => {
          if (p.isPlaying && !reduceMotion) {
            pt.x += (driftSign * speedNorm + pt.vx * 0.14) * dt;
            pt.y += pt.vy * 0.22 * dt;
            if (driftSign > 0 && pt.x > 0.88) pt.x = 0.5;
            if (driftSign < 0 && pt.x < 0.12) pt.x = 0.5;
            if (driftSign === 0) {
              pt.x = 0.5 + Math.sin(now * 0.002 + idx) * 0.04;
            }
            if (pt.y < 0.16 || pt.y > 0.84) pt.vy = -pt.vy;
          } else {
            // Static scrub driven directly by timeline
            const offset = driftSign * p.timeline * 0.34;
            const base = 0.5 + (((idx % 5) - 2) * 0.025);
            pt.x = Math.max(0.11, Math.min(0.89, base + offset));
          }
          const px = pt.x * w;
          const py = pt.y * h;
          ctx.beginPath();
          ctx.arc(px, py, 6, 0, Math.PI * 2);
          ctx.fillStyle = driftSign > 0 ? '#F87171' : driftSign < 0 ? '#34D399' : '#22D3EE';
          ctx.fill();
          ctx.fillStyle = '#040814';
          ctx.font = 'bold 9px monospace';
          ctx.fillText(driftSign > 0 ? '+' : driftSign < 0 ? '−' : '±', px - 3, py + 3);
        });
      }
    };

    const shouldAnimate = () =>
      propsRef.current.isPlaying && !reduceMotion && inView && !document.hidden;

    const tick = (now: number) => {
      rafId = 0;
      if (!shouldAnimate()) return;
      drawFrame(now);
      rafId = window.requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (shouldAnimate()) {
        if (!rafId) {
          lastTime = performance.now();
          rafId = window.requestAnimationFrame(tick);
        }
      } else {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        drawFrame(performance.now());
      }
    };

    drawFnRef.current = drawFrame;
    syncLoopRef.current = syncLoop;

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
        syncLoop();
      },
      { threshold: 0.05 }
    );
    io.observe(canvas);
    document.addEventListener('visibilitychange', syncLoop);
    syncLoop();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      io.disconnect();
      document.removeEventListener('visibilitychange', syncLoop);
      drawFnRef.current = null;
      syncLoopRef.current = null;
    };
  }, []);

  useEffect(() => {
    drawFnRef.current?.(performance.now());
    syncLoopRef.current?.();
  }, [mode, isPlaying, timeline, temperatureK, pressureMult, reactantFrac, labelA, labelC, netCharge, pH, pI]);

  return (
    <canvas
      ref={canvasRef}
      width={360}
      height={160}
      className="w-full h-40 rounded-lg border border-cyan-500/20 bg-[#040814]"
    />
  );
}
