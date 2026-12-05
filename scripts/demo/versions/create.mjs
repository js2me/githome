export async function readPayload(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 128_000) throw new Error('Payload too large');
  }
  const payload = JSON.parse(body);
  if (!payload || typeof payload !== 'object') throw new Error('Invalid payload');
  return payload;
}

export function createDemoVersion({ path, payload, tags, releases, defaultBranch }) {
  const isRelease = path.endsWith('/releases');
  const name = typeof payload.tag_name === 'string' ? payload.tag_name.trim() : '';
  if (!name || /\s/.test(name)) return [400, { message: 'Некорректное имя тега' }];
  if (isRelease && releases.some((release) => release.tag_name === name)) {
    return [409, { message: 'Для этого тега уже есть релиз' }];
  }

  let tag = tags.find((entry) => entry.name === name);
  if (tag && !isRelease) return [400, { message: 'Тег уже существует' }];
  const now = new Date().toISOString();
  if (!tag) {
    const source = tags.find((entry) => entry.name === payload.ref || entry.commit.short_id === payload.ref);
    if (!source && payload.ref !== defaultBranch) {
      return [400, { message: 'Укажите main или существующий тег либо коммит' }];
    }
    tag = {
      name,
      message: !isRelease && typeof payload.message === 'string' ? payload.message : null,
      protected: false,
      created_at: now,
      commit: source?.commit ?? tags[0].commit,
    };
    tags.unshift(tag);
  }
  if (!isRelease) return [201, tag];

  const release = {
    name: typeof payload.name === 'string' && payload.name ? payload.name : name,
    tag_name: name,
    description: typeof payload.description === 'string' ? payload.description : '',
    released_at: now,
  };
  releases.unshift(release);
  return [201, release];
}
