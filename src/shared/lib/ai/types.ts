import type { ForgeConnection } from '../../api/forge/connection';
import type { Language } from '../i18n/language';
import type { AiMediaAttachment } from './media';

export type AiTask = 'discuss' | 'search';

export const CODEX_SYSTEM_PROMPT_DEFAULT = 'Answer more simply and concisely';
export const CODEX_SYSTEM_PROMPT_LIMIT = 8000;

export function isCodexSystemPrompt(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= CODEX_SYSTEM_PROMPT_LIMIT &&
    !value.includes('\0')
  );
}

// The App Server catalog can advertise model-specific reasoning levels.
export type CodexReasoningEffort = string;

export function isCodexOption(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9_.:/-]{1,256}$/i.test(value);
}

export interface CodexModelSelection {
  model?: string;
  effort?: CodexReasoningEffort;
}

export interface CodexModel {
  id: string;
  label: string;
  description?: string;
  reasoningEfforts: CodexReasoningEffort[];
  defaultReasoningEffort?: CodexReasoningEffort;
  isDefault?: boolean;
}

export interface CodexStatus {
  installed: boolean;
  loggedIn: boolean;
  version?: string;
  error?: string;
}

export interface AiReviewWorkspace {
  repositoryUrl: string;
  revision: string;
  fetchRef?: string;
  push?: { repositoryUrl: string; branch: string };
  cacheScope: string;
  credentials?: { username: string; token: string };
}

interface AiReviewIdentity {
  connection: ForgeConnection;
  repository: string;
  projectId?: number;
  reviewNumber?: number;
}

export interface AiReviewContext {
  workspace: AiReviewWorkspace;
  reviewUrl: string;
  title: string;
  description?: string;
  baseRevision?: string;
  /** Review identity for checking the selected account and repository. */
  forge?: AiReviewIdentity;
}

export interface AiTurnRequest extends CodexModelSelection {
  task: AiTask;
  requestId: string;
  threadId?: string;
  fullAccess?: true;
  canPublishComment?: boolean;
  canEdit?: boolean;
  canReadPipeline?: boolean;
  canReadDiscussions?: boolean;
  workspace: AiReviewWorkspace;
  systemPrompt: string;
  language: Language;
  question: string;
  context: string;
  attachments?: AiMediaAttachment[];
}

export const AI_REVIEW_COMMENT_LIMIT = 10_000;

export const isAiReviewCommentBody = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= AI_REVIEW_COMMENT_LIMIT &&
  Boolean(value.trim()) &&
  !value.includes('\0') &&
  // A GitLab quick action can mutate the merge request, not just add a note.
  !/^[^\S\r\n]*\//m.test(value);

export type AiReviewCommentResult = 'published' | 'unavailable' | 'failed';

export const AI_PIPELINE_REPORT_LIMIT = 30_000;
export const AI_DISCUSSION_REPORT_LIMIT = 96_000;

export type AiTurnEvent =
  | { requestId: string; type: 'running' }
  | { requestId: string; type: 'delta'; delta: string }
  | { requestId: string; type: 'read-pipeline'; callId: string }
  | { requestId: string; type: 'read-discussions'; callId: string }
  | {
      requestId: string;
      type: 'publish-review-comment';
      callId: string;
      body: string;
    };

export type AiTurnResult =
  | { status: 'ok'; threadId: string; text: string; pushed?: boolean }
  | { status: 'cancelled' }
  | { status: 'error'; stage: 'workspace' | 'codex' };

export interface AiCleanupPreferences {
  enabled: boolean;
  intervalDays: number;
  maxIdleDays: number;
}

export interface AiCleanupSettings extends AiCleanupPreferences {
  lastRunAt?: number;
}

export const AI_CLEANUP_MAX_DAYS = 365;

export const AI_CLEANUP_DEFAULTS: Readonly<AiCleanupPreferences> = {
  enabled: true,
  intervalDays: 5,
  maxIdleDays: 7,
};

export interface GitHomeAiApi {
  status(): Promise<CodexStatus>;
  models(): Promise<CodexModel[]>;
  getCleanupSettings(): Promise<AiCleanupSettings>;
  setCleanupSettings(
    settings: AiCleanupPreferences,
  ): Promise<AiCleanupSettings>;
  run(request: AiTurnRequest): Promise<AiTurnResult>;
  cancel(requestId: string): Promise<void>;
  finishReviewComment?(
    requestId: string,
    callId: string,
    result: AiReviewCommentResult,
  ): Promise<void>;
  finishPipelineRead?(
    requestId: string,
    callId: string,
    report: string | null,
  ): Promise<void>;
  finishDiscussionsRead?(
    requestId: string,
    callId: string,
    report: string | null,
  ): Promise<void>;
  subscribe(listener: (event: AiTurnEvent) => void): () => void;
}

declare global {
  interface Window {
    githomeAi?: GitHomeAiApi;
  }
}
