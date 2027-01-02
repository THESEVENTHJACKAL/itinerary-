import { describe, expect, it } from 'vitest';
import { allocateStudySessions } from './allocator';
import { chunkPages } from './chunk';
import { sanitizeFileName, verifyMagicBytes } from './validate-file';

describe('study file validation', () => {
  it('verifies PDF, DOCX, and TXT magic bytes and rejects mismatched files', () => {
    const pdfBytes = new TextEncoder().encode('%PDF-1.7 sample');
    expect(verifyMagicBytes(pdfBytes, 'application/pdf').valid).toBe(true);
    expect(verifyMagicBytes(new TextEncoder().encode('not a pdf'), 'application/pdf').valid).toBe(
      false,
    );

    const docxBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    expect(
      verifyMagicBytes(
        docxBytes,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ).valid,
    ).toBe(true);

    expect(verifyMagicBytes(new TextEncoder().encode('hello world'), 'text/plain').valid).toBe(true);
    expect(verifyMagicBytes(new Uint8Array([0x68, 0x00, 0x69]), 'text/plain').valid).toBe(false);
  });

  it('sanitizes filenames with path traversal characters', () => {
    expect(sanitizeFileName('../../evil/notes.pdf')).toBe('.._.._evil_notes.pdf');
  });
});

describe('document chunker', () => {
  it('preserves page ranges and section headings', () => {
    const res = chunkPages(
      [
        {
          pageNumber: 1,
          text: '# Chapter 1: Cell Biology\n\nCells are the basic unit of life.',
        },
        {
          pageNumber: 2,
          text: 'Mitochondria generate ATP through oxidative phosphorylation.',
        },
      ],
      { targetTokens: 200, overlapTokens: 20 },
    );

    expect(res.chunks.length).toBeGreaterThanOrEqual(1);
    expect(res.chunks[0]?.page_start).toBe(1);
    expect(res.chunks[0]?.section_heading).toBe('Chapter 1: Cell Biology');
    expect(res.truncated).toBe(false);
  });
});

describe('study plan allocator', () => {
  it('skips completed/unconfirmed topics, splits long topics, and reports deficit', () => {
    const res = allocateStudySessions({
      topics: [
        {
          id: 't1',
          title: 'Organic Chemistry',
          estimated_duration_minutes: 120,
          priority: 'urgent',
          confidence_level: 1,
          status: 'not_started',
          is_user_confirmed: true,
        },
        {
          id: 't2',
          title: 'Completed Topic',
          estimated_duration_minutes: 60,
          priority: 'urgent',
          confidence_level: 1,
          status: 'completed',
          is_user_confirmed: true,
        },
        {
          id: 't3',
          title: 'Unconfirmed Topic',
          estimated_duration_minutes: 60,
          priority: 'high',
          confidence_level: 2,
          status: 'not_started',
          is_user_confirmed: false,
        },
      ],
      freeSlots: [
        {
          start_at: '2027-01-04T09:00:00.000Z', // Monday
          end_at: '2027-01-04T11:30:00.000Z',
          duration_minutes: 150,
        },
      ],
      preferredSessionMinutes: 60,
      dailyCapMinutes: 90,
      availableDays: [1, 2, 3, 4, 5],
      restDays: [],
    });

    expect(res.sessions.length).toBe(2);
    expect(res.total_scheduled_minutes).toBe(90);
    expect(res.deficit_minutes).toBe(30);
    expect(res.unscheduled[0]?.study_topic_id).toBe('t1');
    expect(res.unscheduled[0]?.remaining_minutes).toBe(30);
  });
});
