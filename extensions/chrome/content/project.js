function gitHomeProjectPageUrl() {
  // GitLab also uses nested URLs for groups. Check the page type before using the path.
  const { page, projectId, projectFullPath } = document.body?.dataset ?? {};
  if (page !== 'projects:show' || !/^[1-9][0-9]*$/.test(projectId ?? '')) return null;

  try {
    const path = decodeURIComponent(location.pathname).replace(/\/$/, '');
    const segments = path.slice(1).split('/');
    if (segments.length < 2 || segments.some((part) =>
      !/^[\w.-]+$/.test(part) || part === '-' || part === '.' || part === '..'
    )) return null;
    if (projectFullPath && !path.endsWith(`/${projectFullPath}`)) return null;
    return location.href;
  } catch {
    return null;
  }
}

(async () => {
  const { origin, auto } = await chrome.storage.local.get(['origin', 'auto']);
  if (!origin || origin !== location.origin || auto === false) return;

  const projectUrl = gitHomeProjectPageUrl();
  if (projectUrl) location.href = `githome://open-project?url=${encodeURIComponent(projectUrl)}`;
})().catch(() => {});
