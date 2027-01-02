import { ALLOWED_STUDY_MIME_TYPES } from './schemas';

export const DEFAULT_MAX_DOC_SIZE_BYTES = 20 * 1024 * 1024; // 20 MiB
export const DEFAULT_MAX_DOCS_PER_PROJECT = 10;
export const DEFAULT_MAX_PROJECT_STORAGE_BYTES = 100 * 1024 * 1024; // 100 MiB

export function getStudyLimits() {
  return {
    maxDocSizeBytes: Number(process.env.MAX_DOC_SIZE_BYTES) || DEFAULT_MAX_DOC_SIZE_BYTES,
    maxDocsPerProject: Number(process.env.MAX_DOCS_PER_PROJECT) || DEFAULT_MAX_DOCS_PER_PROJECT,
    maxProjectStorageBytes:
      Number(process.env.MAX_PROJECT_STORAGE_BYTES) || DEFAULT_MAX_PROJECT_STORAGE_BYTES,
  };
}

/** Strips path separators and control characters from user-supplied filenames. */
export function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .replace(/[/\\]/g, '_')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  return (cleaned || 'document').slice(0, 255);
}

export function extensionForMime(mimeType: string): 'pdf' | 'docx' | 'txt' | null {
  switch (mimeType) {
    case 'application/pdf':
      return 'pdf';
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      return 'docx';
    case 'text/plain':
      return 'txt';
    default:
      return null;
  }
}

export function isAllowedMimeType(mimeType: string): boolean {
  return ALLOWED_STUDY_MIME_TYPES.has(mimeType);
}

export interface MagicByteCheckResult {
  valid: boolean;
  errorCode?: 'UNSUPPORTED_FILE' | 'CORRUPT_FILE';
  message?: string;
}

/**
 * Verifies file contents match the declared MIME type via magic bytes (Technical PRD §5.3).
 */
export function verifyMagicBytes(bytes: Uint8Array, mimeType: string): MagicByteCheckResult {
  if (bytes.length === 0) {
    return { valid: false, errorCode: 'CORRUPT_FILE', message: 'The uploaded file is empty.' };
  }

  if (mimeType === 'application/pdf') {
    const header = new TextDecoder('ascii').decode(bytes.slice(0, 5));
    if (header !== '%PDF-') {
      return {
        valid: false,
        errorCode: 'UNSUPPORTED_FILE',
        message: 'File content does not match a valid PDF document.',
      };
    }
    return { valid: true };
  }

  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    // DOCX files are ZIP archives starting with PK\x03\x04
    const isZip =
      bytes.length >= 4 &&
      bytes[0] === 0x50 &&
      bytes[1] === 0x4b &&
      bytes[2] === 0x03 &&
      bytes[3] === 0x04;
    if (!isZip) {
      return {
        valid: false,
        errorCode: 'UNSUPPORTED_FILE',
        message: 'File content does not match a valid DOCX archive.',
      };
    }
    return { valid: true };
  }

  if (mimeType === 'text/plain') {
    // Reject binary files containing NUL bytes
    const sampleLen = Math.min(bytes.length, 8192);
    for (let i = 0; i < sampleLen; i++) {
      if (bytes[i] === 0x00) {
        return {
          valid: false,
          errorCode: 'UNSUPPORTED_FILE',
          message: 'TXT file appears to contain binary data.',
        };
      }
    }
    return { valid: true };
  }

  return {
    valid: false,
    errorCode: 'UNSUPPORTED_FILE',
    message: 'Only PDF, DOCX, and TXT files are currently supported.',
  };
}
