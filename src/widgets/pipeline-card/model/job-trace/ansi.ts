export interface TraceStyle {
  color?: string;
  backgroundColor?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

const palette = [
  '#929297',
  '#ef686b',
  '#56e957',
  '#eac75d',
  '#81a9ff',
  '#dc91e5',
  '#36d3d7',
  '#e2e2e5',
  '#a4a4aa',
  '#ff8588',
  '#76ff77',
  '#ffe183',
  '#a4c2ff',
  '#f3b2fa',
  '#68eff1',
  '#fff',
];

const rgb = (values: number[]) => `rgb(${values.join(', ')})`;
const byte = (value: number) =>
  Number.isInteger(value) && value >= 0 && value <= 255;

const indexedColor = (value: number) => {
  if (!byte(value)) return undefined;
  if (value < 16) return palette[value];
  if (value >= 232) return rgb(Array(3).fill(8 + 10 * (value - 232)));
  const cube = value - 16;
  return rgb(
    [Math.floor(cube / 36), Math.floor(cube / 6) % 6, cube % 6].map((part) =>
      part === 0 ? 0 : 55 + part * 40,
    ),
  );
};

const basicStyles: Record<number, TraceStyle> = {
  1: { bold: true },
  3: { italic: true },
  4: { underline: true },
  22: { bold: undefined },
  23: { italic: undefined },
  24: { underline: undefined },
  39: { color: undefined },
  49: { backgroundColor: undefined },
};
for (let offset = 0; offset < 8; offset++) {
  basicStyles[30 + offset] = { color: palette[offset] };
  basicStyles[40 + offset] = { backgroundColor: palette[offset] };
  basicStyles[90 + offset] = { color: palette[8 + offset] };
  basicStyles[100 + offset] = { backgroundColor: palette[8 + offset] };
}

const extendedColor = (parameters: string[], inline: boolean) => {
  const [mode, ...parts] = parameters;
  if (mode === '5')
    return { color: indexedColor(Number(parts[0])), consumed: 2 };
  if (mode === '2') {
    const channels = parts
      .slice(inline && parts.length >= 4 ? 1 : 0)
      .slice(0, 3)
      .map(Number);
    const color =
      channels.length === 3 && channels.every(byte) ? rgb(channels) : undefined;
    return { color, consumed: 4 };
  }
  return { color: undefined, consumed: 1 };
};

export const applySgr = (style: TraceStyle, parameters: string): TraceStyle => {
  let next = { ...style };
  const codes = parameters.split(';');
  for (let index = 0; index < codes.length; index++) {
    const [parameter, ...inline] = codes[index].split(':');
    const code = Number(parameter);
    if (code === 0) next = {};
    else if (code === 38 || code === 48) {
      const result = extendedColor(
        inline.length ? inline : codes.slice(index + 1, index + 5),
        !!inline.length,
      );
      if (!inline.length) index += result.consumed;
      if (result.color)
        next[code === 38 ? 'color' : 'backgroundColor'] = result.color;
    } else {
      Object.assign(next, basicStyles[code]);
    }
  }
  return next;
};
