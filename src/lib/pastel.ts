export const pastelPalette = [
  '#B2F2BB',
  '#A5D8FF',
  '#FFD8A8',
  '#FFC9C9',
  '#D0BFFF',
  '#99E9F2',
  '#FCC2D7',
  '#FFEC99',
];

export function sessionPastelColor(key: string) {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return pastelPalette[hash % pastelPalette.length];
}
