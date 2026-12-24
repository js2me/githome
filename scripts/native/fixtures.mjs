import { mkdirSync, writeFileSync } from 'node:fs';
import { fixture } from '../browser/review-perf.mjs';

mkdirSync('release/native/data', { recursive: true });
for (const [name, data] of Object.entries({
  255: fixture(255),
  1000: fixture(1000, 500),
  5000: fixture(5000),
  lines: fixture(2, 0, 2, 5000),
})) {
  const comments = Object.fromEntries(
    data.discussions.map(({ notes: [note] }) => [
      note.position.new_path,
      `${note.author.name}  ·  ${note.body}`,
    ]),
  );
  const files = data.files.map(({ new_path: path, diff }) => ({
    path,
    diff,
    note: comments[path] ?? '',
  }));
  writeFileSync(`release/native/data/${name}.json`, JSON.stringify(files));
}
