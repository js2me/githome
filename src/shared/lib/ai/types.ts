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
  cacheScope: string;
  credentials?: { username: string; token: string };
}

export interface AiReviewContext {
  workspace: AiReviewWorkspace;
  reviewUrl: string;
  title: string;
  description?: string;
  baseRevision?: string;
}

export interface AiTurnRequest {
  requestId: string;
  threadId?: string;
  workspace: AiReviewWorkspace;
  question: string;
  context: string;
}

export type AiTurnEvent =
  | { requestId: string; type: 'running' }
  | { requestId: string; type: 'delta'; delta: string };

export type AiTurnResult =
  | { status: 'ok'; threadId: string; text: string }
  | { status: 'cancelled' }
  | { status: 'error'; stage: 'workspace' | 'codex' };

export interface GitHomeAiApi {
  status(): Promise<CodexStatus>;
  run(request: AiTurnRequest): Promise<AiTurnResult>;
  cancel(requestId: string): Promise<void>;
  subscribe(listener: (event: AiTurnEvent) => void): () => void;
}

declare global {
  interface Window {
    githomeAi?: GitHomeAiApi;
  }
}
