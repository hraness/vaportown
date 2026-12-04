import type { DocPage, SiteMeta } from "@vaportown/contracts";

export const SITE_META: SiteMeta = {
  name: "VAPOR.TOWN",
  domain: "vapor.town",
  url: "https://vapor.town",
  repoUrl: "https://github.com/hraness/vaportown",
  tagline: "Formally Verified Edge Runtime Foundation",
  description:
    "Single-Worker Cloudflare application with Functional Core / Imperative Shell boundaries, TLA+ & Lean 4 auth proofs, deterministic simulation tests, and machine-readable docs.",
  licenseLabel: "FSL-1.1-MIT",
};

export const DOC_GROUPS: readonly DocPage["group"][] = [
  "Overview",
  "Architecture",
  "Verification",
  "Operations",
];

export const DOC_PAGES: readonly DocPage[] = [
  {
    slug: "getting-started",
    path: "/docs/getting-started",
    mdPath: "/docs/getting-started.md",
    navLabel: "Getting Started",
    group: "Overview",
    eyebrow: "01 // OVERVIEW",
    title: "Getting Started",
    description:
      "Boot the vapor.town single-Worker runtime locally in under two seconds with zero Node runtime bloat and strict TypeScript project references.",
    sections: [
      {
        id: "prerequisites",
        heading: "Runtime Prerequisites",
        paragraphs: [
          "vapor.town targets Node 24 LTS for tooling and Cloudflare workerd for production execution. Every workspace package uses native ESM, strict TypeScript project references, and pinned dependency versions.",
          "The web application runs as a single Cloudflare Worker bundled by Vite and @cloudflare/vite-plugin. Static client assets are served from Workers Static Assets while API routes, Markdown docs, /llms.txt, and /sitemap.xml execute at the edge.",
        ],
        table: {
          headers: ["Layer", "Tool / Runtime", "Role"],
          rows: [
            ["Edge Runtime", "Cloudflare Workers (workerd)", "Single Worker + Static Assets"],
            ["Bundler", "Vite 6.3.5 + @cloudflare/vite-plugin", "Sub-2s builds & local workerd dev"],
            ["UI & Routing", "React 19 + TanStack Router", "Typed client routes + Swiss-grid UI"],
            ["Database", "Cloudflare D1 + Drizzle", "Additive SQL migrations & atomic batches"],
            ["Verification", "TLA+ / Lean 4 / fast-check / DST", "Protocol invariants to runtime oracle"],
          ],
        },
      },
      {
        id: "quickstart",
        heading: "Local Development Loop",
        paragraphs: [
          "Install dependencies once at the monorepo root, then launch the Worker dev server. When D1 is not provisioned remotely, the auth runtime automatically falls back to an isolated dev store and returns a preview magic link directly in the response when AUTH_MODE=dev.",
        ],
        terminal: {
          title: "Bootstrap & Run Local Worker",
          commands: [
            "git clone https://github.com/hraness/vaportown.git",
            "cd vaportown",
            "npm ci",
            "npm run dev",
          ],
        },
        callout:
          "Local development requires zero Cloudflare credentials. apps/web/wrangler.jsonc stays strictly dev-safe with placeholder D1 IDs; production bindings are injected only at deploy time.",
      },
      {
        id: "verification-commands",
        heading: "Full Verification Suite",
        paragraphs: [
          "Before opening a pull request, run the full typecheck, unit, property-based, deterministic simulation, and public-repo hygiene checks from the repository root.",
        ],
        terminal: {
          title: "Verify Everything",
          commands: [
            "npm run typecheck",
            "npm run test:all",
            "npm run verify:public",
          ],
        },
      },
    ],
  },
  {
    slug: "architecture",
    path: "/docs/architecture",
    mdPath: "/docs/architecture.md",
    navLabel: "Architecture",
    group: "Architecture",
    eyebrow: "02 // ARCHITECTURE",
    title: "Functional Core & Swarm-Safe Boundaries",
    description:
      "Every package enforces strict dependency direction so pure state transitions stay deterministic, testable without mocks, and safe for parallel multi-agent development.",
    sections: [
      {
        id: "package-graph",
        heading: "Monorepo Package Graph",
        paragraphs: [
          "vapor.town follows the Functional Core / Imperative Shell pattern. Pure domain state transitions live in packages/domain and depend only on frozen interfaces in packages/contracts. No Date.now(), Math.random(), fetch(), or Cloudflare bindings ever enter the core.",
        ],
        table: {
          headers: ["Package", "Owns", "Forbidden Imports"],
          rows: [
            ["packages/contracts", "Frozen types, Result<T, E>, port interfaces", "I/O, Cloudflare, Node built-ins"],
            ["packages/domain", "Pure auth state machine & invariants", "Date.now(), Math.random(), fetch(), DB"],
            ["packages/db", "Drizzle schemas, additive D1 SQL, 100-param chunker", "UI, HTTP handlers"],
            ["packages/adapters", "D1, Email Service, WebCrypto port implementations", "Business policy decisions"],
            ["apps/web", "Single Worker entry, React 19 UI, docs & auth routes", "Direct SQL outside adapters"],
          ],
        },
      },
      {
        id: "cloudflare-primitives",
        heading: "Cloudflare Native Primitives",
        paragraphs: [
          "Instead of layering a Node compatibility server on top of containers, vapor.town maps directly onto Cloudflare's native primitives: Workers Static Assets for the client bundle, D1 for transactional relational state, Durable Objects when serialized per-tenant coordination is needed, and Cloudflare Email Service for outbound magic links.",
        ],
        bullets: [
          "Single Worker routing: run_worker_first intercepts /api/*, /docs/*.md, /llms.txt, and /sitemap.xml before SPA asset fallback.",
          "D1 safety: every bulk write chunks bound parameters under D1's 100-parameter limit and executes inside db.batch().",
          "Zero-secret local mode: AUTH_MODE=dev substitutes an in-memory store and echoes magic-link tokens for local testing.",
        ],
      },
      {
        id: "machine-readable-docs",
        heading: "Dual Human & Agent Documentation",
        paragraphs: [
          "Every documentation page is authored once in typed data (apps/web/src/data/docs.ts) and served in two synchronized formats: an editorial HTML route at /docs/:slug and clean raw Markdown at /docs/:slug.md, indexed by /llms.txt and /sitemap.xml.",
        ],
        terminal: {
          title: "Fetch Machine-Readable Endpoints",
          commands: [
            "curl -s https://vapor.town/llms.txt",
            "curl -s https://vapor.town/docs/architecture.md",
            "curl -s https://vapor.town/api/health",
          ],
        },
      },
    ],
  },
  {
    slug: "verification",
    path: "/docs/verification",
    mdPath: "/docs/verification.md",
    navLabel: "Verification Pyramid",
    group: "Verification",
    eyebrow: "03 // VERIFICATION",
    title: "TLA+ to Runtime Verification Pyramid",
    description:
      "Five stacked verification layers prove protocol safety, algebraic invariants, seeded fault tolerance, and real workerd integration.",
    sections: [
      {
        id: "five-layers",
        heading: "The Five Verification Layers",
        paragraphs: [
          "Unit tests alone miss subtle concurrency and replay bugs in authentication protocols. vapor.town stacks formal methods with randomized execution so every state transition is checked from specification down to SQL.",
        ],
        table: {
          headers: ["Layer", "Tooling", "What It Proves"],
          rows: [
            ["01. Protocol Model", "TLA+ / TLC (specs/tla/AuthProtocol.tla)", "Single-use tokens, monotonic passkey counters, no revoked session access"],
            ["02. Algebraic Proofs", "Lean 4, zero Mathlib (specs/lean/)", "Machine-checked theorems + executable JSON reference oracle"],
            ["03. Property Tests", "fast-check (tests/pbt/)", "Differential equivalence between TypeScript domain and Lean oracle"],
            ["04. Deterministic Sim", "Seeded DST harness (tests/dst/)", "Clock skew, duplicate deliveries, retries, and fault injection with replayable seeds"],
            ["05. Integration", "Miniflare / workerd (tests/integration/)", "Real D1 SQL atomicity, Worker routing, cookies, and Markdown endpoints"],
          ],
        },
      },
      {
        id: "replayable-dst",
        heading: "Replayable Deterministic Simulation",
        paragraphs: [
          "Because the domain layer injects ClockPort, RngPort, and CryptoPort, the simulation harness drives thousands of concurrent auth timelines with a single 32-bit seed. Any counterexample prints its exact seed for instant local reproduction.",
        ],
        terminal: {
          title: "Run Formal & Randomized Checks",
          commands: [
            "npm run spec:tla",
            "npm run spec:lean",
            "npm run test:pbt",
            "DST_SEED=424242 npm run test:dst",
            "npm run test:integration",
          ],
        },
        callout:
          "The Lean 4 package intentionally avoids Mathlib so lake build completes in seconds on standard CI runners.",
      },
    ],
  },
  {
    slug: "auth",
    path: "/docs/auth",
    mdPath: "/docs/auth.md",
    navLabel: "Auth State Machine",
    group: "Architecture",
    eyebrow: "04 // AUTHENTICATION",
    title: "Passwordless Magic Links & Passkeys",
    description:
      "A formally modeled authentication state machine powered by Cloudflare Email Service, SHA-256 hashed single-use tokens, and replay-proof WebAuthn passkey counters.",
    sections: [
      {
        id: "invariants",
        heading: "Core Security Invariants",
        paragraphs: [
          "The auth state machine in packages/contracts/src/auth.ts mirrors AuthProtocol.tla and VaporTown/Auth.lean 1:1. Every mutation is expressed as an explicit AuthCommand.",
        ],
        bullets: [
          "Tokens are never stored in plaintext: only SHA-256 hashes (tokenHash) persist in D1.",
          "Single-use atomic consumption: consumeMagicLinkAtomic verifies non-expiration and consumedAtMs === null in one statement.",
          "Sliding window rate limits: default policy caps magic-link requests at 5 per 10-minute window per normalized email.",
          "Strict monotonic passkey counters: VerifyPasskey rejects any assertion whose nextCounter <= current counter (PASSKEY_COUNTER_REPLAY).",
          "Explicit session rotation & revocation: revoked sessions cannot be revived or rotated.",
        ],
      },
      {
        id: "api-surface",
        heading: "HTTP API Surface",
        paragraphs: [
          "All auth endpoints are served directly by apps/web/src/worker.ts under /api/auth/* with HttpOnly, SameSite=Lax session cookies.",
        ],
        table: {
          headers: ["Endpoint", "Method", "Behavior"],
          rows: [
            ["/api/auth/magic-link", "POST", "Validates email, enforces rate limit, dispatches email (or returns dev preview link)"],
            ["/api/auth/verify", "GET / POST", "Atomically consumes token hash, creates/loads account, mints session cookie"],
            ["/api/auth/session", "GET", "Returns active session, account record, and registered passkeys"],
            ["/api/auth/logout", "POST", "Revokes current session and clears the session cookie"],
            ["/api/auth/passkey/register", "POST", "Registers a passkey credential against the authenticated account"],
            ["/api/auth/passkey/verify", "POST", "Verifies monotonic signature counter and mints a fresh session"],
          ],
        },
      },
      {
        id: "test-locally",
        heading: "Testing Auth Locally",
        paragraphs: [
          "Visit /auth in local dev mode (AUTH_MODE=dev) or drive the JSON endpoints directly with curl. Dev mode returns devPreview.verifyUrl so you can verify the complete flow without configuring outbound SMTP.",
        ],
        terminal: {
          title: "Exercise Magic Link Flow",
          commands: [
            "curl -s -X POST http://localhost:5173/api/auth/magic-link \\",
            "  -H 'content-type: application/json' \\",
            "  -d '{\"email\":\"operator@vapor.town\"}'",
          ],
        },
      },
    ],
  },
  {
    slug: "deployment",
    path: "/docs/deployment",
    mdPath: "/docs/deployment.md",
    navLabel: "Deployment & Hygiene",
    group: "Operations",
    eyebrow: "05 // OPERATIONS",
    title: "Public Repo Hardening & Gated Deploys",
    description:
      "FSL-1.1-MIT licensing, zero committed Cloudflare IDs, Vercel registrar to Cloudflare DNS cutover, and SHA-pinned workflow_run deployments.",
    sections: [
      {
        id: "public-hygiene",
        heading: "Public Repository Hygiene",
        paragraphs: [
          "hraness/vaportown is engineered to stay public from day one without leaking infrastructure identifiers or credentials. npm run verify:public scans the tracked tree on every pull request.",
        ],
        bullets: [
          "License: Functional Source License, Version 1.1, MIT Future License (FSL-1.1-MIT).",
          "No committed Cloudflare account IDs, D1 database UUIDs, R2 bucket secrets, or API tokens.",
          "All third-party GitHub Actions are pinned to full 40-character commit SHAs with persist-credentials: false.",
          "Deployments run exclusively via gated workflow_run after CI passes on main, injecting production D1 IDs from GitHub Environment variables via scripts/deploy.mjs.",
        ],
      },
      {
        id: "dns-cutover",
        heading: "Domain & DNS Architecture",
        paragraphs: [
          "vapor.town uses Vercel as the domain registrar while delegating authoritative DNS nameservers to Cloudflare. That unlocks proxied Worker Custom Domains, Cloudflare Email Routing/Service DNS records (SPF, DKIM, DMARC), and automatic edge TLS.",
        ],
        table: {
          headers: ["Component", "Provider / Mechanism", "Notes"],
          rows: [
            ["Registrar", "Vercel Domains", "Custom nameservers pointed to Cloudflare NS pair"],
            ["Authoritative DNS", "Cloudflare DNS", "Custom Domain route attached to vaportown Worker"],
            ["Outbound Auth Email", "Cloudflare Email Service", "Bound as SEND_EMAIL in production Worker config"],
            ["Deploy Gate", "GitHub Actions workflow_run", "Runs scripts/deploy.mjs --preflight then wrangler deploy"],
          ],
        },
      },
      {
        id: "preflight",
        heading: "Preflight & Production Deploy",
        paragraphs: [
          "Run the preflight check locally or in CI to confirm required environment variables, migration ordering, and bundle integrity before touching production.",
        ],
        terminal: {
          title: "Preflight & Hygiene Verification",
          commands: [
            "npm run verify:public",
            "npm run build",
            "npm run deploy:preflight",
          ],
        },
      },
    ],
  },
];

export function getDocBySlug(slug: string): DocPage | undefined {
  return DOC_PAGES.find((doc) => doc.slug === slug);
}

export function getAdjacentDocs(slug: string): {
  readonly prev: DocPage | null;
  readonly next: DocPage | null;
} {
  const index = DOC_PAGES.findIndex((doc) => doc.slug === slug);
  if (index === -1) {
    return { prev: null, next: null };
  }
  return {
    prev: index > 0 ? (DOC_PAGES[index - 1] ?? null) : null,
    next: index < DOC_PAGES.length - 1 ? (DOC_PAGES[index + 1] ?? null) : null,
  };
}

export function renderDocMarkdown(doc: DocPage): string {
  const lines: string[] = [
    `# ${doc.title}`,
    "",
    `> ${doc.description}`,
    "",
    `- Group: ${doc.group}`,
    `- HTML: ${SITE_META.url}${doc.path}`,
    `- Markdown: ${SITE_META.url}${doc.mdPath}`,
    `- Index: ${SITE_META.url}/llms.txt`,
    "",
  ];

  for (const section of doc.sections) {
    lines.push(`## ${section.heading}`, "");
    for (const p of section.paragraphs) {
      lines.push(p, "");
    }
    if (section.bullets && section.bullets.length > 0) {
      for (const b of section.bullets) {
        lines.push(`- ${b}`);
      }
      lines.push("");
    }
    if (section.table) {
      const headerRow = `| ${section.table.headers.join(" | ")} |`;
      const sepRow = `| ${section.table.headers.map(() => "---").join(" | ")} |`;
      lines.push(headerRow, sepRow);
      for (const row of section.table.rows) {
        lines.push(`| ${row.join(" | ")} |`);
      }
      lines.push("");
    }
    if (section.terminal) {
      lines.push(`### ${section.terminal.title}`, "", "```bash");
      for (const cmd of section.terminal.commands) {
        lines.push(cmd);
      }
      lines.push("```", "");
    }
    if (section.callout) {
      lines.push(`> **Note:** ${section.callout}`, "");
    }
  }

  return lines.join("\n");
}

export function renderLlmsTxt(origin: string = SITE_META.url): string {
  const base = origin.replace(/\/+$/, "");
  const lines: string[] = [
    `# ${SITE_META.name}`,
    "",
    `> ${SITE_META.description}`,
    "",
    `- Site: ${base}`,
    `- Repository: ${SITE_META.repoUrl}`,
    `- License: ${SITE_META.licenseLabel}`,
    `- Health: ${base}/api/health`,
    "",
    "## Documentation (Raw Markdown)",
    "",
  ];

  for (const group of DOC_GROUPS) {
    const groupDocs = DOC_PAGES.filter((d) => d.group === group);
    if (groupDocs.length === 0) continue;
    lines.push(`### ${group}`, "");
    for (const doc of groupDocs) {
      lines.push(`- [${doc.title}](${base}${doc.mdPath}): ${doc.description}`);
    }
    lines.push("");
  }

  lines.push(
    "## Interactive Routes",
    "",
    `- [Landing](${base}/): Swiss-grid architectural overview and quickstart`,
    `- [Docs](${base}/docs): Interactive documentation portal`,
    `- [Auth](${base}/auth): Magic Link and Passkey verification console`,
    "",
  );

  return lines.join("\n");
}

export function renderSitemapXml(origin: string = SITE_META.url): string {
  const base = origin.replace(/\/+$/, "");
  const urls = [
    `${base}/`,
    `${base}/docs`,
    `${base}/auth`,
    `${base}/llms.txt`,
    ...DOC_PAGES.flatMap((doc) => [`${base}${doc.path}`, `${base}${doc.mdPath}`]),
  ];

  const entries = urls
    .map((loc) => `  <url>\n    <loc>${loc}</loc>\n  </url>`)
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entries,
    "</urlset>",
    "",
  ].join("\n");
}
