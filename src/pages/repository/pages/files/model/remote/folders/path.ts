export function validGitPath(path: string) {
  return (
    typeof path === 'string' &&
    !path.includes('\0') &&
    path
      .split('/')
      .every(
        (part) =>
          !!part &&
          part !== '.' &&
          part !== '..' &&
          part.toLowerCase() !== '.git',
      )
  );
}
export const encodePath = (path: string) =>
  path.split('/').map(encodeURIComponent).join('/');
