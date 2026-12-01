import { computed } from 'mobx';
import type {
  DiffHunk,
  ParsedFileDiff,
} from '@/shared/lib/diff/parse-unified-diff';
import { VM } from '@/shared/lib/view-models/vm';
import { FileDiffHighlighting } from '@/shared/ui/git-diff/model/file-git-diff/content/highlighting';
import type { DiscussionDiffLine } from './diff-excerpt';

interface Props {
  path: string;
  lines: readonly DiscussionDiffLine[];
}

const MAX_HIGHLIGHT_CHARS = 20_000;

export class DiscussionDiffSnippetVM extends VM<Props> {
  readonly highlighting = new FileDiffHighlighting({
    parsed: () => this.parsed,
    paths: () => [this.payload.path],
    theme: () => this.globals.stores.theme.syntaxTheme,
  });

  @computed get rows() {
    let previousId = '';
    return this.payload.lines.map((line) => {
      const id =
        line.type === 'no-newline'
          ? `no-newline:${previousId}`
          : `${line.oldLine}:${line.newLine}`;
      previousId = id;
      return { line, id };
    });
  }

  @computed private get parsed(): ParsedFileDiff | null {
    // Keep very long lines readable without sending oversized jobs to Shiki.
    const { lines } = this.payload;
    if (
      lines.reduce((sum, line) => sum + line.text.length, 0) >
      MAX_HIGHLIGHT_CHARS
    )
      return null;

    const hunks: DiffHunk[] = [];
    let current: DiffHunk | undefined;
    let additions = 0;
    let deletions = 0;
    for (const line of lines) {
      if (!current || line.gapBefore) {
        const start = line.newLine ?? 0;
        current = {
          header: '',
          lines: [],
          newStart: start,
          endingNewLine: start,
        };
        hunks.push(current);
      }
      current.lines.push(line);
      if (line.newLine !== null) current.endingNewLine = line.newLine + 1;
      if (line.type === 'add') additions += 1;
      if (line.type === 'delete') deletions += 1;
    }
    return { hunks, additions, deletions };
  }
}
