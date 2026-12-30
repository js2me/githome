import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, onCleanup, Show } from 'solid-js';
import type { Preview } from '@/shared/api/gitlab/endpoints/projects/badges/contracts';
import { t } from '@/shared/lib/i18n';
import { ArrowUpRightFromSquare, Picture } from '@/shared/lib/solid/icons';
import { loadBadgeImage } from '../../model/image';
import { BadgesVM } from '../../model/vm';

export function BadgePreview(props: { preview: Preview; name: string }) {
  const model = useViewModel(BadgesVM);
  const [loading, setLoading] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const [image, setImage] = createSignal<string>();
  const link = new URL(props.preview.link);
  const source = new URL(props.preview.image);
  const controller = new AbortController();
  const release = () => {
    const value = image();
    if (value) URL.revokeObjectURL(value);
    setImage(undefined);
  };
  const load = async () => {
    if (!model.current || !model.online || loading() || image()) return;
    setLoading(true);
    setFailed(false);
    try {
      const blob = await loadBadgeImage(source.href, controller.signal);
      if (!controller.signal.aborted && model.current)
        setImage(URL.createObjectURL(blob));
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      setLoading(false);
    }
  };
  onCleanup(() => {
    controller.abort();
    release();
  });
  return (
    <div class="grid w-full min-w-0 justify-items-start gap-2">
      <a
        href={link.href}
        class="inline-flex max-w-full items-center gap-1 text-brand-ink hover:underline"
        rel="noopener noreferrer"
        target="_blank"
        title={link.href}
      >
        {t('badges.open', { host: link.host })}
        <ArrowUpRightFromSquare
          className="size-3 shrink-0"
          aria-hidden="true"
        />
      </a>
      <Show when={source.protocol === 'http:' || link.protocol === 'http:'}>
        <p class="gh-hint">{t('badges.http')}</p>
      </Show>
      <Show when={source.protocol === 'https:'}>
        <Show
          when={image()}
          fallback={
            <>
              <p class="gh-hint">{t('badges.security')}</p>
              <button
                type="button"
                class="gh-btn gh-btn-sm"
                data-badge-load
                title={source.href}
                disabled={loading() || !model.online}
                onClick={() => void load()}
              >
                <Picture aria-hidden="true" />
                {loading()
                  ? t('common.loading')
                  : t('badges.load', { host: source.host })}
              </button>
            </>
          }
        >
          {(url) => (
            <img
              class="max-h-12 max-w-full object-contain"
              data-badge-image
              src={url()}
              alt={props.name}
              onError={() => {
                setFailed(true);
                release();
              }}
            />
          )}
        </Show>
        <Show when={failed()}>
          <p class="gh-error" role="alert">
            {t('badges.imageError')}
          </p>
        </Show>
      </Show>
    </div>
  );
}
