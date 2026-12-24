import { evaluateAlternative } from "../logic.js";
export function stepsFor(w, state) {
  if (!w || w.isPrivate) return [];
  const pages = state.pages
    .filter((p) => p.workspaceId === w.id)
    .sort((a, b) => (a.lastVisit || a.savedAt) - (b.lastVisit || b.savedAt));
  const byId = new Map(pages.map((p) => [p.id, p])),
    kids = new Map(),
    parents = new Map(),
    seen = new Set(),
    steps = [];
  for (const edge of state.edges) {
    const a = byId.get(edge.fromPageId),
      b = byId.get(edge.toPageId);
    if (!a || !b || a === b || parents.has(b)) continue;
    parents.set(b, a);
    if (!kids.has(a)) kids.set(a, []);
    kids.get(a).push(b);
  }
  // Parent before child, even for incomplete or cyclic imports.
  // Start at roots and fall back to any remaining disconnected pages.
  const todo = [...pages.filter((p) => !parents.has(p)), ...pages].reverse();
  const linked = state.decisions.find((d) => d.id === w.decisionId);
  while (todo.length) {
    const p = todo.pop();
    if (seen.has(p)) continue;
    seen.add(p);
    for (const child of [...(kids.get(p) || [])].reverse()) todo.push(child);
    const parent = parents.get(p);
    const marks = state.highlights.filter(
      (h) =>
        h.pageId === p.id ||
        (h.workspaceId === "ws_inbox" && h.pageUrl === p.url),
    );
    const sections = [
      ["Path on this tab", (p.trail || []).map((t) => t.title).join(" → ")],
      [
        "Reading position",
        p.anchorHeading ||
          p.anchorText ||
          (+p.scrollPercent ? `${Math.round(p.scrollPercent)}% read` : ""),
      ],
      ...marks.map((h) => [
        h.workspaceId === w.id ? "Highlight" : "Inbox highlight from this URL",
        h.text,
      ]),
    ];
    if (!sections.some(([, v]) => v)) sections.push(["Saved link", p.hostname]);
    steps.push({
      kind: marks.length ? "Evidence" : "Page",
      title: p.title,
      context: parent ? "From " + parent.title : p.intent || p.hostname,
      sections,
      page: p.id,
    });
    for (const de of state.deadEnds.filter((d) =>
      d.pageId ? d.pageId === p.id : d.url === p.url,
    )) {
      steps.push({
        kind: "Dead end",
        title: de.title,
        context: "Tried on " + p.title,
        sections: [["Why it failed", de.reason]],
        page: p.id,
      });
    }
  }
  if (linked) {
    const sections = [];
    for (const a of linked.alternatives) {
      const result = evaluateAlternative(a, linked.constraints || []);
      const rejected = a.manualVeto || a.originalDecision === "rejected";
      const status = a.manualVeto
        ? "Ruled out"
        : result.reconsidered
          ? "Rejected → now eligible"
          : rejected
            ? "Rejected"
            : a.originalDecision === "selected"
              ? "Chosen"
              : "Considered";
      sections.push([
        status + " · " + a.name,
        [
          a.note,
          ...(a.note && rejected ? [] : result.failed),
          ...(a.sources || []).map((s) => s.text),
        ]
          .filter(Boolean)
          .join("\n") || "No reason recorded.",
      ]);
    }
    steps.push({
      kind: "Decision",
      title: linked.title,
      context: "Linked comparison · current requirements",
      sections,
      decision: linked.id,
    });
  }
  steps.push({
    kind: "Outcome",
    title: "Where you left off",
    context: w.name,
    sections: [
      ["Conclusion", w.conclusion || "No conclusion recorded yet."],
      ["Last page", w.whereStopped],
      ["Open question", w.unresolved],
      ["Next step", w.futureNote],
    ],
    outcome: true,
  });
  return steps;
}
