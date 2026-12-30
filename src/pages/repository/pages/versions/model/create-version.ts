import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import {
  buildGitlabPath,
  gitlabFetch,
  gitlabPost,
} from '@/shared/api/gitlab/client';
import type {
  RepositoryRelease,
  RepositoryTag,
} from '@/shared/api/gitlab/endpoints/versions/contracts';
import { gitlabRestResourceKey } from '@/shared/api/gitlab/queries/core/keys';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { VM } from '@/shared/lib/view-models/vm';
import type { VersionSection } from './version';

interface DialogProps {
  section: VersionSection;
  connection: GitLabConnection;
  projectId: number;
  defaultBranch: string;
  onClose: () => void;
  onCreated: () => void;
}

export interface VersionFields {
  tag: string;
  ref: string;
  name: string;
  description: string;
}

export class CreateVersionVM extends VM<DialogProps> {
  @observableRef accessor draft: VersionFields | undefined;
  @observable accessor prefillFailed = false;
  @observable accessor pending = false;
  @observableRef accessor error: unknown;

  protected willMount() {
    void this.loadDraft();
  }

  get isRelease() {
    return this.payload.section === 'releases';
  }

  readonly bindDialog = (node: HTMLDialogElement | null) => {
    if (node && !node.open) node.showModal();
  };

  readonly bindTagInput = (node: HTMLInputElement | null) => {
    node?.focus();
    node?.select();
  };

  private async loadDraft() {
    const { connection, projectId, defaultBranch } = this.payload;
    const signal = this.unmountSignal;
    const draft: VersionFields = {
      tag: '',
      ref: defaultBranch,
      name: '',
      description: '',
    };
    const path = `/projects/${projectId}/${this.isRelease ? 'releases' : 'repository/tags'}`;
    let failed = false;
    try {
      const response = await gitlabFetch(
        connection,
        buildGitlabPath(path, {
          per_page: 1,
          order_by: this.isRelease ? 'released_at' : 'updated',
          sort: 'desc',
        }),
        signal,
      );
      if (this.isRelease) {
        const [latest] = (await response.json()) as RepositoryRelease[];
        draft.tag = latest?.tag_name ?? '';
        draft.name = latest?.name ?? '';
        draft.description = latest?.description ?? '';
      } else {
        const [latest] = (await response.json()) as RepositoryTag[];
        draft.tag = latest?.name ?? '';
      }
    } catch {
      failed = true;
    }
    if (!signal.aborted) {
      runInAction(() => {
        this.draft = draft;
        this.prefillFailed = failed;
      });
    }
  }

  @actionBound
  async submit(fields: VersionFields) {
    const tag = fields.tag.trim();
    const ref = fields.ref.trim();
    if (this.pending || !tag || (!this.isRelease && !ref)) return;
    this.pending = true;
    this.error = undefined;
    const { connection, projectId, onCreated } = this.payload;
    const signal = this.unmountSignal;
    const tagsPath = `/projects/${projectId}/repository/tags`;
    const releasesPath = `/projects/${projectId}/releases`;

    try {
      if (this.isRelease) {
        await gitlabPost(
          connection,
          releasesPath,
          {
            tag_name: tag,
            name: fields.name.trim() || tag,
            description: fields.description,
            ...(ref ? { ref } : {}),
          },
          signal,
        );
      } else {
        await gitlabPost(
          connection,
          tagsPath,
          {
            tag_name: tag,
            ref,
            ...(fields.description ? { message: fields.description } : {}),
          },
          signal,
        );
      }
      for (const path of [
        tagsPath,
        `${tagsPath}/${encodeURIComponent(tag)}`,
        ...(this.isRelease ? [releasesPath] : []),
      ]) {
        void queryClient.invalidateQueries({
          queryKey: gitlabRestResourceKey(connection, path),
        });
      }
      if (!signal.aborted) onCreated();
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.error = error;
        });
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.pending = false;
        });
    }
  }
}
