/**
 * RichText — renders multi-line admin copy with REAL structure instead of
 * one flattened paragraph.
 *
 * The product Description field is authored in a plain textarea. The old
 * panel rendered it as a single <p>, so every line break the admin typed
 * collapsed into a wall of text. This renderer restores the formatting
 * the author typed:
 *
 *   - a BLANK line starts a new paragraph
 *   - a single line break stays a line break (<br/>)
 *   - lines starting with "- ", "• " or "* " become a bullet list
 *   - lines starting with "1. " / "1) " become a numbered list
 *   - "Heading:" style lead-ins simply stay text — authors can also nest
 *     a heading line right above a list (rendered bold, see below)
 *
 * A line that ends with ":" and is followed by list items renders as a
 * bold sub-heading for that list (e.g. "Tasting notes:"), which is how
 * the seeded copy structures every product description.
 *
 * Server component — plain string parsing, no hydration.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = parseBlocks(text ?? "");
  if (blocks.length === 0) return null;
  return (
    <div className={className}>
      {blocks.map((block, index) => (
        <BlockView key={index} block={block} />
      ))}
    </div>
  );
}

/* ------------------------------- parsing -------------------------------- */

type Block =
  | { kind: "p"; lines: string[] }
  | { kind: "ul"; heading?: string; items: string[] }
  | { kind: "ol"; heading?: string; items: string[] };

/**
 * Lead paragraph of a rich-text block — the meta description / JSON-LD
 * form of a structured description (meta tags must stay single-line).
 */
export function leadParagraph(text: string): string {
  return (text ?? "")
    .split(/\r?\n\r?\n/)[0]
    .replace(/\r?\n/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const BULLET = /^\s*(?:[-•*]\s+)(.*)$/;
const NUMBERED = /^\s*(\d{1,2})[.)]\s+(.*)$/;

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  // Current paragraph line-buffer (single \n → <br/> within one paragraph).
  let paragraph: string[] = [];
  // Current list under construction.
  let list: { kind: "ul" | "ol"; items: string[] } | null = null;
  // A "Heading:" line seen directly before the active list.
  let listHeading: string | undefined;

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ kind: "p", lines: paragraph });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list && list.items.length > 0) {
      blocks.push({ kind: list.kind, heading: listHeading, items: list.items });
    }
    list = null;
    listHeading = undefined;
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();

    // Blank line → paragraph/list boundary.
    if (line === "") {
      flushParagraph();
      flushList();
      continue;
    }

    const bullet = BULLET.exec(line);
    if (bullet) {
      flushParagraph();
      // Only flush when SWITCHING list kinds — flushing on a fresh list
      // would also clear listHeading (the "Tasting notes:" lead-in set
      // immediately before the first "- " line must survive).
      if (list && list.kind !== "ul") flushList();
      if (!list) list = { kind: "ul", items: [] };
      list.items.push(bullet[1].trim());
      continue;
    }

    const numbered = NUMBERED.exec(line);
    if (numbered) {
      flushParagraph();
      if (list && list.kind !== "ol") flushList();
      if (!list) list = { kind: "ol", items: [] };
      list.items.push(numbered[2].trim());
      continue;
    }

    // A "Heading:" line immediately followed by list items becomes the
    // list's bold lead-in; anywhere else it is a normal paragraph line.
    if (/:$/.test(line)) {
      flushParagraph();
      flushList();
      listHeading = line.replace(/:$/, "");
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  flushParagraph();
  flushList();
  return blocks;
}

/* ------------------------------ rendering -------------------------------- */

function BlockView({ block }: { block: Block }) {
  if (block.kind === "p") {
    return (
      <p>
        {block.lines.map((line, i) => (
          <span key={i}>
            {i > 0 && <br />}
            {line}
          </span>
        ))}
      </p>
    );
  }

  const ListTag = block.kind === "ul" ? "ul" : "ol";
  return (
    <>
      {block.heading && (
        <p className="pt-1 font-semibold text-foreground">{block.heading}</p>
      )}
      <ListTag
        className={
          block.kind === "ul"
            ? "list-disc space-y-1.5 pl-5 marker:text-violet"
            : "list-decimal space-y-1.5 pl-5 marker:text-violet marker:font-semibold"
        }
      >
        {block.items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ListTag>
    </>
  );
}
