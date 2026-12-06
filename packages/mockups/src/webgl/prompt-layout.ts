/** Preserve hard breaks and spaces, wrapping at word boundaries when possible. */
export function wrapPrompt(text: string, maxWidth: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r\n?|\n/)) {
    let line = "";
    let separator = "";
    for (const token of paragraph.match(/\s+|\S+/gu) ?? []) {
      if (/^\s/u.test(token)) {
        separator = token;
        continue;
      }
      if (measure(line + separator + token) <= maxWidth) {
        line += separator + token;
      } else {
        if (line) lines.push(line);
        line = "";
        for (const character of token) {
          if (line && measure(line + character) > maxWidth) {
            lines.push(line);
            line = "";
          }
          line += character;
        }
      }
      separator = "";
    }
    if (measure(line + separator) <= maxWidth) line += separator;
    lines.push(line);
  }
  return lines;
}
