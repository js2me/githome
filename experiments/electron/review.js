const scenario = new URLSearchParams(location.search).get('scenario');
if (!['255', '1000', '5000', 'lines'].includes(scenario))
  throw Error('Unknown fixture');
const files = await (
  await fetch(`../../release/native/data/${scenario}.json`)
).json();
const rows = [];
for (const file of files) {
  file.start = rows.length;
  rows.push(file.path, ...file.diff.split('\n').slice(1));
  if (file.note) rows.push(`> ${file.note}`);
}
const header = document.querySelector('header'),
  tree = document.querySelector('aside'),
  diff = document.querySelector('section');
header.textContent =
  'GitHome     /     Orders     /     !7    Add an estimated delivery date       •       ' +
  files.length +
  ' files';
let query = '',
  matches = files,
  left = 0,
  topRow = 0,
  selected = files[0];
function cell(parent, text, background, color) {
  const el = document.createElement('div');
  el.textContent = text;
  el.style.background = background;
  el.style.color = color;
  parent.append(el);
  return el;
}
function select(file) {
  selected = file;
  topRow = Math.min(file.start, Math.max(0, rows.length - 30));
  paint();
}
function filter(value) {
  query = value;
  matches = files.filter((file) => file.path.includes(query));
  left = 0;
}
function paint() {
  header.style.borderColor =
    selected === files[4999] || Math.floor(topRow / 20) % 2
      ? '#f29445'
      : '#16b896';
  tree.replaceChildren();
  diff.replaceChildren();
  cell(tree, `Filter files    ${query}`).className = 'title';
  for (const f of matches.slice(left, left + 20)) {
    const el = cell(
      tree,
      f.path.replace('packages/', ''),
      selected === f ? '#d3efe9' : '',
    );
    el.onclick = () => select(f);
  }
  cell(diff, selected.path).className = 'title';
  for (const row of rows.slice(topRow, topRow + 30)) {
    const add = row[0] === '+';
    if (add || row[0] === '-') {
      const el = cell(
        diff,
        '',
        add ? '#e2f6ec' : '#fce9eb',
        add ? '#12664d' : '#a53645',
      );
      for (const [s, w] of [
        [row[0], 28],
        ['export const', 100],
      ]) {
        const span = document.createElement('span');
        span.textContent = s;
        span.style.width = `${w}px`;
        if (w === 100) span.style.color = '#7241ac';
        el.append(span);
      }
      el.append(row.slice(1).replace(/^export const /, ''));
    } else if (row[0] === '>') cell(diff, row, '#fff2cc', '#805c0b');
    else cell(diff, row, '#e9edf4');
  }
}
function move(delta, sidebar = false) {
  if (sidebar) left = Math.max(0, Math.min(left + delta, matches.length - 20));
  else topRow = Math.max(0, Math.min(topRow + delta, rows.length - 30));
  paint();
}
document.onwheel = (e) => move(Math.sign(e.deltaY) * 3, e.clientX < 320);
document.onkeydown = ({ key }) => {
  if (key === 'PageDown' || key === 'PageUp')
    return move(key === 'PageDown' ? 20 : -20);
  if (key === 'End') filter('file-4999.ts');
  if (key === 'End' || key === 'Enter') {
    if (matches.length) select(matches[0]);
    return;
  }
  if (key === 'Escape') filter('');
  else if (key === 'Backspace') filter(query.slice(0, -1));
  else if (/^[a-z0-9./-]$/i.test(key)) filter(query + key.toLowerCase());
  paint();
};
paint();
