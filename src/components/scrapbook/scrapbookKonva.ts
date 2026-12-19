import Konva from 'konva';
import {
  computeQuoteBubbleBox,
  computeTableRowHeights,
  createDefaultChecklistMeta,
  normalizeChecklistItems,
  normalizeTableMeta,
  sanitizeCanvasText,
  type ChecklistNoteMeta,
  type CustomTableMeta,
  type LabeledStickerMeta,
  type QuoteBubbleMeta,
  type VectorStickerId,
} from '../../utils/scrapbookLogic';

export function buildTableGroupContent(grp: Konva.Group, rawMeta: CustomTableMeta): void {
  const cfg = normalizeTableMeta(rawMeta);
  const colW = 112;
  const rowHeights = computeTableRowHeights(cfg, colW);
  const titleH = cfg.title.trim() ? 28 : 0;
  const totalW = cfg.cols * colW;
  const totalH = titleH + rowHeights.reduce((s, h) => s + h, 0);
  const font = cfg.fontFamily || 'Plus Jakarta Sans';

  grp.destroyChildren();
  grp.name('bindexel-table');
  grp.setAttr('tableMeta', JSON.stringify(cfg));

  grp.add(
    new Konva.Rect({
      width: totalW,
      height: totalH,
      fill: '#FFFFFF',
      stroke: cfg.accent,
      strokeWidth: 1.5,
      cornerRadius: 6,
    })
  );

  if (titleH > 0) {
    grp.add(
      new Konva.Rect({
        width: totalW,
        height: titleH,
        fill: cfg.accent,
        cornerRadius: [6, 6, 0, 0],
      })
    );
    grp.add(
      new Konva.Text({
        x: 10,
        y: 0,
        width: totalW - 20,
        height: titleH,
        verticalAlign: 'middle',
        text: cfg.title,
        fontSize: 11.5,
        fontStyle: 'bold',
        fontFamily: font,
        fill: '#FFFFFF',
        ellipsis: true,
        wrap: 'none',
      })
    );
  }

  let currY = titleH;
  for (let r = 0; r < cfg.rows; r++) {
    const rH = rowHeights[r];
    const isHeader = r === 0;
    for (let c = 0; c < cfg.cols; c++) {
      const cx = c * colW;
      grp.add(
        new Konva.Rect({
          x: cx,
          y: currY,
          width: colW,
          height: rH,
          fill: isHeader ? '#EFF6FF' : r % 2 === 1 ? '#FFFFFF' : '#F8FAFC',
          stroke: '#CBD5E1',
          strokeWidth: 0.9,
        })
      );
      grp.add(
        new Konva.Text({
          x: cx + 7,
          y: currY + 6,
          width: colW - 14,
          height: rH - 12,
          verticalAlign: 'middle',
          wrap: 'word',
          lineHeight: 1.25,
          text: cfg.cells[r]?.[c] ?? '',
          fontSize: 10.5,
          fontStyle: isHeader ? 'bold' : 'normal',
          fontFamily: font,
          fill: isHeader ? '#1E3A8A' : '#0F172A',
        })
      );
    }
    currY += rH;
  }
}

export function buildQuoteBubbleContent(grp: Konva.Group, rawMeta: QuoteBubbleMeta): void {
  const meta: QuoteBubbleMeta = {
    text: sanitizeCanvasText(rawMeta.text ?? '', 800),
    bgColor: rawMeta.bgColor || '#EDF5FD',
    borderColor: rawMeta.borderColor || '#7FA8CE',
    textColor: rawMeta.textColor || '#234566',
    fontSize: Math.max(10, Math.min(28, rawMeta.fontSize || 15)),
    fontFamily: rawMeta.fontFamily || 'Caveat',
    align: rawMeta.align || 'center',
  };
  const {width, height} = computeQuoteBubbleBox(meta);

  grp.destroyChildren();
  grp.name('bindexel-quote-bubble');
  grp.setAttr('quoteMeta', JSON.stringify(meta));

  grp.add(
    new Konva.Rect({
      width,
      height,
      cornerRadius: 16,
      fill: meta.bgColor,
      stroke: meta.borderColor,
      strokeWidth: 1.5,
    })
  );
  // Subtle speech bubble tail
  grp.add(
    new Konva.Path({
      data: `M 24 ${height - 1} L 18 ${height + 10} L 38 ${height - 1} Z`,
      fill: meta.bgColor,
      stroke: meta.borderColor,
      strokeWidth: 1.2,
    })
  );
  grp.add(
    new Konva.Text({
      x: 14,
      y: 12,
      width: width - 28,
      height: height - 24,
      text: meta.text,
      fontSize: meta.fontSize,
      fontFamily: meta.fontFamily,
      fill: meta.textColor,
      align: meta.align,
      verticalAlign: 'middle',
      wrap: 'word',
      lineHeight: 1.32,
    })
  );
}

export function buildChecklistNoteContent(grp: Konva.Group, rawMeta: ChecklistNoteMeta): void {
  const items = normalizeChecklistItems(rawMeta.items || []);
  const meta: ChecklistNoteMeta = {
    title: sanitizeCanvasText(rawMeta.title ?? '', 80),
    bgColor: rawMeta.bgColor || '#FEF9E7',
    borderColor: rawMeta.borderColor || '#E5D39F',
    textColor: rawMeta.textColor || '#5C4B28',
    fontFamily: rawMeta.fontFamily || 'Patrick Hand',
    items,
  };
  const width = 186;
  const headerH = meta.title.trim() ? 30 : 12;
  const rowH = 22;
  const height = Math.max(92, headerH + Math.max(1, items.length) * rowH + 16);

  grp.destroyChildren();
  grp.name('bindexel-checklist-note');
  grp.setAttr('checklistMeta', JSON.stringify(meta));

  grp.add(
    new Konva.Rect({
      width,
      height,
      cornerRadius: 10,
      fill: meta.bgColor,
      stroke: meta.borderColor,
      strokeWidth: 1.5,
      shadowBlur: 6,
      shadowOpacity: 0.08,
    })
  );
  // Subtle top tape accent
  grp.add(
    new Konva.Rect({
      x: width / 2 - 22,
      y: -7,
      width: 44,
      height: 13,
      cornerRadius: 2,
      fill: '#CBD5E1',
      opacity: 0.65,
    })
  );
  if (meta.title.trim()) {
    grp.add(
      new Konva.Text({
        x: 12,
        y: 10,
        width: width - 24,
        text: meta.title,
        fontSize: 10.5,
        fontStyle: 'bold',
        letterSpacing: 0.8,
        fontFamily: 'Plus Jakarta Sans',
        fill: meta.textColor,
      })
    );
  }
  items.forEach((item, idx) => {
    const y = headerH + idx * rowH;
    grp.add(
      new Konva.Rect({
        x: 12,
        y: y + 3,
        width: 12,
        height: 12,
        cornerRadius: 3,
        fill: item.done ? meta.borderColor : '#FFFFFF',
        stroke: meta.textColor,
        strokeWidth: 1,
      })
    );
    if (item.done) {
      grp.add(
        new Konva.Line({
          points: [14.5, y + 9, 17, y + 12, 22, y + 5.5],
          stroke: '#FFFFFF',
          strokeWidth: 1.6,
          lineCap: 'round',
          lineJoin: 'round',
        })
      );
    }
    grp.add(
      new Konva.Text({
        x: 30,
        y,
        width: width - 42,
        height: 18,
        verticalAlign: 'middle',
        ellipsis: true,
        wrap: 'none',
        text: item.text,
        fontSize: 12.5,
        fontFamily: meta.fontFamily,
        fill: meta.textColor,
        opacity: item.done ? 0.55 : 1,
        textDecoration: item.done ? 'line-through' : '',
      })
    );
  });
}

export function buildLabeledStickerContent(grp: Konva.Group, rawMeta: LabeledStickerMeta): void {
  const meta: LabeledStickerMeta = {
    ...rawMeta,
    label: sanitizeCanvasText(rawMeta.label ?? '', 240),
    subLabel: rawMeta.subLabel ? sanitizeCanvasText(rawMeta.subLabel, 80) : '',
  };
  const font = meta.fontFamily || 'Plus Jakarta Sans';
  const textColor = meta.textColor || '#1E293B';

  if (meta.kind === 'polaroid-photo') {
    grp.name('bindexel-labeled-sticker');
    grp.setAttr('stickerMeta', JSON.stringify(meta));
    // Preserve Konva.Image inside Polaroid photo group, update only caption text
    const existingCaption = grp.findOne('.bindexel-polaroid-caption') as Konva.Text | undefined;
    if (existingCaption) {
      existingCaption.text(meta.label);
      existingCaption.fontFamily(meta.fontFamily || 'Caveat');
      existingCaption.fill(textColor);
    } else {
      const frameRect = grp.findOne('Rect') as Konva.Rect | undefined;
      const w = frameRect ? frameRect.width() - 20 : 160;
      const h = frameRect ? frameRect.height() - 48 : 140;
      grp.add(
        new Konva.Text({
          name: 'bindexel-polaroid-caption',
          x: -2,
          y: h + 6,
          width: w + 4,
          height: 22,
          align: 'center',
          verticalAlign: 'middle',
          ellipsis: true,
          wrap: 'none',
          text: meta.label,
          fontSize: 13,
          fontFamily: meta.fontFamily || 'Caveat',
          fill: textColor,
        })
      );
    }
    return;
  }

  grp.destroyChildren();
  grp.name('bindexel-labeled-sticker');
  grp.setAttr('stickerMeta', JSON.stringify(meta));

  switch (meta.kind) {
    case 'washi': {
      grp.add(
        new Konva.Rect({
          width: 152,
          height: 26,
          fill: meta.bgColor || '#DDE8F8',
          opacity: 0.9,
          cornerRadius: 2,
          stroke: meta.accentColor || '#7FA8CE',
          strokeWidth: 0.8,
          dash: [4, 2],
        })
      );
      if (meta.label) {
        grp.add(
          new Konva.Text({
            width: 152,
            height: 26,
            align: 'center',
            verticalAlign: 'middle',
            text: meta.label,
            fontSize: 9.5,
            fontStyle: 'bold',
            letterSpacing: 1.2,
            fontFamily: font,
            fill: textColor,
            ellipsis: true,
            wrap: 'none',
          })
        );
      }
      break;
    }
    case 'bookmark-ribbon': {
      grp.add(
        new Konva.Path({
          data: 'M 0 0 H 48 V 78 L 24 62 L 0 78 Z',
          fill: meta.bgColor || '#4A6FA5',
          opacity: 0.92,
        })
      );
      if (meta.label) {
        grp.add(
          new Konva.Text({
            x: 2,
            y: 16,
            width: 44,
            align: 'center',
            text: meta.label,
            fontSize: 9.5,
            fontStyle: 'bold',
            fontFamily: font,
            fill: meta.textColor || '#FFFFFF',
            wrap: 'word',
          })
        );
      }
      break;
    }
    case 'focus-seal': {
      grp.add(new Konva.Circle({radius: 32, fill: meta.bgColor || '#EFF6FF', stroke: meta.accentColor || '#2E72A8', strokeWidth: 2}));
      grp.add(new Konva.Circle({radius: 26, stroke: meta.accentColor || '#2E72A8', strokeWidth: 0.9, dash: [3, 3]}));
      if (meta.label) {
        grp.add(
          new Konva.Text({
            x: -26,
            y: -10,
            width: 52,
            height: 20,
            align: 'center',
            verticalAlign: 'middle',
            text: meta.label,
            fontSize: 10,
            fontStyle: 'bold',
            fontFamily: font,
            fill: meta.textColor || '#1D4ED8',
            ellipsis: true,
            wrap: 'none',
          })
        );
      }
      break;
    }
    case 'check-badge':
    case 'stamp-notes':
    case 'stamp-today':
    case 'stamp-selfcare': {
      const bg = meta.bgColor || '#E8F3EC';
      const bd = meta.accentColor || '#4B8B6F';
      const tc = meta.textColor || '#235340';
      grp.add(new Konva.Rect({width: 96, height: 28, cornerRadius: 8, fill: bg, stroke: bd, strokeWidth: 1.4}));
      if (meta.label) {
        grp.add(
          new Konva.Text({
            width: 96,
            height: 28,
            align: 'center',
            verticalAlign: 'middle',
            text: meta.label,
            fontSize: 10,
            fontStyle: 'bold',
            letterSpacing: 0.8,
            fontFamily: font,
            fill: tc,
            ellipsis: true,
            wrap: 'none',
          })
        );
      }
      break;
    }
    case 'postage-stamp': {
      grp.add(new Konva.Rect({width: 84, height: 100, fill: '#F8FAFC', stroke: meta.accentColor || '#5A739C', strokeWidth: 1.8, dash: [4, 3], cornerRadius: 4}));
      grp.add(new Konva.Rect({x: 8, y: 8, width: 68, height: 58, fill: meta.bgColor || '#E3ECF8', cornerRadius: 2}));
      if (meta.label) {
        grp.add(
          new Konva.Text({
            x: 6,
            y: 70,
            width: 72,
            align: 'center',
            text: meta.label,
            fontSize: 9.5,
            fontStyle: 'bold',
            fontFamily: font,
            fill: meta.textColor || '#334E7A',
            ellipsis: true,
            wrap: 'none',
          })
        );
      }
      if (meta.subLabel) {
        grp.add(
          new Konva.Text({
            x: 6,
            y: 83,
            width: 72,
            align: 'center',
            text: meta.subLabel,
            fontSize: 7.5,
            fontFamily: font,
            fill: '#64748B',
            ellipsis: true,
            wrap: 'none',
          })
        );
      }
      break;
    }
    case 'date-label-retro': {
      grp.add(new Konva.Rect({width: 118, height: 42, fill: meta.bgColor || '#F7F1E5', stroke: meta.accentColor || '#8C7051', strokeWidth: 1.4, cornerRadius: 5}));
      grp.add(new Konva.Line({points: [0, 16, 118, 16], stroke: meta.accentColor || '#8C7051', strokeWidth: 0.8}));
      grp.add(new Konva.Text({x: 6, y: 2, width: 106, height: 14, align: 'center', verticalAlign: 'middle', text: meta.subLabel || 'DATE', fontSize: 8, fontStyle: 'bold', letterSpacing: 1.4, fontFamily: 'Plus Jakarta Sans', fill: meta.accentColor || '#8C7051'}));
      grp.add(new Konva.Text({x: 6, y: 17, width: 106, height: 24, align: 'center', verticalAlign: 'middle', text: meta.label, fontSize: 11.5, fontStyle: 'bold', fontFamily: font, fill: textColor, ellipsis: true, wrap: 'none'}));
      break;
    }
    case 'mood-sticker': {
      grp.add(new Konva.Rect({width: 108, height: 34, cornerRadius: 17, fill: meta.bgColor || '#EDF4EE', stroke: meta.accentColor || '#6D9278', strokeWidth: 1.4}));
      grp.add(new Konva.Circle({x: 18, y: 17, radius: 7, fill: meta.accentColor || '#6D9278', opacity: 0.35}));
      grp.add(new Konva.Text({x: 30, y: 4, width: 70, height: 15, text: meta.label, fontSize: 9.5, fontStyle: 'bold', fontFamily: font, fill: textColor, ellipsis: true, wrap: 'none'}));
      grp.add(new Konva.Text({x: 30, y: 18, width: 70, height: 12, text: meta.subLabel || 'MOOD', fontSize: 7.5, fontFamily: 'Plus Jakarta Sans', fill: '#64748B', ellipsis: true, wrap: 'none'}));
      break;
    }
    case 'sticky-rounded': {
      grp.add(new Konva.Rect({width: 148, height: 112, cornerRadius: 12, fill: meta.bgColor || '#FDF6DA', stroke: meta.accentColor || '#DFC883', strokeWidth: 1.2, shadowBlur: 6, shadowOpacity: 0.08}));
      grp.add(new Konva.Text({x: 12, y: 12, width: 124, height: 88, text: meta.label, fontSize: 13, fontFamily: meta.fontFamily || 'Patrick Hand', fill: meta.textColor || '#5C4B28', wrap: 'word', lineHeight: 1.35}));
      break;
    }
    case 'photobooth-strip': {
      grp.add(new Konva.Rect({width: 82, height: 196, cornerRadius: 4, fill: '#FFFFFF', stroke: '#CBD5E1', strokeWidth: 1.2, shadowBlur: 5, shadowOpacity: 0.1}));
      for (let i = 0; i < 3; i++) {
        grp.add(new Konva.Rect({x: 8, y: 8 + i * 54, width: 66, height: 48, fill: '#F1F5F9', stroke: '#E2E8F0', strokeWidth: 0.8}));
      }
      grp.add(new Konva.Text({x: 6, y: 171, width: 70, align: 'center', text: meta.label, fontSize: 9, fontStyle: 'bold', letterSpacing: 1, fontFamily: font, fill: textColor, ellipsis: true, wrap: 'none'}));
      if (meta.subLabel) {
        grp.add(new Konva.Text({x: 6, y: 183, width: 70, align: 'center', text: meta.subLabel, fontSize: 7.5, fontFamily: 'Plus Jakarta Sans', fill: '#64748B', ellipsis: true, wrap: 'none'}));
      }
      break;
    }
    case 'polaroid-frame-empty': {
      grp.add(new Konva.Rect({width: 146, height: 168, cornerRadius: 4, fill: '#FFFFFF', stroke: '#CBD5E1', strokeWidth: 1.2, shadowBlur: 6, shadowOpacity: 0.1}));
      grp.add(new Konva.Rect({x: 10, y: 10, width: 126, height: 122, fill: '#F1F5F9', stroke: '#E2E8F0', strokeWidth: 0.8}));
      grp.add(new Konva.Text({x: 10, y: 138, width: 126, height: 22, align: 'center', verticalAlign: 'middle', text: meta.label, fontSize: 13, fontFamily: meta.fontFamily || 'Caveat', fill: textColor, ellipsis: true, wrap: 'none'}));
      break;
    }
    case 'minimal-frame':
    default: {
      grp.add(new Konva.Rect({width: 162, height: 96, cornerRadius: 10, fill: meta.bgColor || '#FFFFFF', stroke: meta.accentColor || '#64748B', strokeWidth: 1.4, dash: [5, 4]}));
      if (meta.subLabel) {
        grp.add(new Konva.Text({x: 12, y: 10, width: 138, text: meta.subLabel, fontSize: 9.5, fontStyle: 'bold', letterSpacing: 1, fontFamily: 'Plus Jakarta Sans', fill: meta.accentColor || '#64748B'}));
      }
      grp.add(new Konva.Text({x: 12, y: meta.subLabel ? 28 : 14, width: 138, height: 58, text: meta.label, fontSize: 12.5, fontFamily: font, fill: textColor, wrap: 'word', lineHeight: 1.3}));
      break;
    }
  }
}

export function createStickerNode(
  stickerId: VectorStickerId,
  baseX: number,
  baseY: number,
  draggable: boolean,
  defaultFont: LabeledStickerMeta['fontFamily'],
  todayKey: string
): Konva.Node {
  const grp = new Konva.Group({x: baseX, y: baseY, draggable});

  // Washi tapes & paper tear
  if (stickerId === 'washi-grid-sage') {
    buildLabeledStickerContent(grp, {kind: 'washi', label: 'DAILY · SAGE', bgColor: '#E5EFE8', accentColor: '#6D9278', textColor: '#365441', fontFamily: defaultFont});
    grp.rotation(-4);
    return grp;
  }
  if (stickerId === 'washi-gingham-blue') {
    buildLabeledStickerContent(grp, {kind: 'washi', label: 'SKY · NOTES', bgColor: '#DFECFA', accentColor: '#60A5FA', textColor: '#1E40AF', fontFamily: defaultFont});
    grp.rotation(3);
    return grp;
  }
  if (stickerId === 'washi-dots-blush') {
    buildLabeledStickerContent(grp, {kind: 'washi', label: 'SOFT · MOMENT', bgColor: '#FAE8EE', accentColor: '#D98CA3', textColor: '#7B3C50', fontFamily: defaultFont});
    grp.rotation(-2);
    return grp;
  }
  if (stickerId === 'washi-kraft-stripe') {
    buildLabeledStickerContent(grp, {kind: 'washi', label: 'KRAFT · TAPE', bgColor: '#EFE2CD', accentColor: '#A68966', textColor: '#5B452F', fontFamily: defaultFont});
    grp.rotation(4);
    return grp;
  }
  if (stickerId === 'washi-lavender-minimal') {
    buildLabeledStickerContent(grp, {kind: 'washi', label: 'CALM · MIST', bgColor: '#EFEAF9', accentColor: '#9B8CD6', textColor: '#4A3C7C', fontFamily: defaultFont});
    grp.rotation(-3);
    return grp;
  }
  if (stickerId === 'washi-paper-tear') {
    grp.add(
      new Konva.Path({
        data: 'M 0 6 L 14 2 L 28 7 L 42 1 L 58 6 L 74 2 L 90 7 L 108 2 L 124 6 L 140 1 L 154 7 L 154 34 L 138 30 L 120 35 L 100 30 L 82 35 L 62 30 L 44 35 L 24 30 L 8 34 L 0 29 Z',
        fill: '#EFE4D2',
        stroke: '#CBB89D',
        strokeWidth: 1,
      })
    );
    return grp;
  }

  // Minimalist stationery doodles (line-art)
  if (stickerId === 'doodle-sparkle') {
    grp.add(new Konva.Star({x: 24, y: 24, numPoints: 4, innerRadius: 3.5, outerRadius: 17, fill: '#DCECFB', stroke: '#4B82C3', strokeWidth: 1.4}));
    grp.add(new Konva.Star({x: 44, y: 12, numPoints: 4, innerRadius: 2, outerRadius: 8, fill: '#FDE6B8', stroke: '#C89B4F', strokeWidth: 1.1}));
    return grp;
  }
  if (stickerId === 'doodle-cloud') {
    grp.add(new Konva.Path({data: 'M 14 36 Q 4 36 6 26 Q 8 18 18 18 Q 22 6 36 8 Q 48 10 48 20 Q 58 20 58 30 Q 58 36 48 36 Z', fill: '#F0F6FC', stroke: '#7FA8CE', strokeWidth: 1.5, lineJoin: 'round'}));
    return grp;
  }
  if (stickerId === 'doodle-coquette-bow') {
    grp.add(new Konva.Path({data: 'M 28 20 C 12 4 4 14 14 24 C 18 28 24 23 28 20 Z M 28 20 C 44 4 52 14 42 24 C 38 28 32 23 28 20 Z M 26 23 L 18 42 M 30 23 L 38 42', fill: '#FAE8EE', stroke: '#C97B92', strokeWidth: 1.4, lineCap: 'round', lineJoin: 'round'}));
    grp.add(new Konva.Circle({x: 28, y: 20, radius: 4, fill: '#F4CDD9', stroke: '#C97B92', strokeWidth: 1.2}));
    return grp;
  }
  if (stickerId === 'doodle-coffee') {
    grp.add(new Konva.Rect({x: 8, y: 20, width: 38, height: 30, cornerRadius: [3, 3, 12, 12], fill: '#F7EFE5', stroke: '#8C6B52', strokeWidth: 1.5}));
    grp.add(new Konva.Path({data: 'M 46 26 C 55 26 55 40 46 40', stroke: '#8C6B52', strokeWidth: 1.5, fill: 'transparent'}));
    grp.add(new Konva.Path({data: 'M 18 14 Q 20 8 18 4 M 27 14 Q 29 8 27 4 M 36 14 Q 38 8 36 4', stroke: '#94A3B8', strokeWidth: 1.2, lineCap: 'round'}));
    return grp;
  }
  if (stickerId === 'doodle-paperclip') {
    grp.add(new Konva.Path({data: 'M 22 44 L 22 14 A 8 8 0 0 1 38 14 L 38 48 A 12 12 0 0 1 14 48 L 14 22', stroke: '#64748B', strokeWidth: 2, lineCap: 'round', fill: 'transparent'}));
    return grp;
  }
  if (stickerId === 'doodle-flower') {
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      grp.add(new Konva.Circle({x: 28 + Math.cos(a) * 11, y: 28 + Math.sin(a) * 11, radius: 7, fill: '#F4F8F5', stroke: '#6D9278', strokeWidth: 1.2}));
    }
    grp.add(new Konva.Circle({x: 28, y: 28, radius: 6, fill: '#F8E3B5', stroke: '#C8A35D', strokeWidth: 1.2}));
    return grp;
  }
  if (stickerId === 'doodle-cat') {
    grp.add(new Konva.Path({data: 'M 14 26 L 14 10 L 24 18 L 36 18 L 46 10 L 46 26 C 48 40 40 48 30 48 C 20 48 12 40 14 26 Z', fill: '#F1F5F9', stroke: '#475569', strokeWidth: 1.5, lineJoin: 'round'}));
    grp.add(new Konva.Circle({x: 24, y: 31, radius: 2, fill: '#475569'}));
    grp.add(new Konva.Circle({x: 36, y: 31, radius: 2, fill: '#475569'}));
    grp.add(new Konva.Line({points: [28, 35, 30, 37, 32, 35], stroke: '#475569', strokeWidth: 1.2, lineCap: 'round'}));
    return grp;
  }
  if (stickerId === 'doodle-leaf') {
    grp.add(new Konva.Path({data: 'M 10 50 Q 6 16 46 8 Q 42 44 10 50 Z', fill: '#E5EFE8', stroke: '#6D9278', strokeWidth: 1.5}));
    grp.add(new Konva.Line({points: [10, 50, 40, 14], stroke: '#4E7259', strokeWidth: 1.2}));
    return grp;
  }
  if (stickerId === 'doodle-moon') {
    grp.add(new Konva.Path({data: 'M 32 6 A 22 22 0 1 0 50 40 A 18 18 0 1 1 32 6 Z', fill: '#E3ECF8', stroke: '#5A7EAA', strokeWidth: 1.4}));
    return grp;
  }
  if (stickerId === 'doodle-star') {
    grp.add(new Konva.Star({x: 26, y: 26, numPoints: 5, innerRadius: 11, outerRadius: 23, fill: '#FBF0D1', stroke: '#C89B4F', strokeWidth: 1.4}));
    return grp;
  }

  // Editable Labels, Stamps & Badges
  if (stickerId === 'label-today') {
    buildLabeledStickerContent(grp, {kind: 'stamp-today', label: 'TODAY', bgColor: '#E8F1FC', accentColor: '#3B6CB7', textColor: '#1E40AF', fontFamily: defaultFont});
    return grp;
  }
  if (stickerId === 'label-notes') {
    buildLabeledStickerContent(grp, {kind: 'stamp-notes', label: 'NOTES', bgColor: '#F1F5F9', accentColor: '#64748B', textColor: '#334155', fontFamily: defaultFont});
    return grp;
  }
  if (stickerId === 'check-badge') {
    buildLabeledStickerContent(grp, {kind: 'check-badge', label: 'DONE', bgColor: '#E8F3EC', accentColor: '#4B8B6F', textColor: '#235340', fontFamily: defaultFont});
    return grp;
  }
  if (stickerId === 'focus-seal') {
    grp.position({x: baseX + 34, y: baseY + 34});
    buildLabeledStickerContent(grp, {kind: 'focus-seal', label: 'FOKUS', bgColor: '#EFF6FF', accentColor: '#2E72A8', textColor: '#1D4ED8', fontFamily: defaultFont});
    return grp;
  }
  if (stickerId === 'label-selfcare') {
    buildLabeledStickerContent(grp, {kind: 'stamp-selfcare', label: 'SELF CARE', bgColor: '#FBF0F3', accentColor: '#C17F91', textColor: '#7B3C50', fontFamily: defaultFont});
    return grp;
  }
  if (stickerId === 'postage-stamp') {
    buildLabeledStickerContent(grp, {kind: 'postage-stamp', label: 'MEMORIES', subLabel: todayKey, bgColor: '#E3ECF8', accentColor: '#5A739C', textColor: '#334E7A', fontFamily: defaultFont});
    return grp;
  }
  if (stickerId === 'bookmark-ribbon') {
    buildLabeledStickerContent(grp, {kind: 'bookmark-ribbon', label: 'TOP', bgColor: '#4A6FA5', textColor: '#FFFFFF', fontFamily: defaultFont});
    return grp;
  }
  if (stickerId === 'date-label-retro') {
    buildLabeledStickerContent(grp, {kind: 'date-label-retro', label: todayKey, subLabel: 'TANGGAL', bgColor: '#F7F1E5', accentColor: '#8C7051', textColor: '#4A3A28', fontFamily: defaultFont});
    return grp;
  }
  if (stickerId === 'mood-sticker') {
    buildLabeledStickerContent(grp, {kind: 'mood-sticker', label: 'Tenang', subLabel: 'MOOD HARI INI', bgColor: '#EDF4EE', accentColor: '#6D9278', textColor: '#2D4F39', fontFamily: defaultFont});
    return grp;
  }

  // Editable Frames & Cards
  if (stickerId === 'sticky-rounded') {
    buildLabeledStickerContent(grp, {kind: 'sticky-rounded', label: 'Tulis catatan kecil di sini...', bgColor: '#FDF6DA', accentColor: '#DFC883', textColor: '#5C4B28', fontFamily: defaultFont || 'Patrick Hand'});
    return grp;
  }
  if (stickerId === 'polaroid-frame-empty') {
    buildLabeledStickerContent(grp, {kind: 'polaroid-frame-empty', label: 'Momen hari ini', fontFamily: defaultFont || 'Caveat', textColor: '#334155'});
    return grp;
  }
  if (stickerId === 'photobooth-strip') {
    buildLabeledStickerContent(grp, {kind: 'photobooth-strip', label: 'MEMORIES', subLabel: todayKey, fontFamily: defaultFont, textColor: '#334155'});
    return grp;
  }
  if (stickerId === 'quote-bubble') {
    buildQuoteBubbleContent(grp, {
      text: 'Hari ini cukup lakukan yang terbaik.',
      bgColor: '#EDF5FD',
      borderColor: '#7FA8CE',
      textColor: '#234566',
      fontSize: 15,
      fontFamily: defaultFont || 'Caveat',
      align: 'center',
    });
    return grp;
  }
  if (stickerId === 'checklist-note') {
    buildChecklistNoteContent(grp, createDefaultChecklistMeta());
    return grp;
  }

  buildLabeledStickerContent(grp, {
    kind: 'minimal-frame',
    label: 'Tulis isi kartu...',
    subLabel: 'CATATAN',
    bgColor: '#FFFFFF',
    accentColor: '#64748B',
    textColor: '#1E293B',
    fontFamily: defaultFont,
  });
  return grp;
}
