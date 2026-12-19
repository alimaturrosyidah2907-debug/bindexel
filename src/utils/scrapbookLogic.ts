import type {JournalFontFamily, PaperTexture} from '../types/pixelbind';

export const SCRAPBOOK_MAX_TABLE_ROWS = 20;
export const SCRAPBOOK_MAX_TABLE_COLS = 10;
export const SCRAPBOOK_MAX_CHECKLIST_ITEMS = 30;
export const SCRAPBOOK_MAX_TEXT_LEN = 2000;

export function sanitizeCanvasText(input: string, maxLen = SCRAPBOOK_MAX_TEXT_LEN): string {
  // Strip control chars except newline/tab, strip HTML angle tags to stay clean & safe
  return String(input ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .slice(0, maxLen);
}

export interface CustomTableMeta {
  title: string;
  rows: number;
  cols: number;
  accent: string;
  fontFamily?: JournalFontFamily;
  cells: string[][];
}

export interface ChecklistItemMeta {
  id: string;
  text: string;
  done: boolean;
}

export interface ChecklistNoteMeta {
  title: string;
  bgColor: string;
  borderColor: string;
  textColor: string;
  fontFamily?: JournalFontFamily;
  items: ChecklistItemMeta[];
}

export interface QuoteBubbleMeta {
  text: string;
  bgColor: string;
  borderColor: string;
  textColor: string;
  fontSize: number;
  fontFamily?: JournalFontFamily;
  align?: 'left' | 'center' | 'right';
}

export interface LabeledStickerMeta {
  kind:
    | 'washi'
    | 'bookmark-ribbon'
    | 'focus-seal'
    | 'check-badge'
    | 'minimal-frame'
    | 'postage-stamp'
    | 'stamp-notes'
    | 'stamp-memories'
    | 'stamp-selfcare'
    | 'stamp-today'
    | 'date-label'
    | 'date-label-retro'
    | 'mood-sticker'
    | 'sticky-rounded'
    | 'photobooth-strip'
    | 'polaroid-frame-empty'
    | 'polaroid-photo';
  label: string;
  subLabel?: string;
  textColor?: string;
  bgColor?: string;
  accentColor?: string;
  fontFamily?: JournalFontFamily;
  fontSize?: number;
}

export function normalizeTableMeta(raw: Partial<CustomTableMeta>): CustomTableMeta {
  const rows = Math.max(1, Math.min(SCRAPBOOK_MAX_TABLE_ROWS, Math.round(raw.rows || raw.cells?.length || 4)));
  const cols = Math.max(1, Math.min(SCRAPBOOK_MAX_TABLE_COLS, Math.round(raw.cols || raw.cells?.[0]?.length || 3)));
  const cells = Array.from({length: rows}, (_, r) =>
    Array.from({length: cols}, (_, c) =>
      sanitizeCanvasText(raw.cells?.[r]?.[c] ?? (r === 0 ? `Kolom ${c + 1}` : ''), 400)
    )
  );
  return {
    title: sanitizeCanvasText(raw.title ?? 'Jadwal / Rencana', 120),
    rows,
    cols,
    accent: /^#[0-9a-fA-F]{6}$/.test(raw.accent || '') ? (raw.accent as string) : '#2563EB',
    fontFamily: raw.fontFamily || 'Plus Jakarta Sans',
    cells,
  };
}

export function addTableRow(meta: CustomTableMeta): CustomTableMeta {
  if (meta.rows >= SCRAPBOOK_MAX_TABLE_ROWS) return meta;
  const nextCells = [...meta.cells.map((r) => [...r]), Array.from({length: meta.cols}, () => '')];
  return {...meta, rows: nextCells.length, cells: nextCells};
}

export function removeTableRow(meta: CustomTableMeta, rowIndex: number): CustomTableMeta {
  if (meta.rows <= 1) return meta;
  const nextCells = meta.cells.filter((_, i) => i !== rowIndex);
  return {...meta, rows: nextCells.length, cells: nextCells};
}

export function addTableColumn(meta: CustomTableMeta): CustomTableMeta {
  if (meta.cols >= SCRAPBOOK_MAX_TABLE_COLS) return meta;
  const nextCells = meta.cells.map((row, r) => [
    ...row,
    r === 0 ? `Kolom ${row.length + 1}` : '',
  ]);
  return {...meta, cols: meta.cols + 1, cells: nextCells};
}

export function removeTableColumn(meta: CustomTableMeta, colIndex: number): CustomTableMeta {
  if (meta.cols <= 1) return meta;
  const nextCells = meta.cells.map((row) => row.filter((_, c) => c !== colIndex));
  return {...meta, cols: meta.cols - 1, cells: nextCells};
}

export function computeTableRowHeights(meta: CustomTableMeta, colW = 112): number[] {
  const charsPerLine = Math.max(8, Math.floor((colW - 14) / 6.2));
  return meta.cells.map((row) => {
    let maxLines = 1;
    row.forEach((cell) => {
      const explicitLines = String(cell || '').split('\n');
      let wrappedLines = 0;
      explicitLines.forEach((line) => {
        wrappedLines += Math.max(1, Math.ceil(Math.max(1, line.length) / charsPerLine));
      });
      if (wrappedLines > maxLines) maxLines = wrappedLines;
    });
    return Math.max(30, 14 + maxLines * 15);
  });
}

export function computeQuoteBubbleBox(meta: QuoteBubbleMeta): {width: number; height: number} {
  const text = meta.text || '';
  const fontSize = Math.max(10, Math.min(28, meta.fontSize || 14));
  const width = Math.max(168, Math.min(320, text.length > 60 ? 256 : 196));
  const charsPerLine = Math.max(12, Math.floor((width - 28) / (fontSize * 0.56)));
  const lines = text.split('\n').reduce((sum, l) => sum + Math.max(1, Math.ceil(Math.max(1, l.length) / charsPerLine)), 0);
  const height = Math.max(58, 28 + lines * Math.round(fontSize * 1.42));
  return {width, height};
}

export function normalizeChecklistItems(items: ChecklistItemMeta[]): ChecklistItemMeta[] {
  return items
    .slice(0, SCRAPBOOK_MAX_CHECKLIST_ITEMS)
    .map((item, idx) => ({
      id: String(item.id || `chk_${Date.now()}_${idx}`),
      text: sanitizeCanvasText(item.text || '', 200),
      done: Boolean(item.done),
    }));
}

export function createDefaultChecklistMeta(): ChecklistNoteMeta {
  return {
    title: 'TO-DO MINI',
    bgColor: '#FEF9E7',
    borderColor: '#E5D39F',
    textColor: '#5C4B28',
    fontFamily: 'Patrick Hand',
    items: [
      {id: 'chk_1', text: 'Target utama hari ini', done: false},
      {id: 'chk_2', text: 'Istirahat & minum air', done: false},
      {id: 'chk_3', text: 'Tulis 1 hal disyukuri', done: true},
    ],
  };
}

export interface PaperColorPreset {
  id: string;
  label: string;
  color: string;
  patternColor: string;
  isDark?: boolean;
}

export const PAPER_COLOR_PRESETS: PaperColorPreset[] = [
  {id: 'snow', label: 'Putih Salju', color: '#FFFFFF', patternColor: '#2563EB'},
  {id: 'cream', label: 'Warm Cream', color: '#FCF8F0', patternColor: '#B59B78'},
  {id: 'kraft', label: 'Vintage Kraft', color: '#EFE3CF', patternColor: '#8C7051'},
  {id: 'blush', label: 'Soft Blush', color: '#FDF2F4', patternColor: '#D48A9E'},
  {id: 'sage', label: 'Sage Mist', color: '#F1F6F2', patternColor: '#6D9278'},
  {id: 'sky', label: 'Sky Mist', color: '#F0F6FC', patternColor: '#4B82C3'},
  {id: 'lavender', label: 'Lavender Pale', color: '#F5F2FC', patternColor: '#8B79C5'},
  {id: 'charcoal', label: 'Charcoal Dark', color: '#171C26', patternColor: '#93C5FD', isDark: true},
];

export const PAPER_TEXTURE_OPTIONS: Array<{id: PaperTexture; label: string}> = [
  {id: 'plain', label: 'Polos'},
  {id: 'dotted', label: 'Titik (Dot)'},
  {id: 'grid', label: 'Kotak (Grid)'},
  {id: 'lined', label: 'Garis (Lined)'},
  {id: 'cornell', label: 'Cornell Notes'},
  {id: 'isometric', label: 'Isometrik'},
  {id: 'grain', label: 'Paper Grain'},
];

export const JOURNAL_FONT_OPTIONS: Array<{id: JournalFontFamily; label: string; styleLabel: string}> = [
  {id: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans', styleLabel: 'Modern Sans'},
  {id: 'Playfair Display', label: 'Playfair Display', styleLabel: 'Serif Elegan'},
  {id: 'Caveat', label: 'Caveat', styleLabel: 'Handwriting Estetik'},
  {id: 'Patrick Hand', label: 'Patrick Hand', styleLabel: 'Tulisan Binder'},
  {id: 'Quicksand', label: 'Quicksand', styleLabel: 'Rounded Cute'},
  {id: 'JetBrains Mono', label: 'JetBrains Mono', styleLabel: 'Typewriter Mono'},
];

export type StickerCategoryId = 'washi' | 'doodles' | 'labels' | 'frames';

export type VectorStickerId =
  // Washi Tape & Paper Tear
  | 'washi-grid-sage'
  | 'washi-gingham-blue'
  | 'washi-dots-blush'
  | 'washi-kraft-stripe'
  | 'washi-paper-tear'
  | 'washi-lavender-minimal'
  // Doodles & Cute Icons
  | 'doodle-sparkle'
  | 'doodle-cloud'
  | 'doodle-coquette-bow'
  | 'doodle-coffee'
  | 'doodle-paperclip'
  | 'doodle-flower'
  | 'doodle-cat'
  | 'doodle-leaf'
  | 'doodle-moon'
  | 'doodle-star'
  // Labels, Stamps & Badges (editable text!)
  | 'label-today'
  | 'label-notes'
  | 'check-badge'
  | 'focus-seal'
  | 'label-selfcare'
  | 'postage-stamp'
  | 'bookmark-ribbon'
  | 'date-label-retro'
  | 'mood-sticker'
  // Frames & Cards (editable text!)
  | 'minimal-frame'
  | 'sticky-rounded'
  | 'polaroid-frame-empty'
  | 'photobooth-strip'
  | 'quote-bubble'
  | 'checklist-note';

export interface StickerCatalogItem {
  id: VectorStickerId;
  label: string;
  category: StickerCategoryId;
  accent: string;
  editable?: boolean;
}

export const STICKER_CATEGORIES: Array<{id: StickerCategoryId; label: string}> = [
  {id: 'washi', label: 'Washi & Paper'},
  {id: 'doodles', label: 'Doodles & Ikon'},
  {id: 'labels', label: 'Label & Stamp'},
  {id: 'frames', label: 'Frame & Card'},
];

export const STICKER_CATALOG: StickerCatalogItem[] = [
  // Washi Tape & Paper Tear
  {id: 'washi-grid-sage', label: 'Grid Sage', category: 'washi', accent: '#6D9278', editable: true},
  {id: 'washi-gingham-blue', label: 'Gingham Sky', category: 'washi', accent: '#60A5FA', editable: true},
  {id: 'washi-dots-blush', label: 'Dots Blush', category: 'washi', accent: '#D98CA3', editable: true},
  {id: 'washi-kraft-stripe', label: 'Kraft Stripe', category: 'washi', accent: '#A68966', editable: true},
  {id: 'washi-paper-tear', label: 'Kertas Sobek', category: 'washi', accent: '#CBB89D', editable: false},
  {id: 'washi-lavender-minimal', label: 'Mist Lavender', category: 'washi', accent: '#9B8CD6', editable: true},
  // Doodles & Cute Icons
  {id: 'doodle-sparkle', label: 'Sparkle Tipis', category: 'doodles', accent: '#60A5FA'},
  {id: 'doodle-cloud', label: 'Awan Lembut', category: 'doodles', accent: '#7FA8CE'},
  {id: 'doodle-coquette-bow', label: 'Pita Halus', category: 'doodles', accent: '#D48A9E'},
  {id: 'doodle-coffee', label: 'Kopi Aesthetic', category: 'doodles', accent: '#8C6B52'},
  {id: 'doodle-paperclip', label: 'Paper Clip', category: 'doodles', accent: '#64748B'},
  {id: 'doodle-flower', label: 'Bunga Line-Art', category: 'doodles', accent: '#7B9E87'},
  {id: 'doodle-cat', label: 'Kucing Minimalis', category: 'doodles', accent: '#475569'},
  {id: 'doodle-leaf', label: 'Daun Botanical', category: 'doodles', accent: '#6D9278'},
  {id: 'doodle-moon', label: 'Bulan Sabit', category: 'doodles', accent: '#6E8EC2'},
  {id: 'doodle-star', label: 'Bintang Pastel', category: 'doodles', accent: '#D6A456'},
  // Label, Stamp & Badge
  {id: 'label-today', label: 'Stamp TODAY', category: 'labels', accent: '#3B6CB7', editable: true},
  {id: 'label-notes', label: 'Stamp NOTES', category: 'labels', accent: '#708090', editable: true},
  {id: 'check-badge', label: 'Badge DONE', category: 'labels', accent: '#4B8B6F', editable: true},
  {id: 'focus-seal', label: 'Focus Seal', category: 'labels', accent: '#2E72A8', editable: true},
  {id: 'label-selfcare', label: 'SELF CARE', category: 'labels', accent: '#C17F91', editable: true},
  {id: 'postage-stamp', label: 'Prangko Pos', category: 'labels', accent: '#5A739C', editable: true},
  {id: 'bookmark-ribbon', label: 'Bookmark', category: 'labels', accent: '#4A6FA5', editable: true},
  {id: 'date-label-retro', label: 'Label Tanggal', category: 'labels', accent: '#8C7051', editable: true},
  {id: 'mood-sticker', label: 'Sticker Mood', category: 'labels', accent: '#6D9278', editable: true},
  // Frames & Cards
  {id: 'minimal-frame', label: 'Card Frame', category: 'frames', accent: '#64748B', editable: true},
  {id: 'sticky-rounded', label: 'Sticky Note', category: 'frames', accent: '#D6B975', editable: true},
  {id: 'polaroid-frame-empty', label: 'Bingkai Polaroid', category: 'frames', accent: '#94A3B8', editable: true},
  {id: 'photobooth-strip', label: 'Photobooth Strip', category: 'frames', accent: '#64748B', editable: true},
  {id: 'quote-bubble', label: 'Gelembung Kutipan', category: 'frames', accent: '#4B82C3', editable: true},
  {id: 'checklist-note', label: 'Memo Checklist', category: 'frames', accent: '#B89B54', editable: true},
];

export function isLightHex(hex: string): boolean {
  const clean = (hex || '#ffffff').replace('#', '');
  if (clean.length !== 6) return true;
  const r = parseInt(clean.slice(0, 2), 16) || 255;
  const g = parseInt(clean.slice(2, 4), 16) || 255;
  const b = parseInt(clean.slice(4, 6), 16) || 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.55;
}
