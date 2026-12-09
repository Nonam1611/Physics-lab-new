import { useEffect, useRef } from 'react';
import { MODELS_CATALOG } from '../data/catalog';
import { useI18n } from '../i18n/translations';
import { ModelBrowser } from '../components/ModelBrowser';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

function HeroDiagram() {
  const { lang } = useI18n();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const trailRef = useRef<SVGPathElement | null>(null);
  const projXRef = useRef<SVGLineElement | null>(null);
  const projYRef = useRef<SVGLineElement | null>(null);
  const velLineRef = useRef<SVGLineElement | null>(null);
  const velTextRef = useRef<SVGTextElement | null>(null);
  const gravLineRef = useRef<SVGLineElement | null>(null);
  const gravTextRef = useRef<SVGTextElement | null>(null);
  const dotRef = useRef<SVGCircleElement | null>(null);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || typeof window === 'undefined') return;

    const applyPhase = (u: number) => {
      const x = (1 - u) * (1 - u) * 90 + 2 * (1 - u) * u * 280 + u * u * 470;
      const y = (1 - u) * (1 - u) * 320 + 2 * (1 - u) * u * 30 + u * u * 320;
      const dx = 2 * (1 - u) * (280 - 90) + 2 * u * (470 - 280);
      const dy = 2 * (1 - u) * (30 - 320) + 2 * u * (320 - 30);
      const len = Math.hypot(dx, dy) || 1;
      const vx = (dx / len) * 68;
      const vy = (dy / len) * 68;

      const xStr = x.toFixed(2);
      const yStr = y.toFixed(2);
      const cxStr = ((1 - u) * 90 + u * 280).toFixed(2);
      const cyStr = ((1 - u) * 320 + u * 30).toFixed(2);

      trailRef.current?.setAttribute('d', `M 90 320 Q ${cxStr} ${cyStr} ${xStr} ${yStr}`);
      if (projXRef.current) {
        projXRef.current.setAttribute('x1', xStr);
        projXRef.current.setAttribute('y1', yStr);
        projXRef.current.setAttribute('x2', xStr);
      }
      if (projYRef.current) {
        projYRef.current.setAttribute('y1', yStr);
        projYRef.current.setAttribute('x2', xStr);
        projYRef.current.setAttribute('y2', yStr);
      }
      if (velLineRef.current) {
        velLineRef.current.setAttribute('x1', xStr);
        velLineRef.current.setAttribute('y1', yStr);
        velLineRef.current.setAttribute('x2', (x + vx).toFixed(2));
        velLineRef.current.setAttribute('y2', (y + vy).toFixed(2));
      }
      if (velTextRef.current) {
        velTextRef.current.setAttribute('x', (x + vx + 7).toFixed(2));
        velTextRef.current.setAttribute('y', (y + vy + 4).toFixed(2));
      }
      if (gravLineRef.current) {
        gravLineRef.current.setAttribute('x1', xStr);
        gravLineRef.current.setAttribute('y1', yStr);
        gravLineRef.current.setAttribute('x2', xStr);
        gravLineRef.current.setAttribute('y2', (y + 68).toFixed(2));
      }
      if (gravTextRef.current) {
        gravTextRef.current.setAttribute('x', (x + 9).toFixed(2));
        gravTextRef.current.setAttribute('y', (y + 74).toFixed(2));
      }
      if (dotRef.current) {
        dotRef.current.setAttribute('cx', xStr);
        dotRef.current.setAttribute('cy', yStr);
      }
    };

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      applyPhase(0.62);
      return;
    }

    let phase = 0.62;
    let raf = 0;
    let last = performance.now();
    let inView = true;

    const shouldRun = () => inView && !document.hidden;

    const tick = (now: number) => {
      raf = 0;
      if (!shouldRun()) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      phase = phase + dt * 0.24;
      if (phase > 1) phase = 0.08;
      applyPhase(phase);
      raf = requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (shouldRun()) {
        if (!raf) {
          last = performance.now();
          raf = requestAnimationFrame(tick);
        }
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
        syncLoop();
      },
      { threshold: 0.05 }
    );
    io.observe(svgEl);
    document.addEventListener('visibilitychange', syncLoop);
    syncLoop();

    return () => {
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener('visibilitychange', syncLoop);
    };
  }, []);

  // Initial static frame at u = 0.62 (subsequent frames mutate SVG DOM directly via refs)
  const u = 0.62;
  const x = (1 - u) * (1 - u) * 90 + 2 * (1 - u) * u * 280 + u * u * 470;
  const y = (1 - u) * (1 - u) * 320 + 2 * (1 - u) * u * 30 + u * u * 320;
  const dx = 2 * (1 - u) * (280 - 90) + 2 * u * (470 - 280);
  const dy = 2 * (1 - u) * (30 - 320) + 2 * u * (320 - 30);
  const len = Math.hypot(dx, dy) || 1;
  const vx = (dx / len) * 68;
  const vy = (dy / len) * 68;

  const gridX = Array.from({ length: 11 }, (_, i) => 70 + i * 40);
  const gridY = Array.from({ length: 8 }, (_, i) => 340 - i * 40);

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 520 420"
      className="h-full w-full"
      role="img"
      aria-label={
        lang === 'en'
          ? 'Projectile parabola on a Cartesian grid with velocity and gravity vectors'
          : 'Quỹ đạo ném xiên trên hệ toạ độ Descartes kèm vectơ vận tốc và gia tốc'
      }
    >
      <defs>
        <marker id="hero-v" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0 L10 5 L0 10 z" fill="#1D4ED8" />
        </marker>
        <marker id="hero-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0 L10 5 L0 10 z" fill="#DC2626" />
        </marker>
      </defs>

      {gridX.map((gx) => (
        <line key={`vx-${gx}`} x1={gx} y1={44} x2={gx} y2={340} stroke="#E4E7EC" strokeWidth="0.7" />
      ))}
      {gridY.map((gy) => (
        <line key={`hy-${gy}`} x1={70} y1={gy} x2={470} y2={gy} stroke="#E4E7EC" strokeWidth="0.7" />
      ))}

      <line x1={70} y1={44} x2={70} y2={340} stroke="#9AA3AF" strokeWidth="1.2" />
      <line x1={70} y1={340} x2={470} y2={340} stroke="#9AA3AF" strokeWidth="1.2" />

      <text x={466} y={358} textAnchor="end" fontSize="10" fill="#64748B" fontFamily="JetBrains Mono, monospace">
        x (m)
      </text>
      <text x={60} y={50} textAnchor="end" fontSize="10" fill="#64748B" fontFamily="JetBrains Mono, monospace">
        y (m)
      </text>

      <path d="M 90 320 Q 280 30 470 320" fill="none" stroke="#CBD5E1" strokeWidth="1.6" strokeDasharray="4 5" />
      <path
        ref={trailRef}
        d={`M 90 320 Q ${(1 - u) * 90 + u * 280} ${(1 - u) * 320 + u * 30} ${x} ${y}`}
        fill="none"
        stroke="#1D4ED8"
        strokeWidth="2"
        opacity="0.7"
      />

      {/* Peak marker */}
      <line x1={280} y1={175} x2={280} y2={340} stroke="#94A3B8" strokeWidth="0.9" strokeDasharray="3 4" />
      <circle cx={280} cy={175} r="2.6" fill="#94A3B8" />
      <text x={286} y={168} fontSize="10" fill="#64748B" fontFamily="JetBrains Mono, monospace">
        {lang === 'en' ? 'peak H' : 'đỉnh H'}
      </text>
      <text x={274} y={332} textAnchor="end" fontSize="10" fill="#64748B" fontFamily="JetBrains Mono, monospace">
        {lang === 'en' ? 'range R' : 'tầm bay R'}
      </text>

      {/* Coordinate projection */}
      <line ref={projXRef} x1={x} y1={y} x2={x} y2={340} stroke="#C2C9D2" strokeWidth="0.9" strokeDasharray="3 4" />
      <line ref={projYRef} x1={70} y1={y} x2={x} y2={y} stroke="#C2C9D2" strokeWidth="0.8" strokeDasharray="3 4" />

      {/* Velocity & gravity vectors */}
      <line ref={velLineRef} x1={x} y1={y} x2={x + vx} y2={y + vy} stroke="#1D4ED8" strokeWidth="1.9" markerEnd="url(#hero-v)" />
      <text ref={velTextRef} x={x + vx + 7} y={y + vy + 4} fontSize="14" fill="#1D4ED8" fontStyle="italic" fontFamily="Fraunces, serif">
        v
      </text>

      <line ref={gravLineRef} x1={x} y1={y} x2={x} y2={y + 68} stroke="#DC2626" strokeWidth="1.9" markerEnd="url(#hero-a)" />
      <text ref={gravTextRef} x={x + 9} y={y + 74} fontSize="14" fill="#DC2626" fontStyle="italic" fontFamily="Fraunces, serif">
        g
      </text>

      <circle ref={dotRef} cx={x} cy={y} r="5.5" fill="#0F172A" />
    </svg>
  );
}

export function HomePage({ onNavigate }: HomePageProps) {
  const { t } = useI18n();

  const facts = [
    { value: String(MODELS_CATALOG.length), label: t('home.fact.models') },
    { value: '1', label: t('home.fact.axes') },
    { value: 'SI', label: t('home.fact.units') },
    { value: '0', label: t('home.fact.hidden') },
  ];

  const principles = ['1', '2', '3', '4'];

  return (
    <main>
      {/* Hero section */}
      <section className="mx-auto max-w-6xl px-6 pt-12 md:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16">
          <div>
            <p className="text-xs font-medium tracking-[0.14em] text-muted-foreground">
              {t('home.badge')}
            </p>
            <h1
              className="mt-5 font-display text-[clamp(2.85rem,6.5vw,4.5rem)] font-medium leading-[0.95] tracking-[-0.02em] text-foreground"
              style={{ textWrap: 'balance' }}
            >
              {t('home.title')}
              <br />
              <span className="italic text-lab-velocity">{t('home.titleAccent')}</span>
            </h1>
            <p className="mt-6 max-w-md text-[15.5px] leading-relaxed text-muted-foreground">
              {t('home.lead')}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href="#/sims/projectile"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/sims/projectile');
                }}
                className="group inline-flex items-center gap-2.5 rounded-full bg-foreground px-5 py-3 text-sm font-medium text-background transition-transform duration-200 hover:-translate-y-0.5 whitespace-nowrap"
              >
                <span>{t('cta.lab')}</span>
                <span className="transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true">
                  →
                </span>
              </a>
              <a
                href="#/#models"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/#models');
                }}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-3 text-sm font-medium text-foreground transition-colors hover:bg-secondary whitespace-nowrap"
              >
                {t('home.models', { count: MODELS_CATALOG.length })}
              </a>
            </div>

            <dl className="mt-12 grid max-w-lg grid-cols-2 gap-x-6 gap-y-5 border-t border-border pt-6 sm:grid-cols-4">
              {facts.map((f) => (
                <div key={f.label}>
                  <dt className="font-mono text-xl font-medium tabular text-foreground">{f.value}</dt>
                  <dd className="mt-1 text-[12px] leading-snug text-muted-foreground">{f.label}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div>
            <div className="grid-paper rounded-[20px] border border-border bg-lab-paper p-3 shadow-[0_1px_0_0_rgba(15,23,42,0.04),0_24px_60px_-40px_rgba(15,23,42,0.35)]">
              <div className="overflow-hidden rounded-[14px] bg-white">
                <HeroDiagram />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 font-mono text-[11px] text-muted-foreground">
              <span>y = h₀ + v₀sinθ·t − ½gt²</span>
              <span>x = v₀cosθ·t</span>
            </div>
          </div>
        </div>
      </section>

      {/* 132 Models Library */}
      <section id="models" className="mx-auto max-w-6xl scroll-mt-24 px-6 pt-24">
        <div className="flex flex-col gap-4 border-b border-border pb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium tracking-[0.14em] text-muted-foreground">
              {t('grid.eyebrow')}
            </p>
            <h2 className="mt-3 font-display text-[clamp(1.9rem,4vw,2.8rem)] font-medium leading-none tracking-tight text-foreground">
              {t('grid.title', { count: MODELS_CATALOG.length })}
            </h2>
          </div>
          <p className="max-w-sm text-[13.5px] leading-relaxed text-muted-foreground">
            {t('grid.lead')}
          </p>
        </div>

        <ModelBrowser onNavigate={onNavigate} />
      </section>

      {/* Design Principles */}
      <section id="principles" className="mx-auto max-w-6xl scroll-mt-24 px-6 pt-24">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="text-xs font-medium tracking-[0.14em] text-muted-foreground">
              {t('principles.eyebrow')}
            </p>
            <h2 className="mt-3 font-display text-[clamp(1.9rem,4vw,2.8rem)] font-medium leading-[1.02] tracking-tight text-foreground">
              {t('principles.title')}
              <br />
              <span className="italic text-muted-foreground">{t('principles.titleAccent')}</span>
            </h2>
            <p className="mt-5 max-w-sm text-[14px] leading-relaxed text-muted-foreground">
              {t('principles.lead')}
            </p>
          </div>

          <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2">
            {principles.map((n) => (
              <div key={n} className="bg-card p-6">
                <span className="font-mono text-xs tabular text-muted-foreground">
                  {n.padStart(2, '0')}
                </span>
                <h3 className="mt-3 font-display text-xl font-medium text-foreground">
                  {t(`principles.${n}.title`)}
                </h3>
                <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
                  {t(`principles.${n}.body`)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="mx-auto max-w-6xl px-6 pt-24">
        <div className="grid gap-6 rounded-2xl border border-border bg-card p-8 sm:grid-cols-[1fr_auto] sm:items-center">
          <div>
            <h2 className="font-display text-[clamp(1.6rem,3vw,2.2rem)] font-medium leading-tight tracking-tight text-foreground">
              {t('home.close.title')}
            </h2>
            <p className="mt-2 max-w-md text-[14px] leading-relaxed text-muted-foreground">
              {t('home.close.lead')}
            </p>
          </div>
          <a
            href="#/sims/projectile"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/sims/projectile');
            }}
            className="inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-3 text-sm font-medium text-background transition-transform hover:-translate-y-0.5 whitespace-nowrap"
          >
            {t('home.close.cta')}
          </a>
        </div>
      </section>
    </main>
  );
}
