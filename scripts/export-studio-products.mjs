// Use the Studio components themselves so GitHub and the product gallery share one design.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { writeFileSync } from "node:fs";
import { VaporBrowserIcon, VaporCanonicalTile, VaporForumIcon } from "../apps/web/src/components/studio/ProductIcons.tsx";

for (const [name, component] of Object.entries({browser: VaporBrowserIcon, vapor: VaporCanonicalTile, forum: VaporForumIcon})) {
  const markup = renderToStaticMarkup(createElement(component, {size: 160}));
  const svg = markup.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
  writeFileSync(new URL(`../apps/web/public/studio-icons/${name}.svg`, import.meta.url), svg + "\n");
}
