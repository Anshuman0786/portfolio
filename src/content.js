// ─────────────────────────────────────────────────────────────────────────────
//  ALL SITE TEXT LIVES HERE. Edit this file to change what the site says.
//  Plain JavaScript, no JSX. It is also read at build time (vite.config.js) for
//  the <title>, meta tags, sitemap and robots.txt.
//
//  Anything marked  TODO  is information that was not in the resume. Fill it in,
//  or leave it empty ("") and the site hides that bit automatically.
// ─────────────────────────────────────────────────────────────────────────────

export const site = {
  // Public URL of the deployed site (no trailing slash). Used for canonical URL,
  // Open Graph image and sitemap. On Vercel/Netlify it is detected automatically
  // at build time, so you only need this for a custom domain.
  url: "", // TODO e.g. "https://anshumannigam.dev"
  title: "Anshuman Nigam — The Unfinished | Developer Portfolio",
  recruiterTitle: "Anshuman Nigam — Full Stack Web Developer | Recruiter view",
  description:
    "Anshuman Nigam is a full stack web developer (React, Node.js, Express, MongoDB) and B.Tech CSE student at PSIT Kanpur, who shipped a live Shopify store to first-page Google rankings.",
  resume: "/Anshuman-Nigam-Resume.pdf",
  // Base path of the film's artwork and audio (public/the-unfinished).
  media: "/the-unfinished",
};

export const person = {
  name: "Anshuman Nigam",
  firstName: "Anshuman",
  role: "Full Stack Web Developer",
  location: "Kanpur, India",
  pitch: "I build full-stack web apps with React and Node, and I shipped a live client store to page one of Google.",
  availability: "Open to remote full-stack internships",
  email: "anshumannigam40@gmail.com",
};

export const socials = [
  { label: "GitHub", href: "https://github.com/Anshuman0786" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/anshuman-nigam-a857562b4/" },
  { label: "LeetCode", href: "https://leetcode.com/u/anshuman_2007/" },
  { label: "HackerRank", href: "https://www.hackerrank.com/profile/anshumannigam40" },
];

export const about = {
  // Paragraphs. Keep it short and real.
  body: [
    "I'm a third-year Computer Science student at PSIT Kanpur who learns by building. My first real client project, Preza, is a Shopify store I took from an empty theme to a live business.",
    "Since then I've been going deeper into the full stack: real-time apps over WebSockets, REST APIs in Express, and data in MongoDB and SQL, backed by daily practice in data structures and algorithms in C++.",
    "I'm looking for a remote full-stack or software internship at a startup where I can ship production features and keep levelling up.",
  ],
};

// Skill groups.
export const skills = [
  {
    group: "Frontend",
    items: ["React.js", "JavaScript (ES6+)", "HTML5", "CSS3", "Responsive Design", "Shopify"],
  },
  {
    group: "Backend",
    items: ["Node.js", "Express.js", "REST APIs", "WebSockets", "MongoDB", "SQL", "Redis"],
  },
  {
    group: "Tools & Core CS",
    items: ["Git & GitHub", "Docker", "C++", "Data Structures & Algorithms", "OOP", "On-page SEO"],
  },
];

// Projects, in display order.
// `github`/`live` empty = link hidden.
export const projects = [
  {
    slug: "preza",
    featured: true,
    title: "Preza.co.in",
    kind: "E-commerce store",
    role: "Freelance · Solo developer",
    year: "", // TODO year shipped
    status: "Live",
    summary: "Built and launched a live Shopify store for a client, from an empty theme to a trading business.",
    outcome: "Live store, ranking on page one of Google",
    tech: ["Shopify", "HTML5", "CSS3", "JavaScript (ES6+)", "On-page SEO", "Responsive Design"],
    points: [
      "Built and launched the store end-to-end for a client: theme customization, product and catalog setup, and store configuration, done independently.",
      "Configured customer accounts, cart, wishlist, order management and admin-side workflows for day-to-day store operations.",
      "Implemented on-page SEO best practices that took the store to a first-page Google ranking.",
    ],
    live: "https://preza.co.in/",
    github: "",
  },
  {
    slug: "sentinel-ai",
    featured: true,
    title: "SentinelAI",
    kind: "AIOps reliability platform",
    role: "Personal project · Full stack",
    year: "2026",
    // Status wording follows the repo README: infrastructure and UI/API work, ML modules still scaffolded.
    status: "In progress",
    summary: "Open-source incident-investigation platform: ingests microservice telemetry and groups failures into incidents.",
    outcome: "Runnable observability stack and investigation UI; ML ranking still on the roadmap",
    problem:
      "When one microservice fails, errors cascade upstream and on-call engineers jump between dashboards, logs and traces to work out what broke first.",
    tech: ["Python", "FastAPI", "React.js", "TypeScript", "OpenTelemetry", "Kafka", "Docker"],
    points: [
      "Three FastAPI demo microservices instrumented with OpenTelemetry, exporting traces, metrics and logs through an OTel collector to Prometheus and Loki.",
      "Kafka producer/consumer skeleton writing sample events to TimescaleDB, plus fault-injection scripts to reproduce failures.",
      "JWT/RBAC FastAPI backend with seeded incidents and a React investigation dashboard.",
      "Anomaly detection, causal ranking and RAG modules are scaffolded, not yet wired to live telemetry.",
    ],
    live: "",
    github: "https://github.com/Anshuman0786/Sentinal-AI",
  },
  {
    slug: "code-editor",
    featured: true,
    title: "Real-Time Collaborative Code Editor",
    kind: "Real-time web app",
    role: "Personal project · Full stack",
    year: "",
    status: "",
    summary: "Multi-user code editor with live cursors, shared rooms and multi-language code execution.",
    outcome: "Consistent shared state across concurrent editors",
    tech: ["React.js", "Node.js", "Express.js", "WebSockets", "MongoDB", "Docker"],
    points: [
      "Real-time synchronization over WebSockets, with collaborative rooms and live cursor broadcasting.",
      "Event-based state synchronization keeps document content consistent across concurrent editors.",
      "Multi-language code execution through a backend service, plus auto-save and per-session version history.",
    ],
    live: "",
    github: "", // TODO repo URL
  },
  {
    slug: "url-shortener",
    featured: true,
    title: "Distributed URL Shortener",
    kind: "Backend service",
    role: "Personal project · Backend",
    year: "",
    status: "",
    summary: "Base62 short codes, a Redis cache in front of MongoDB, rate limiting, all containerized with Docker.",
    outcome: "Fast redirects without repeated database lookups",
    tech: ["Node.js", "Express.js", "React.js", "MongoDB", "Redis", "Docker", "REST APIs"],
    points: [
      "Base62 encoding generates compact, collision-resistant short codes.",
      "Redis caching layer in front of MongoDB serves frequently accessed redirects without repeated database lookups.",
      "Rate limiting to prevent abuse, and database indexing to keep redirect queries fast.",
      "Containerized with Docker for consistent local development and deployment.",
    ],
    live: "",
    github: "", // TODO repo URL
  },
  {
    slug: "snake-game",
    featured: true,
    title: "Snake Game",
    kind: "Desktop game",
    role: "Personal project · C++",
    year: "2026",
    status: "Released",
    summary: "Classic Snake in C++ with raylib: grid movement, collisions, sound effects and score, with builds for Windows, Linux and macOS.",
    outcome: "Downloadable releases for three operating systems",
    tech: ["C++", "raylib", "OOP"],
    points: [
      "Game loop with smooth grid-based movement, random food placement and a snake body managed with an STL deque.",
      "Wall and self-collision detection, score tracking, and sound effects for eating and game over.",
      "Packaged release builds for Windows, Linux and macOS (Apple Silicon).",
    ],
    lessons: "Built as a hands-on way to learn C++, object-oriented design, game loops, collision detection and graphics programming.",
    live: "",
    github: "https://github.com/Anshuman0786/Snake-Game",
  },
  {
    slug: "task-board",
    featured: true,
    title: "Task Management App",
    kind: "Trello-style boards",
    role: "Personal project · Full stack",
    year: "",
    status: "",
    summary: "Drag-and-drop boards for teams, with shared boards, deadlines and notification alerts.",
    outcome: "Shared boards for multi-user collaboration",
    tech: ["React.js", "Node.js", "JavaScript (ES6+)"],
    points: [
      "Drag-and-drop boards for organizing tasks across workflow stages.",
      "Team collaboration: multiple users working on shared boards.",
      "Deadline tracking and notification alerts to keep tasks on schedule.",
    ],
    live: "",
    github: "", // TODO repo URL
  },
  {
    slug: "job-portal",
    title: "Job Portal",
    kind: "Two-sided web app",
    role: "Personal project · Full stack",
    year: "",
    status: "",
    summary: "Job listings with search and filters, resume upload for candidates and a dashboard for employers.",
    outcome: "Candidates apply directly; employers manage applicants",
    tech: ["React.js", "Node.js", "JavaScript (ES6+)"],
    points: [
      "Listings with search and filtering to help candidates find relevant openings quickly.",
      "Resume upload so job seekers can apply directly through the platform.",
      "Employer dashboard for posting jobs and managing applicants.",
    ],
    live: "",
    github: "", // TODO repo URL
  },
  {
    slug: "expense-tracker",
    title: "Expense Tracker",
    kind: "Personal finance app",
    role: "Personal project · Frontend",
    year: "",
    status: "",
    summary: "Track income and expenses by category, with interactive charts, monthly reports and CSV/PDF export.",
    outcome: "Monthly reports exportable as CSV or PDF",
    tech: ["React.js", "JavaScript (ES6+)", "HTML5", "CSS3"],
    points: [
      "Categorized income and expense entries for clear financial visibility.",
      "Interactive charts to visualize spending patterns and generate monthly reports.",
      "Export to download reports as CSV or PDF.",
    ],
    live: "",
    github: "", // TODO repo URL
  },
  {
    slug: "search-engine",
    title: "Mini Search Engine",
    kind: "Algorithms project",
    role: "Personal project · C++",
    year: "",
    status: "",
    summary: "Inverted-index document search with Trie autocomplete, ranked results and spell correction.",
    outcome: "Relevance-ranked search with typo tolerance",
    tech: ["C++", "Data Structures & Algorithms", "React.js", "REST APIs"],
    points: [
      "Inverted index for keyword-based retrieval across a document collection.",
      "Trie for prefix autocomplete and search suggestions; priority queue for relevance-ranked results.",
      "Edit-distance spell-correction layer to handle misspelled queries.",
    ],
    live: "",
    github: "", // TODO repo URL
  },
];

// Timeline, newest first. `when` empty = hidden.
export const journey = [
  {
    when: "Now",
    title: "Open to remote internships",
    place: "Full Stack / Software Developer",
    text: "Looking for a startup where I can ship production features from week one.",
    kind: "goal",
  },
  {
    when: "", // TODO dates, e.g. "2025"
    title: "Freelance Full Stack Developer",
    place: "Preza.co.in · Client project",
    text: "Delivered a live Shopify storefront end-to-end: store architecture, theme customization, catalog, cart, wishlist, accounts, order management and on-page SEO that reached Google's first page.",
    kind: "work",
  },
  {
    when: "Ongoing",
    title: "DSA practice in C++",
    place: "LeetCode · HackerRank",
    text: "Regular problem solving in data structures and algorithms, applied in projects like the mini search engine (Trie, inverted index, priority queue, edit distance).",
    kind: "learning",
  },
  {
    when: "3rd year", // TODO add start–end years, e.g. "2024 – 2028"
    title: "B.Tech, Computer Science Engineering",
    place: "Pranveer Singh Institute of Technology (PSIT), Kanpur",
    text: "Currently in third year · CGPA 7.5",
    kind: "education",
  },
];

export const contact = {
  // Formspree form ID (the part after formspree.io/f/). Create a free form at formspree.io.
  // Empty = the form opens the visitor's email app with the message pre-filled instead.
  formspreeId: "", // TODO
};

// ─────────────────────────────────────────────────────────────────────────────
//  THE UNFINISHED: copy for the cinematic story.
//  Lines marked "proposal" are the brief's suggested wording, written about the
//  work rather than as a personal quote. Change them freely.
// ─────────────────────────────────────────────────────────────────────────────

export const film = {
  title: "The Unfinished",
  subtitle: "A software engineer in progress.", // proposal (brief §2)
  // Chapter list drives the nav drawer, anchors and the active-chapter label.
  chapters: [
    { id: "wanderer", no: "01", label: "The Wanderer", short: "Intro" },
    { id: "origins", no: "02", label: "Origins", short: "Journal" },
    { id: "workshop", no: "03", label: "The Workshop", short: "Skills" },
    { id: "archives", no: "04", label: "The Archives", short: "Work" },
    { id: "evolution", no: "05", label: "Evolution", short: "Journey" },
    { id: "cinema", no: "06", label: "Beyond the Code", short: "Interests" },
    { id: "epilogue", no: "07", label: "Epilogue", short: "Contact" },
  ],
  origins: {
    heading: "Origins",
    lead: "A desk, a lamp, a notebook full of first attempts.", // proposal
  },
  workshop: {
    heading: "The Workshop",
    lead: "Where things get taken apart and put back together, a little better each time.", // proposal
  },
  archives: {
    heading: "The Archives",
    lead: "Every file is something real: what it is, what was built, and where to see it.", // proposal
  },
  evolution: {
    heading: "Evolution",
    lead: "What changed, pinned in the order it happened.", // proposal
  },
  cinema: {
    heading: "Beyond the Code",
    lead: "Off the clock: wide landscapes, analog film and games that tell stories.", // proposal
  },
  epilogue: {
    heading: "The story continues.",
    lead: "Hiring for an internship, need a store or web app built, or just want to talk code? My inbox is open.",
  },
};

// Pocket Cut (the phone edition): display lines only. Every fact it shows still comes from the
// data in this file; these are the chapter taglines and a few labels. proposal copy (Pocket Cut
// brief): owner to approve, change freely.
export const pocket = {
  taglines: {
    origins: "Every story starts somewhere.",
    workshop: "Made by hand. Built in code.",
    archives: "Work on record.",
    evolution: "One thing led to another.",
    cinema: "After the credits.",
  },
  notes: "Field notes",
  powerCue: "Power on the old machine.",
  tools: "Tools of the trade",
  filesCue: "Real projects. Open a file.",
  reelsCue: "Choose a reel.",
  letter: "Write the next scene.",
  // shown beside "Talk to me": the answers are prepared, not live, and nothing typed is sent
  talkNote: "These are answers I wrote in advance: not a live chat, and not an AI. Nothing you type leaves this page.",
};

// Journal pages in Origins. Facts only from the résumé / existing site copy.
export const journal = [
  {
    id: "education",
    title: "Education",
    lines: [
      "B.Tech, Computer Science Engineering",
      "Pranveer Singh Institute of Technology (PSIT), Kanpur",
      "Currently in third year.", // TODO batch years (2024–2028?) once confirmed
    ],
  },
  { id: "learning", title: "How I learn", lines: [about.body[1]] },
  { id: "next", title: "What's next", lines: [about.body[2]] },
];

// Evidence wall, oldest first. `when` empty = no date shown (never invented).
export const milestones = [
  {
    id: "btech",
    when: "Year one",
    title: "Started B.Tech CSE at PSIT Kanpur",
    text: "Now in third year.",
    evidence: { kind: "doc", label: "Transcript line", text: "B.Tech CSE · PSIT Kanpur · CGPA 7.5", href: "/Anshuman-Nigam-Resume.pdf", hrefLabel: "Résumé (PDF)" },
  },
  {
    id: "dsa",
    when: "Ongoing",
    title: "Daily DSA practice in C++",
    text: "LeetCode and HackerRank problem solving, later reused in the mini search engine.",
    href: "https://leetcode.com/u/anshuman_2007/",
    hrefLabel: "LeetCode profile",
    evidence: { kind: "tags", label: "Practice logs", text: "Trie · inverted index · priority queue · edit distance", href: "https://www.hackerrank.com/profile/anshumannigam40", hrefLabel: "HackerRank profile" },
  },
  {
    id: "preza",
    when: "", // TODO date of the Preza engagement
    title: "First client: Preza.co.in",
    text: "A Shopify store taken from an empty theme to a live, trading business.",
    href: "https://preza.co.in/",
    hrefLabel: "Visit preza.co.in",
    evidence: { kind: "photo", label: "Live store", text: "Shopify · theme, catalog, cart, wishlist, accounts, on-page SEO" },
  },
  {
    id: "fullstack",
    when: "",
    title: "Going deeper into the full stack",
    text: "Real-time apps over WebSockets, REST APIs in Express, data in MongoDB and SQL.",
    evidence: { kind: "tags", label: "Case files", text: "Collaborative editor · URL shortener · task boards", href: "#archives", hrefLabel: "Open the archives" },
  },
  {
    id: "github-2026",
    when: "2026",
    title: "Building in public",
    text: "SentinelAI, an observability scaffold, and a C++/raylib Snake game with cross-platform releases.",
    href: "https://github.com/Anshuman0786",
    hrefLabel: "GitHub profile",
    evidence: { kind: "ticket", label: "Release ticket", text: "Snake · Windows · Linux · macOS (Apple Silicon)", href: "https://github.com/Anshuman0786/Snake-Game", hrefLabel: "Snake-Game on GitHub" },
  },
  {
    id: "now",
    when: "Now",
    title: "Open to remote internships",
    text: "Full stack / software developer, at a startup where shipping starts in week one.",
    evidence: { kind: "doc", label: "Next step", text: "Remote full-stack or software internship", href: "#epilogue", hrefLabel: "Write to me" },
  },
];

// Film canisters in Beyond the Code. proposal copy: owner to approve (brief §3, ch. 06).
export const interests = [
  {
    id: "landscapes",
    label: "Epic landscapes",
    text: "Wide frames where the person is small and the horizon does the talking. Good interfaces leave that kind of room too.",
  },
  {
    id: "analog",
    label: "Analog cinema",
    text: "Film grain, mechanical countdowns, the click of a projector gate. Constraints that make every frame count.",
  },
  {
    id: "games",
    label: "Story games",
    text: "Games that teach through play instead of manuals: the best onboarding is a level, not a tooltip.",
  },
  {
    id: "interfaces",
    label: "Stories → interfaces",
    text: "Pacing, reveals, a clear next beat. Telling a story and designing a flow turn out to be the same job.",
  },
];

// The slip of paper inside the unlabelled box in the archives (an optional object, both cuts).
export const boxNote = "Not every idea made it into the film. The next one is still in the works.";

// Optional discoveries. Never hide essential content behind these.
export const discoveries = [
  { id: "scarf", label: "The wanderer's scarf" },
  { id: "film", label: "A hidden terminal command" },
  { id: "soap", label: "Something red in the workshop" },
  { id: "box", label: "An anonymous box" },
];

export const credits = [
  { role: "A portfolio by", name: "Anshuman Nigam" },
  { role: "Illustration & character", name: "Original artwork from The Unfinished production kit" },
  { role: "Score & film leader", name: "Original audio from The Unfinished production kit" },
  { role: "Type", name: "Cormorant Garamond, Inter, IBM Plex Mono (SIL Open Font License)" },
];

// "Talk to me": the right-hand page of the notebook in Origins. A visitor picks a question (or
// types one) and the notebook answers in Anshuman's words. Every answer is built from the facts
// above; nothing is generated and nothing is sent anywhere. A question the notebook cannot answer
// is offered as an email to Anshuman instead. proposal copy: owner to approve.
const featuredTitles = projects.filter((p) => p.featured).map((p) => p.title);
export const talk = {
  heading: "Talk to me",
  prompt: "Ask what you would ask across a table.",
  fallback: "That one isn't written in this notebook yet. Send it to me and I'll answer it myself.",
  topics: [
    {
      id: "who",
      q: "Who are you?",
      keys: ["who", "yourself", "about", "introduce", "background", "student", "college", "study", "degree", "psit"],
      a: [about.body[0]],
    },
    {
      id: "building",
      q: "What are you building?",
      keys: ["build", "working", "project", "made", "current", "now", "lately", "portfolio", "work"],
      a: [about.body[1], `On file: ${featuredTitles.join(", ")}.`],
      link: { href: "#archives", label: "Open the archives" },
    },
    {
      id: "stack",
      q: "What do you work with?",
      keys: ["stack", "tech", "skill", "language", "framework", "tools", "react", "node", "backend", "frontend", "database", "know"],
      a: skills.map((g) => `${g.group}: ${g.items.join(", ")}.`),
    },
    {
      id: "proof",
      q: "What have you shipped?",
      keys: ["ship", "client", "live", "real", "production", "preza", "store", "proof", "result", "experience", "freelance"],
      a: [`${projects[0].summary} ${projects[0].points[2]}`],
      link: { href: projects[0].live, label: "Visit preza.co.in" },
    },
    {
      id: "next",
      q: "What are you looking for?",
      keys: ["looking", "hire", "hiring", "intern", "job", "role", "available", "next", "want", "goal", "remote", "opportunity"],
      a: [about.body[2]],
    },
    {
      id: "reach",
      q: "How do I reach you?",
      keys: ["reach", "contact", "email", "mail", "call", "talk", "message", "linkedin", "github", "resume", "cv"],
      a: [`Write to ${person.email}. I read everything that lands there.`],
      link: { href: `mailto:${person.email}`, label: `Email ${person.email}` },
    },
  ],
};
