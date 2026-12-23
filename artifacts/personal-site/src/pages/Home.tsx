import { useEffect, useRef, useState } from "react";
import { introduction, name } from "@/content";
import { createBlackHoleRenderer } from "@/lib/black-hole";

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = createBlackHoleRenderer(canvas);
    if (!renderer) {
      setUnavailable(true);
      return;
    }

    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const interval = 1000 / 60;
    let request = 0, seconds = 0, lastTick = 0, lastDraw = 0, dirty = true;

    const tick = (timestamp: number) => {
      request = 0;
      if (document.hidden) return;
      const reducedMotion = preference.matches;
      if (lastTick && !reducedMotion) seconds += Math.min((timestamp - lastTick) / 1000, 0.1);
      lastTick = timestamp;
      // Allow for rounded animation timestamps on 60 Hz screens.
      const frames = Math.floor((timestamp - lastDraw + 0.5) / interval);
      if (dirty || frames >= 1) {
        renderer.draw(seconds, reducedMotion);
        lastDraw = dirty ? timestamp : lastDraw + frames * interval;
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
        <h1>{name}</h1>
        <p className="profile-role">{introduction.role}</p>
        <p className="profile-bio">{introduction.bio}</p>
        <p className="profile-bio">{introduction.internships}</p>
      </header>
      <div className="black-hole-stage">
        <canvas ref={canvasRef} className="black-hole-canvas" role="img" aria-label="An orange ASCII black hole with a luminous accretion disk" />
        {unavailable && <pre className="black-hole-fallback" aria-hidden="true">{`       .:xXXx:.
     .xX:    :Xx.
  .:xXXXXxxxxXXXXx:.
     'xX:    :Xx'
       ':xXXx:'`}</pre>}
      </div>
    </main>
  );
}
