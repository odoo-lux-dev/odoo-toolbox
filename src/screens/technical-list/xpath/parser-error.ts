export type XmlError =
  | { kind: "unclosed"; tag: string; line: number | null }
  | { kind: "unopened"; tag: string; line: number | null }
  | { kind: "other"; reason: string; line: number | null };

const toNumber = (value: string | undefined) => (value ? Number(value) : null);

/**
 * Chrome: "...error on line 1 at column 9: <reason> Below is a rendering of the page...".
 * Firefox: "XML Parsing Error: <reason> Location: ... Line Number 1, Column 9:<source>".
 */
export const readParserError = (text: string, wrapperTag: string): XmlError => {
  const chrome = /error on line (\d+) at column \d+:\s*(.*?)\s*(?:error on line|Below is|$)/s.exec(
    text,
  );
  const firefox = /XML Parsing Error:\s*(.*?)\s*Location:.*?Line Number (\d+)/s.exec(text);
  const line = toNumber(chrome?.[1] ?? firefox?.[2]);
  const reason = chrome?.[2] ?? firefox?.[1] ?? "";

  const mismatch = /tag mismatch: (\S+) line (\d+) and (\S+)/.exec(reason);
  if (mismatch) {
    const [, opened, openedLine, closed] = mismatch;
    return opened === wrapperTag
      ? { kind: "unopened", tag: closed, line }
      : { kind: "unclosed", tag: opened, line: toNumber(openedLine) };
  }
  const expected = /Expected: <\/([^>]+)>/.exec(reason)?.[1];
  if (expected && expected !== wrapperTag) return { kind: "unclosed", tag: expected, line };
  return { kind: "other", reason: reason.replace(/\.?\s*Expected:.*$/s, ""), line };
};
