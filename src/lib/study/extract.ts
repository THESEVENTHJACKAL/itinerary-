import type { PageSegment } from './chunk';

export interface ExtractionResult {
  pages: PageSegment[];
  pageCount: number;
  charCount: number;
}

export class DocumentExtractionError extends Error {
  constructor(
    message: string,
    public readonly errorCode: 'SCANNED_PDF_UNSUPPORTED' | 'CORRUPT_FILE' | 'UNSUPPORTED_FILE',
  ) {
    super(message);
    this.name = 'DocumentExtractionError';
  }
}

/**
 * Extracts text segments from TXT, PDF, or DOCX bytes.
 * - TXT is parsed directly in pure TypeScript.
 * - PDF/DOCX use optional runtime parsers (`unpdf`, `mammoth`) when installed,
 *   and detect scanned PDFs (low extracted text per page) cleanly.
 */
export async function extractDocumentPages(
  bytes: Uint8Array,
  mimeType: string,
): Promise<ExtractionResult> {
  if (mimeType === 'text/plain') {
    const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes).replace(/\r\n/g, '\n');
    const trimmed = text.trim();
    if (!trimmed) {
      throw new DocumentExtractionError('The TXT file contains no readable text.', 'CORRUPT_FILE');
    }
    return {
      pages: [{ pageNumber: 1, text: trimmed }],
      pageCount: 1,
      charCount: trimmed.length,
    };
  }

  if (mimeType === 'application/pdf') {
    const extracted = await tryExtractPdfText(bytes);
    const totalChars = extracted.pages.reduce((sum, p) => sum + p.text.trim().length, 0);
    const avgChars = extracted.pageCount > 0 ? totalChars / extracted.pageCount : 0;

    if (totalChars < 200 && avgChars < 40) {
      throw new DocumentExtractionError(
        'This PDF appears to be scanned or image-only. Text-based PDFs are required until OCR support is added.',
        'SCANNED_PDF_UNSUPPORTED',
      );
    }

    return {
      pages: extracted.pages,
      pageCount: extracted.pageCount,
      charCount: totalChars,
    };
  }

  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const text = await tryExtractDocxText(bytes);
    const trimmed = text.trim();
    if (!trimmed) {
      throw new DocumentExtractionError(
        'Could not extract readable text from this DOCX file.',
        'CORRUPT_FILE',
      );
    }
    return {
      pages: [{ pageNumber: 1, text: trimmed }],
      pageCount: 1,
      charCount: trimmed.length,
    };
  }

  throw new DocumentExtractionError(
    'Unsupported document format. Please upload PDF, DOCX, or TXT.',
    'UNSUPPORTED_FILE',
  );
}

async function tryExtractPdfText(
  bytes: Uint8Array,
): Promise<{ pages: PageSegment[]; pageCount: number }> {
  try {
    // Dynamic import so builds succeed without native/optional PDF bundles
    const modName = 'unpdf';
    const mod = (await import(/* webpackIgnore: true */ modName)) as {
      extractText?: (data: Uint8Array, options?: { mergePages?: boolean }) => Promise<{
        totalPages: number;
        text: string | string[];
      }>;
    };
    if (typeof mod.extractText === 'function') {
      const result = await mod.extractText(bytes, { mergePages: false });
      const texts = Array.isArray(result.text) ? result.text : [result.text];
      return {
        pageCount: result.totalPages || texts.length,
        pages: texts.map((t, idx) => ({ pageNumber: idx + 1, text: t })),
      };
    }
  } catch {
    // Fall through to lightweight ASCII literal extractor for simple PDFs
  }

  const latin = new TextDecoder('latin1').decode(bytes);
  const literals: string[] = [];
  const matches = latin.match(/\(([^()\\]{3,})\)/g) ?? [];
  for (const m of matches) {
    const inner = m.slice(1, -1).replace(/[^\x20-\x7e\n]/g, ' ').trim();
    if (inner.length >= 3 && /[A-Za-z]/.test(inner)) {
      literals.push(inner);
    }
  }
  const pageMatches = latin.match(/\/Type\s*\/Page\b/g);
  const pageCount = Math.max(1, pageMatches?.length ?? 1);
  return {
    pageCount,
    pages: [{ pageNumber: 1, text: literals.join('\n') }],
  };
}

async function tryExtractDocxText(bytes: Uint8Array): Promise<string> {
  try {
    const modName = 'mammoth';
    const mod = (await import(/* webpackIgnore: true */ modName)) as {
      extractRawText?: (input: { buffer: Buffer }) => Promise<{ value: string }>;
    };
    if (typeof mod.extractRawText === 'function') {
      const result = await mod.extractRawText({ buffer: Buffer.from(bytes) });
      return result.value ?? '';
    }
  } catch {
    // Package not installed in this environment
  }
  throw new DocumentExtractionError(
    'DOCX parsing requires the optional "mammoth" server dependency to be installed.',
    'UNSUPPORTED_FILE',
  );
}
