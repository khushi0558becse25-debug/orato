import { useEffect, useRef } from "react";

export function Waveform({ analyser, active }: { analyser: AnalyserNode | null; active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d")!;
    let raf = 0;
    let t = 0;
    const data = new Uint8Array(analyser?.frequencyBinCount ?? 64);
    const draw = () => {
      const dpr = window.devicePixelRatio || 1,
        w = c.clientWidth,
        h = c.clientHeight;
      if (c.width !== w * dpr) {
        c.width = w * dpr;
        c.height = h * dpr;
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const n = 48,
        gap = 4,
        bw = (w - gap * (n - 1)) / n;
      if (analyser && active) analyser.getByteFrequencyData(data);
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, "#8b5cf6");
      grad.addColorStop(1, "#22d3ee");
      g.fillStyle = grad;
      t += 0.03;
      for (let i = 0; i < n; i++) {
        const v =
          analyser && active
            ? (data[Math.floor((i / n) * data.length * 0.7)] ?? 0) / 255
            : 0.06 + 0.04 * Math.sin(t + i * 0.5);
        const bh = Math.max(4, v * h * 0.95);
        g.beginPath();
        g.roundRect(i * (bw + gap), (h - bh) / 2, bw, bh, 3);
        g.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [analyser, active]);
  return <canvas ref={ref} className="h-24 w-full" aria-label="Live audio waveform" role="img" />;
}
