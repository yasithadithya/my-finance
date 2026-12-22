// Lets Node run the app's TypeScript directly: resolves "@/…" and leaves out the Supabase client, which needs Next.
import { registerHooks } from "node:module";

const src = new URL("../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@/lib/supabase/server") {
      return { url: "data:text/javascript,export const createClient = () => { throw new Error('no database in tests') }", shortCircuit: true };
    }
    if (specifier.startsWith("@/")) return next(new URL(`${specifier.slice(2)}.ts`, src).href, context);
    return next(specifier, context);
  },
});
