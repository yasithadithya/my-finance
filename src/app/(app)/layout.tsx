import { Suspense } from "react";
import BottomNav from "@/components/BottomNav";
import MoodTint from "@/components/MoodTint";

// Every page here is for the signed-in user, so none can be built ahead of time.
export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Streams in, so pages never wait for it. */}
      <Suspense fallback={null}>
        <MoodTint />
      </Suspense>
      <main
        className="mx-auto max-w-md px-4"
        style={{ paddingBottom: "calc(var(--nav-h) + 1.75rem + env(safe-area-inset-bottom))", paddingTop: "env(safe-area-inset-top)" }}
      >
        {children}
      </main>
      <BottomNav />
    </>
  );
}
