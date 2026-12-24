export const page = (
  title,
  url,
  group,
  icon = "",
  color = "",
  progress = 0,
) => ({ id: crypto.randomUUID(), title, url, group, icon, color, progress });
export function samples() {
  const data = [
    [
      "Development",
      "React – Hooks reference",
      "react.dev/reference/react/hooks",
      "react",
      "#0286a3",
    ],
    [
      "Development",
      "Next.js · App Router",
      "github.com/vercel/next.js",
      "github",
      "#24282e",
    ],
    [
      "Development",
      "TypeScript handbook",
      "typescriptlang.org/docs/handbook/intro.html",
      "typescript",
      "#3278ca",
    ],
    [
      "Design",
      "Dashboard design inspiration",
      "dribbble.com/tags/dashboard",
      "dribbble",
      "#dc5589",
    ],
    [
      "Design",
      "Figma community resources",
      "figma.com/community",
      "figma",
      "#9656df",
    ],
    ["Design", "Minimalist web design", "behance.net", "behance", "#2367e8"],
    [
      "Study",
      "Data structures & algorithms",
      "leetcode.com/studyplan",
      "leetcode",
      "#db841d",
    ],
    [
      "Study",
      "Machine learning specialization",
      "coursera.org",
      "coursera",
      "#165ad8",
    ],
    ["Study", "Python fundamentals", "udemy.com", "udemy", "#8947d9"],
    ["Travel", "Coorg weekend stays", "airbnb.co.in", "airbnb", "#ed586a"],
    [
      "Travel",
      "Things to do in Madikeri",
      "tripadvisor.in",
      "tripadvisor",
      "#098962",
    ],
    ["Travel", "Hotels in Coorg", "booking.com", "bookingdotcom", "#12418e"],
    ["Shopping", "Wireless headphones", "amazon.in"],
    ["Shopping", "Over-ear headphones", "flipkart.com"],
    ["Shopping", "Headphone deals", "croma.com"],
    [
      "Reading",
      "An introduction to typography",
      "en.wikipedia.org/wiki/Typography",
      "wikipedia",
      "#424548",
    ],
    [
      "Reading",
      "Developer stories",
      "stackoverflow.blog",
      "stackoverflow",
      "#d26421",
    ],
    ["Reading", "Essays on startups", "paulgraham.com/articles.html"],
  ];
  const tabs = data.map(([g, t, u, i, c]) => page(t, "https://" + u, g, i, c));
  const saved = [
    "Frontend research",
    "Coorg weekend trip",
    "Machine learning",
    "Design references",
    "Headphone shortlist",
    "Reading list",
  ].map((name, i) => {
    const g = [
      "Development",
      "Travel",
      "Study",
      "Design",
      "Shopping",
      "Reading",
    ][i];
    const items = tabs
      .filter((x) => x.group === g)
      .map((x, j) => ({ ...x, progress: [68, 35, 0][j] }));
    if (!i)
      items.push(
        page(
          "Node.js documentation",
          "https://nodejs.org/docs/latest/api/",
          g,
          "nodedotjs",
          "#52842c",
        ),
        page(
          "React performance questions",
          "https://stackoverflow.com/questions/tagged/reactjs",
          g,
          "stackoverflow",
          "#e48325",
        ),
      );
    return {
      id: crypto.randomUUID(),
      name,
      items,
      at: Date.now() - [120, 360, 1440, 2880, 4320, 7000][i] * 60000,
      note: [
        "Check when useMemo actually helps before changing the dashboard.",
        "Check cancellation policies.",
        "Finish the third module.",
        "Review the mobile layouts.",
        "Check the return window.",
        "Read the remaining essays.",
      ][i],
      star: i < 2,
    };
  });
  const offers = ["Amazon", "Flipkart", "Croma", "Reliance Digital"].map(
    (name, i) => ({
      id: crypto.randomUUID(),
      name,
      price: [19490, 19990, 20490, 21490][i],
      delivery: [0, 0, 99, 0][i],
      discount: [500, 0, 0, 1000][i],
      stock: true,
      at: Date.now() - 60000 * (15 + i * 6),
      url:
        "https://www." +
        ["amazon.in", "flipkart.com", "croma.com", "reliancedigital.in"][i],
    }),
  );
  for (const x of [...tabs, ...saved, ...offers]) x.sample = true;
  return {
    tabs,
    saved,
    lists: [
      {
        id: crypto.randomUUID(),
        name: "Wireless headphones",
        variant: "Over-ear  ·  Graphite  ·  New",
        sample: true,
        photo: true,
        budget: 20000,
        original: 20000,
        offers,
      },
    ],
    demo: true,
  };
}
