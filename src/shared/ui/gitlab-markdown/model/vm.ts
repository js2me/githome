import { onlineManager } from '@tanstack/query-core';
import { actionBound, observable, reaction, runInAction } from '@xmob/core';
import DOMPurify from 'dompurify';
import { queryClient } from 'mobx-tanstack-query/preset';
import { createRef } from 'yummies/mobx';
import { gitlabApi } from '@/shared/api/gitlab';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { hydrateGitlabImages } from '@/shared/lib/gitlab/markdown/hydrate-gitlab-images';
import { hydrateGitlabVideos } from '@/shared/lib/gitlab/markdown/hydrate-gitlab-videos';
import {
  hydrateRepositoryLinks,
  scrollToMarkdownAnchor,
} from '@/shared/lib/gitlab/markdown/links/repository-links';
import {
  type RepositoryMarkdownFile,
  repositoryPaths,
} from '@/shared/lib/gitlab/markdown/links/repository-paths';
import { hydrateGitlabUserLinks } from '@/shared/lib/gitlab/markdown/links/user-links';
import {
  postProcessGitLabHtml,
  sanitizeGitlabCodeBlocks,
} from '@/shared/lib/gitlab/markdown/post-process-html';
import { renderMermaidDiagrams } from '@/shared/lib/markdown/mermaid/render-diagrams';
import { enhanceMarkdownCodeBlocks } from '@/shared/lib/syntax-highlight/rendering/enhance-markdown-code-blocks';
import { VM } from '@/shared/lib/view-models/vm';

export interface GitlabMarkdownScope {
  connection: GitLabConnection | null;
  projectPath: string;
  projectId: number;
}

export interface GitlabMarkdownPayload extends GitlabMarkdownScope {
  text: string;
  className?: string;
  italic?: boolean;
  anchor?: string;
  repositoryFile?: RepositoryMarkdownFile;
}

export class GitlabMarkdownVM extends VM<GitlabMarkdownPayload> {
  @observable accessor html: string | null = null;
  @observable accessor hasError = false;

  readonly container = createRef<HTMLDivElement>();
  private releaseRender?: () => void;

  get hasScope(): boolean {
    const { connection, projectPath, projectId } = this.payload;
    return Boolean(connection && projectPath && projectId);
  }

  private get cacheKey(): string | null {
    if (!this.hasScope || !this.payload.text.trim()) {
      return null;
    }

    return JSON.stringify([
      ...gitlabConnectionKey(this.payload.connection!),
      this.payload.projectPath,
      this.payload.text,
    ]);
  }

  willMount() {
    this.unmountSignal.addEventListener('abort', () => this.releaseRender?.(), {
      once: true,
    });
    reaction(
      () => ({
        text: this.payload.text,
        hasScope: this.hasScope,
        cacheKey: this.cacheKey,
      }),
      () => {
        this.syncFromCacheOrFetch();
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );

    reaction(
      () => ({
        html: this.html,
        hasScope: this.hasScope,
        connection: this.payload.connection,
        repositoryFile: this.payload.repositoryFile,
        isDark: this.globals.stores.theme.isDark,
        container: this.container.current,
      }),
      () => {
        this.releaseRender?.();
        this.releaseRender = undefined;
        const container = this.container.current;
        const connection = this.payload.connection;
        const html = this.html;

        if (html === null || !container || !this.hasScope || !connection) {
          return;
        }

        const fragment = DOMPurify.sanitize(html, {
          USE_PROFILES: { html: true },
          ADD_ATTR: ['target'],
          RETURN_DOM_FRAGMENT: true,
        });
        const { repositoryFile, projectPath, projectId, text } = this.payload;
        const paths =
          repositoryFile &&
          repositoryPaths(
            text,
            connection.gitlabUrl,
            projectPath,
            repositoryFile,
          );
        const cleanupImages = hydrateGitlabImages(
          fragment,
          connection,
          this.payload,
          paths,
        );
        const cleanupVideos = hydrateGitlabVideos(
          fragment,
          connection,
          this.payload,
        );
        hydrateGitlabUserLinks(fragment, connection);
        if (paths)
          hydrateRepositoryLinks(fragment, connection, projectId, paths);
        container.replaceChildren(fragment);

        const controller = new AbortController();
        const { signal } = controller;
        const theme = this.globals.stores.theme.syntaxTheme;
        const isDark = this.globals.stores.theme.isDark;

        const frame = requestAnimationFrame(() => {
          if (
            signal.aborted ||
            this.container.current !== container ||
            this.html !== html
          ) {
            return;
          }

          renderMermaidDiagrams(container, isDark, signal);
          if (this.payload.anchor)
            scrollToMarkdownAnchor(container, this.payload.anchor);
          void enhanceMarkdownCodeBlocks(container, theme, signal).catch(() => {
            if (!signal.aborted && this.container.current === container) {
              for (const pre of container.querySelectorAll('pre')) {
                pre.classList.add('gitlab-markdown-plain-code');
              }
            }
          });
        });

        this.releaseRender = () => {
          controller.abort();
          cancelAnimationFrame(frame);
          cleanupImages();
          cleanupVideos?.();
        };
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );
    reaction(
      () => this.payload.anchor,
      (anchor) => {
        const container = this.container.current;
        if (container && anchor) scrollToMarkdownAnchor(container, anchor);
      },
      { signal: this.unmountSignal },
    );
  }

  @actionBound
  private syncFromCacheOrFetch() {
    const text = this.payload.text;

    if (!text.trim()) {
      this.html = '';
      this.hasError = false;
      return;
    }

    if (!this.hasScope) {
      this.html = null;
      this.hasError = false;
      return;
    }

    const cacheKey = this.cacheKey!;
    this.html = null;
    this.hasError = !onlineManager.isOnline();
    void this.fetchMarkdown(cacheKey);
  }

  private async fetchMarkdown(cacheKey: string) {
    const { connection, projectPath, text } = this.payload;
    if (!connection) {
      return;
    }

    const signal = this.unmountSignal;

    try {
      const processedHtml = await queryClient.ensureQueryData({
        queryKey: [
          'gitlab-markdown',
          ...gitlabConnectionKey(connection),
          projectPath,
          text,
        ],
        queryFn: async ({ signal }) => {
          const html = await gitlabApi.renderMarkdown(connection, {
            text,
            projectPath,
            signal,
          });
          return sanitizeGitlabCodeBlocks(
            postProcessGitLabHtml(html, connection),
          );
        },
      });

      if (signal.aborted || cacheKey !== this.cacheKey) {
        return;
      }

      runInAction(() => {
        if (cacheKey !== this.cacheKey) {
          return;
        }

        this.html = processedHtml;
        this.hasError = false;
      });
    } catch {
      if (signal.aborted || cacheKey !== this.cacheKey) {
        return;
      }

      runInAction(() => {
        if (cacheKey !== this.cacheKey) {
          return;
        }

        this.hasError = true;
      });
    }
  }
}
