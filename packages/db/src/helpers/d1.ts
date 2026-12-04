export const D1_MAX_BOUND_PARAMS = 100;

/**
 * Splits rows into batches such that no single D1 statement exceeds
 * Cloudflare D1's hard limit of 100 bound parameters per query.
 */
export function chunkRowsForD1<T>(
  rows: readonly T[],
  columnsPerRow: number,
): T[][] {
  if (
    !Number.isInteger(columnsPerRow) ||
    columnsPerRow <= 0 ||
    columnsPerRow > D1_MAX_BOUND_PARAMS
  ) {
    throw new RangeError(
      `columnsPerRow must be an integer between 1 and ${D1_MAX_BOUND_PARAMS}; received ${String(columnsPerRow)}`,
    );
  }

  if (rows.length === 0) {
    return [];
  }

  const maxRowsPerChunk = Math.floor(D1_MAX_BOUND_PARAMS / columnsPerRow);
  const chunks: T[][] = [];

  for (let offset = 0; offset < rows.length; offset += maxRowsPerChunk) {
    chunks.push(rows.slice(offset, offset + maxRowsPerChunk));
  }

  return chunks;
}

export interface D1MetaLike {
  readonly changes?: number;
  readonly last_row_id?: number;
  readonly rows_read?: number;
  readonly rows_written?: number;
  readonly duration?: number;
  readonly size_after?: number;
  readonly changed_db?: boolean;
}

export interface D1ResultLike<T = Record<string, unknown>> {
  readonly results: T[];
  readonly success: boolean;
  readonly meta: D1MetaLike;
  readonly error?: string;
}

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<D1ResultLike<T>>;
  all<T = Record<string, unknown>>(): Promise<D1ResultLike<T>>;
  raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[]>;
}

export interface D1ExecResultLike {
  readonly count: number;
  readonly duration: number;
}

/**
 * Minimal structural subset of Cloudflare's D1Database so `@vaportown/db`
 * and `@vaportown/adapters` typecheck cleanly without `@cloudflare/workers-types`.
 */
export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch<T = unknown>(
    statements: readonly D1PreparedStatementLike[],
  ): Promise<D1ResultLike<T>[]>;
  exec?(query: string): Promise<D1ExecResultLike>;
}
