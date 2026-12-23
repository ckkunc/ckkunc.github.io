import { useEffect, useRef, useState } from "react";
import { introduction, name } from "@/content";
import { createObservatoryRenderer } from "@/lib/observatory";

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const introRef = useRef<HTMLElement>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current, intro = introRef.current;
    if (!canvas || !stage || !intro) return;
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
      renderer.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1, {
        left: stage.offsetLeft,
        top: stage.offsetTop,
        introBottom: intro.offsetHeight,
      });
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
    observer.observe(stage);
    observer.observe(intro);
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
      <header ref={introRef} className="profile-intro">
        <h1>{name}</h1>
        <p className="profile-role">{introduction.role}</p>
        <p className="profile-bio">{introduction.bio}</p>
        <p className="profile-bio">{introduction.internships}</p>
      </header>
      <canvas ref={canvasRef} className="black-hole-canvas" role="img" aria-label="An orange ASCII black hole in a field of stars" />
      <div ref={stageRef} className="black-hole-stage">
        {unavailable && <pre className="black-hole-fallback" aria-hidden="true">{`       .:xXXx:.
     .xX:    :Xx.
  .:xXXXXxxxxXXXXx:.
     'xX:    :Xx'
       ':xXXx:'`}</pre>}
      </div>
    </main>
  );
}
