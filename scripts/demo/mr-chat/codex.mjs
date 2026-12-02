export function installDemo(host) {
  localStorage.setItem('githome.language', 'ru');
  localStorage.setItem('githome:codex-enabled', 'true');
  localStorage.setItem('githome:connections', JSON.stringify({
    activeId: 'demo-gitlab',
    items: [{ id: 'demo-gitlab', provider: 'gitlab', gitlabUrl: `https://${host}`, gitToken: 'demo' }],
  }));

  const listeners = new Set();
  const pending = new Map();
  const emit = (event) => listeners.forEach((listener) => listener(event));
  const settings = { enabled: true, intervalDays: 5, maxIdleDays: 7 };
  window.githomeAi = {
    status: async () => ({ installed: true, loggedIn: true, version: 'demo' }),
    models: async () => [{ id: 'demo', label: 'Codex (демо)', reasoningEfforts: [] }],
    getCleanupSettings: async () => settings,
    setCleanupSettings: async (preferences) => Object.assign(settings, preferences),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async cancel(requestId) {
      pending.get(requestId)?.abort();
    },
    async run({ requestId, threadId, context, attachments = [] }) {
      const controller = new AbortController();
      pending.set(requestId, controller);
      const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const review = JSON.parse(context);
      const chunks = [
        '### Что меняется в МР\n\n',
        `В **${review.title}** меняется управление пользовательской сессией.\n\n`,
        '- Добавляется проверка текущей сессии.\n',
        '- При выходе вызывается `clearSessionOnSignOut()`, чтобы не оставить состояние прошлой сессии.\n\n',
        'Я бы проверил сценарий «выход → вход под другим пользователем».\n\n',
        ...(attachments.length ? [
          `Демо получило вложений: **${attachments.length}**. Кадров из видео: **${attachments.reduce((total, item) => total + (item.frames?.length ?? 0), 0)}**.\n\n`,
        ] : []),
        '_Демо-ответ. Запрос не отправлялся в Codex._',
      ];
      let text = '';
      try {
        await pause(220);
        if (controller.signal.aborted) return { status: 'cancelled' };
        emit({ requestId, type: 'running' });
        for (const delta of chunks) {
          await pause(150);
          if (controller.signal.aborted) return { status: 'cancelled' };
          text += delta;
          emit({ requestId, type: 'delta', delta });
        }
        return { status: 'ok', threadId: threadId ?? 'demo-codex-thread', text };
      } finally {
        pending.delete(requestId);
      }
    },
  };

  const observer = new MutationObserver(() => {
    const chat = Array.from(document.querySelectorAll('.mr-overview-segments button'))
      .find((button) => button.textContent.trim() === 'Чат');
    if (chat) {
      observer.disconnect();
      chat.click();
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
}
