import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, createSignal, onCleanup } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Folders, Picture } from '@/shared/lib/solid/icons';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import { ResourceVM } from '../../../model/vm';

export function AvatarPreview(props: { image: Blob | null; label: string }) {
  const resource = useViewModel(ResourceVM).resource!;
  const [failed, setFailed] = createSignal('');
  const src = createMemo(() => {
    if (!props.image) return;
    const url = URL.createObjectURL(props.image);
    onCleanup(() => URL.revokeObjectURL(url));
    return url;
  });
  return (
    <figure class="grid min-w-0 justify-items-center gap-2">
      <div class="grid size-24 max-w-full place-items-center overflow-hidden rounded-xl border border-border-default bg-canvas-muted text-fg-muted">
        {src() ? (
          failed() === src() ? (
            <Picture className="size-8" aria-hidden="true" />
          ) : (
            <img
              class="size-24 object-cover"
              src={src()}
              alt=""
              onError={() => setFailed(src()!)}
            />
          )
        ) : resource.kind === 'groups' ? (
          <Folders className="size-10" aria-hidden="true" />
        ) : (
          <ProjectAvatar
            id={resource.id}
            name={resource.name}
            className="size-24"
          />
        )}
      </div>
      <figcaption class="gh-hint text-center">
        {props.label}
        {failed() === src() && <p>{t('resourceAvatar.noPreview')}</p>}
      </figcaption>
    </figure>
  );
}
