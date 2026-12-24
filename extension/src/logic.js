// All decision calculations are local. Unknown values never pass active requirements.
export function evaluateAlternative(alt, rules) {
  const failed = [],
    missing = [];
  for (const r of rules) {
    if (r.type === "bool" && !r.value) continue;
    const v = alt.values?.[r.key];
    if (
      v == null ||
      v === "" ||
      v === "Unknown" ||
      (r.type === "bool" ? typeof v !== "boolean" : !Number.isFinite(Number(v)))
    ) {
      missing.push(r.label);
      continue;
    }
    if (
      r.type === "bool" ? !v : r.type === "max" ? +v > +r.value : +v < +r.value
    )
      failed.push(
        `${r.label} · ${r.type === "bool" ? "required" : v + " " + (r.type === "max" ? ">" : "<") + " " + r.value + " " + (r.unit || "")}`,
      );
  }
  const blocked = failed.length > 0;
  if (missing.length) failed.push("Check " + missing.join(", "));
  const meetsAll = !failed.length && rules.length > 0;
  return {
    failed,
    missing,
    blocked,
    meetsAll,
    reconsidered:
      meetsAll && alt.originalDecision === "rejected" && !alt.manualVeto,
  };
}
export function template(cat) {
  const num = (key, label, type, value, unit, max, step = 1) => ({
    key,
    label,
    type,
    value,
    unit,
    min: 0,
    max,
    step,
  });
  const price = num("price", "Budget", "max", 70000, "₹", 200000, 500);
  const flag = (key, label) => ({ key, label, type: "bool", value: true });
  return {
    Product: [
      price,
      num("ram", "RAM", "min", 16, "GB", 128),
      num("storage", "Storage", "min", 256, "GB", 4096),
      num("weight", "Weight", "max", 2, "kg", 6, 0.05),
    ],
    College: [
      num("price", "Annual fees", "max", 200000, "₹", 1000000, 1000),
      num("distance", "Distance", "max", 25, "km", 500),
    ],
    Travel: [price, num("duration", "Travel time", "max", 8, "hours", 72, 0.5)],
    "Software Library": [
      num("bundleMb", "Bundle size", "max", 25, "MB", 500),
      flag("offline", "Works offline"),
    ],
    Custom: [num("score", "Score", "min", 5, "pts", 10)],
  }[cat];
}
export function infer(text) {
  const s = text.trim().replace(/(?<=\d),(?=\d)/g, "");
  const nums = s.match(/\d+(?:\.\d+)?/g) || [];
  if (nums.length !== 1) return {};
  const value = Number(nums[0]);
  if (/₹|INR|Rs\./i.test(s)) return { key: "price", value };
  if (/\bRAM\b/i.test(s) && /GB/i.test(s)) return { key: "ram", value };
  if (/SSD|storage|HDD/i.test(s) && /[GT]B/i.test(s))
    return { key: "storage", value: value * (/TB/i.test(s) ? 1024 : 1) };
  for (const [re, key] of [
    [/kg\b/i, "weight"],
    [/MB\b/i, "bundleMb"],
    [/hours?|hrs?\b/i, "duration"],
    [/km\b/i, "distance"],
  ])
    if (re.test(s)) return { key, value };
  return {};
}
export function tags(pages) {
  const counts = new Map();
  for (const p of pages)
    for (const word of new Set(
      (p.title.toLowerCase().match(/[\p{L}0-9]{3,}/gu) || []).filter(
        (w) =>
          ![
            "with",
            "the",
            "and",
            "for",
            "from",
            "www",
            "com",
            "how",
            "your",
            "that",
            "this",
            "what",
            "are",
          ].includes(w),
      ),
    ))
      counts.set(word, (counts.get(word) || 0) + 1);
  return [...counts.keys()]
    .sort((a, b) => counts.get(b) - counts.get(a))
    .slice(0, 10);
}
export function minimum(pages) {
  const key = pages.filter(
    (p) => p.essential || p.readState === "saved_findings",
  );
  const unfinished = pages.filter((p) => p.readState !== "complete");
  return key.length
    ? key.slice(0, 6)
    : unfinished.length
      ? unfinished.slice(0, 3)
      : pages.slice(0, 1);
}
