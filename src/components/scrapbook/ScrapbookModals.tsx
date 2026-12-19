import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Columns,
  Plus,
  Rows,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import type {JournalFontFamily} from '../../types/pixelbind';
import {
  addTableColumn,
  addTableRow,
  JOURNAL_FONT_OPTIONS,
  removeTableColumn,
  removeTableRow,
  SCRAPBOOK_MAX_CHECKLIST_ITEMS,
  SCRAPBOOK_MAX_TABLE_COLS,
  SCRAPBOOK_MAX_TABLE_ROWS,
  type ChecklistNoteMeta,
  type CustomTableMeta,
  type LabeledStickerMeta,
  type QuoteBubbleMeta,
} from '../../utils/scrapbookLogic';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  onClose: () => void;
  children: React.ReactNode;
}

const ModalShell: React.FC<ModalShellProps> = ({
  title,
  subtitle,
  maxWidthClass = 'max-w-md',
  onClose,
  children,
}) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4 overflow-y-auto">
    <div
      className={`w-full ${maxWidthClass} rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4 my-8 shadow-2xl`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold">{title}</h3>
          {subtitle && <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup editor"
          className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {children}
    </div>
  </div>
);

export const PlainTextEditorModal: React.FC<{
  value: string;
  fontSize: number;
  fill: string;
  fontFamily: JournalFontFamily;
  onChangeValue: (v: string) => void;
  onChangeFontSize: (v: number) => void;
  onChangeFill: (v: string) => void;
  onChangeFontFamily: (v: JournalFontFamily) => void;
  onSave: () => void;
  onClose: () => void;
}> = ({
  value,
  fontSize,
  fill,
  fontFamily,
  onChangeValue,
  onChangeFontSize,
  onChangeFill,
  onChangeFontFamily,
  onSave,
  onClose,
}) => (
  <ModalShell
    title="Edit Teks Kanvas"
    subtitle="Mendukung multi-baris, ukuran, warna, dan pilihan font."
    onClose={onClose}
  >
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
      className="space-y-3"
    >
      <textarea
        rows={4}
        value={value}
        onChange={(e) => onChangeValue(e.target.value)}
        placeholder="Tulis catatan atau kosongkan teks..."
        autoFocus
        className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm resize-y"
        style={{fontFamily}}
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
        <label className="space-y-1">
          <span className="text-[11px] font-semibold text-[var(--text-muted)]">Font</span>
          <select
            value={fontFamily}
            onChange={(e) => onChangeFontFamily(e.target.value as JournalFontFamily)}
            className="w-full px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            {JOURNAL_FONT_OPTIONS.map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] font-semibold text-[var(--text-muted)]">Ukuran ({fontSize}px)</span>
          <input
            type="number"
            min={10}
            max={72}
            value={fontSize}
            onChange={(e) => onChangeFontSize(Math.max(10, Math.min(72, Number(e.target.value) || 18)))}
            className="w-full px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono-num"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] font-semibold text-[var(--text-muted)]">Warna Teks</span>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={fill.startsWith('#') ? fill : '#2563EB'}
              onChange={(e) => onChangeFill(e.target.value)}
              className="w-9 h-8 rounded-lg border border-[var(--border-subtle)] cursor-pointer"
            />
            <span className="font-mono-num text-[11px]">{fill}</span>
          </div>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <button
          type="button"
          onClick={() => onChangeValue('')}
          className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 text-xs font-medium"
        >
          Kosongkan Teks
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium">
            Batal
          </button>
          <button type="submit" className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold">
            Simpan
          </button>
        </div>
      </div>
    </form>
  </ModalShell>
);

export const QuoteBubbleEditorModal: React.FC<{
  meta: QuoteBubbleMeta;
  onChange: (next: QuoteBubbleMeta) => void;
  onSave: () => void;
  onClose: () => void;
}> = ({meta, onChange, onSave, onClose}) => (
  <ModalShell
    title="Edit Gelembung Kutipan"
    subtitle="Kotak gelembung menyesuaikan panjang teks secara otomatis (word wrap)."
    onClose={onClose}
  >
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
      className="space-y-3"
    >
      <textarea
        rows={4}
        value={meta.text}
        onChange={(e) => onChange({...meta, text: e.target.value})}
        placeholder="Tulis kutipan favoritmu atau kosongkan..."
        autoFocus
        className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm resize-y"
        style={{fontFamily: meta.fontFamily || 'Caveat'}}
      />
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
        <label className="space-y-1 col-span-2 sm:col-span-1">
          <span className="text-[11px] font-semibold text-[var(--text-muted)]">Font</span>
          <select
            value={meta.fontFamily || 'Caveat'}
            onChange={(e) => onChange({...meta, fontFamily: e.target.value as JournalFontFamily})}
            className="w-full px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            {JOURNAL_FONT_OPTIONS.map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] font-semibold text-[var(--text-muted)]">Ukuran</span>
          <input
            type="number"
            min={10}
            max={28}
            value={meta.fontSize}
            onChange={(e) => onChange({...meta, fontSize: Math.max(10, Math.min(28, Number(e.target.value) || 14))})}
            className="w-full px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono-num"
          />
        </label>
        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-[var(--text-muted)] block">Perataan</span>
          <div className="flex gap-1">
            {([['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight]] as const).map(([al, Icon]) => (
              <button
                key={al}
                type="button"
                onClick={() => onChange({...meta, align: al})}
                className={`p-1.5 rounded-lg border ${meta.align === al ? 'bg-[var(--primary)] text-white border-[var(--primary)]' : 'border-[var(--border-subtle)]'}`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 text-xs">
        <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <span>Warna Teks</span>
          <input type="color" value={meta.textColor} onChange={(e) => onChange({...meta, textColor: e.target.value})} className="w-7 h-6 rounded cursor-pointer" />
        </label>
        <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <span>Warna Bubble</span>
          <input type="color" value={meta.bgColor} onChange={(e) => onChange({...meta, bgColor: e.target.value})} className="w-7 h-6 rounded cursor-pointer" />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <button
          type="button"
          onClick={() => onChange({...meta, text: ''})}
          className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 text-xs font-medium"
        >
          Kosongkan Teks
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium">
            Batal
          </button>
          <button type="submit" className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold">
            Simpan
          </button>
        </div>
      </div>
    </form>
  </ModalShell>
);

export const LabeledStickerEditorModal: React.FC<{
  meta: LabeledStickerMeta;
  onChange: (next: LabeledStickerMeta) => void;
  onSave: () => void;
  onClose: () => void;
}> = ({meta, onChange, onSave, onClose}) => (
  <ModalShell
    title="Edit Isi Stiker / Bingkai"
    subtitle="Ubah atau kosongkan teks label tanpa merusak bentuk stiker."
    onClose={onClose}
  >
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
      className="space-y-3"
    >
      <label className="block space-y-1">
        <span className="text-[11px] font-semibold text-[var(--text-muted)]">
          {meta.kind === 'polaroid-photo' || meta.kind === 'polaroid-frame-empty'
            ? 'Caption Polaroid'
            : meta.kind === 'sticky-rounded'
            ? 'Isi Catatan Sticky'
            : 'Label Utama'}
        </span>
        {meta.kind === 'sticky-rounded' || meta.kind === 'minimal-frame' ? (
          <textarea
            rows={3}
            value={meta.label}
            onChange={(e) => onChange({...meta, label: e.target.value})}
            placeholder="Kosongkan jika ingin tanpa teks..."
            autoFocus
            className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
          />
        ) : (
          <input
            type="text"
            value={meta.label}
            onChange={(e) => onChange({...meta, label: e.target.value})}
            placeholder="Kosongkan jika ingin tanpa teks..."
            autoFocus
            className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
          />
        )}
      </label>

      {(meta.kind === 'date-label-retro' ||
        meta.kind === 'postage-stamp' ||
        meta.kind === 'minimal-frame' ||
        meta.kind === 'photobooth-strip' ||
        meta.kind === 'mood-sticker') && (
        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-[var(--text-muted)]">Sub-Label / Teks Bawah (Opsional)</span>
          <input
            type="text"
            value={meta.subLabel || ''}
            onChange={(e) => onChange({...meta, subLabel: e.target.value})}
            placeholder="Contoh: 19 DES 2026 / Tenang"
            className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
          />
        </label>
      )}

      <div className="grid grid-cols-2 gap-2 text-xs">
        <label className="space-y-1">
          <span className="text-[11px] font-semibold text-[var(--text-muted)]">Font</span>
          <select
            value={meta.fontFamily || 'Plus Jakarta Sans'}
            onChange={(e) => onChange({...meta, fontFamily: e.target.value as JournalFontFamily})}
            className="w-full px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            {JOURNAL_FONT_OPTIONS.map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] font-semibold text-[var(--text-muted)]">Warna Teks</span>
          <input
            type="color"
            value={meta.textColor || '#0F172A'}
            onChange={(e) => onChange({...meta, textColor: e.target.value})}
            className="w-full h-8 rounded-lg border border-[var(--border-subtle)] cursor-pointer"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <button
          type="button"
          onClick={() => onChange({...meta, label: '', subLabel: ''})}
          className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 text-xs font-medium"
        >
          Kosongkan Teks
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium">
            Batal
          </button>
          <button type="submit" className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold">
            Simpan
          </button>
        </div>
      </div>
    </form>
  </ModalShell>
);

export const ChecklistNoteEditorModal: React.FC<{
  meta: ChecklistNoteMeta;
  onChange: (next: ChecklistNoteMeta) => void;
  onSave: () => void;
  onClose: () => void;
}> = ({meta, onChange, onSave, onClose}) => {
  const [newItemText, setNewItemText] = React.useState('');

  const addItem = () => {
    const clean = newItemText.trim();
    if (!clean || meta.items.length >= SCRAPBOOK_MAX_CHECKLIST_ITEMS) return;
    onChange({
      ...meta,
      items: [...meta.items, {id: `chk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, text: clean, done: false}],
    });
    setNewItemText('');
  };

  return (
    <ModalShell
      title="Edit Memo Checklist"
      subtitle={`Maks. ${SCRAPBOOK_MAX_CHECKLIST_ITEMS} item. Centang, ubah, atau hapus satu item tanpa menghapus papan.`}
      maxWidthClass="max-w-lg"
      onClose={onClose}
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">Judul Memo</span>
            <input
              type="text"
              value={meta.title}
              onChange={(e) => onChange({...meta, title: e.target.value})}
              placeholder="TO-DO MINI"
              className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-bold"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">Font</span>
            <select
              value={meta.fontFamily || 'Patrick Hand'}
              onChange={(e) => onChange({...meta, fontFamily: e.target.value as JournalFontFamily})}
              className="w-full px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
            >
              {JOURNAL_FONT_OPTIONS.map((f) => (
                <option key={f.id} value={f.id}>{f.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
          {meta.items.map((item) => (
            <div key={item.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...meta,
                    items: meta.items.map((x) => (x.id === item.id ? {...x, done: !x.done} : x)),
                  })
                }
                aria-label={item.done ? 'Batal selesai' : 'Tandai selesai'}
                className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${
                  item.done ? 'bg-[var(--primary)] border-[var(--primary)] text-white' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                }`}
              >
                {item.done && <Check className="w-3.5 h-3.5" />}
              </button>
              <input
                type="text"
                value={item.text}
                onChange={(e) =>
                  onChange({
                    ...meta,
                    items: meta.items.map((x) => (x.id === item.id ? {...x, text: e.target.value} : x)),
                  })
                }
                className={`flex-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs ${
                  item.done ? 'line-through opacity-65' : ''
                }`}
              />
              <button
                type="button"
                onClick={() => onChange({...meta, items: meta.items.filter((x) => x.id !== item.id)})}
                aria-label="Hapus item checklist"
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newItemText}
            onChange={(e) => setNewItemText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addItem();
              }
            }}
            placeholder="Tambah item baru..."
            className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
          />
          <button
            type="button"
            disabled={meta.items.length >= SCRAPBOOK_MAX_CHECKLIST_ITEMS}
            onClick={addItem}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] text-xs font-semibold disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" /> Item
          </button>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium">
            Batal
          </button>
          <button type="button" onClick={onSave} className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold">
            Simpan Memo
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

export const CustomTableEditorModal: React.FC<{
  editing: boolean;
  meta: CustomTableMeta;
  onChange: (next: CustomTableMeta) => void;
  onSave: () => void;
  onClose: () => void;
}> = ({editing, meta, onChange, onSave, onClose}) => (
  <ModalShell
    title={editing ? 'Edit Tabel Custom di Kanvas' : 'Buat Tabel Custom Estetik'}
    subtitle={`Maks. ${SCRAPBOOK_MAX_TABLE_ROWS} baris × ${SCRAPBOOK_MAX_TABLE_COLS} kolom. Tinggi baris otomatis menyesuaikan teks panjang.`}
    maxWidthClass="max-w-3xl"
    onClose={onClose}
  >
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
      className="space-y-3"
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input
          type="text"
          value={meta.title}
          onChange={(e) => onChange({...meta, title: e.target.value})}
          placeholder="Judul Tabel (kosongkan jika tidak perlu)"
          className="sm:col-span-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold"
        />
        <select
          value={meta.fontFamily || 'Plus Jakarta Sans'}
          onChange={(e) => onChange({...meta, fontFamily: e.target.value as JournalFontFamily})}
          className="px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
        >
          {JOURNAL_FONT_OPTIONS.map((f) => (
            <option key={f.id} value={f.id}>{f.label}</option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={meta.rows >= SCRAPBOOK_MAX_TABLE_ROWS}
            onClick={() => onChange(addTableRow(meta))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] font-semibold disabled:opacity-45"
          >
            <Rows className="w-3.5 h-3.5" /> + Baris ({meta.rows})
          </button>
          <button
            type="button"
            disabled={meta.cols >= SCRAPBOOK_MAX_TABLE_COLS}
            onClick={() => onChange(addTableColumn(meta))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] font-semibold disabled:opacity-45"
          >
            <Columns className="w-3.5 h-3.5" /> + Kolom ({meta.cols})
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[var(--text-muted)]">Aksen:</span>
          {['#2563EB', '#4B82C3', '#6D9278', '#B89B54', '#C17F91', '#475569'].map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => onChange({...meta, accent: hex})}
              style={{backgroundColor: hex}}
              className={`w-5 h-5 rounded-md ${meta.accent === hex ? 'ring-2 ring-offset-1 ring-blue-500' : ''}`}
              aria-label={`Pilih warna aksen ${hex}`}
            />
          ))}
        </div>
      </div>

      <div className="overflow-x-auto max-h-[50vh] border border-[var(--border-subtle)] rounded-xl">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-[var(--bg-inset)]">
              <th className="w-8 p-1 text-[10px] text-[var(--text-muted)]">#</th>
              {Array.from({length: meta.cols}).map((_, cIdx) => (
                <th key={cIdx} className="p-1 text-right">
                  <button
                    type="button"
                    disabled={meta.cols <= 1}
                    onClick={() => onChange(removeTableColumn(meta, cIdx))}
                    className="inline-flex items-center gap-0.5 text-[10px] text-rose-500 disabled:opacity-30 px-1"
                    title={`Hapus kolom ${cIdx + 1}`}
                  >
                    <Trash2 className="w-3 h-3" /> K{cIdx + 1}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {meta.cells.map((row, rIdx) => (
              <tr key={rIdx} className="border-t border-[var(--border-subtle)]">
                <td className="p-1 text-center align-top">
                  <button
                    type="button"
                    disabled={meta.rows <= 1}
                    onClick={() => onChange(removeTableRow(meta, rIdx))}
                    className="p-1 text-rose-500 disabled:opacity-30"
                    title={`Hapus baris ${rIdx + 1}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </td>
                {row.map((val, cIdx) => (
                  <td key={cIdx} className="p-1 align-top min-w-[116px]">
                    <textarea
                      rows={rIdx === 0 ? 1 : 2}
                      value={val}
                      onChange={(e) => {
                        const nextCells = meta.cells.map((r) => [...r]);
                        nextCells[rIdx][cIdx] = e.target.value;
                        onChange({...meta, cells: nextCells});
                      }}
                      placeholder={rIdx === 0 ? `Header ${cIdx + 1}` : 'Isi sel...'}
                      className={`w-full px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs resize-y ${
                        rIdx === 0 ? 'bg-[var(--primary-soft)] font-bold' : 'bg-[var(--bg-surface)]'
                      }`}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)]">
          Batal
        </button>
        <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold">
          {editing ? 'Simpan Tabel' : 'Masukkan ke Kanvas'}
        </button>
      </div>
    </form>
  </ModalShell>
);

export const UploadPhotoPreviewModal: React.FC<{
  rawUrl: string;
  cutUrl: string;
  enableRemoveBg: boolean;
  tolerance: number;
  processing: boolean;
  usePolaroid: boolean;
  caption: string;
  onToggleRemoveBg: (enabled: boolean) => void;
  onChangeTolerance: (t: number) => void;
  onTogglePolaroid: (val: boolean) => void;
  onChangeCaption: (val: string) => void;
  onInsert: () => void;
  onClose: () => void;
}> = ({
  rawUrl,
  cutUrl,
  enableRemoveBg,
  tolerance,
  processing,
  usePolaroid,
  caption,
  onToggleRemoveBg,
  onChangeTolerance,
  onTogglePolaroid,
  onChangeCaption,
  onInsert,
  onClose,
}) => {
  const [compareOriginal, setCompareOriginal] = React.useState(false);
  const shownUrl = compareOriginal || !enableRemoveBg ? rawUrl : cutUrl || rawUrl;

  return (
    <ModalShell
      title="Pratinjau Upload Foto"
      subtitle="Hapus latar belakang polos secara instan & kompres WebP otomatis sebelum masuk kanvas."
      maxWidthClass="max-w-lg"
      onClose={onClose}
    >
      <div className="space-y-3">
        <div
          className="relative w-full h-60 rounded-xl border border-[var(--border-subtle)] flex items-center justify-center overflow-hidden p-3"
          style={{
            backgroundImage:
              'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
            backgroundSize: '16px 16px',
            backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
          }}
        >
          {processing ? (
            <span className="text-xs font-semibold text-[var(--primary)] bg-white/90 px-3 py-1.5 rounded-lg">
              Memproses transparansi &amp; kompresi...
            </span>
          ) : (
            <img src={shownUrl} alt="Pratinjau upload" className="max-h-full max-w-full object-contain" />
          )}
          <button
            type="button"
            onPointerDown={() => setCompareOriginal(true)}
            onPointerUp={() => setCompareOriginal(false)}
            onPointerLeave={() => setCompareOriginal(false)}
            onClick={() => setCompareOriginal((v) => !v)}
            className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-slate-900/75 text-white text-[11px] font-medium"
          >
            {compareOriginal ? 'Foto Asli' : 'Bandingkan Asli'}
          </button>
        </div>

        <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] cursor-pointer">
          <div className="flex items-center gap-2">
            <Scissors className="w-4 h-4 text-[var(--primary)]" />
            <div>
              <p className="text-xs font-bold">Hapus Background (Remove BG)</p>
              <p className="text-[11px] text-[var(--text-muted)]">Mode cepat untuk latar polos + penghalusan tepi</p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={enableRemoveBg}
            onChange={(e) => onToggleRemoveBg(e.target.checked)}
            className="w-4 h-4 accent-[var(--primary)]"
          />
        </label>

        {enableRemoveBg && (
          <div className="px-1 space-y-1">
            <div className="flex justify-between text-xs">
              <span className="font-medium">Sensitivitas / Toleransi Warna Latar</span>
              <span className="font-mono-num font-bold text-[var(--primary)]">{tolerance}</span>
            </div>
            <input
              type="range"
              min={8}
              max={95}
              value={tolerance}
              onChange={(e) => onChangeTolerance(Number(e.target.value))}
              className="w-full accent-[var(--primary)]"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={usePolaroid}
              onChange={(e) => onTogglePolaroid(e.target.checked)}
              className="accent-[var(--primary)]"
            />
            <span className="font-medium">Bingkai Polaroid</span>
          </label>
          {usePolaroid && (
            <input
              type="text"
              value={caption}
              onChange={(e) => onChangeCaption(e.target.value)}
              placeholder="Caption bawah Polaroid (opsional)"
              className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
            />
          )}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)]">
            Batal
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={onInsert}
            className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold disabled:opacity-50"
          >
            Masukkan ke Kanvas
          </button>
        </div>
      </div>
    </ModalShell>
  );
};
