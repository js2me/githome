import { withPropsViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { bindElement, styleSize } from '@/shared/lib/solid/dom';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { ThreadAvatarVM } from '../../../../model/discussion-rows';
import './collapsed-thread-avatar.css';

const getNotePreview = (body: string, maxLength = 160) => {
  const plain = body
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[#*_~[\]()]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= maxLength) {
    return plain;
  }
  return `${plain.slice(0, maxLength).trimEnd()}…`;
};
export const CollapsedThreadAvatar = withPropsViewModel(
  ThreadAvatarVM,
  (props) => {
    const model = props.model;
    return (
      <Show when={props.thread.notes[0]}>
        {(note) => {
          const authorName = () => note().author?.name ?? t('review.unknown');
          return (
            <div
              ref={(element) => bindElement(element, () => model.anchor)}
              class="git-diff-thread-avatar-wrap"
              onMouseEnter={model.show}
              onMouseLeave={model.hide}
              onFocusIn={model.show}
              onFocusOut={model.hide}
            >
              <button
                class="git-diff-thread-avatar-button"
                type="button"
                aria-expanded={props.expanded ?? false}
                aria-label={
                  props.expanded
                    ? `${t('diff.collapseThread')}: ${authorName()}`
                    : props.thread.resolved
                      ? t('diff.resolvedComment', {
                          v1: authorName(),
                        })
                      : `${t('diff.expandThread')}: ${authorName()}`
                }
                onClick={(event) => {
                  event.stopPropagation();
                  props.onClick();
                }}
              >
                <GitlabAvatar
                  className="h-5 w-5 rounded-full object-cover"
                  avatarUrl={note().author?.avatar_url}
                  name={authorName()}
                />
              </button>

              <Show when={model.position}>
                {(position) => (
                  <Portal mount={document.body}>
                    <div
                      class="git-diff-thread-tooltip"
                      role="tooltip"
                      style={{
                        top: styleSize(position().top),
                        left: `clamp(0.5rem, ${position().left}px, 100vw - var(--diff-thread-tooltip-width) - 0.5rem)`,
                      }}
                    >
                      <strong>{authorName()}</strong>
                      <Show when={getNotePreview(note().body)}>
                        {(preview) => <div>{preview()}</div>}
                      </Show>
                    </div>
                  </Portal>
                )}
              </Show>
            </div>
          );
        }}
      </Show>
    );
  },
);
