import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addTableColumn,
  addTableRow,
  computeQuoteBubbleBox,
  computeTableRowHeights,
  createDefaultChecklistMeta,
  isLightHex,
  normalizeChecklistItems,
  normalizeTableMeta,
  removeTableColumn,
  removeTableRow,
  sanitizeCanvasText,
  SCRAPBOOK_MAX_TABLE_COLS,
  SCRAPBOOK_MAX_TABLE_ROWS,
  STICKER_CATALOG,
} from './scrapbookLogic';

test('sanitizeCanvasText strips HTML/script tags and preserves newlines', () => {
  const dirty = 'Halo <script>alert(1)</script><b>Dunia</b>\nBaris 2\u0000';
  const clean = sanitizeCanvasText(dirty);
  assert.equal(clean.includes('<script>'), false);
  assert.equal(clean.includes('<b>'), false);
  assert.equal(clean, 'Halo Dunia\nBaris 2');
});

test('custom table add/remove row and column clamp safely', () => {
  let meta = normalizeTableMeta({title: 'Jadwal', rows: 2, cols: 2, cells: [['A', 'B'], ['1', '2']]});
  assert.equal(meta.rows, 2);
  assert.equal(meta.cols, 2);

  meta = addTableRow(meta);
  assert.equal(meta.rows, 3);
  meta = addTableColumn(meta);
  assert.equal(meta.cols, 3);
  assert.equal(meta.cells[0][2], 'Kolom 3');

  // Remove down to 1x1 and ensure minimum is clamped
  meta = removeTableRow(removeTableRow(removeTableRow(meta, 0), 0), 0);
  meta = removeTableColumn(removeTableColumn(removeTableColumn(meta, 0), 0), 0);
  assert.equal(meta.rows, 1);
  assert.equal(meta.cols, 1);

  // Respect upper bounds
  let big = normalizeTableMeta({rows: SCRAPBOOK_MAX_TABLE_ROWS, cols: SCRAPBOOK_MAX_TABLE_COLS});
  big = addTableRow(big);
  big = addTableColumn(big);
  assert.equal(big.rows, SCRAPBOOK_MAX_TABLE_ROWS);
  assert.equal(big.cols, SCRAPBOOK_MAX_TABLE_COLS);
});

test('computeTableRowHeights grows dynamically for wrapped long text', () => {
  const shortTable = normalizeTableMeta({rows: 1, cols: 2, cells: [['A', 'B']]});
  const longTable = normalizeTableMeta({
    rows: 1,
    cols: 2,
    cells: [['Ini adalah teks panjang yang pasti turun ke beberapa baris di dalam tabel custom', 'B']],
  });
  const hShort = computeTableRowHeights(shortTable)[0];
  const hLong = computeTableRowHeights(longTable)[0];
  assert.ok(hLong > hShort, `Expected ${hLong} > ${hShort}`);
});

test('computeQuoteBubbleBox expands height for multiline quotes', () => {
  const shortBox = computeQuoteBubbleBox({
    text: 'Fokus',
    bgColor: '#fff',
    borderColor: '#000',
    textColor: '#000',
    fontSize: 14,
  });
  const longBox = computeQuoteBubbleBox({
    text: 'Baris 1\nBaris 2\nBaris 3\nBaris 4 yang cukup panjang untuk turun baris lagi',
    bgColor: '#fff',
    borderColor: '#000',
    textColor: '#000',
    fontSize: 16,
  });
  assert.ok(longBox.height > shortBox.height);
  assert.ok(longBox.width >= shortBox.width);
});

test('checklist normalization keeps valid defaults and sanitizes text', () => {
  const def = createDefaultChecklistMeta();
  assert.equal(def.items.length, 3);
  const norm = normalizeChecklistItems([
    {id: 'a', text: '<i>Cek</i> item', done: true},
    {id: '', text: 'Item 2', done: false},
  ]);
  assert.equal(norm[0].text, 'Cek item');
  assert.equal(norm[0].done, true);
  assert.ok(norm[1].id.length > 0);
});

test('sticker catalog ships 31 unique modern stickers across 4 categories', () => {
  assert.equal(STICKER_CATALOG.length, 31);
  const ids = new Set(STICKER_CATALOG.map((s) => s.id));
  assert.equal(ids.size, 31);
  const cats = new Set(STICKER_CATALOG.map((s) => s.category));
  assert.deepEqual(cats, new Set(['washi', 'doodles', 'labels', 'frames']));
  assert.equal(isLightHex('#FFFFFF'), true);
  assert.equal(isLightHex('#171C26'), false);
});
