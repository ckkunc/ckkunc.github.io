import { useEffect, useRef, useState, type CSSProperties } from "react";
import AboutSection from "@/components/AboutSection";
import { name } from "@/content";
import {
  createObservatoryRenderer, lakeCenter, observatoryFrame, observatoryJourney, observatoryProgress,
} from "@/lib/observatory";
import { createPondRenderer, type PondRipple } from "@/lib/pond";

const canvasBox: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%" };
const observatoryCanvasBox = {
  ...canvasBox,
  transformOrigin: `${lakeCenter.x * 100}% ${lakeCenter.y * 100}%`,
};

export default function ObservatoryScene() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const travelRef = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLCanvasElement>(null);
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
    const section = sectionRef.current, stage = stageRef.current, travel = travelRef.current;
    const skyCanvas = skyRef.current, pondCanvas = pondRef.current;
    if (!section || !stage || !travel || !skyCanvas || !pondCanvas) return;
    const sky = createObservatoryRenderer(skyCanvas);
    const pond = createPondRenderer(pondCanvas);
    if (!sky) setUnavailable(true);

    const animated = !reducedMotion;
    let journey = observatoryJourney(0);
    let request = 0, lastFrame = -Infinity, lastTick = 0, visible = true;
    let skySeconds = 0, pondSeconds = 0, dirty = true, needsMeasure = true;
    let ripples: PondRipple[] = [];

    const measure = () => {
      const viewport = stage.getBoundingClientRect();
      const offset = section.getBoundingClientRect().top - viewport.top;
      const progress = observatoryProgress(offset, viewport.height + travel.offsetHeight, viewport.height);
      const next = observatoryJourney(progress);
      if ((journey.pondOpacity === 0 && next.pondOpacity > 0) ||
          (journey.pondOpacity === 1 && next.pondOpacity < 1)) dirty = true;
      journey = next;
      const { titleOpacity } = observatoryFrame(journey.pullback);
      stage.style.setProperty("--title-opacity", String(titleOpacity));
      stage.style.setProperty("--title-shift", `${-24 * (1 - titleOpacity)}px`);
      stage.style.setProperty("--lake-zoom", String(journey.zoom));
      stage.style.setProperty("--lake-pan-x", `${journey.panX * 100}%`);
      stage.style.setProperty("--lake-pan-y", `${journey.panY * 100}%`);
      stage.style.setProperty("--pond-opacity", String(journey.pondOpacity));
    };

    const tick = (timestamp: number) => {
      request = 0;
      if (!visible || document.hidden) { lastTick = 0; return; }
      if (animated && needsMeasure) {
        measure();
        needsMeasure = false;
      }
      const showSky = reducedMotion || journey.pondOpacity < 1;
      const showPond = reducedMotion || journey.pondOpacity > 0;
      if (lastTick && animated) {
        const elapsed = Math.min((timestamp - lastTick) / 1000, 0.1);
        if (showSky) skySeconds += elapsed;
        if (showPond) pondSeconds += elapsed;
      }
      lastTick = timestamp;
      const frameInterval = 1000 / (showPond && !showSky ? 30 : 24);
      const sinceDraw = timestamp - lastFrame;
      if (dirty || (animated && sinceDraw >= frameInterval)) {
        if (showSky) sky?.draw(journey.pullback, skySeconds, reducedMotion);
        if (showPond) {
          ripples = ripples.filter(({ started }) => pondSeconds - started < 9);
          pond?.draw(pondSeconds, ripples, reducedMotion, reducedMotion ? 1 : journey.koiOpacity);
        }
        lastFrame = dirty ? timestamp : timestamp - sinceDraw % frameInterval;
        dirty = false;
      }
      if (animated) request = requestAnimationFrame(tick);
    };
    const schedule = () => {
      if (!request && visible && !document.hidden) request = requestAnimationFrame(tick);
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
      if (journey.pondOpacity < 1 || (event.target instanceof Element && event.target.closest("a"))) return;
      const rect = pondCanvas.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) return;
      ripples = [...ripples.slice(-3), { x, y, started: pondSeconds }];
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      lastTick = 0;
      if (visible) onScroll();
      else { cancelAnimationFrame(request); request = 0; }
    });
    if (animated) {
      observer.observe(stage);
      window.addEventListener("scroll", onScroll, { passive: true });
      section.addEventListener("pointerdown", onPointer, { passive: true });
    }
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(skyCanvas);
    resizeObserver.observe(pondCanvas);
    resizeObserver.observe(travel);
    document.addEventListener("visibilitychange", visibility);
    resize();
    return () => {
      cancelAnimationFrame(request);
      observer.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
      section.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [reducedMotion]);

  return <section ref={sectionRef} className="observatory" data-reduced-motion={reducedMotion} aria-label="A little perspective">
    <div ref={stageRef} className="observatory-stage">
      <div className="observatory-sky">
        <canvas ref={skyRef} className="observatory-canvas" style={observatoryCanvasBox} aria-hidden="true" />
        {unavailable && <pre className="observatory-fallback" aria-hidden="true">{`       .:xXXx:.
     .xX:    :Xx.
  .:xXXXXxxxxXXXXx:.
     'xX:    :Xx'
       ':xXXx:'`}</pre>}
        <div className="hero-title"><h1>{name}</h1></div>
      </div>
      <div className="pond-layer" aria-hidden="true">
        <canvas ref={pondRef} className="pond-canvas" style={canvasBox} />
        <div className="pond-shade" />
      </div>
      <p className="sr-only">An orange black hole made of text characters. Scrolling pulls the view back to layered mountain ridges and a brass telescope on a grassy hill. The black hole is reflected in the blue lake below.</p>
    </div>
    <div ref={travelRef} className="observatory-travel" aria-hidden="true" />
    <AboutSection />
  </section>;
}
