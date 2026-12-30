import { createEffect, createSignal, onCleanup } from 'solid-js';
import { t } from '@/shared/lib/i18n';

export function MirrorHostKeys(props: {
  host: string;
  fingerprints?: string[];
}) {
  let input!: HTMLTextAreaElement;
  let lastHost = props.host;
  const [cleared, setCleared] = createSignal(false);
  createEffect(() => {
    if (lastHost !== props.host && input.value) {
      input.value = '';
      setCleared(true);
    }
    lastHost = props.host;
  });
  onCleanup(() => {
    input.value = '';
  });
  return (
    <label class="gh-field" hidden={!props.host}>
      {t('management.hostKeys')}
      {!!props.fingerprints?.length && (
        <>
          <code class="whitespace-pre-wrap break-all text-xs">
            {props.fingerprints.join('\n')}
          </code>
          <span class="gh-hint">{t('management.replaceHostKeys')}</span>
        </>
      )}
      <textarea
        ref={input}
        disabled={!props.host}
        name="hostKeys"
        autocomplete="off"
        spellcheck={false}
        class="gh-input font-mono text-xs"
        rows={3}
        placeholder="ssh-ed25519 AAAA..."
        onInput={() => setCleared(false)}
      />
      {cleared() && (
        <span role="status" class="gh-hint">
          {t('management.reenterHostKeys')}
        </span>
      )}
    </label>
  );
}
