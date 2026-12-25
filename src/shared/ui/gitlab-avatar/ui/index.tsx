import { withPropsViewModel } from 'mobx-view-model-solid';
import { cn } from '@/shared/lib/cn';
import { GitlabAvatarVM } from '../model/vm';
export const GitlabAvatar = withPropsViewModel(GitlabAvatarVM, ({ model }) => {
  return (
    <>
      {model.displaySrc ? (
        <img
          class={model.payload.className}
          src={model.displaySrc}
          alt=""
          title={model.payload.name}
          onError={model.handleImageError}
          referrerPolicy="no-referrer"
        />
      ) : (
        <span
          class={cn(
            'inline-grid shrink-0 place-items-center rounded-full bg-[var(--glass-hover)] font-bold text-[11px] text-fg-muted leading-none',
            model.payload.className,
          )}
          title={model.payload.name}
        >
          {Array.from(model.payload.name.trim())[0]?.toUpperCase()}
        </span>
      )}
    </>
  );
});
