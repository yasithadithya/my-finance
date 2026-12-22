/** Shown on V3 pages while the database doesn't have the V3 tables. */
export default function NeedsMigration() {
  return (
    <p className="card p-5 text-[0.9375rem] text-muted">
      One setup step is left. In Supabase, open the SQL Editor, paste in <code>supabase/migrations/0005_v3.sql</code> and run it. Then reload this page.
    </p>
  );
}
