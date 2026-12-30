import { createMemo } from 'solid-js';
import { CodeCommit } from '@/shared/lib/solid/icons';
import { commitParts } from '../../../model/list';

export function CommitLine(props: { text: string }) {
  const parts = createMemo(() => commitParts(props.text));
  return (
    <div class="git-commit">
      <CodeCommit
        className="size-4 shrink-0 text-fg-muted"
        aria-hidden="true"
      />
      <div>
        <p>{parts().subject}</p>
        <div class="git-subline">
          <code>{parts().sha}</code>
          <time>{parts().date}</time>
        </div>
      </div>
    </div>
  );
}
