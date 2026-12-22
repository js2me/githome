const mrListPath = '/(?:[^/?#]+/){2,}-/merge_requests/?';
const groupMrListPath = '/groups/(?:[^/?#]+/)+-/merge_requests/?';
const groupMrList = new RegExp(`^${groupMrListPath}$`);
const mrPath = '/(?:[^/?#]+/){2,}-/merge_requests/[1-9][0-9]*(?:/[^?#]*)?';
const pipelinePath = '/(?:[^/?#]+/){2,}-/pipelines(?:/[1-9][0-9]*)?/?';
const blobPath = '/(?:[^/?#]+/){2,}-/blob/[^/?#]+(?:/[^/?#]+)+';
const environmentPath = '/(?:[^/?#]+/){2,}-/environments(?:/[1-9][0-9]*|/folders/[^/?#]+)?/?';
// Chrome expands {7,64} past its 2 KB compiled regex limit. Both the
// manual page and the desktop app enforce the upper bound before opening.
const commitPrefix = '/(?:[^/?#]+/){2,}-/commit/[0-9a-fA-F]';
const commitPath = commitPrefix + '{7,64}/?';
const linkKinds = [
  { id: 1, action: 'open-mr', path: mrPath },
  { id: 2, action: 'open-pipeline', path: pipelinePath },
  { id: 3, action: 'open-file', path: blobPath },
  { id: 4, action: 'open-environment', path: environmentPath },
  { id: 5, action: 'open-commit', path: commitPath, rulePath: commitPrefix + '{7,}/?' },
  { id: 6, action: 'open-mr', path: mrListPath },
].map((kind) => ({ ...kind, pattern: new RegExp(`^${kind.path}$`) }));
const groupMrListRuleId = 7;

export const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function gitlabOrigin(input) {
  const text = input.trim();
  if (!text) return null;
  try {
    const url = new URL(text.includes('://') ? text : `https://${text}`);
    if (url.protocol !== 'https:' || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export const permissionPattern = (origin) => `https://${new URL(origin).hostname}/*`;

export function gitlabLinkKind(input, origin) {
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.username || url.password || url.origin !== origin ||
      groupMrList.test(url.pathname)) return null;
    return linkKinds.find(({ pattern }) => pattern.test(url.pathname))?.action ?? null;
  } catch {
    return null;
  }
}

export const appLink = (url, kind) => `githome://${kind}?url=${encodeURIComponent(url)}`;

export async function activeTabAppLink(origin) {
  if (!origin) return null;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id == null || !tab.url || new URL(tab.url).origin !== origin) return null;
  const kind = gitlabLinkKind(tab.url, origin);
  if (kind) return appLink(tab.url, kind);

  const [project] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ['content/project-page.js'],
  });
  // The tab can navigate between the URL lookup and script execution.
  return project?.result === tab.url ? appLink(tab.url, 'open-project') : null;
}

export function navigationRules(origin, auto, bridge) {
  const condition = (path) => ({
    regexFilter: `^${escapeRegex(origin)}${path}(?:[?#].*)?$`,
    resourceTypes: ['main_frame'],
    isUrlFilterCaseSensitive: true,
  });
  return {
    removeRuleIds: [...linkKinds.map(({ id }) => id), groupMrListRuleId],
    addRules: origin ? [...linkKinds.map(({ id, action, path, rulePath }) => ({
      id,
      priority: 1,
      action: {
        type: 'redirect',
        // Chrome inserts the original URL verbatim, so the app reads everything after raw=.
        redirect: { regexSubstitution: auto ? `githome://${action}?raw=\\0` : `${bridge}?url=\\0` },
      },
      condition: condition(rulePath ?? path),
    })), {
      id: groupMrListRuleId,
      priority: 2,
      action: { type: 'allow' },
      condition: condition(groupMrListPath),
    }] : [],
  };
}

// Register only on the chosen GitLab. Its project page identifies itself in the DOM.
export async function updateLinkHandlers(origin, auto) {
  const id = 'gitlab-project-links';
  const [current] = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
  if (origin && auto) {
    const script = {
      id,
      matches: [permissionPattern(origin)],
      js: ['content/project-page.js', 'content/project.js'],
      runAt: 'document_end',
    };
    if (current) await chrome.scripting.updateContentScripts([script]);
    else await chrome.scripting.registerContentScripts([script]);
  } else if (current) {
    await chrome.scripting.unregisterContentScripts({ ids: [id] });
  }
  await chrome.declarativeNetRequest.updateDynamicRules(
    navigationRules(origin, auto, chrome.runtime.getURL('open.html')),
  );
}
