export const configPath = 'nginx.conf';

export const nginxConfig = `server {
  listen 8080;
  location / {
    proxy_pass http://upstream;
    proxy_read_timeout 60s;
  }
}
`;

export const commitDiff = [{
  old_path: configPath,
  new_path: configPath,
  a_mode: '100644',
  b_mode: '100644',
  new_file: false,
  renamed_file: false,
  deleted_file: false,
  diff: '@@ -2,5 +2,6 @@\n   listen 8080;\n   location / {\n     proxy_pass http://upstream;\n+    proxy_read_timeout 60s;\n   }\n }',
}];

export function demoCommit(tag, authorName) {
  const title = 'Обновить настройки прокси nginx';
  return {
    ...tag.commit,
    title,
    message: `${title}\n\nУвеличить тайм-аут ответа upstream до 60 секунд.`,
    author_name: authorName,
    committed_date: tag.created_at,
  };
}
