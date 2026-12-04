export interface DocTerminalBlock {
  readonly title: string;
  readonly commands: readonly string[];
}

export interface DocCodeBlock {
  readonly title?: string;
  readonly lang: string;
  readonly code: string;
}

export interface DocDiagramBlock {
  readonly title: string;
  readonly chart: string;
}

export interface DocTable {
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface DocSection {
  readonly id: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly markdown?: string;
  readonly bullets?: readonly string[];
  readonly table?: DocTable;
  readonly terminal?: DocTerminalBlock;
  readonly codeBlocks?: readonly DocCodeBlock[];
  readonly diagram?: DocDiagramBlock;
  readonly callout?: string;
}

export interface DocPage {
  readonly slug: string;
  readonly path: string;
  readonly mdPath: string;
  readonly navLabel: string;
  readonly group: "Overview" | "Architecture" | "Verification" | "Operations";
  readonly title: string;
  readonly description: string;
  readonly eyebrow: string;
  readonly sections: readonly DocSection[];
}

export interface SiteMeta {
  readonly name: string;
  readonly domain: string;
  readonly url: string;
  readonly repoUrl: string;
  readonly tagline: string;
  readonly description: string;
  readonly licenseLabel: string;
}
