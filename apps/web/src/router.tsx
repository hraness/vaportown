import { Suspense, lazy } from "react";
import {
  Link,
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
} from "@tanstack/react-router";
import { AppShell } from "./components/AppShell";
import { Guides } from "./components/Guides";
import { HomePage } from "./routes/HomePage";

const AuthPage = lazy(() =>
  import("./routes/AuthPage").then((m) => ({ default: m.AuthPage })),
);
const BuildlogPage = lazy(() =>
  import("./routes/BuildlogPage").then((m) => ({ default: m.BuildlogPage })),
);
const BlogIndexPage = lazy(() =>
  import("./data/blog").then((m) => ({ default: m.BlogIndexRoutePage })),
);
const BlogPostPage = lazy(() =>
  import("./data/blog").then((m) => ({ default: m.BlogPostRoutePage })),
);
const DocsPage = lazy(() =>
  import("./routes/DocsPage").then((m) => ({ default: m.DocsPage })),
);
const BrowserPage = lazy(() =>
  import("./routes/BrowserPage").then((m) => ({ default: m.BrowserPage })),
);
const HarnessPage = lazy(() =>
  import("./routes/HarnessPage").then((m) => ({ default: m.HarnessPage })),
);
const StudioPage = lazy(() =>
  import("./routes/StudioPage").then((m) => ({ default: m.StudioPage })),
);
const ForumPage = lazy(() =>
  import("./routes/ForumPage").then((m) => ({ default: m.ForumPage })),
);
const ComparePage = lazy(() =>
  import("./routes/ComparePage").then((m) => ({ default: m.ComparePage })),
);
const AppPage = lazy(() =>
  import("./routes/AppPage").then((m) => ({ default: m.AppPage })),
);
const DownloadPage = lazy(() =>
  import("./routes/DownloadPage").then((m) => ({ default: m.DownloadPage })),
);
const PricingPage = lazy(() =>
  import("./routes/PricingPage").then((m) => ({ default: m.PricingPage })),
);
const AccountPage = lazy(() =>
  import("./routes/AccountPage").then((m) => ({ default: m.AccountPage })),
);
const DevicePage = lazy(() =>
  import("./routes/DevicePage").then((m) => ({ default: m.DevicePage })),
);

function RootLayout() {
  return (
    <AppShell>
      <Suspense fallback={null}>
        <Outlet />
      </Suspense>
    </AppShell>
  );
}

function NotFoundView() {
  return (
    <section className="panel t-paper">
      <Guides />
      <div className="panel-inner">
        <div className="meta bottom-rule">
          <span>
            <strong>404 // ROUTE NOT FOUND</strong>
          </span>
          <span>VAPOR.TOWN</span>
        </div>
        <h1 className="docs-title" style={{ marginTop: 20 }}>
          Nothing at this coordinate.
        </h1>
        <p className="docs-desc">
          Return to the index, browse the documentation, or explore Vapor
          Browser.
        </p>
        <div className="cta-row">
          <Link to="/" className="btn btn-primary">
            Back to Index
          </Link>
          <Link
            to="/docs/$slug"
            params={{ slug: "getting-started" }}
            className="btn"
          >
            Read Docs
          </Link>
          <Link to="/browser" className="btn">
            Vapor Browser
          </Link>
        </div>
      </div>
    </section>
  );
}

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFoundView,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: HomePage,
});

const docsIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/docs",
  component: () => <DocsPage slug="getting-started" />,
});

const docsSlugRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/docs/$slug",
  component: function DocsSlugView() {
    const { slug } = docsSlugRoute.useParams();
    return <DocsPage slug={slug} />;
  },
});

const browserRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/browser",
  component: BrowserPage,
});

const vaporBrowserRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vapor-browser",
  beforeLoad: () => {
    throw redirect({ to: "/browser", replace: true });
  },
});

const harnessRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/harness",
  component: HarnessPage,
});

const routerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/router",
  beforeLoad: ({ location }) => {
    const hash = location.hash.replace(/^#/, "");
    throw redirect({ to: "/harness", ...(hash ? { hash } : {}), replace: true });
  },
});

const studioRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/studio",
  component: StudioPage,
});

const labRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/lab",
  beforeLoad: ({ location }) => {
    const hash = location.hash.replace(/^#/, "");
    throw redirect({ to: "/studio", ...(hash ? { hash } : {}), replace: true });
  },
});

const forumRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/forum",
  component: ForumPage,
});

const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/app",
  component: AppPage,
});

const dispatchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/dispatch",
  beforeLoad: ({ location }) => {
    const hash = location.hash.replace(/^#/, "");
    throw redirect({ to: "/app", ...(hash ? { hash } : {}), replace: true });
  },
});

const updatesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/updates",
  beforeLoad: () => {
    throw redirect({ to: "/buildlog", replace: true });
  },
});

const visionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vision",
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true });
  },
});

const changelogRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/changelog",
  beforeLoad: () => {
    throw redirect({ to: "/buildlog", replace: true });
  },
});

const downloadRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/download",
  component: DownloadPage,
});

const buildlogRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/buildlog",
  component: BuildlogPage,
});

const blogIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/blog",
  component: BlogIndexPage,
});

const blogSlugRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/blog/$slug",
  component: function BlogSlugView() {
    const { slug } = blogSlugRoute.useParams();
    return <BlogPostPage slug={slug} />;
  },
});

const authRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/auth",
  component: AuthPage,
});

const authVerifyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/auth/verify",
  component: AuthPage,
});

const pricingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/pricing",
  component: PricingPage,
});

const compareRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/compare",
  component: ComparePage,
});

const accountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/account",
  component: AccountPage,
});

const deviceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/device",
  component: DevicePage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  harnessRoute,
  routerRoute,
  appRoute,
  dispatchRoute,
  studioRoute,
  labRoute,
  forumRoute,
  browserRoute,
  vaporBrowserRoute,
  docsIndexRoute,
  docsSlugRoute,
  blogIndexRoute,
  blogSlugRoute,
  buildlogRoute,
  updatesRoute,
  visionRoute,
  changelogRoute,
  downloadRoute,
  pricingRoute,
  compareRoute,
  accountRoute,
  deviceRoute,
  authRoute,
  authVerifyRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
