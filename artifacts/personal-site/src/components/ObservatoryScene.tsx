import { useEffect, useRef, useState, type CSSProperties } from "react";
import AboutSection from "@/components/AboutSection";
import { name } from "@/content";
import { createObservatoryRenderer, observatoryFrame, observatoryProgress } from "@/lib/observatory";
import { createPondRenderer, type PondRipple } from "@/lib/pond";

const canvasBox: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%" };

export default function ObservatoryScene() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLCanvasElement>(null);
  const pondSceneRef = useRef<HTMLDivElement>(null);
  const pondStageRef = useRef<HTMLDivElement>(null);
  const pondRef = useRef<HTMLCanvasElement>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(preference.matches);
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const section = sectionRef.current, stage = stageRef.current;
    const pondScene = pondSceneRef.current, pondStage = pondStageRef.current;
    const skyCanvas = skyRef.current, pondCanvas = pondRef.current;
    if (!section || !stage || !pondScene || !pondStage || !skyCanvas || !pondCanvas) return;
    const sky = createObservatoryRenderer(skyCanvas);
    const pond = createPondRenderer(pondCanvas);
    if (!sky) setUnavailable(true);

    const animated = !reducedMotion;
    let progress = 0, request = 0, lastFrame = -Infinity, lastTick = 0;
    let showSky = false, showPond = false;
    let skySeconds = 0, pondSeconds = 0, dirty = true, needsMeasure = true;
    let ripples: PondRipple[] = [];

    const measure = () => {
      const viewport = stage.getBoundingClientRect(), bounds = section.getBoundingClientRect();
      const travel = observatoryProgress(bounds.top - viewport.top, bounds.height, viewport.height);
      // Hold the wide view briefly before the observatory leaves with the page.
      progress = Math.min(1, travel / 0.88);
      const { titleOpacity } = observatoryFrame(progress);
      stage.style.setProperty("--title-opacity", String(titleOpacity));
      stage.style.setProperty("--title-shift", `${-24 * (1 - titleOpacity)}px`);
    };

    const tick = (timestamp: number) => {
      request = 0;
      if ((!showSky && !showPond) || document.hidden) { lastTick = 0; return; }
      if (animated && showSky && needsMeasure) {
        measure();
        needsMeasure = false;
      }
      if (lastTick && animated) {
        const elapsed = Math.min((timestamp - lastTick) / 1000, 0.1);
        if (showSky) skySeconds += elapsed;
        if (showPond) pondSeconds += elapsed;
      }
      lastTick = timestamp;
      const frameInterval = 1000 / (showPond && !showSky ? 30 : 24);
      const sinceDraw = timestamp - lastFrame;
      if (dirty || (animated && sinceDraw >= frameInterval)) {
        if (showSky) sky?.draw(progress, skySeconds, reducedMotion);
        if (showPond) {
          ripples = ripples.filter(({ started }) => pondSeconds - started < 9);
          pond?.draw(pondSeconds, ripples, reducedMotion);
        }
        lastFrame = dirty ? timestamp : timestamp - sinceDraw % frameInterval;
        dirty = false;
      }
      if (animated) request = requestAnimationFrame(tick);
    };
    const schedule = () => {
      if (!request && (showSky || showPond) && !document.hidden) request = requestAnimationFrame(tick);
    };
    const onScroll = () => {
      needsMeasure = true;
      schedule();
    };
    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      sky?.resize(skyCanvas.clientWidth, skyCanvas.clientHeight, ratio);
      pond?.resize(pondCanvas.clientWidth, pondCanvas.clientHeight, ratio);
      dirty = true;
      onScroll();
    };
    const visibility = () => {
      lastTick = 0;
      if (document.hidden) { cancelAnimationFrame(request); request = 0; }
      else onScroll();
    };
    const onPointer = (event: PointerEvent) => {
      if (!showPond || (event.target instanceof Element && event.target.closest("a"))) return;
      const rect = pondCanvas.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) return;
      ripples = [...ripples.slice(-3), { x, y, started: pondSeconds }];
    };
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.target === stage) showSky = entry.isIntersecting;
        else showPond = entry.isIntersecting;
      }
      lastTick = 0;
      dirty = true;
      if (showSky || showPond) onScroll();
      else { cancelAnimationFrame(request); request = 0; }
    });
    observer.observe(stage);
    observer.observe(pondStage);
    if (animated) {
      window.addEventListener("scroll", onScroll, { passive: true });
      pondScene.addEventListener("pointerdown", onPointer, { passive: true });
    }
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(skyCanvas);
    resizeObserver.observe(pondCanvas);
    document.addEventListener("visibilitychange", visibility);
    resize();
    return () => {
      cancelAnimationFrame(request);
      observer.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
      pondScene.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [reducedMotion]);

  return <>
    <section ref={sectionRef} className="observatory" data-reduced-motion={reducedMotion} aria-label="A little perspective">
      <div ref={stageRef} className="observatory-stage">
        <canvas ref={skyRef} className="observatory-canvas" style={canvasBox} aria-hidden="true" />
        {unavailable && <pre className="observatory-fallback" aria-hidden="true">{`       .:xXXx:.
     .xX:    :Xx.
  .:xXXXXxxxxXXXXx:.
     'xX:    :Xx'
       ':xXXx:'`}</pre>}
        <div className="hero-title"><h1>{name}</h1></div>
        <p className="sr-only">An orange black hole made of text characters. Scrolling pulls the view back to mountain ridges and a brass telescope made from the same characters. The black hole is reflected in the blue lake below.</p>
      </div>
    </section>
    <div ref={pondSceneRef} className="pond-scene">
      <div ref={pondStageRef} className="pond-stage" aria-hidden="true">
        <canvas ref={pondRef} className="pond-canvas" style={canvasBox} />
      </div>
      <AboutSection />
    </div>
  </>;
}
