export type InlineSegment =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'code'; value: string };

export interface StructuredCardItem {
  title: string;
  details: Array<{
    label: string;
    points: string[];
  }>;
}

export type ChatBlock =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'bulletList'; items: string[] }
  | { type: 'numberedList'; items: string[] }
  | { type: 'structuredCards'; items: StructuredCardItem[] };

function cleanCellBreaks(raw: string): string[] {
  const normalized = raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(?:b|strong)>/gi, '**')
    .replace(/<\/?[^>]+>/g, '')
    .trim();

  if (!normalized) return [];

  const splitLines = normalized
    .split(/\n+/)
    .flatMap((part) => part.split(/\s*•\s+/))
    .map((s) => s.replace(/^[-*•]\s*/, '').trim())
    .filter(Boolean);

  return splitLines;
}

function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.includes('|');
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  return /^\|?[\s:|-]+\|?$/.test(trimmed);
}

function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

/**
 * Parses inline **bold** and `code` segments safely without HTML injection.
 * Strips stray unmatched markdown asterisks so raw syntax never leaks into the UI.
 */
export function parseInlineSegments(text: string): InlineSegment[] {
  const cleaned = text
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?(?:b|strong)>/gi, '**')
    .replace(/<\/?[^>]+>/g, '');

  const segments: InlineSegment[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      const plain = cleaned.slice(lastIndex, match.index).replace(/\*\*/g, '');
      if (plain) segments.push({ type: 'text', value: plain });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      segments.push({ type: 'bold', value: token.slice(2, -2).trim() });
    } else if (token.startsWith('__') && token.endsWith('__')) {
      segments.push({ type: 'bold', value: token.slice(2, -2).trim() });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      segments.push({ type: 'code', value: token.slice(1, -1).trim() });
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < cleaned.length) {
    const rest = cleaned.slice(lastIndex).replace(/\*\*/g, '');
    if (rest) segments.push({ type: 'text', value: rest });
  }

  return segments.length > 0 ? segments : [{ type: 'text', value: cleaned.replace(/\*\*/g, '') }];
}

/**
 * Converts AI Career Guide responses (including legacy markdown pipe tables,
 * <br> tags, headings, and lists) into clean, readable English UI blocks.
 */
export function parseChatMessageBlocks(raw: string): ChatBlock[] {
  const normalized = raw
    .replace(/\r\n/g, '\n')
    .replace(/<br\s*\/?>/gi, (match, offset, full) => {
      // Preserve <br> inside pipe table rows so the table parser can split points cleanly
      const lineStart = full.lastIndexOf('\n', offset) + 1;
      const lineEndIdx = full.indexOf('\n', offset);
      const currentLine = full.slice(lineStart, lineEndIdx === -1 ? full.length : lineEndIdx).trim();
      return currentLine.startsWith('|') ? match : '\n';
    });

  const lines = normalized.split('\n');
  const blocks: ChatBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();

    if (!line || /^[-*_]{3,}$/.test(line)) {
      i += 1;
      continue;
    }

    // 1. Markdown Pipe Table -> Convert to clean structured cards (no ugly |---| output)
    if (isTableRow(line)) {
      const tableLines: string[] = [];
      while (i < lines.length && (isTableRow(lines[i]) || isTableSeparator(lines[i]))) {
        tableLines.push(lines[i].trim());
        i += 1;
      }

      if (tableLines.length >= 2) {
        const headers = splitTableCells(tableLines[0]).map((h) =>
          h.replace(/\*\*/g, '').replace(/<\/?[^>]+>/g, '').trim()
        );
        const dataRows = tableLines.slice(1).filter((row) => !isTableSeparator(row));
        const cards: StructuredCardItem[] = [];

        for (const row of dataRows) {
          const cells = splitTableCells(row);
          if (cells.length === 0) continue;
          const title = (cells[0] || '')
            .replace(/\*\*/g, '')
            .replace(/<br\s*\/?>/gi, ' ')
            .replace(/<\/?[^>]+>/g, '')
            .trim();

          const details: StructuredCardItem['details'] = [];
          for (let c = 1; c < cells.length; c += 1) {
            const label = headers[c] || `Detail ${c}`;
            const points = cleanCellBreaks(cells[c]);
            if (points.length > 0) {
              details.push({ label, points });
            }
          }

          if (title || details.length > 0) {
            cards.push({ title: title || 'Recommendation', details });
          }
        }

        if (cards.length > 0) {
          blocks.push({ type: 'structuredCards', items: cards });
          continue;
        }
      }
      continue;
    }

    // 2. Markdown Headings (### Title)
    const headingMatch = line.match(/^#{1,6}\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        text: headingMatch[1].replace(/\*\*/g, '').trim(),
      });
      i += 1;
      continue;
    }

    // 3. Bullet list (-, *, •)
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, '').trim());
        i += 1;
      }
      blocks.push({ type: 'bulletList', items });
      continue;
    }

    // 4. Numbered list (1. Step)
    if (/^\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, '').trim());
        i += 1;
      }
      blocks.push({ type: 'numberedList', items });
      continue;
    }

    // 5. Standalone bold line acting as a clean section heading (e.g. **Next Steps:**)
    const boldHeadingMatch = line.match(/^\*\*([^*]{2,90})\*\*:?$/);
    if (boldHeadingMatch) {
      blocks.push({ type: 'heading', text: boldHeadingMatch[1].trim() });
      i += 1;
      continue;
    }

    // 6. Plain paragraph (coalesce consecutive plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !isTableRow(lines[i]) &&
      !/^#{1,6}\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !/^[-*_]{3,}$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    }
  }

  return blocks;
}
