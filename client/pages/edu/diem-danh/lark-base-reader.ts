import {
  LarkBaseParseError,
  parseLarkBaseSnapshot,
  type ParsedLarkBase,
} from '../../../../shared/edu-lark-base.js';

export const MAX_BASE_FILE_BYTES = 25 * 1024 * 1024;

export class LarkBaseFileReadError extends Error {
  constructor(
    readonly code: 'TOO_LARGE' | 'NO_DECOMPRESSION' | 'INVALID_FILE',
    message: string,
  ) {
    super(message);
    this.name = 'LarkBaseFileReadError';
  }
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function gunzipToString(compressed: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new LarkBaseFileReadError(
      'NO_DECOMPRESSION',
      'Browser does not support DecompressionStream("gzip").',
    );
  }
  const stream = new DecompressionStream('gzip');
  const writer = stream.writable.getWriter();
  const writePromise = writer
    .write(compressed as BufferSource)
    .then(() => writer.close());
  const textPromise = new Response(stream.readable).text();
  const [, text] = await Promise.all([writePromise, textPromise]);
  return text;
}

/**
 * Unpack a Lark Base `.base` file completely inside the browser (never uploading unused tables).
 */
export async function readLarkBaseFile(file: File): Promise<ParsedLarkBase> {
  if (file.size > MAX_BASE_FILE_BYTES) {
    throw new LarkBaseFileReadError(
      'TOO_LARGE',
      `File exceeds ${MAX_BASE_FILE_BYTES} bytes.`,
    );
  }

  let outer: unknown;
  try {
    outer = JSON.parse(await file.text());
  } catch {
    throw new LarkBaseFileReadError('INVALID_FILE', 'File is not valid JSON.');
  }

  if (
    typeof outer !== 'object' ||
    outer === null ||
    typeof (outer as Record<string, unknown>).gzipSnapshot !== 'string'
  ) {
    throw new LarkBaseFileReadError(
      'INVALID_FILE',
      'File does not contain a Lark Base gzipSnapshot payload.',
    );
  }

  let snapshot: unknown;
  try {
    const bytes = base64ToUint8Array(
      (outer as { gzipSnapshot: string }).gzipSnapshot,
    );
    const jsonText = await gunzipToString(bytes);
    snapshot = JSON.parse(jsonText);
  } catch (error) {
    if (error instanceof LarkBaseFileReadError) throw error;
    throw new LarkBaseFileReadError(
      'INVALID_FILE',
      'Could not decompress gzipSnapshot inside the .base file.',
    );
  }

  try {
    return parseLarkBaseSnapshot(snapshot);
  } catch (error) {
    if (error instanceof LarkBaseParseError) {
      throw new LarkBaseFileReadError('INVALID_FILE', error.message);
    }
    throw error;
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
