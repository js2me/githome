import { appStorage } from '@/shared/lib/storage';

export const codeFonts = [
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    family: 'JetBrains Mono Variable',
  },
  { id: 'fira-code', label: 'Fira Code', family: 'Fira Code Variable' },
  {
    id: 'cascadia-code',
    label: 'Cascadia Code',
    family: 'Cascadia Code Variable',
  },
  { id: 'iosevka', label: 'Iosevka', family: 'Iosevka' },
  { id: 'ibm-plex-mono', label: 'IBM Plex Mono', family: 'IBM Plex Mono' },
  { id: 'monaspace', label: 'Monaspace', family: 'Monaspace Neon' },
] as const;

const codeFontKey = appStorage.key<string>('code-font-family', codeFonts[0].id);

const findCodeFont = (id: string) => codeFonts.find((font) => font.id === id);

export const getCodeFont = () =>
  findCodeFont(codeFontKey.value) ?? codeFonts[0];

export const setCodeFont = (id: string) => {
  const font = findCodeFont(id);
  if (font) codeFontKey.value = font.id;
};
