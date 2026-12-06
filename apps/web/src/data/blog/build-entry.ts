import { renderDocMarkdown, renderLlmsTxt } from "@vaportown/domain";
import { musicLlmsSection } from "../../music-route";
import { DOC_PAGES, SITE_META } from "../docs";
import { DOC_NAV_ITEMS } from "../doc-nav";
import { BLOG_NAV_ITEMS, blogLlmsSection } from "./manifest";
import { POST_AGENT_BROWSERS } from "./post-agent-browsers";
import { POST_REX_AND_VAPOR } from "./post-rex-and-vapor";
import { POST_VAPOR_TRAIL } from "./post-vapor-trail";
import { POST_VERIFICATION } from "./post-verification";

export const BLOG_POSTS = [
  POST_VAPOR_TRAIL,
  POST_VERIFICATION,
  POST_REX_AND_VAPOR,
  POST_AGENT_BROWSERS,
];

export {
  BLOG_NAV_ITEMS,
  DOC_NAV_ITEMS,
  DOC_PAGES,
  SITE_META,
  blogLlmsSection,
  musicLlmsSection,
  renderDocMarkdown,
  renderLlmsTxt,
};
