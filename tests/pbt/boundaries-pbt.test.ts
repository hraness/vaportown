import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type { DocPage, SiteMeta } from "@vaportown/contracts";
import { chunkRowsForD1, D1_MAX_BOUND_PARAMS } from "@vaportown/db";
import { renderDocMarkdown, renderLlmsTxt, renderSitemapXml } from "@vaportown/domain";

describe("boundary helpers PBT", () => {
  it("chunkRowsForD1 preserves exact order/elements and never exceeds 100 bound params", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer(), { minLength: 0, maxLength: 400 }),
        fc.integer({ min: 1, max: D1_MAX_BOUND_PARAMS }),
        (rows, columnsPerRow) => {
          const chunks = chunkRowsForD1(rows, columnsPerRow);
          assert.deepEqual(chunks.flat(), rows);
          for (const chunk of chunks) {
            assert.ok(chunk.length > 0, "chunks must never be empty");
            assert.ok(
              chunk.length * columnsPerRow <= D1_MAX_BOUND_PARAMS,
              `chunk exceeded D1 bound param cap: ${chunk.length} * ${columnsPerRow}`,
            );
          }
        },
      ),
      { numRuns: 300 },
    );
  });

  it("docs renderers always escape XML special chars in sitemap and preserve doc metadata", () => {
    const slugArb = fc.stringMatching(/^[a-z0-9-]{1,24}$/);
    const textArb = fc.string({ minLength: 1, maxLength: 80 });

    const site: SiteMeta = {
      name: "VAPOR.TOWN",
      domain: "vapor.town",
      url: "https://vapor.town",
      repoUrl: "https://github.com/vaportown/vaportown",
      tagline: "Verified edge foundation",
      description: "Cloudflare Workers + React",
      licenseLabel: "FSL-1.1-MIT",
    };

    fc.assert(
      fc.property(slugArb, textArb, textArb, (slug, title, description) => {
        const page: DocPage = {
          slug,
          path: `/docs/${slug}`,
          mdPath: `/docs/${slug}.md`,
          navLabel: title,
          group: "Overview",
          title,
          description,
          eyebrow: "01",
          sections: [
            {
              id: "intro",
              heading: title,
              paragraphs: [description],
            },
          ],
        };

        const md = renderDocMarkdown(page, site);
        assert.ok(md.includes(`https://vapor.town/docs/${slug}.md`));

        const llms = renderLlmsTxt([page], site);
        assert.ok(llms.includes(`https://vapor.town/docs/${slug}.md`));

        const xml = renderSitemapXml([page], site, [`/extra?a=1&b=<tag>`]);
        assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
        assert.ok(xml.includes("&amp;b=&lt;tag&gt;"), "XML special chars must be escaped");
        assert.ok(!xml.includes("<tag>"), "raw XML tags must never leak into sitemap");
      }),
      { numRuns: 150 },
    );
  });
});
