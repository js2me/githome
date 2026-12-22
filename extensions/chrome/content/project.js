(async () => {
  const { origin, auto } = await chrome.storage.local.get(['origin', 'auto']);
  if (!origin || origin !== location.origin || auto === false) return;

  const projectUrl = gitHomeProjectPageUrl();
  if (projectUrl) location.href = `githome://open-project?url=${encodeURIComponent(projectUrl)}`;
})().catch(() => {});
