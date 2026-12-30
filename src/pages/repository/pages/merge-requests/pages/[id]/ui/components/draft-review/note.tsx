import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, Show } from 'solid-js';
import type { DraftNote } from '@/shared/api/gitlab/endpoints/merge-requests/notes/drafts';
import { t } from '@/shared/lib/i18n';
import { Pencil, TrashBin } from '@/shared/lib/solid/icons';
import { DraftDialogVM } from '../../../model/draft-review/dialog';

export function DraftNoteRow(props: { note: DraftNote }) {
  const model = useViewModel(DraftDialogVM);
  const labelId = createUniqueId();
  const note = props.note;
  return (
    <li
      class="grid min-w-0 gap-2 py-3"
      aria-labelledby={labelId}
      data-draft-id={note.id}
    >
      <div class="flex flex-wrap items-center gap-1.5">
        <h3
          id={labelId}
          class="wrap-anywhere min-w-0 flex-1 basis-36 font-semibold text-[13px]"
        >
          {model.describe(note)}
        </h3>
        {model.review.unpublished.has(note.id) && (
          <span class="gh-error">{t('draftReview.unpublished')}</span>
        )}
        {!model.editing && (
          <div class="flex flex-wrap items-center gap-1">
            <button
              type="button"
              class="gh-btn gh-btn-sm gh-btn-quiet gh-btn-icon"
              title={t('review.editComment')}
              aria-label={t('review.editComment')}
              data-draft-edit
              disabled={!model.canChange}
              onClick={() => model.edit(note)}
            >
              <Pencil aria-hidden="true" />
            </button>
            <button
              type="button"
              class="gh-btn gh-btn-sm gh-btn-quiet gh-btn-danger gh-btn-icon"
              title={t('review.deleteComment')}
              aria-label={t('review.deleteComment')}
              data-draft-delete
              disabled={!model.canChange}
              onClick={() => model.propose('delete', note)}
            >
              <TrashBin aria-hidden="true" />
            </button>
            {model.review.notes.length > 1 &&
              !model.summary.trim() &&
              !model.decision && (
                <button
                  type="button"
                  class="gh-btn gh-btn-sm"
                  disabled={!model.canChange}
                  data-draft-publish
                  onClick={() => model.propose('publish', note)}
                >
                  {t('draftReview.publish')}
                </button>
              )}
          </div>
        )}
      </div>
      {model.previous(note) && (
        <p class="gh-hint">
          {t('draftReview.previous')} · {note.position?.head_sha?.slice(0, 8)}
        </p>
      )}
      {note.resolve_discussion && (
        <p class="gh-hint">{t('draftReview.resolves')}</p>
      )}
      <Show when={model.replyContext(note)}>
        {(context) => (
          <blockquote class="gh-hint line-clamp-2 border-border-default border-s-2 ps-2">
            {context()}
          </blockquote>
        )}
      </Show>
      {model.editing === note ? (
        <>
          {model.missing && (
            <p class="gh-error" role="alert" data-draft-missing>
              {t('draftReview.missing')}
            </p>
          )}
          <Show when={model.conflict}>
            {(server) => (
              <div class="grid min-w-0 gap-2" data-draft-conflict>
                <p role="alert" class="gh-error">
                  {t('draftReview.compare')}
                </p>
                <div class="grid min-w-0 gap-1 rounded-md bg-canvas-muted p-3">
                  <strong>{t('draftReview.serverText')}</strong>
                  <p class="gh-hint">{model.describe(server())}</p>
                  {server().resolve_discussion && (
                    <p class="gh-hint">{t('draftReview.resolves')}</p>
                  )}
                  <p class="wrap-anywhere whitespace-pre-wrap">
                    {server().note}
                  </p>
                </div>
                <strong>{t('draftReview.localText')}</strong>
              </div>
            )}
          </Show>
          <textarea
            class="gh-input resize-y"
            rows={5}
            aria-label={t('review.editComment')}
            data-draft-text
            ref={(node) => queueMicrotask(() => node.focus())}
            disabled={model.review.saving}
            value={model.text}
            onInput={(event) => model.setText(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                (event.ctrlKey || event.metaKey) &&
                !event.isComposing
              ) {
                event.preventDefault();
                void model.save();
              }
            }}
          />
          <div class="flex flex-wrap justify-end gap-2">
            <button
              class="gh-btn"
              type="button"
              data-draft-use-server={model.conflict ? '' : undefined}
              disabled={
                model.review.saving || (!!model.conflict && !model.canChange)
              }
              onClick={model.cancelEdit}
            >
              {t(
                model.conflict ? 'draftReview.useServer' : 'draftReview.cancel',
              )}
            </button>
            {model.conflict ? (
              <button
                class="gh-btn gh-btn-primary"
                type="button"
                data-draft-keep-mine
                disabled={!model.canChange}
                onClick={model.keepMine}
              >
                {t('draftReview.keepMine')}
              </button>
            ) : (
              <button
                class="gh-btn gh-btn-primary"
                type="button"
                data-draft-save
                disabled={!model.canSave}
                onClick={model.save}
              >
                {t(model.review.saving ? 'draftNote.saving' : 'common.save')}
              </button>
            )}
          </div>
        </>
      ) : (
        <p class="wrap-anywhere whitespace-pre-wrap text-sm">{note.note}</p>
      )}
    </li>
  );
}
