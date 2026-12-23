export const navigation = [
  ["home", "Home"],
  ["about", "About"],
  ["tracks", "Tracks"],
  ["timeline", "Timeline"],
  ["prizes", "Prizes"],
  ["sponsors", "Sponsors"],
  ["team", "Team"],
] as const;

export const tracks = [
  {
    title: "AIML",
    subtitle: "Predictive Systems & Neural Enchantments",
    pennant: "scarlet",
    description:
      "Develop AI/ML solutions for automation, insights, and smarter decision-making processes.",
    brief:
      "Design models, agents, and intelligent workflows that turn raw multimodal data into reliable real-world decisions across campuses, industry, or everyday life.",
    sparks: [
      {
        theme: "Machine learning",
        prompt:
          "Train or fine-tune lightweight domain models that deliver accurate predictions with clear confidence calibration.",
        deliverable: "Inference pipeline + evaluation benchmark",
      },
      {
        theme: "Intelligent automation",
        prompt:
          "Orchestrate multi-step tool-using agents that eliminate repetitive manual bottlenecks with human-in-the-loop safety.",
        deliverable: "Automated workflow + guardrails demo",
      },
      {
        theme: "Data insights",
        prompt:
          "Transform noisy streams or unstructured documents into visual, actionable intelligence in real time.",
        deliverable: "Live insight dashboard + anomaly alerts",
      },
    ],
    pillars: [
      "Model accuracy & latency",
      "Real-world usability",
      "Explainability & safety",
    ],
    stack: ["Python / PyTorch", "Edge inference", "Multimodal APIs"],
  },
  {
    title: "Cybersecurity",
    subtitle: "Secure Systems & Digital Trust",
    pennant: "navy",
    description:
      "Build defensive tools that protect people, applications, and data.",
    brief:
      "Help teams detect suspicious activity, reduce exposure, or verify that access policies are enforced.",
    sparks: [
      {
        theme: "Access reviews",
        prompt:
          "Help a small organization compare actual access against its stated policies and prioritize stale permissions.",
        deliverable: "Access review dashboard and remediation report",
      },
      {
        theme: "Defensive monitoring",
        prompt:
          "Turn noisy security telemetry into alerts that give responders enough context to act.",
        deliverable: "Alert dashboard with a synthetic event stream",
      },
    ],
    pillars: ["Risk reduction", "Clarity for operators", "Privacy by design"],
    stack: ["OpenTelemetry", "OWASP ASVS", "Policy as code"],
  },
  {
    title: "Blockchain",
    subtitle: "Decentralized Trust & Ledger Protocols",
    pennant: "emerald",
    description:
      "Create decentralized applications promoting security, transparency, and user empowerment.",
    brief:
      "Engineer verifiable smart contracts and tamper-evident protocols where users retain full custody of their identity, credentials, and digital assets.",
    sparks: [
      {
        theme: "Decentralized apps",
        prompt:
          "Build gas-efficient smart contracts paired with responsive frontends that abstract wallet complexity for everyday users.",
        deliverable: "Deployed testnet contracts + interactive dApp",
      },
      {
        theme: "Digital identity",
        prompt:
          "Enable privacy-preserving credential verification and portable proofs without exposing sensitive personal data.",
        deliverable: "Verifiable credential flow + signer verification",
      },
      {
        theme: "Transparent systems",
        prompt:
          "Create auditable public ledgers for grants, supply provenance, ticketing, or governance voting.",
        deliverable: "On-chain audit trail + explorer view",
      },
    ],
    pillars: [
      "Contract security & gas craft",
      "Frictionless wallet UX",
      "Verifiable transparency",
    ],
    stack: ["Solidity / Rust", "Foundry", "Testnet RPC"],
  },
  {
    title: "Robotics & IoT",
    subtitle: "Connected Devices & Intelligent Machines",
    pennant: "teal",
    description:
      "Build robots and connected devices that can sense and respond to their surroundings.",
    brief:
      "Prototype a physical system with actionable telemetry and safe behavior when a sensor or network link fails.",
    sparks: [
      {
        theme: "Connected sensing",
        prompt:
          "Collect and visualize environmental signals from a network of low-power devices.",
        deliverable: "Sensor fleet prototype and live dashboard",
      },
      {
        theme: "Robotics",
        prompt:
          "Build a robot that completes a well-defined physical task and demonstrates how it handles interruptions.",
        deliverable: "Working robot with a repeatable task demo",
      },
    ],
    pillars: [
      "Hardware reliability",
      "Useful automation",
      "Quality of the live demo",
    ],
    stack: ["ESP32", "MQTT", "ROS 2"],
  },
  {
    title: "Product and SaaS Innovation",
    subtitle: "Software Products & Services",
    pennant: "violet",
    description:
      "Turn a well-defined user problem into a usable product or SaaS prototype.",
    brief:
      "Validate a workflow, then build a product that helps users complete it with less effort and makes the outcome measurable.",
    sparks: [
      {
        theme: "Workflow design",
        prompt:
          "Redesign a recurring task for a specific group of users and validate the improvement with a usability study.",
        deliverable: "Interactive product and a measured user journey",
      },
      {
        theme: "SaaS foundations",
        prompt:
          "Prototype onboarding, roles, and a shared workspace for a service used by small teams.",
        deliverable: "Working multi-user SaaS prototype",
      },
    ],
    pillars: [
      "Evidence of user need",
      "Usability",
      "Product and delivery quality",
    ],
    stack: ["Next.js", "PostgreSQL", "Figma"],
  },
  {
    title: "Cloud, DevOps & DevEx",
    subtitle: "Cloud Delivery & Developer Experience",
    pennant: "gold",
    description:
      "Make software easier to build, release, and operate in the cloud.",
    brief:
      "Create deployable infrastructure, improve delivery workflows, or remove friction from the day-to-day work of developers.",
    sparks: [
      {
        theme: "Reliable releases",
        prompt:
          "Build a repeatable release workflow with observable rollouts and an automated rollback path.",
        deliverable: "CI/CD demo and a recovery drill",
      },
      {
        theme: "Developer experience",
        prompt:
          "Reduce the time it takes a new contributor to run and test a service locally.",
        deliverable:
          "Self-service workflow with before-and-after setup timings",
      },
    ],
    pillars: ["Reliability", "Repeatability", "Developer experience"],
    stack: ["Containers", "OpenTofu", "GitHub Actions"],
  },
  {
    title: "Open Innovation",
    subtitle: "Cross-Disciplinary Software & Hardware",
    pennant: "copper",
    description:
      "Create collaborative solutions addressing diverse challenges across various industries.",
    brief:
      "Unite embedded hardware, robotics, sustainability tools, and software ingenuity to tackle unconventional problems beyond rigid category boundaries.",
    sparks: [
      {
        theme: "Interdisciplinary ideas",
        prompt:
          "Fuse microcontrollers, IoT telemetry, and cloud intelligence to bridge physical hardware and digital interfaces.",
        deliverable: "Working hardware/software hybrid prototype",
      },
      {
        theme: "Social impact",
        prompt:
          "Address urban mobility, energy efficiency, disaster readiness, or campus sustainability with measurable impact.",
        deliverable: "Validated field concept + impact model",
      },
      {
        theme: "Creative technology",
        prompt:
          "Invent expressive tools, civic utilities, or interactive installations that surprise evaluators.",
        deliverable: "End-to-end live demonstration",
      },
    ],
    pillars: [
      "Original problem framing",
      "Hardware/software craft",
      "Measurable community value",
    ],
    stack: ["IoT / Embedded", "Open APIs", "Rapid prototyping"],
  },
] as const;

export const milestones = [
  {
    number: "01",
    label: "First Gate",
    title: "Registration Opens",
    dateAndTime: "Official Date · Time To Be Announced",
    description:
      "Sign up for InnoFusion 4.0 and reserve your place before the portal closes.",
    side: "left",
    artifact: {
      file: "timeline-watch-cutout.webp",
      width: 321,
      height: 247,
    },
  },
  {
    number: "02",
    label: "Squad Formation",
    title: "Team Setup & Track Choice",
    dateAndTime: "Official Date · Time To Be Announced",
    description:
      "Form your team of up to four builders and choose a discipline.",
    side: "right",
    artifact: null,
  },
  {
    number: "03",
    label: "The 30-Hour Build",
    title: "InnoFusion 4.0 Hackathon",
    dateAndTime: "Official Date · 30 Hours Non-Stop",
    description:
      "Collaborate across software and hardware to build working prototypes at UEM Kolkata.",
    side: "left",
    artifact: {
      file: "timeline-hourglass-cutout.webp",
      width: 129,
      height: 230,
    },
  },
  {
    number: "04",
    label: "Judging Rounds",
    title: "Submission & Evaluation",
    dateAndTime: "Official Date · Time To Be Announced",
    description:
      "Submit your project artifacts and pitch your solution to the panel of evaluators.",
    side: "right",
    artifact: null,
  },
  {
    number: "05",
    label: "Grand Finale",
    title: "Results & Rewards",
    dateAndTime: "Official Date · Closing Ceremony",
    description:
      "Celebrate the winning innovations and open the sealed letters in the Chamber of Rewards.",
    side: "left",
    artifact: {
      file: "timeline-goblet-cutout.webp",
      width: 202,
      height: 290,
    },
  },
] as const;

export const rewards = [
  {
    title: "First Place",
    accent: "#c2a16e",
  },
  {
    title: "Second Place",
    accent: "#baa8de",
  },
  {
    title: "Third Place",
    accent: "#c98c57",
  },
] as const;

export const faqs = [
  {
    question: "Who can participate in InnoFusion 4.0?",
    answer:
      "Students across colleges and universities passionate about building software and hardware solutions are welcome. Full eligibility details will be announced with registration.",
  },
  {
    question: "How do I register for the event?",
    answer:
      "Registration opens soon right here on the InnoFusion 4.0 portal. Keep an eye on the Registration section and our social channels for the official launch.",
  },
  {
    question: "Is participation individual or team-based?",
    answer:
      "InnoFusion 4.0 is a team-based hackathon. Teams consist of up to four members including the team leader.",
  },
  {
    question: "What are the available tracks?",
    answer: `You can build across ${tracks.length} disciplines: ${tracks.map((track) => track.title).join(" · ")}.`,
  },
  {
    question: "Is there a registration fee?",
    answer:
      "Official registration fee and pass details will be confirmed when registration opens.",
  },
  {
    question: "What should participants bring?",
    answer:
      "Bring your laptops, chargers, hardware components (if building a hardware prototype), valid student ID cards, and anything else needed for the 30-hour sprint.",
  },
  {
    question: "How will the winners be selected?",
    answer:
      "Projects are evaluated by our jury panel on innovation, technical execution, feasibility, real-world impact, and final presentation.",
  },
  {
    question: "Where will the event take place?",
    answer:
      "InnoFusion 4.0 will be hosted at the University of Engineering and Management (UEM), New Town, Kolkata, West Bengal, India.",
  },
] as const;

export const keepers: readonly { name: string; phone?: string }[] = [
  { name: "Srija Mukherjee" },
  { name: "Prajukta Saha" },
  { name: "Anish Dey" },
  { name: "Pritim Paul" },
];

export const socialLinks = [
  {
    label: "Instagram",
    href: "https://www.instagram.com/innofusionindia/",
    icon: "social-instagram.svg",
  },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/company/innofusionindia/",
    icon: "social-linkedin.svg",
  },
  {
    label: "Twitter / X",
    href: "https://x.com/InnoFusionIndia",
    icon: "social-x.svg",
  },
  {
    label: "Discord",
    href: "https://discord.gg/UhjCnh9R5U",
    icon: "social-discord.svg",
  },
  {
    label: "Facebook",
    href: "https://www.facebook.com/InnoFusionIndia",
    icon: "social-facebook.svg",
  },
] as const;

export const previousChapters = [
  { label: "InnoFusion 1.0 — 2024", href: "https://v1.innofusion.tech/" },
  { label: "InnoFusion 2.0 — 2025", href: "https://v2.innofusion.tech/" },
  { label: "InnoFusion 3.0 - 2026", href: "https://www.innofusion.tech/" },
] as const;

export const companions = {
  harry: {
    name: "Harry",
    portrait: "/innofusion/companions/harry.webp",
    line: "Pick your path, then register for the adventure.",
    side: "left",
  },
  hermione: {
    name: "Hermione",
    portrait: "/innofusion/companions/hermione.webp",
    line: "Choose a discipline to unroll its scroll.",
    side: "left",
  },
  ron: {
    name: "Ron",
    portrait: "/innofusion/companions/ron.webp",
    line: "Keep scrolling; the path lights as you go.",
    side: "right",
  },
  dumbledore: {
    name: "Dumbledore",
    portrait: "/innofusion/companions/dumbledore.webp",
    line: "Ready to join? The gates are open.",
    side: "right",
  },
  luna: {
    name: "Luna",
    portrait: "/innofusion/companions/luna.webp",
    line: "Tap a question and the answer appears.",
    side: "right",
  },
  snape: {
    name: "Snape",
    portrait: "/innofusion/companions/snape.webp",
    line: "Read the fine print before you register.",
    side: "right",
  },
} as const;

export type CompanionId = keyof typeof companions;
