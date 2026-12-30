import { createSignal, onCleanup } from 'solid-js';
import { mirrorHost } from '@/shared/api/gitlab/endpoints/administration/tools';
import { t } from '@/shared/lib/i18n';
import { Eye } from '@/shared/lib/solid/icons';
import { MirrorHostKeys } from './host-keys';

export function MirrorCredentials(props: { pull?: boolean; host?: string }) {
  const [visible, setVisible] = createSignal(false);
  const [host, setHost] = createSignal('');
  const ssh = () => !!host();
  const [reenter, setReenter] = createSignal(false);
  let address!: HTMLInputElement;
  let user!: HTMLInputElement;
  let password!: HTMLInputElement;
  const resetToken = () => {
    if (password.value) {
      password.value = '';
      setReenter(true);
    }
  };
  onCleanup(() => {
    address.value = '';
    user.value = '';
    password.value = '';
  });
  return (
    <>
      <div class="grid min-w-0 gap-1.5">
        <label class="gh-field">
          {t(props.pull ? 'management.pullUrl' : 'management.mirrorUrl')}
          <input
            ref={address}
            name={props.pull ? 'url' : 'mirror'}
            type={visible() ? 'text' : 'password'}
            autocomplete="new-password"
            spellcheck={false}
            autocapitalize="off"
            class="gh-input"
            placeholder={
              props.host ??
              (props.pull
                ? 'https://host/group/project.git'
                : 'ssh://git@host/group/project.git')
            }
            onInput={() => {
              resetToken();
              setHost(
                !props.pull && /^ssh:/i.test(address.value.trim())
                  ? mirrorHost(address.value)
                  : '',
              );
            }}
          />
        </label>
        <button
          type="button"
          class="gh-btn gh-btn-quiet gh-btn-sm justify-self-start"
          aria-pressed={visible()}
          onClick={() => setVisible(!visible())}
        >
          <Eye aria-hidden="true" />
          {t(visible() ? 'management.hideAddress' : 'management.showAddress')}
        </button>
      </div>
      <fieldset class="resource-pair" disabled={ssh()} hidden={ssh()}>
        <label class="gh-field">
          {t('team.account')}
          <input
            ref={user}
            name="user"
            autocomplete="off"
            spellcheck={false}
            class="gh-input"
            onInput={resetToken}
          />
        </label>
        <label class="gh-field">
          {t('management.password')}
          <input
            ref={password}
            type="password"
            name="password"
            autocomplete="new-password"
            class="gh-input"
            onInput={() => setReenter(false)}
          />
        </label>
        {reenter() && (
          <span role="status" class="gh-hint col-span-full">
            {t('management.reenterToken')}
          </span>
        )}
      </fieldset>
      {!props.pull && <MirrorHostKeys host={host()} />}
    </>
  );
}
