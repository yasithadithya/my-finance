"use client";

import { useEffect } from "react";

/** Keeps the phone's status bar the same colour as the tinted background. */
export default function ThemeColor({ mood }: { mood: string }) {
  useEffect(() => {
    const dark = matchMedia("(prefers-color-scheme: dark)");
    const sync = () => {
      const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", bg));
    };
    sync();
    dark.addEventListener("change", sync);
    return () => dark.removeEventListener("change", sync);
  }, [mood]);
  return null;
}
