/** Install commands and shared facts, so every page and guide quotes the same thing. */
export const INSTALL = {
  mac: "curl -fsSL https://raw.githubusercontent.com/hraness/vapor-mac/main/scripts/install.sh | sh -s -- --with-vapor",
  cli: "curl -fsSL https://raw.githubusercontent.com/hraness/vapor/main/scripts/install.sh | sh",
  cargo: "cargo install --git https://github.com/hraness/vapor.git vapor vapord",
  browser:
    "curl -fsSL https://raw.githubusercontent.com/hraness/vapor-browser/main/scripts/install.sh | sh",
} as const;

export const REPOS = {
  vapor: "https://github.com/hraness/vapor",
  mac: "https://github.com/hraness/vapor-mac",
  browser: "https://github.com/hraness/vapor-browser",
  music: "https://github.com/hraness/vapor-music",
  forum: "https://github.com/hraness/vapor-forum",
  reset: "https://github.com/hraness/vapor-plugin-claude-reset",
} as const;
