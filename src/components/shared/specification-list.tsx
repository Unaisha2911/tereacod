import type { SpecificationGroup } from "@/types";

/**
 * SpecificationList — definition-list presentation of spec groups.
 *
 * `panelTitle` — the title of the accordion panel this list sits inside
 * (e.g. "Specifications" on the product page). When a spec group's own
 * title matches it (case-insensitive), the group's `<h4>` label is
 * suppressed so the word doesn't render twice — once as the panel `<h3>`
 * and again as the group `<h4>`. This is a defensive measure: the admin
 * editor used to default an empty group title to "Specifications" (now
 * "Details"), and a merchant can still type "Specifications" as a group
 * title manually. Either way the storefront never shows the duplicate.
 */
export function SpecificationList({
  groups,
  panelTitle,
}: {
  groups: SpecificationGroup[];
  panelTitle?: string;
}) {
  if (groups.length === 0) {
    return <p className="text-sm text-muted-foreground">Specifications for this record have not been published yet.</p>;
  }
  const panelTitleLower = panelTitle?.trim().toLowerCase();
  return (
    <div className="space-y-8">
      {groups.map((group) => {
        const duplicatesPanel = Boolean(panelTitleLower) && group.title.trim().toLowerCase() === panelTitleLower;
        return (
          <div key={group.title}>
            {!duplicatesPanel && (
              <h4 className="text-label font-semibold uppercase tracking-[0.18em] text-violet-soft">{group.title}</h4>
            )}
            <dl className="mt-3 divide-y divide-[color:var(--line)] overflow-hidden rounded-2xl border border-line">
              {group.entries.map((entry) => (
                <div key={entry.label} className="grid grid-cols-[1fr_1.2fr] gap-4 bg-muted/50 px-4 py-3 text-sm sm:grid-cols-[1fr_1.6fr] sm:px-5">
                  <dt className="text-muted-foreground">{entry.label}</dt>
                  <dd className="font-medium text-foreground">{entry.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        );
      })}
    </div>
  );
}
