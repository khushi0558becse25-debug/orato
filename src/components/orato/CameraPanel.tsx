import { useEffect, useRef, useState } from "react";
import { addFrame, emptyTally, loadModels, summarise, type BodyReport } from "../../lib/vision";

const FPS = 6;

export function CameraPanel(p: {
  active: boolean;
  session: number;
  onReport: (r: BodyReport | null) => void;
}) {
  const [on, setOn] = useState(false);
  const [status, setStatus] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const tally = useRef(emptyTally());
  const live = useRef(p);
  live.current = p;

  useEffect(() => {
    tally.current = emptyTally();
  }, [p.session]);

  useEffect(() => {
    if (!on) return;
    let dead = false;
    let timer = 0;
    let stream: MediaStream | undefined;
    let models: Awaited<ReturnType<typeof loadModels>> | undefined;
    void (async () => {
      try {
        setStatus("Starting camera…");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
        if (dead) return stream.getTracks().forEach((t) => t.stop());
        const el = video.current!;
        el.srcObject = stream;
        await el.play();
        setStatus("Loading body-language models…");
        models = await loadModels();
        if (dead) {
          models.face.close();
          models.pose.close();
          return;
        }
        setStatus("Ready. Analysis runs while you record.");
        timer = window.setInterval(() => {
          if (!live.current.active || el.readyState < 2) return;
          const now = performance.now();
          addFrame(
            tally.current,
            models!.face.detectForVideo(el, now).faceLandmarks[0],
            models!.pose.detectForVideo(el, now).landmarks[0],
          );
          live.current.onReport(summarise(tally.current, FPS));
        }, 1000 / FPS);
      } catch (e) {
        setStatus(
          (e as DOMException).name === "NotAllowedError"
            ? "Camera access was denied. You can still record audio only."
            : "Camera analysis could not start. You can still record audio only.",
        );
      }
    })();
    return () => {
      dead = true;
      window.clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
      models?.face.close();
      models?.pose.close();
    };
  }, [on]);

  return (
    <div className="mt-4">
      <label className="flex items-center justify-center gap-2 text-sm">
        <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
        Analyse body language with my camera (optional; video stays on this device)
      </label>
      {on && (
        <>
          <video ref={video} muted playsInline className="mx-auto mt-3 w-full max-w-sm -scale-x-100 rounded-xl" />
          <p className="o-muted mt-1 text-xs" role="status">{status}</p>
        </>
      )}
    </div>
  );
}
