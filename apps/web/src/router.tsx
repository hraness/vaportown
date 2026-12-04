import {
  Link,
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { AppShell } from "./components/AppShell";
import { Guides } from "./components/Guides";
import { AuthPage } from "./routes/AuthPage";
import { DocsPage } from "./routes/DocsPage";
import { HomePage } from "./routes/HomePage";
import { LabPage } from "./routes/LabPage";

function RootLayout() {
  return (
    <AppShell>
      <Outlet />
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
          Return to the index, browse the documentation, or open the component
          lab.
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
          <Link to="/lab" className="btn">
            Component Lab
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

const labRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/lab",
  component: LabPage,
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

const routeTree = rootRoute.addChildren([
  indexRoute,
  docsIndexRoute,
  docsSlugRoute,
  labRoute,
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
