import { bounded, checkTree, invalid, object, string } from './common';

function source(value: unknown) {
  if (Array.isArray(value) && value.every((line) => typeof line === 'string'))
    return value.join('');
  return string(value);
}

function output(value: unknown) {
  const entry = object(value) ?? invalid();
  const data = object(entry.data) ?? entry;
  const png = source(data['image/png'] ?? data.png).replace(/\s/g, '');
  const jpg = source(data['image/jpeg'] ?? data.jpeg).replace(/\s/g, '');
  const image = png.startsWith('iVBORw0KGgo')
    ? { mime: 'png', data: png }
    : jpg.startsWith('/9j/')
      ? { mime: 'jpeg', data: jpg }
      : undefined;
  if (
    image &&
    image.data.length <= 2 * 1024 * 1024 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(image.data)
  )
    return {
      type: 'image' as const,
      content: `data:image/${image.mime};base64,${image.data}`,
    };
  const error = entry.output_type === 'error' || entry.output_type === 'pyerr';
  const text = error
    ? Array.isArray(entry.traceback)
      ? entry.traceback.map(string).join('\n')
      : [string(entry.ename), string(entry.evalue)].filter(Boolean).join(' · ')
    : source(entry.text) ||
      source(data['text/plain']) ||
      source(data['text/markdown']);
  // Never replay display_data HTML, SVG, widgets, or JavaScript. Use the
  // notebook's plain-text alternative when present, including stack traces.
  if (!text) return { type: 'unsupported' as const, content: '' };
  return {
    type: error ? ('error' as const) : ('text' as const),
    content: text
      .split(String.fromCharCode(27))
      .map((part, index) => (index ? part.replace(/^\[[0-9;]*m/, '') : part))
      .join(''),
  };
}

export function parseNotebook(text: string) {
  bounded(text.length, 4 * 1024 * 1024);
  const data = object(JSON.parse(text)) ?? invalid();
  checkTree(data);
  const metadata = object(data.metadata);
  const cells =
    data.nbformat === 3 && Array.isArray(data.worksheets)
      ? data.worksheets.flatMap((sheet) => object(sheet)?.cells ?? [])
      : data.cells;
  if (!Array.isArray(cells) || ![3, 4].includes(Number(data.nbformat)))
    invalid();
  bounded(cells.length, 500);
  let outputs = 0;
  return {
    type: 'notebook' as const,
    language:
      string(object(metadata?.kernelspec)?.display_name) ||
      string(object(metadata?.language_info)?.name),
    cells: cells.map((raw) => {
      const cell = object(raw) ?? invalid();
      const kind = string(cell.cell_type);
      const count = cell.execution_count ?? cell.prompt_number;
      const content = source(cell.source ?? cell.input);
      const rows = Array.isArray(cell.outputs) ? cell.outputs : [];
      outputs += rows.length;
      bounded(outputs, 2000);
      return {
        kind: kind === 'heading' ? 'markdown' : kind,
        source:
          kind === 'heading'
            ? `${'#'.repeat(Math.min(6, Math.max(1, Number(cell.level) || 1)))} ${content}`
            : content,
        count:
          typeof count === 'number' && Number.isSafeInteger(count)
            ? String(count)
            : ' ',
        outputs: rows.map(output),
      };
    }),
  };
}

export type Notebook = ReturnType<typeof parseNotebook>;
