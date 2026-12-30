import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, createUniqueId, onCleanup, Show } from 'solid-js';
import { avatarAccept } from '@/shared/api/gitlab/endpoints/projects/avatar/file';
import { getLocale, t } from '@/shared/lib/i18n';
import {
  ArrowRight,
  ArrowUpToLine,
  CircleCheck,
  TrashBin,
  TriangleExclamation,
} from '@/shared/lib/solid/icons';
import { ResourceVM } from '../../model/vm';
import { AvatarPreview } from './components/preview';
import './avatar.css';

export function AvatarSettings() {
  const model = useViewModel(ResourceVM);
  const avatar = model.avatar!;
  const help = createUniqueId();
  let input!: HTMLInputElement;
  const [dragging, setDragging] = createSignal(false);
  const available = () => avatar.current && !model.busy && !model.prompt;
  const paste = (event: ClipboardEvent) => {
    const files = event.clipboardData?.files;
    if (!available() || !files?.length || !input?.closest('dialog[open]'))
      return;
    event.preventDefault();
    void avatar.choose(files);
  };
  document.addEventListener('paste', paste);
  onCleanup(() => document.removeEventListener('paste', paste));
  return (
    <section
      class="resource-stack"
      data-resource-avatar
      data-dragging={dragging() || undefined}
      aria-label={t('management.avatar')}
      onDragOver={(event) => {
        event.preventDefault();
        if (!event.dataTransfer?.types.includes('Files')) return;
        event.dataTransfer.dropEffect = available() ? 'copy' : 'none';
        setDragging(!!available());
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (available() && event.dataTransfer?.files.length)
          void avatar.choose(event.dataTransfer.files);
      }}
    >
      <Show when={avatar.current}>
        <div class="flex min-w-0 items-start gap-3">
          <AvatarPreview
            image={avatar.current!.image}
            label={t(
              avatar.current!.repository
                ? 'resourceAvatar.repository'
                : avatar.current!.image
                  ? 'resourceAvatar.current'
                  : 'resourceAvatar.default',
            )}
          />
          <Show when={avatar.file}>
            <ArrowRight
              className="mt-10 shrink-0 text-fg-muted"
              aria-hidden="true"
            />
            <AvatarPreview
              image={avatar.file!}
              label={t('resourceAvatar.preview')}
            />
          </Show>
        </div>
        <div class="grid min-w-0 gap-2">
          <input
            ref={input}
            hidden
            type="file"
            accept={avatarAccept}
            aria-label={t('resourceAvatar.choose')}
            onChange={(event) => {
              const files = event.currentTarget.files;
              if (files?.length) void avatar.choose(files);
              event.currentTarget.value = '';
            }}
          />
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              class="gh-btn"
              type="button"
              aria-describedby={help}
              onClick={() => input.click()}
            >
              <ArrowUpToLine aria-hidden="true" />
              {t('resourceAvatar.choose')}
            </button>
            {avatar.file ? (
              <button
                class="gh-btn gh-btn-quiet"
                type="button"
                data-avatar-reset
                onClick={() => void avatar.choose()}
              >
                {t('resourceAvatar.reset')}
              </button>
            ) : avatar.current!.image && !avatar.current!.repository ? (
              <button
                type="button"
                class="gh-btn gh-btn-quiet gh-btn-danger"
                data-avatar-remove
                onClick={avatar.remove}
              >
                <TrashBin aria-hidden="true" />
                {t('resourceAvatar.remove')}
              </button>
            ) : null}
          </div>
          {avatar.file && (
            <p class="text-[13px]">
              <bdi class="font-medium">{avatar.file.name}</bdi>
              {' · '}
              {t('resourceAvatar.bytes', {
                size: (avatar.file.size / 1024).toLocaleString(getLocale(), {
                  maximumFractionDigits: 1,
                }),
              })}
            </p>
          )}
          <p id={help} class="gh-hint">
            {t('resourceAvatar.hint')}
            <br />
            PNG, JPEG, WebP, AVIF, GIF, BMP, ICO, TIFF
          </p>
          {avatar.current!.repository && (
            <p class="gh-hint">{t('resourceAvatar.repositoryHint')}</p>
          )}
        </div>
        <p class="gh-hint resource-avatar-drop">{t('resourceAvatar.drop')}</p>
      </Show>
      {avatar.message === 'verify' ? (
        <p role="alert" class="resource-warning">
          <TriangleExclamation aria-hidden="true" className="shrink-0" />
          {t('resourceAvatar.verify')}
        </p>
      ) : avatar.message ? (
        <p role="status" class="flex items-center gap-1.5 text-[13px]">
          <CircleCheck
            className="shrink-0 text-[var(--color-success-fg)]"
            aria-hidden="true"
          />
          {t(`resourceAvatar.${avatar.message}`)}
        </p>
      ) : null}
      {model.busy && !avatar.current && (
        <p role="status" class="gh-hint">
          {t('common.loadingImage')}
        </p>
      )}
      {!model.busy &&
        (!avatar.current || (model.error && !avatar.invalidSelection)) && (
          <button
            class="gh-btn"
            type="button"
            data-avatar-refresh
            onClick={avatar.refresh}
          >
            {t('resourceAvatar.refresh')}
          </button>
        )}
    </section>
  );
}
