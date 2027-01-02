export interface PageSegment {
  pageNumber: number;
  text: string;
}

export interface DocumentChunk {
  chunk_index: number;
  page_start: number | null;
  page_end: number | null;
  section_heading: string | null;
  content: string;
  token_estimate: number;
}

const CHARS_PER_TOKEN = 4;

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / CHARS_PER_TOKEN));
}

function detectHeading(paragraph: string): string | null {
  const firstLine = paragraph.split('\n')[0]?.trim() ?? '';
  if (/^#{1,4}\s+\S/.test(firstLine)) {
    return firstLine.replace(/^#{1,4}\s+/, '').slice(0, 140);
  }
  if (
    firstLine.length >= 3 &&
    firstLine.length <= 90 &&
    !firstLine.endsWith('.') &&
    /^[A-Z0-9][A-Za-z0-9\s:&\-/()]+$/.test(firstLine)
  ) {
    return firstLine;
  }
  return null;
}

/**
 * Splits extracted document pages into overlapping chunks preserving page ranges
 * and section headings for accurate source citations (Technical PRD §9.2).
 */
export function chunkPages(
  pages: readonly PageSegment[],
  options?: { targetTokens?: number; overlapTokens?: number; maxTotalTokens?: number },
): { chunks: DocumentChunk[]; truncated: boolean; totalChars: number } {
  const targetChars = (options?.targetTokens ?? 900) * CHARS_PER_TOKEN;
  const overlapChars = (options?.overlapTokens ?? 100) * CHARS_PER_TOKEN;
  const maxTotalChars = (options?.maxTotalTokens ?? 150_000) * CHARS_PER_TOKEN;

  const chunks: DocumentChunk[] = [];
  let currentHeading: string | null = null;
  let buffer = '';
  let bufPageStart: number | null = null;
  let bufPageEnd: number | null = null;
  let totalChars = 0;
  let truncated = false;

  const flush = () => {
    const trimmed = buffer.trim();
    if (!trimmed) return;
    chunks.push({
      chunk_index: chunks.length,
      page_start: bufPageStart,
      page_end: bufPageEnd,
      section_heading: currentHeading,
      content: trimmed,
      token_estimate: estimateTokens(trimmed),
    });
  };

  for (const page of pages) {
    const paragraphs = page.text
      .replace(/\r\n/g, '\n')
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    for (const para of paragraphs) {
      if (totalChars + para.length > maxTotalChars) {
        truncated = true;
        flush();
        return { chunks, truncated, totalChars };
      }
      totalChars += para.length;

      const heading = detectHeading(para);
      if (heading && !buffer) {
        currentHeading = heading;
      }

      if (buffer && buffer.length + para.length + 2 > targetChars) {
        flush();
        const tail = overlapChars > 0 ? buffer.slice(-overlapChars).trim() : '';
        buffer = tail ? `${tail}\n\n${para}` : para;
        bufPageStart = page.pageNumber;
        bufPageEnd = page.pageNumber;
      } else {
        buffer = buffer ? `${buffer}\n\n${para}` : para;
        if (bufPageStart === null) bufPageStart = page.pageNumber;
        bufPageEnd = page.pageNumber;
      }

      if (heading) currentHeading = heading;
    }
  }

  flush();
  return { chunks, truncated, totalChars };
}
