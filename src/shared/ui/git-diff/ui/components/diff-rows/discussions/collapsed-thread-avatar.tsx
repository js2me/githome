import { withPropsViewModel } from 'mobx-view-model-solid';
import { mergeProps } from 'solid-js';
import { Portal } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { bindElement, derived, styleSize } from '@/shared/lib/solid/dom';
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
  ({ model }) => {
    const _values = mergeProps(
      {
        expanded: false,
      },
      () => model.payload,
    );
    const firstNote = derived(() => _values.thread.notes[0]);
    return (
      <>
        {(() => {
          if (!firstNote.value) {
            return null;
          }
          const authorName =
            firstNote.value.author?.name ?? t('review.unknown');
          const preview = getNotePreview(firstNote.value.body);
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
                aria-expanded={_values.expanded}
                aria-label={
                  _values.expanded
                    ? `${t('diff.collapseThread')}: ${authorName}`
                    : _values.thread.resolved
                      ? t('diff.resolvedComment', {
                          v1: authorName,
                        })
                      : `${t('diff.expandThread')}: ${authorName}`
                }
                onClick={(event) => {
                  event.stopPropagation();
                  _values.onClick();
                }}
              >
                <GitlabAvatar
                  className="h-5 w-5 rounded-full object-cover"
                  avatarUrl={firstNote.value.author?.avatar_url}
                  name={authorName}
                />
              </button>
              {model.position && (
                <Portal mount={document.body}>
                  {
                    <div
                      class="git-diff-thread-tooltip"
                      role="tooltip"
                      style={{
                        top: styleSize(model.position.top),
                        left: `clamp(0.5rem, ${model.position.left}px, 100vw - var(--diff-thread-tooltip-width) - 0.5rem)`,
                      }}
                    >
                      <strong>{authorName}</strong>
                      {preview && <div>{preview}</div>}
                    </div>
                  }
                </Portal>
              )}
            </div>
          );
        })()}
      </>
    );
  },
);
