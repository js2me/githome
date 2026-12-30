// Distinguish names such as "a" and " a" in labels while keeping the original
// path in links, clipboard text and GitLab requests.
export const displayGitPath = (path: string) =>
  /(^|\/)\s|\s(\/|$)|["\t\r\n]/u.test(path) ? JSON.stringify(path) : path;
