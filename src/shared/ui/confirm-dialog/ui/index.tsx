import { createUniqueId, type JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Xmark } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';

export function ConfirmDialog(props: {
  title: string;
  confirmLabel: string;
  danger?: boolean;
  blocked?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  children: JSX.Element;
  className?: string;
}) {
  const title = createUniqueId();
  const body = createUniqueId();
  let dialog: HTMLDialogElement | null;
  const attach = (node: HTMLDialogElement | null) => {
    dialog = node;
    node?.showModal();
  };
  const cancel = () => dialog?.close();
  const accept = () => {
    if (props.blocked || !dialog?.open) return;
    dialog.close('accept');
    props.onConfirm();
  };
  return (
    <GlassDialog
      ref={attach}
      aria-labelledby={title}
      aria-describedby={body}
      className={`gh-dialog w-[30rem] open:flex open:flex-col ${props.className ?? ''}`}
      onClose={(event) => {
        if (event.currentTarget.returnValue !== 'accept') props.onCancel();
      }}
    >
      <header class="gh-dialog-head">
        <h2 class="gh-dialog-title" id={title}>
          {props.title}
        </h2>
        <button
          type="button"
          class="gh-btn gh-btn-quiet gh-btn-icon"
          onClick={cancel}
          aria-label={t('common.close')}
        >
          <Xmark aria-hidden="true" />
        </button>
      </header>
      <div
        class="gh-dialog-body min-h-0 overflow-y-auto text-sm [overflow-wrap:anywhere]"
        id={body}
      >
        {props.children}
      </div>
      <footer class="gh-dialog-foot">
        <button type="button" class="gh-btn" onClick={cancel}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          class={
            props.danger ? 'gh-btn gh-btn-danger' : 'gh-btn gh-btn-primary'
          }
          disabled={props.blocked}
          onClick={accept}
        >
          {props.confirmLabel}
        </button>
      </footer>
    </GlassDialog>
  );
}
