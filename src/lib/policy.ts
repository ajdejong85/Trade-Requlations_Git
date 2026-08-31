export type ExtractedClause = {
  number: string;
  text: string;
  requiresControl: boolean;
};

const CLAUSE_RE =
  /(?:^|\n)\s*(?:(?:must|shall)\b|(\d+[.)]\s+)|(?:section|clause)\s+\d+)/i;

export function extractClauses(text: string): ExtractedClause[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const clauses: ExtractedClause[] = [];
  let n = 1;
  for (const line of lines) {
    const numbered = line.match(/^(\d+[.)]|[A-Z]\.|Section\s+\d+)\s+(.*)$/i);
    const modal = /(?:^|[.]\s+)(must|shall)\b/i.test(line);
    if (numbered || modal || CLAUSE_RE.test(line)) {
      const textBody = numbered ? numbered[2] : line;
      if (textBody.length < 12) continue;
      clauses.push({
        number: numbered ? numbered[1].replace(/[.)]$/, "") : String(n),
        text: textBody.replace(/^(must|shall)\s+/i, (m) => m),
        requiresControl: /must|shall/i.test(line),
      });
      n += 1;
    }
  }
  return clauses;
}

export function extractControls(text: string): { title: string; text: string }[] {
  const blocks = text.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const controls: { title: string; text: string }[] = [];
  for (const block of blocks) {
    const lines = block.split(/\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    const title = lines[0].replace(/^#+\s*/, "").replace(/^\d+[.)]\s*/, "");
    controls.push({ title: title.slice(0, 120), text: lines.slice(1).join(" ") || title });
  }
  return controls;
}

function tokens(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3 && !["must", "shall", "this", "that", "with", "from", "have"].includes(w)),
  );
}

export function alignmentFor(clause: string, controlText: string): "aligned" | "partial" | "missing" {
  const a = tokens(clause);
  const b = tokens(controlText);
  if (a.size === 0) return "missing";
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  const score = inter / a.size;
  if (score >= 0.35) return "aligned";
  if (score >= 0.15) return "partial";
  return "missing";
}

export function bestAlignment(
  clause: string,
  controls: { title: string; text: string }[],
): { alignment: "aligned" | "partial" | "missing"; controlIndex: number | null } {
  let best: "aligned" | "partial" | "missing" = "missing";
  let bestIdx: number | null = null;
  const rank = { missing: 0, partial: 1, aligned: 2 };
  controls.forEach((c, i) => {
    const a = alignmentFor(clause, `${c.title} ${c.text}`);
    if (rank[a] > rank[best]) {
      best = a;
      bestIdx = i;
    }
  });
  return { alignment: best, controlIndex: bestIdx };
}
