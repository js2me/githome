import { activeTabAppLink, gitlabOrigin, permissionPattern, updateLinkHandlers } from './links.js';

const form = document.querySelector('form');
const originInput = document.querySelector('#origin');
const autoInput = document.querySelector('#auto');
const disable = document.querySelector('#disable');
const status = document.querySelector('#status');
const openCurrent = document.querySelector('#open-current');
const open = document.querySelector('#open');
let saved = {};
let busy = false;

function render() {
  originInput.value = saved.origin ?? '';
  autoInput.checked = saved.auto ?? true;
  disable.hidden = !saved.origin;
}

async function renderOpen() {
  openCurrent.hidden = true;
  const url = await activeTabAppLink(saved.origin).catch(() => null);
  if (!url) return;
  open.href = url;
  openCurrent.hidden = false;
}

function setBusy(value) {
  busy = value;
  for (const control of form.elements) control.disabled = value;
}

async function change(origin, auto) {
  const old = saved.origin && permissionPattern(saved.origin);
  const current = origin && permissionPattern(origin);

  if (current && !(await chrome.permissions.request({ origins: [current] }))) {
    status.textContent = 'Разрешите доступ к этому GitLab, чтобы включить расширение.';
    return;
  }

  try {
    await updateLinkHandlers(origin, auto);
    await chrome.storage.local.set({ origin, auto });
  } catch (error) {
    if (current && current !== old) await chrome.permissions.remove({ origins: [current] }).catch(() => false);
    throw error;
  }

  saved = { origin, auto };
  render();
  await renderOpen();
  if (old && old !== current) await chrome.permissions.remove({ origins: [old] }).catch(() => false);
  status.textContent = origin ? 'Готово. Откройте ссылку на проект, файл, MR, пайплайн или окружение.' : 'Расширение отключено.';
}

async function update(origin, auto) {
  if (busy) return;
  setBusy(true);
  status.textContent = '';
  try {
    await change(origin, auto);
  } catch {
    status.textContent = 'Не удалось сохранить настройки Chrome.';
  } finally {
    setBusy(false);
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const origin = gitlabOrigin(originInput.value);
  if (!origin) {
    status.textContent = 'Укажите HTTPS-адрес сервера без пути к проекту.';
    return;
  }
  void update(origin, autoInput.checked);
});

disable.addEventListener('click', () => void update(null, true));

setBusy(true);
try {
  saved = await chrome.storage.local.get(['origin', 'auto']);
  render();
  await renderOpen();
} catch {
  status.textContent = 'Не удалось прочитать настройки Chrome.';
} finally {
  setBusy(false);
}
