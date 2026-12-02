import { isAbsolute } from "node:path";

export interface WorkspaceCleanupRequest {
  cacheDirectory: string;
  expiresBefore: number;
  protectedWorktrees: string[];
}

export interface WorkspaceCleanupResult {
  removed: number;
  failed: number;
  hasMore: boolean;
}

export type WorkspaceCleanupMessage =
  | { ok: true; result: WorkspaceCleanupResult }
  | { ok: false };

export function isWorkspaceCleanupRequest(value: unknown): value is WorkspaceCleanupRequest {
  if (typeof value !== "object" || value === null) return false;
  const input = value as Partial<WorkspaceCleanupRequest>;
  return (
    isAbsolutePath(input.cacheDirectory) &&
    typeof input.expiresBefore === "number" &&
    Number.isSafeInteger(input.expiresBefore) &&
    input.expiresBefore >= 0 &&
    Array.isArray(input.protectedWorktrees) &&
    input.protectedWorktrees.every(isAbsolutePath)
  );
}

function isAbsolutePath(value: unknown): value is string {
  return typeof value === "string" && !value.includes("\0") && isAbsolute(value);
}
