import "@vaportown/mockups/styles.css";
import { MockupStage } from "@vaportown/mockups";
import { AnchorHeading } from "../components/AnchorHeading";
import { VaporIconLab } from "../components/VaporIconLab";

const LAB_ANCHORS = [
  { href: "#incense", label: "Incense Studies" },
  { href: "#workbench", label: "Workbench" },
  { href: "#variations", label: "Seed Variations" },
  { href: "#mockups", label: "Rex & TUI Mockups" },
] as const;

export function LabPage() {
  return (
    <>
      <nav className="panel t-black lab-anchor-bar" aria-label="Lab sections">
        <div className="panel-inner lab-anchor-inner">
          <span className="eyebrow-quiet" style={{ margin: 0 }}>
            /lab
          </span>
          <div className="lab-anchor-links">
            {LAB_ANCHORS.map((item) => (
              <a key={item.href} href={item.href} className="lab-anchor-pill">
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </nav>

      <VaporIconLab />

      <section className="panel t-paper" id="mockups">
        <div className="panel-inner">
          <div className="eyebrow-quiet">
            @vaportown/mockups · 2D + WebGL 3D Stage
          </div>
          <div className="section-head">
            <AnchorHeading id="mockups-stage" as="h2" className="section-title">
              Deterministic Rex &amp; TUI Mockups.
            </AnchorHeading>
            <p className="section-lead">
              Same pure <code>(scenario, timeMs, theme)</code> state drives both
              2D DOM and HiDPI WebGL surfaces.
            </p>
          </div>

          <div
            style={{
              width: "100vw",
              marginLeft: "calc(50% - 50vw)",
              marginRight: "calc(50% - 50vw)",
            }}
          >
            <MockupStage
              initialScenarioId="multi-agent-fleet"
              initialThemeId="tokyo-night"
              initialMode="3d"
              autoPlay
            />
          </div>
        </div>
      </section>
    </>
  );
}
