import { Icon, ICONS } from "@/components/Icons";
import { monthLabel } from "@/lib/format";

/**
 * Downloads the month as an Excel file. A plain <a>, not <Link> (nothing to
 * prefetch), and no `download` attribute, so an expired session shows the login page.
 */
export default function ExportLink({ ym }: { ym: string }) {
  const label = `Export ${monthLabel(ym)} to Excel`;
  return (
    <a href={`/api/export?month=${ym}`} className="btn-icon" aria-label={label} title={label}>
      <Icon d={ICONS.download} size={22} />
    </a>
  );
}
