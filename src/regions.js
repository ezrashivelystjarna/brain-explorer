// Joins labels.json (label numbers, our own names, groups) with regions.json (plain-English
// descriptions and sources) into one table keyed by label number.

// Toggle groups shown as checkboxes. "White matter" is split from "Cortex" so the cortex can be
// hidden without losing the wiring underneath.
export const TOGGLE_GROUPS = [
  { key: "cortex", label: "Cortex" },
  { key: "white-matter", label: "Cerebral white matter" },
  { key: "deep", label: "Deep structures" },
  { key: "cerebellum", label: "Cerebellum" },
  { key: "brainstem", label: "Brainstem" },
  { key: "ventricles", label: "Ventricles" },
];

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function buildRegionTable(labels, regions) {
  const byId = new Map();
  for (const s of regions.structures) for (const id of s.ids) byId.set(id, s);
  const table = new Map();
  for (const l of labels.labels) {
    if (!l.mesh) continue;
    const s = byId.get(l.id);
    if (!s) throw new Error("Label " + l.id + " (" + l.name + ") has no description in regions.json.");
    table.set(l.id, {
      id: l.id,
      name: cap(l.name),
      description: s.description,
      toggle: s.toggle,
      group: l.group,
      source: s.source,
      side: /^left /.test(l.name) ? "left" : /^right /.test(l.name) ? "right" : "middle",
    });
  }
  return table;
}
