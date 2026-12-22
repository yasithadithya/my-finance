"use client";

import { useEffect } from "react";

/** Brings an element into view on arrival. The loading screen shows first, so a #hash in the link finds nothing to jump to. */
export default function ScrollTo({ id }: { id: string }) {
  useEffect(() => {
    document.getElementById(id)?.scrollIntoView({ block: "center" });
  }, [id]);
  return null;
}
