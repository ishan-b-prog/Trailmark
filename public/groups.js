const buckets = [
  [
    "Shopping",
    /amazon|flipkart|myntra|croma|reliancedigital|meesho|ebay|ajio|shop|price|store|buy |₹|headphones|laptop|product|compare|deal |smartphone|electronics|retail/,
  ],
  [
    "Design",
    /figma|dribbble|behance|pinterest|unsplash|canva|adobe|typography|design|wireframe|ux |ui kit|fonts|coolors|palette/,
  ],
  [
    "Travel",
    /airbnb|maps\.|tripadvisor|flight|booking|irctc|hostel|railway|trip |itinerary|resort|hotel|tourism|travel|makemytrip|skyscanner/,
  ],
  [
    "Study",
    /leetcode|coursera|udemy|edx\.|khanacademy|duolingo|codechef|codeforces|geeksforgeeks|takeuforward|college|assignment|university|syllabus|study|course|tutorial|dsa |exam|education|lecture|algorithms/,
  ],
  [
    "Research",
    /arxiv|scholar|research|pubmed|wikipedia|britannica|ieee|paper|sciencedirect|jstor|nature\.com|science|citation/,
  ],
  [
    "Development",
    /github|gitlab|stackoverflow|developer|api |mdn|npm|pypi|react|python|typescript|android|w3schools|dev\.|docs\.|vercel|deploy|docker|programming|coding|javascript|nodejs|rust-lang|kotlin/,
  ],
  ["Careers", /internship|linkedin|career|job|indeed|resume|glassdoor|naukri/],
  [
    "Reading",
    /gutenberg|paulgraham|medium|substack|news|blog|article|essay|book|story|economictimes|reuters|bbc\./,
  ],
  [
    "Entertainment",
    /youtube|spotify|netflix|movie|music|soundcloud|gaming|steam|twitch|video/,
  ],
  ["Communities", /reddit|quora|forum|community|discord|discussion/],
  ["Sports", /cricket|sports|football|espn|nba\.|fifa|olympic/],
  ["Food", /swiggy|zomato|recipe|restaurant|food/],
];
export function group(host, title = "") {
  const h = host.toLowerCase().replace(/^www\./, "");
  const hit = buckets.find(([, re]) =>
    re.test((h + " " + title).toLowerCase()),
  );
  const stem = h.split(".")[0] || "Links";
  return hit?.[0] || stem[0].toUpperCase() + stem.slice(1);
}
