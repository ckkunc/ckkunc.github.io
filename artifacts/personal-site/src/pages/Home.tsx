import { useEffect, useRef, useState } from "react";
import { introduction, name, nameArt } from "@/content";
import { createObservatoryRenderer } from "@/lib/observatory";

const nameArtRuns = nameArt.split(/([.,:;]+|[irsx]+|[XS]+)/);

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = createObservatoryRenderer(canvas, { openingOnly: true });
    if (!renderer) {
      setUnavailable(true);
      return;
    }

    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const interval = 1000 / 24;
    let request = 0, seconds = 0, lastTick = 0, lastDraw = 0, dirty = true;

    const tick = (timestamp: number) => {
      request = 0;
      if (document.hidden) return;
      const reducedMotion = preference.matches;
      if (lastTick && !reducedMotion) seconds += Math.min((timestamp - lastTick) / 1000, 0.1);
      lastTick = timestamp;
      const sinceDraw = timestamp - lastDraw;
      if (dirty || sinceDraw >= interval) {
        renderer.draw(0, seconds, reducedMotion);
        lastDraw = dirty ? timestamp : timestamp - sinceDraw % interval;
        dirty = false;
      }
      if (!reducedMotion) request = requestAnimationFrame(tick);
    };

    const refresh = () => {
      lastTick = 0;
      dirty = true;
      if (!request && !document.hidden) request = requestAnimationFrame(tick);
    };
    const resize = () => {
      renderer.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1);
      refresh();
    };
    const visibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(request);
        request = 0;
      } else {
        refresh();
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    preference.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", visibility);
    resize();
    return () => {
      cancelAnimationFrame(request);
      observer.disconnect();
      preference.removeEventListener("change", refresh);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  return (
    <main className="black-hole-page" id="top">
      <header className="profile-intro">
        <h1>
          <span className="sr-only">{name}</span>
          <span className="profile-name-art" aria-hidden="true">
            {nameArtRuns.map((run, index) => index % 2 === 0
              ? run
              : <span key={index} data-ink={run[0]}>{run}</span>)}
          </span>
        </h1>
        <p className="profile-role">{introduction.role}</p>
        <p className="profile-bio">{introduction.bio}</p>
      </header>
      <div className="black-hole-stage">
        <canvas ref={canvasRef} className="black-hole-canvas" role="img" aria-label="An orange ASCII black hole" />
        {unavailable && <pre className="black-hole-fallback" aria-hidden="true">{`       .:xXXx:.
     .xX:    :Xx.
  .:xXXXXxxxxXXXXx:.
     'xX:    :Xx'
       ':xXXx:'`}</pre>}
      </div>
    </main>
  );
}
