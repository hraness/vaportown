/** Install commands and shared facts, so every page and guide quotes the same thing. */
export const INSTALL = {
  mac: "curl -fsSL https://raw.githubusercontent.com/vaportown/vapor-mac/main/scripts/install.sh | sh -s -- --with-vapor",
  cli: "curl -fsSL https://raw.githubusercontent.com/vaportown/vapor/main/scripts/install.sh | sh",
  cargo: "cargo install --git https://github.com/vaportown/vapor.git vapor vapord",
  browser:
    "curl -fsSL https://raw.githubusercontent.com/vaportown/vapor-browser/main/scripts/install.sh | sh",
  claudeReset:
    "curl -fsSL https://raw.githubusercontent.com/vaportown/vapor-plugin-claude-reset/main/scripts/install.sh | sh",
} as const;

export const REPOS = {
  vapor: "https://github.com/vaportown/vapor",
  mac: "https://github.com/vaportown/vapor-mac",
  browser: "https://github.com/vaportown/vapor-browser",
  music: "https://github.com/vaportown/vapor-music",
  forum: "https://github.com/vaportown/vapor-forum",
  trail: "https://github.com/vaportown/vapor-trail",
  reset: "https://github.com/vaportown/vapor-plugin-claude-reset",
  diagrams: "https://github.com/vaportown/vapor-diagrams",
} as const;
