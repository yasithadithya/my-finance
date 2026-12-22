"use client";

import { useState } from "react";
import type { MoodKey } from "@/lib/mood";

/** One leaf: where it joins the stem, its angle (0 = pointing right) and its size. */
type Leaf = [x: number, y: number, angle: number, size: number];

const UPRIGHT: Leaf[] = [
  [60, 74, -22, 0.95], [60, 74, 202, 0.95],
  [60, 58, -34, 1.05], [60, 58, 214, 1.05],
];

const SHAPE: Record<MoodKey, { stem: string; leaves: Leaf[]; leaf: string; vein: string }> = {
  new: { stem: "M60 88V70", leaves: [[60, 70, -38, 0.7], [60, 70, 218, 0.7]], leaf: "#6cc07a", vein: "#4f9f5e" },
  blooming: {
    stem: "M60 88V26",
    leaves: [...UPRIGHT, [60, 42, -42, 0.85], [60, 42, 222, 0.85]],
    leaf: "#3fae62", vein: "#2b8a49",
  },
  growing: {
    stem: "M60 88V28",
    leaves: [...UPRIGHT, [60, 42, -46, 0.85], [60, 42, 226, 0.85], [60, 29, -72, 0.5], [60, 29, 252, 0.5]],
    leaf: "#4cb96c", vein: "#33955a",
  },
  steady: { stem: "M60 88V46", leaves: [...UPRIGHT, [60, 47, -62, 0.7], [60, 47, 242, 0.7]], leaf: "#5fb274", vein: "#45935a" },
  thirsty: {
    stem: "M60 88C60 66 60 52 72 44",
    leaves: [[60, 74, 28, 0.85], [60, 74, 152, 0.85], [61, 60, 40, 0.9], [61, 60, 140, 0.9], [72, 44, 58, 0.75]],
    leaf: "#a9ad54", vein: "#868a3b",
  },
  wilting: {
    stem: "M60 88C60 62 64 48 80 54C86 56 88 62 88 68",
    leaves: [[60, 76, 58, 0.75], [60, 76, 124, 0.75], [63, 58, 112, 0.75], [88, 67, 84, 0.65]],
    leaf: "#a88a5c", vein: "#856a42",
  },
};

const FACE: Record<MoodKey, { eyes: "open" | "happy" | "shut"; mouth: string }> = {
  new: { eyes: "open", mouth: "M56 117q4 3 8 0" },
  blooming: { eyes: "happy", mouth: "M53 115q7 8 14 0z" },
  growing: { eyes: "open", mouth: "M54 116q6 6 12 0" },
  steady: { eyes: "open", mouth: "M55.5 117q4.5 3 9 0" },
  thirsty: { eyes: "open", mouth: "M56 119h8" },
  wilting: { eyes: "shut", mouth: "M55 121q5-5 10 0" },
};

const LABEL: Record<MoodKey, string> = {
  new: "A new sprout",
  blooming: "Your plant in full bloom",
  growing: "Your plant growing tall",
  steady: "Your plant, healthy and steady",
  thirsty: "Your plant drooping a little",
  wilting: "Your plant wilting",
};

function Flower({ x, y, s, petal }: { x: number; y: number; s: number; petal: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="plant-flower">
        {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-7.5" rx="5.2" ry="7.2" fill={petal} transform={`rotate(${a})`} />)}
        <circle r="4.2" fill="#ffd257" />
      </g>
    </g>
  );
}

/** The potted plant on Home. It sways and blinks by itself, and wiggles when tapped. */
export default function Plant({ mood }: { mood: MoodKey }) {
  const [taps, setTaps] = useState(0);
  const { stem, leaves, leaf, vein } = SHAPE[mood];
  const face = FACE[mood];
  return (
    <button
      type="button"
      className="plant"
      aria-label={LABEL[mood]}
      onClick={() => {
        try { navigator.vibrate?.(8); } catch {}
        setTaps((n) => n + 1);
      }}
    >
      {/* A new key restarts the wiggle on every tap. */}
      <svg key={taps} className={taps ? "is-tapped" : ""} viewBox="0 0 120 140" aria-hidden>
        <ellipse cx="60" cy="134" rx="30" ry="4" fill="#000" opacity="0.1" />
        <g className="plant-top">
          <path d={stem} fill="none" stroke={vein} strokeWidth="4" strokeLinecap="round" />
          {leaves.map(([x, y, a, s], i) => (
            // Leaves on the left are flipped, so every leaf curves upwards.
            <g key={i} transform={`translate(${x} ${y}) rotate(${a}) scale(${s} ${a > 90 && a < 270 ? -s : s})`}>
              <path d="M0 0C5-11 20-14 31-3 22 7 8 8 0 0z" fill={leaf} />
              <path d="M3-.5C11-3 19-4 26-3" fill="none" stroke={vein} strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
            </g>
          ))}
          {mood === "growing" && <path d="M60 30c-6-5-5-13 0-17 5 4 6 12 0 17z" fill="#e58bb8" />}
          {mood === "blooming" && (
            <>
              <Flower x={60} y={21} s={1.15} petal="#ee7fb6" />
              <Flower x={86} y={37} s={0.75} petal="#f6a3cc" />
              <Flower x={34} y={37} s={0.75} petal="#f6a3cc" />
            </>
          )}
        </g>
        <path d="M34 94h52l-5 34a7 7 0 0 1-7 6H46a7 7 0 0 1-7-6z" fill="#d98a5e" />
        <path d="M74 94h12l-5 34a7 7 0 0 1-7 6h-7c4-10 7-26 7-40z" fill="#c4744a" opacity="0.55" />
        <rect x="29" y="84" width="62" height="13" rx="5" fill="#e69c70" />
        <g fill="none" stroke="#5b2f1a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          {face.eyes === "open" ? (
            <g className="plant-eyes" fill="#5b2f1a" stroke="none">
              <circle cx="50" cy="109" r="2.6" />
              <circle cx="70" cy="109" r="2.6" />
            </g>
          ) : (
            <path d={face.eyes === "happy" ? "M46.5 110q3.5-4.5 7 0M66.5 110q3.5-4.5 7 0" : "M46.5 109q3.5 3 7 0M66.5 109q3.5 3 7 0"} />
          )}
          <path d={face.mouth} fill={mood === "blooming" ? "#5b2f1a" : "none"} />
        </g>
        {(mood === "blooming" || mood === "growing") && <g fill="#f08c7a" opacity="0.55"><circle cx="44" cy="115" r="3" /><circle cx="76" cy="115" r="3" /></g>}
        {mood === "wilting" && (
          <g transform="translate(94 131) rotate(-8) scale(.55)"><path d="M0 0C5-11 20-14 31-3 22 7 8 8 0 0z" fill={leaf} /></g>
        )}
      </svg>
    </button>
  );
}
