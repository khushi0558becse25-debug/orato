import type { NormalizedLandmark as P } from "@mediapipe/tasks-vision";

export interface BodyReport {
  secondsAnalysed: number;
  metrics: [string, string][];
  observations: string[];
  suggestions: string[];
}
const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODELS = "https://storage.googleapis.com/mediapipe-models";

export async function loadModels() {
  const v = await import("@mediapipe/tasks-vision");
  const files = await v.FilesetResolver.forVisionTasks(WASM);
  const opts = (path: string) => ({
    baseOptions: { modelAssetPath: `${MODELS}/${path}/float16/1/${path.split("/")[1]}.task` },
    runningMode: "VIDEO" as const,
  });
  const face = await v.FaceLandmarker.createFromOptions(
    files,
    opts("face_landmarker/face_landmarker"),
  );
  const pose = await v.PoseLandmarker.createFromOptions(
    files,
    opts("pose_landmarker/pose_landmarker_lite"),
  );
  return { face, pose };
}

export const emptyTally = () => ({
  frames: 0, face: 0, gaze: 0, pose: 0, level: 0, upright: 0,
  hands: 0, moving: 0, sway: 0,
  lastX: null as number | null,
  lastWrists: null as P[] | null,
});

/** Adds one video frame (normalised landmarks) to the running tally. */
export function addFrame(t: ReturnType<typeof emptyTally>, face?: P[], pose?: P[]) {
  t.frames++;
  if (face && face.length > 473) {
    t.face++;
    const at = (i: number) => face[i]!;
    // position of a point between two others: 0.5 means centred
    const ratio = (p: number, a: number, b: number) => (p - a) / (b - a || 1);
    const head = ratio(at(1).x, at(234).x, at(454).x);
    const eyeR = ratio(at(468).x, at(33).x, at(133).x);
    const eyeL = ratio(at(473).x, at(362).x, at(263).x);
    if (Math.abs(head - 0.5) < 0.12 && Math.abs((eyeR + eyeL) / 2 - 0.5) < 0.12) t.gaze++;
  }
  const seen = (p?: P) => !!p && (p.visibility ?? 0) > 0.5 && p.y < 1;
  const [nose, ls, rs] = [pose?.[0], pose?.[11], pose?.[12]];
  if (!nose || !seen(ls) || !seen(rs)) {
    t.lastX = null;
    t.lastWrists = null;
    return;
  }
  t.pose++;
  const width = Math.abs(ls!.x - rs!.x) || 0.01;
  const mid = { x: (ls!.x + rs!.x) / 2, y: (ls!.y + rs!.y) / 2 };
  if (Math.abs(ls!.y - rs!.y) / width < 0.1) t.level++;
  if ((mid.y - nose.y) / width > 0.45) t.upright++;
  if (t.lastX !== null && Math.abs(mid.x - t.lastX) / width > 0.04) t.sway++;
  t.lastX = mid.x;
  const wrists = [pose![15]!, pose![16]!];
  if (wrists.some(seen)) t.hands++;
  const last = t.lastWrists;
  if (
    last &&
    wrists.some(
      (w, i) => seen(w) && seen(last[i]) && Math.hypot(w.x - last[i]!.x, w.y - last[i]!.y) / width > 0.12,
    )
  )
    t.moving++;
  t.lastWrists = wrists;
}

export function summarise(t: ReturnType<typeof emptyTally>, fps: number): BodyReport | null {
  if (t.frames < fps * 5) return null; // under 5 s is not meaningful
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
  const metrics: [string, string][] = [["Face detected", `${pct(t.face, t.frames)}%`]];
  const observations: string[] = [];
  const suggestions: string[] = [];
  const note = (ok: boolean, good: string, bad: string, fix: string) => {
    observations.push(ok ? good : bad);
    if (!ok) suggestions.push(fix);
  };
  if (t.face > t.frames / 2) {
    const g = pct(t.gaze, t.face);
    metrics.push(["Facing the camera", `${g}%`]);
    note(g >= 65, "You mostly looked toward the camera.", "You often looked away from the camera.",
      "Place notes near the lens and finish each sentence looking into it.");
  } else
    note(false, "", "Your face was often out of view.", "Centre your face in the frame with light in front of you.");
  if (t.pose > t.frames / 2) {
    const level = pct(t.level, t.pose), up = pct(t.upright, t.pose);
    const sway = pct(t.sway, t.pose), hands = pct(t.hands, t.pose), move = pct(t.moving, t.pose);
    metrics.push(["Shoulders level", `${level}%`], ["Head held up", `${up}%`],
      ["Body swaying", `${sway}%`], ["Hands visible", `${hands}%`], ["Hand movement", `${move}%`]);
    note(level >= 70 && up >= 70, "Your posture was generally upright and level.",
      "Your posture tilted or dropped at times.", "Plant both feet, relax the shoulders and lift your chin to level.");
    note(sway <= 20, "Your upper body stayed steady.", "You swayed or shifted frequently.",
      "Hold still through each point and move only between points.");
    note(hands >= 30 && move >= 5 && move <= 45, "Your hand gestures were visible and moderate.",
      hands < 30 ? "Your hands were rarely visible." : move < 5 ? "You used very few gestures." : "Your gestures were very busy.",
      "Keep hands in frame at waist-to-chest height and use one clear gesture per key point.");
  } else
    note(false, "", "Shoulders were not visible enough to judge posture or gestures.",
      "Move back so your head, shoulders and hands are in the frame.");
  return { secondsAnalysed: Math.round(t.frames / fps), metrics, observations: observations.filter(Boolean), suggestions };
}
