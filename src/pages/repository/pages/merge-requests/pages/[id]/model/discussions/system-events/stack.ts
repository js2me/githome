import { actionBound, computed, observable } from '@xmob/core';
import { marked } from 'marked';
import type { GitLabNoteDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { VM } from '@/shared/lib/view-models/vm';
import type { GitlabMarkdownScope } from '@/shared/ui/gitlab-markdown/model/vm';

const getPlainAction = (body: string) => {
  const blocks = marked.lexer(body.trim());
  const block = blocks[0];
  if (blocks.length !== 1 || block?.type !== 'paragraph' || !block.tokens) {
    return '';
  }

  const parts: string[] = [];
  for (const token of block.tokens) {
    if (
      (token.type !== 'text' && token.type !== 'escape') ||
      !('text' in token) ||
      typeof token.text !== 'string'
    ) {
      return '';
    }
    parts.push(token.text);
  }
  return parts.join('').replace(/\s+/g, ' ').trim();
};

export class DiscussionSystemEventStackVM extends VM<{
  notes: readonly GitLabNoteDC[];
  markdownScope: GitlabMarkdownScope;
  routine?: true;
}> {
  @observable accessor expanded = false;

  @computed get lastNote() {
    return this.payload.notes.at(-1);
  }

  @computed get action() {
    if (this.payload.routine) return t('discussion.routineEvents');
    return (
      getPlainAction(this.lastNote?.body ?? '') || t('discussion.systemEvents')
    );
  }

  @actionBound setExpanded(expanded: boolean) {
    this.expanded = expanded;
  }
}
