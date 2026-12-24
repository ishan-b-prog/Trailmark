import { saveSettings, batch } from "./store.js";
export async function loadDemoData() {
  const now = Date.now(),
    hour = 3600000,
    day = hour * 24;
  const groups = [
    [
      "forest",
      "Forest photography",
      "Compare the effect of shutter speed on moving water.",
      [
        ["Photography", "https://en.wikipedia.org/wiki/Photography"],
        [
          "Landscape photography",
          "https://en.wikipedia.org/wiki/Landscape_photography",
        ],
        ["Exposure", "https://en.wikipedia.org/wiki/Exposure_(photography)"],
        ["Shutter speed", "https://en.wikipedia.org/wiki/Shutter_speed"],
      ],
    ],
    [
      "laptops",
      "Laptop shortlist",
      "Check warranty and final price before deciding.",
      [
        ["Laptop buying guide", "https://en.wikipedia.org/wiki/Laptop"],
        [
          "Memory options",
          "https://en.wikipedia.org/wiki/Random-access_memory",
        ],
        [
          "Solid-state storage",
          "https://en.wikipedia.org/wiki/Solid-state_drive",
        ],
      ],
    ],
    [
      "gardening",
      "Balcony garden",
      "Choose herbs for a north-facing window.",
      [
        [
          "Container gardening",
          "https://en.wikipedia.org/wiki/Container_garden",
        ],
        ["Growing basil", "https://en.wikipedia.org/wiki/Basil"],
        ["Mint varieties", "https://en.wikipedia.org/wiki/Mentha"],
      ],
    ],
  ];
  const workspaces = [],
    pages = [],
    edges = [];
  groups.forEach(([key, name, note, items], i) => {
    const id = "ws_demo_" + key,
      at = now - (i + 1) * hour;
    workspaces.push({
      id,
      name,
      futureNote: note,
      whereStopped: items[1][0],
      pageCount: items.length,
      createdAt: at,
      updatedAt: at,
      tags: [key],
    });
    items.forEach(([title, url], j) => {
      const pid = "pg_demo_" + key + "_" + j;
      pages.push({
        id: pid,
        workspaceId: id,
        title,
        url,
        hostname: new URL(url).hostname,
        status: "link_only",
        readState: j === 1 ? "partial" : "unexplored",
        essential: j === 1,
        savedAt: at,
      });
      if (j)
        edges.push({
          id: "ed_demo_" + key + j,
          workspaceId: id,
          fromPageId: "pg_demo_" + key + "_0",
          toPageId: pid,
          via: "Related reading",
        });
    });
  });
  Object.assign(workspaces[1], {
    decisionId: "dec_demo_laptop",
    conclusion:
      "Shortlist Laptop A for editing. It meets the memory and weight requirements.",
    unresolved: "Does the two-year warranty include the battery?",
  });
  Object.assign(workspaces[0], {
    conclusion: "Use a tripod for slow exposures.",
    unresolved: "How slow can the shutter go before foliage blurs?",
  });
  const decisions = [
    {
      id: "dec_demo_laptop",
      title: "Dev Laptop Selection",
      category: "Product",
      currency: "₹",
      summary:
        "Comparing lightweight laptops with 16 GB RAM for video editing.",
      updatedAt: now - 2 * hour,
      constraints: [
        {
          key: "price",
          label: "Max Budget",
          type: "max",
          value: 70000,
          unit: "₹",
          step: 1000,
          min: 45000,
          max: 120000,
        },
        {
          key: "ram",
          label: "Min RAM",
          type: "min",
          value: 16,
          unit: "GB",
          step: 4,
          min: 8,
          max: 32,
        },
        {
          key: "weight",
          label: "Max Weight",
          type: "max",
          value: 2.0,
          unit: "kg",
          step: 0.1,
          min: 1.0,
          max: 3.0,
        },
      ],
      conflicts: [
        {
          field: "Laptop A — Warranty",
          sourceA: "Manufacturer OEM: 2 years",
          sourceB: "Retailer listing: 1 year",
        },
      ],
      alternatives: [
        {
          id: "alt_lap_a",
          name: "Laptop A",
          values: {
            price: 68000,
            ram: 16,
            weight: 1.85,
            battery: "8 hrs",
            warranty: "1–2 yrs (conflict)",
          },
          originalDecision: "shortlisted",
          note: "Meets all current constraints.",
        },
        {
          id: "alt_lap_b",
          name: "Laptop B",
          values: {
            price: 76000,
            ram: 16,
            weight: 1.72,
            battery: "Unknown",
            warranty: "2 yrs",
          },
          originalDecision: "rejected",
          note: "Previously rejected solely for budget (₹76,000 > ₹70,000).",
        },
        {
          id: "alt_lap_c",
          name: "Laptop C",
          values: {
            price: 65000,
            ram: 8,
            weight: 1.6,
            battery: "9 hrs",
            warranty: "1 yr",
          },
          originalDecision: "rejected",
          note: "Insufficient RAM for large video editing projects.",
        },
        {
          id: "alt_lap_d",
          name: "Laptop D",
          values: {
            price: 74000,
            ram: 16,
            weight: 1.55,
            battery: "10 hrs",
            warranty: "2 yrs",
          },
          originalDecision: "rejected",
          note: "Previously rejected solely for budget (₹74,000 > ₹70,000).",
        },
      ],
      history: [
        {
          at: now - 3 * day,
          label: "Initial budget set to ₹70,000 — Laptop A shortlisted",
        },
      ],
    },

    {
      id: "dec_demo_travel",
      title: "Weekend getaways",
      category: "Travel",
      updatedAt: now - day,
      constraints: [
        {
          key: "price",
          label: "Weekend budget",
          type: "max",
          unit: "₹",
          min: 1000,
          max: 20000,
          step: 500,
          value: 6000,
        },
        {
          key: "hours",
          label: "Travel time",
          type: "max",
          unit: "hours",
          min: 1,
          max: 12,
          step: 1,
          value: 5,
        },
      ],
      alternatives: [
        {
          id: "alt_hill",
          name: "Hill retreat",
          values: { price: 4800, hours: 4 },
          originalDecision: "shortlisted",
        },
        {
          id: "alt_beach",
          name: "Coast by train",
          values: { price: 7500, hours: 5 },
          originalDecision: "rejected",
          note: "Exceeds the initial budget.",
        },
      ],
      history: [],
    },
  ];
  const deadEnds = [
    {
      id: "de_demo_forest",
      pageId: "pg_demo_forest_3",
      title: "Handheld long exposure",
      reason: "Camera shake blurred the trees. Try a tripod.",
      triedAt: now - day,
    },
  ];
  const highlights = [
    {
      id: "hl_demo_memory",
      workspaceId: "ws_demo_laptops",
      pageId: "pg_demo_laptops_1",
      text: "The editing workload needs at least 16 GB of memory.",
      createdAt: now,
    },
    {
      id: "hl_demo_forest",
      text: "Experiment with morning light and a slower shutter speed.",
      workspaceId: "ws_demo_forest",
      pageId: "pg_demo_forest_1",
      createdAt: now,
    },
  ];
  const reminders = [
    {
      id: "rem_demo_plants",
      title: "Compare sunlight requirements",
      trigger: "Tomorrow",
      dueAt: now + day,
      done: false,
    },
  ];
  await batch({
    workspaces,
    pages,
    edges,
    decisions,
    deadEnds,
    highlights,
    reminders,
  });
  await saveSettings({ demoLoaded: true });
}
