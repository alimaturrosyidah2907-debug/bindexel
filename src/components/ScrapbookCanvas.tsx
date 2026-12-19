import React, {useEffect, useMemo, useRef, useState} from 'react';
import Konva from 'konva';
import {
  Download,
  Edit3,
  Eraser,
  Eye,
  Highlighter,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Palette,
  Pen,
  Pipette,
  Plus,
  Redo2,
  RotateCw,
  Scissors,
  Search,
  Sparkles,
  Sticker,
  Table2,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  JournalFontFamily,
  JournalPage,
  JournalTemplate,
  PaperTexture,
  WorkspaceState,
} from '../types/pixelbind';
import {toDateKey} from '../utils/analytics';
import {audioEngine} from '../utils/audio';
import {
  compressImageToWebP,
  decryptSecretText,
  encryptSecretText,
  fileToDataUrl,
  hashPin,
  removeImageBackground,
} from '../utils/crypto';
import {
  isLightHex,
  JOURNAL_FONT_OPTIONS,
  normalizeTableMeta,
  PAPER_COLOR_PRESETS,
  PAPER_TEXTURE_OPTIONS,
  sanitizeCanvasText,
  STICKER_CATALOG,
  STICKER_CATEGORIES,
  type ChecklistNoteMeta,
  type CustomTableMeta,
  type LabeledStickerMeta,
  type QuoteBubbleMeta,
  type StickerCategoryId,
  type VectorStickerId,
} from '../utils/scrapbookLogic';
import {
  buildChecklistNoteContent,
  buildLabeledStickerContent,
  buildQuoteBubbleContent,
  buildTableGroupContent,
  createStickerNode,
} from './scrapbook/scrapbookKonva';
import {
  ChecklistNoteEditorModal,
  CustomTableEditorModal,
  LabeledStickerEditorModal,
  PlainTextEditorModal,
  QuoteBubbleEditorModal,
  UploadPhotoPreviewModal,
} from './scrapbook/ScrapbookModals';

interface ScrapbookCanvasProps {
  workspace: WorkspaceState;
  initialTagFilter?: string | null;
  onSetPages: (pages: JournalPage[]) => void;
  onUpdateProfile: (patch: Partial<WorkspaceState['profile']>) => void;
  onSoftDeleteToast: (label: string, undo: () => void) => void;
  onNotify?: (msg: string) => void;
}

type ToolMode = 'select' | 'pen' | 'highlighter' | 'eraser' | 'eyedropper';

const TEMPLATE_PROMPTS: Record<JournalTemplate, string> = {
  curhat: 'Apa yang sedang paling memenuhi pikiranmu hari ini?',
  gratitude: '1. Hal kecil yang bikin tersenyum:\n2. Seseorang yang aku syukuri:\n3. Kemajuan diri hari ini:',
  todo: '[ ] Prioritas utama 1\n[ ] Prioritas utama 2\n[ ] Waktu istirahat sejenak',
  weekly: 'Hal terbaik minggu ini:\nPelajaran berharga:\nFokus utama minggu depan:',
  blank: '',
};

const FONT_CLASS_MAP: Record<JournalFontFamily, string> = {
  Caveat: 'font-caveat text-xl',
  'Patrick Hand': 'font-patrick text-lg',
  'Playfair Display': 'font-editorial text-base',
  'Plus Jakarta Sans': 'text-sm',
  Quicksand: 'font-quicksand text-sm',
  'JetBrains Mono': 'font-mono-text text-xs',
};

const PAPER_CLASS_MAP: Record<PaperTexture, string> = {
  plain: '',
  dotted: 'paper-dotted',
  grid: 'paper-grid',
  lined: 'paper-lined',
  cornell: 'paper-cornell',
  isometric: 'paper-isometric',
  grain: 'paper-grain',
};

function createDefaultTableMeta(fontFamily: JournalFontFamily): CustomTableMeta {
  return {
    title: 'Jadwal / Rencana',
    rows: 4,
    cols: 3,
    accent: '#2563EB',
    fontFamily,
    cells: [
      ['Kolom 1', 'Kolom 2', 'Kolom 3'],
      ['', '', ''],
      ['', '', ''],
      ['', '', ''],
    ],
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '#2563EB').replace('#', '');
  if (clean.length !== 6) return `rgba(37,99,235,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16) || 37;
  const g = parseInt(clean.slice(2, 4), 16) || 99;
  const b = parseInt(clean.slice(4, 6), 16) || 235;
  return `rgba(${r},${g},${b},${alpha})`;
}

function paintExportBackground(
  layer: Konva.Layer,
  width: number,
  height: number,
  texture: PaperTexture,
  paperColor: string,
  patternColor: string,
  patternOpacity: number
) {
  layer.destroyChildren();
  layer.add(new Konva.Rect({x: 0, y: 0, width, height, fill: paperColor}));
  const stroke = hexToRgba(patternColor, Math.max(0.06, Math.min(0.85, patternOpacity)));
  if (texture === 'dotted') {
    for (let y = 16; y < height; y += 22) {
      for (let x = 16; x < width; x += 22) {
        layer.add(new Konva.Circle({x, y, radius: 1.2, fill: stroke}));
      }
    }
  } else if (texture === 'grid') {
    for (let x = 0; x < width; x += 24) {
      layer.add(new Konva.Line({points: [x, 0, x, height], stroke, strokeWidth: 0.8}));
    }
    for (let y = 0; y < height; y += 24) {
      layer.add(new Konva.Line({points: [0, y, width, y], stroke, strokeWidth: 0.8}));
    }
  } else if (texture === 'lined') {
    for (let y = 28; y < height; y += 28) {
      layer.add(new Konva.Line({points: [0, y, width, y], stroke, strokeWidth: 0.9}));
    }
  } else if (texture === 'cornell') {
    layer.add(new Konva.Line({points: [0, 56, width, 56], stroke, strokeWidth: 1.2}));
    layer.add(new Konva.Line({points: [130, 56, 130, height], stroke: hexToRgba('#EF4444', Math.min(0.45, patternOpacity)), strokeWidth: 1}));
    for (let y = 84; y < height; y += 28) {
      layer.add(new Konva.Line({points: [0, y, width, y], stroke, strokeWidth: 0.7}));
    }
  } else if (texture === 'isometric') {
    const step = 28;
    for (let i = -height; i < width + height; i += step) {
      layer.add(new Konva.Line({points: [i, 0, i + height * 0.58, height], stroke, strokeWidth: 0.7}));
      layer.add(new Konva.Line({points: [i, 0, i - height * 0.58, height], stroke, strokeWidth: 0.7}));
    }
  } else if (texture === 'grain') {
    for (let i = 0; i < 420; i++) {
      const gx = (i * 73) % width;
      const gy = (i * 137) % height;
      layer.add(new Konva.Rect({x: gx, y: gy, width: 1.5, height: 1.5, fill: stroke, opacity: 0.45}));
    }
  }
  layer.draw();
}

function nodeSupportsTextEdit(node: Konva.Node | null): boolean {
  if (!node) return false;
  if (node instanceof Konva.Text) return true;
  if (node instanceof Konva.Group) {
    if (
      node.name() === 'bindexel-table' ||
      node.name() === 'bindexel-quote-bubble' ||
      node.name() === 'bindexel-checklist-note' ||
      node.name() === 'bindexel-labeled-sticker'
    ) {
      return true;
    }
    return Boolean(node.findOne('Text'));
  }
  return false;
}

export const ScrapbookCanvas: React.FC<ScrapbookCanvasProps> = ({
  workspace,
  initialTagFilter,
  onSetPages,
  onUpdateProfile,
  onSoftDeleteToast,
  onNotify,
}) => {
  const activePages = useMemo(
    () => workspace.journalPages.filter((p) => !p.deletedAt).sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [workspace.journalPages]
  );
  const trashedPages = useMemo(
    () => workspace.journalPages.filter((p) => Boolean(p.deletedAt)),
    [workspace.journalPages]
  );

  const [selectedId, setSelectedId] = useState<string>(activePages[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<string>(initialTagFilter || '');
  const [showTrash, setShowTrash] = useState(false);

  // Canvas tool states
  const [editMode, setEditMode] = useState(true);
  const [tool, setTool] = useState<ToolMode>('pen');
  const [strokeColor, setStrokeColor] = useState('#2563EB');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [opacity, setOpacity] = useState(1);
  const [layerLocked, setLayerLocked] = useState(false);
  const [polaroidFrame, setPolaroidFrame] = useState(true);
  const [asmrMuted, setAsmrMuted] = useState(audioEngine.isMuted());
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [hasSelectedNode, setHasSelectedNode] = useState(false);
  const [selectedNodeEditable, setSelectedNodeEditable] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [showPaperStyleBar, setShowPaperStyleBar] = useState(false);
  const [stickerCat, setStickerCat] = useState<StickerCategoryId>('washi');

  // Local text draft for debounced Firestore writes
  const [draftTitle, setDraftTitle] = useState('');
  const [draftText, setDraftText] = useState('');
  const pagesRef = useRef(workspace.journalPages);
  pagesRef.current = workspace.journalPages;
  const textDebounceRef = useRef<number | null>(null);

  // Secret PIN states
  const [pinInput, setPinInput] = useState('');
  const [unlockedSecrets, setUnlockedSecrets] = useState<Record<string, string>>({});
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [secretActionMode, setSecretActionMode] = useState<'lock' | 'unlock' | null>(null);
  const [secretActionPin, setSecretActionPin] = useState('');
  const [secretActionErr, setSecretActionErr] = useState('');

  // Inline Editor Modals (no window.prompt!)
  const [plainTextModal, setPlainTextModal] = useState<{
    node: Konva.Text;
    value: string;
    fontSize: number;
    fill: string;
    fontFamily: JournalFontFamily;
  } | null>(null);

  const [quoteModal, setQuoteModal] = useState<{
    group: Konva.Group;
    meta: QuoteBubbleMeta;
  } | null>(null);

  const [labeledModal, setLabeledModal] = useState<{
    group: Konva.Group;
    meta: LabeledStickerMeta;
  } | null>(null);

  const [checklistModal, setChecklistModal] = useState<{
    group: Konva.Group;
    meta: ChecklistNoteMeta;
  } | null>(null);

  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [editingTableGroup, setEditingTableGroup] = useState<Konva.Group | null>(null);
  const [tableConfig, setTableConfig] = useState<CustomTableMeta>(createDefaultTableMeta('Plus Jakarta Sans'));

  // Unified Photo Upload Preview + Remove BG Modal
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadRawUrl, setUploadRawUrl] = useState('');
  const [uploadCutUrl, setUploadCutUrl] = useState('');
  const [uploadRemoveBg, setUploadRemoveBg] = useState(false);
  const [uploadTolerance, setUploadTolerance] = useState(36);
  const [uploadProcessing, setUploadProcessing] = useState(false);
  const [uploadPolaroid, setUploadPolaroid] = useState(true);
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadFileRef, setUploadFileRef] = useState<File | null>(null);

  // Konva refs
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const bgLayerRef = useRef<Konva.Layer | null>(null);
  const drawLayerRef = useRef<Konva.Layer | null>(null);
  const uiLayerRef = useRef<Konva.Layer | null>(null);
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const selectedNodeRef = useRef<Konva.Node | null>(null);
  const isDrawingRef = useRef(false);
  const activeLineRef = useRef<Konva.Line | null>(null);
  const straightenTimerRef = useRef<number | null>(null);
  const startPointRef = useRef<{x: number; y: number} | null>(null);
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const layerLockedRef = useRef(layerLocked);
  layerLockedRef.current = layerLocked;

  useEffect(() => {
    if (initialTagFilter) setTagFilter(initialTagFilter);
  }, [initialTagFilter]);

  const currentPage = useMemo(
    () => activePages.find((p) => p.id === selectedId) || activePages[0] || null,
    [activePages, selectedId]
  );

  // Keep local text drafts in sync on page switch
  useEffect(() => {
    if (currentPage) {
      setDraftTitle(currentPage.title);
      setDraftText(currentPage.contentText);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage?.id]);

  const filteredPages = useMemo(() => {
    return activePages.filter((p) => {
      const matchesSearch =
        !searchQuery.trim() ||
        p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.contentText.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesTag =
        !tagFilter.trim() ||
        p.hashtags.some((h) => h.toLowerCase() === tagFilter.toLowerCase());
      return matchesSearch && matchesTag;
    });
  }, [activePages, searchQuery, tagFilter]);

  // 5-minute idle auto-lock for secret journals
  useEffect(() => {
    let idleTimer: number;
    const resetIdle = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        setUnlockedSecrets({});
      }, 5 * 60 * 1000);
    };
    window.addEventListener('pointerdown', resetIdle);
    window.addEventListener('keydown', resetIdle);
    resetIdle();
    return () => {
      window.clearTimeout(idleTimer);
      window.removeEventListener('pointerdown', resetIdle);
      window.removeEventListener('keydown', resetIdle);
    };
  }, []);

  const updateCurrentPage = (patch: Partial<JournalPage>) => {
    if (!currentPage) return;
    onSetPages(
      pagesRef.current.map((p) =>
        p.id === currentPage.id ? {...p, ...patch, updatedAtMs: Date.now()} : p
      )
    );
  };

  const scheduleTextSave = (patch: Partial<JournalPage>) => {
    if (textDebounceRef.current) window.clearTimeout(textDebounceRef.current);
    textDebounceRef.current = window.setTimeout(() => {
      updateCurrentPage(patch);
    }, 650);
  };

  useEffect(() => {
    return () => {
      if (textDebounceRef.current) window.clearTimeout(textDebounceRef.current);
    };
  }, []);

  const syncHistoryButtons = () => {
    setCanUndo(undoStackRef.current.length > 1);
    setCanRedo(redoStackRef.current.length > 0);
  };

  const persistKonvaJson = (pushToHistory = true) => {
    if (!drawLayerRef.current || !currentPage) return;
    const json = drawLayerRef.current.toJSON();
    if (pushToHistory) {
      undoStackRef.current.push(json);
      if (undoStackRef.current.length > 25) undoStackRef.current.shift();
      redoStackRef.current = [];
      syncHistoryButtons();
    }
    updateCurrentPage({konvaJson: json});
  };

  const selectCanvasNode = (node: Konva.Node | null) => {
    selectedNodeRef.current = node;
    setHasSelectedNode(Boolean(node));
    setSelectedNodeEditable(nodeSupportsTextEdit(node));
    const tr = transformerRef.current;
    if (tr) {
      tr.nodes(node && editMode && !layerLocked ? [node] : []);
      uiLayerRef.current?.batchDraw();
    }
  };

  const openEditorForNode = (node: Konva.Node | null) => {
    if (!node) return;
    if (layerLockedRef.current) {
      onNotify?.('Layer sedang terkunci. Buka kunci terlebih dahulu untuk mengedit isi.');
      return;
    }

    if (node instanceof Konva.Text) {
      const f = (node.fontFamily() || 'Caveat') as JournalFontFamily;
      setPlainTextModal({
        node,
        value: node.text(),
        fontSize: Math.round(node.fontSize() || 22),
        fill: typeof node.fill() === 'string' ? (node.fill() as string) : '#2563EB',
        fontFamily: JOURNAL_FONT_OPTIONS.some((x) => x.id === f) ? f : 'Caveat',
      });
      return;
    }

    if (node instanceof Konva.Group) {
      if (node.name() === 'bindexel-table') {
        const raw = node.getAttr('tableMeta');
        try {
          const parsed = typeof raw === 'string' ? JSON.parse(raw) : {};
          setEditingTableGroup(node);
          setTableConfig(normalizeTableMeta(parsed));
          setTableModalOpen(true);
        } catch {
          setEditingTableGroup(node);
          setTableConfig(createDefaultTableMeta(currentPage?.fontFamily || 'Plus Jakarta Sans'));
          setTableModalOpen(true);
        }
        return;
      }

      if (node.name() === 'bindexel-quote-bubble') {
        const raw = node.getAttr('quoteMeta');
        if (typeof raw === 'string') {
          try {
            setQuoteModal({group: node, meta: JSON.parse(raw) as QuoteBubbleMeta});
            return;
          } catch {
            // fallback below
          }
        }
      }

      if (node.name() === 'bindexel-checklist-note') {
        const raw = node.getAttr('checklistMeta');
        if (typeof raw === 'string') {
          try {
            setChecklistModal({group: node, meta: JSON.parse(raw) as ChecklistNoteMeta});
            return;
          } catch {
            // fallback below
          }
        }
      }

      if (node.name() === 'bindexel-labeled-sticker') {
        const raw = node.getAttr('stickerMeta');
        if (typeof raw === 'string') {
          try {
            setLabeledModal({group: node, meta: JSON.parse(raw) as LabeledStickerMeta});
            return;
          } catch {
            // fallback below
          }
        }
      }

      // Legacy group fallback: find any child Konva.Text so no element is uneditable
      const firstText = node.findOne('Text');
      if (firstText instanceof Konva.Text) {
        const f = (firstText.fontFamily() || 'Plus Jakarta Sans') as JournalFontFamily;
        setPlainTextModal({
          node: firstText,
          value: firstText.text(),
          fontSize: Math.round(firstText.fontSize() || 14),
          fill: typeof firstText.fill() === 'string' ? (firstText.fill() as string) : '#0F172A',
          fontFamily: JOURNAL_FONT_OPTIONS.some((x) => x.id === f) ? f : 'Plus Jakarta Sans',
        });
      }
    }
  };

  const openEditorRef = useRef(openEditorForNode);
  openEditorRef.current = openEditorForNode;

  const hydrateCanvasNode = (node: Konva.Node, drawLayer: Konva.Layer) => {
    node.draggable(editMode && !layerLocked && tool === 'select');
    node.off('dblclick dbltap');
    if (nodeSupportsTextEdit(node)) {
      node.on('dblclick dbltap', (e) => {
        e.cancelBubble = true;
        openEditorRef.current(node);
      });
    }
    // Re-hydrate persisted Konva.Image pixels
    const imageNodes: Konva.Image[] = [];
    if (node instanceof Konva.Image) imageNodes.push(node);
    else if (node instanceof Konva.Group) {
      node.find('Image').forEach((sub) => {
        if (sub instanceof Konva.Image) imageNodes.push(sub);
      });
    }
    imageNodes.forEach((imgNode) => {
      const src = imgNode.getAttr('imageSrc');
      if (typeof src === 'string' && src.startsWith('data:image')) {
        const imgObj = new window.Image();
        imgObj.onload = () => {
          imgNode.image(imgObj);
          drawLayer.batchDraw();
        };
        imgObj.src = src;
      }
    });
  };

  const applyLayerSnapshot = (json: string) => {
    const drawLayer = drawLayerRef.current;
    if (!drawLayer) return;
    drawLayer.destroyChildren();
    selectCanvasNode(null);
    try {
      const parsed = Konva.Node.create(json);
      if (parsed && typeof parsed.getChildren === 'function') {
        [...parsed.getChildren()].forEach((c: Konva.Node) => {
          hydrateCanvasNode(c, drawLayer);
          drawLayer.add(c as Konva.Shape | Konva.Group);
        });
      }
    } catch {
      // Ignore malformed JSON
    }
    drawLayer.draw();
    updateCurrentPage({konvaJson: json});
  };

  // Mount Konva stage on page change
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !currentPage) return;

    const width = Math.max(280, el.clientWidth || 720);
    const height = Math.max(320, el.clientHeight || 440);

    const stage = new Konva.Stage({container: el, width, height});
    const bgLayer = new Konva.Layer({listening: false});
    const drawLayer = new Konva.Layer();
    const uiLayer = new Konva.Layer();
    const transformer = new Konva.Transformer({
      anchorSize: 12,
      anchorCornerRadius: 6,
      anchorStroke: '#2563EB',
      anchorFill: '#FFFFFF',
      borderStroke: '#2563EB',
      borderDash: [4, 4],
      rotateEnabled: true,
      keepRatio: false,
      boundBoxFunc: (oldBox, newBox) => {
        if (Math.abs(newBox.width) < 18 || Math.abs(newBox.height) < 18) return oldBox;
        return newBox;
      },
    });
    uiLayer.add(transformer);
    stage.add(bgLayer);
    stage.add(drawLayer);
    stage.add(uiLayer);

    if (currentPage.konvaJson) {
      try {
        const parsed = Konva.Node.create(currentPage.konvaJson);
        if (parsed && typeof parsed.getChildren === 'function') {
          [...parsed.getChildren()].forEach((child: Konva.Node) => {
            hydrateCanvasNode(child, drawLayer);
            drawLayer.add(child as Konva.Shape | Konva.Group);
          });
        }
      } catch {
        // Ignore malformed legacy JSON
      }
    }
    drawLayer.draw();
    uiLayer.draw();

    const initialJson = drawLayer.toJSON();
    undoStackRef.current = [initialJson];
    redoStackRef.current = [];
    syncHistoryButtons();

    stageRef.current = stage;
    bgLayerRef.current = bgLayer;
    drawLayerRef.current = drawLayer;
    uiLayerRef.current = uiLayer;
    transformerRef.current = transformer;
    selectedNodeRef.current = null;
    setHasSelectedNode(false);
    setSelectedNodeEditable(false);

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (!containerRef.current || !stageRef.current) return;
            const nextW = Math.max(280, containerRef.current.clientWidth || 720);
            const nextH = Math.max(320, containerRef.current.clientHeight || 440);
            stageRef.current.width(nextW);
            stageRef.current.height(nextH);
          })
        : null;
    if (ro) ro.observe(el);

    return () => {
      if (ro) ro.disconnect();
      stage.destroy();
      stageRef.current = null;
      bgLayerRef.current = null;
      drawLayerRef.current = null;
      uiLayerRef.current = null;
      transformerRef.current = null;
      selectedNodeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage?.id]);

  // Update draggable & drawing handlers dynamically
  useEffect(() => {
    const stage = stageRef.current;
    const drawLayer = drawLayerRef.current;
    if (!stage || !drawLayer) return;

    drawLayer.getChildren().forEach((node) => {
      node.draggable(editMode && !layerLocked && tool === 'select');
    });

    if (!editMode || layerLocked || tool !== 'select') {
      transformerRef.current?.nodes([]);
      uiLayerRef.current?.batchDraw();
    } else if (selectedNodeRef.current) {
      transformerRef.current?.nodes([selectedNodeRef.current]);
      uiLayerRef.current?.batchDraw();
    }

    stage.off('mousedown touchstart mousemove touchmove mouseup touchend click tap dblclick dbltap');

    stage.on('dblclick dbltap', (e) => {
      if (!editMode) return;
      if (e.target && e.target !== stage && e.target.getLayer() === drawLayer) {
        let topNode: Konva.Node | null = e.target;
        while (topNode && topNode.getParent() && topNode.getParent() !== drawLayer) {
          topNode = topNode.getParent();
        }
        if (topNode && nodeSupportsTextEdit(topNode)) {
          selectCanvasNode(topNode);
          openEditorRef.current(topNode);
        }
      }
    });

    stage.on('click tap', (e) => {
      if (!editMode) return;
      if (tool === 'eyedropper') {
        const pos = stage.getPointerPosition();
        if (!pos) return;
        const canvas = stage.toCanvas({pixelRatio: 1});
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const px = ctx.getImageData(Math.round(pos.x), Math.round(pos.y), 1, 1).data;
          const hex = `#${[px[0], px[1], px[2]].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
          if (px[3] > 0) setStrokeColor(hex);
        }
        setTool('pen');
        return;
      }

      if (tool === 'select') {
        if (e.target && e.target !== stage) {
          if (e.target.getLayer() === uiLayerRef.current) return;
          let topNode: Konva.Node | null = e.target;
          while (topNode && topNode.getParent() && topNode.getParent() !== drawLayer) {
            topNode = topNode.getParent();
          }
          selectCanvasNode(topNode && topNode !== drawLayer ? topNode : null);
        } else {
          selectCanvasNode(null);
        }
      }
    });

    stage.on('mousedown touchstart', (e) => {
      if (!editMode) return;
      if (tool === 'select' || tool === 'eyedropper') return;
      // Let dbltap on existing text/groups open editor when dragging is off
      if (e.target !== stage && e.target.getLayer() === drawLayer && nodeSupportsTextEdit(e.target.getParent() === drawLayer ? e.target : e.target.getParent())) {
        if ((e.evt as MouseEvent).detail === 2) return;
      }

      isDrawingRef.current = true;
      const pos = stage.getPointerPosition();
      if (!pos) return;
      startPointRef.current = pos;

      const isHighlighter = tool === 'highlighter';
      const isEraser = tool === 'eraser';
      const line = new Konva.Line({
        stroke: isEraser ? '#ffffff' : strokeColor,
        strokeWidth: isHighlighter ? Math.max(12, strokeWidth * 2) : isEraser ? strokeWidth * 2 : strokeWidth,
        opacity: isHighlighter ? 0.35 : opacity,
        globalCompositeOperation: isEraser ? 'destination-out' : 'source-over',
        lineCap: 'round',
        lineJoin: 'round',
        points: [pos.x, pos.y, pos.x, pos.y],
      });
      drawLayer.add(line);
      activeLineRef.current = line;
      audioEngine.playMarkerStroke();
    });

    stage.on('mousemove touchmove', (e) => {
      if (!isDrawingRef.current || !activeLineRef.current) return;
      if (editMode) e.evt.preventDefault();
      const pos = stage.getPointerPosition();
      if (!pos) return;

      const line = activeLineRef.current;
      const shiftHeld = 'shiftKey' in e.evt && Boolean((e.evt as MouseEvent).shiftKey);
      if (shiftHeld && startPointRef.current) {
        line.points([startPointRef.current.x, startPointRef.current.y, pos.x, pos.y]);
      } else {
        line.points(line.points().concat([pos.x, pos.y]));
      }
      drawLayer.batchDraw();

      if (straightenTimerRef.current) window.clearTimeout(straightenTimerRef.current);
      straightenTimerRef.current = window.setTimeout(() => {
        if (isDrawingRef.current && startPointRef.current && activeLineRef.current) {
          activeLineRef.current.points([
            startPointRef.current.x,
            startPointRef.current.y,
            pos.x,
            pos.y,
          ]);
          drawLayer.batchDraw();
          audioEngine.playClick();
        }
      }, 950);
    });

    stage.on('mouseup touchend', () => {
      if (straightenTimerRef.current) window.clearTimeout(straightenTimerRef.current);
      if (!isDrawingRef.current) return;
      isDrawingRef.current = false;
      activeLineRef.current = null;
      persistKonvaJson();
    });

    drawLayer.off('dragend transformend');
    drawLayer.on('dragend transformend', () => {
      persistKonvaJson();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editMode, tool, strokeColor, strokeWidth, opacity, layerLocked, currentPage?.id]);

  const handleScaleSelected = (factor: number) => {
    const node = selectedNodeRef.current;
    if (!node || !drawLayerRef.current) return;
    node.scaleX(Math.max(0.25, Math.min(4, node.scaleX() * factor)));
    node.scaleY(Math.max(0.25, Math.min(4, node.scaleY() * factor)));
    transformerRef.current?.forceUpdate();
    drawLayerRef.current.batchDraw();
    uiLayerRef.current?.batchDraw();
    persistKonvaJson();
  };

  const handleRotateSelected = (deg: number) => {
    const node = selectedNodeRef.current;
    if (!node || !drawLayerRef.current) return;
    node.rotation((node.rotation() + deg) % 360);
    transformerRef.current?.forceUpdate();
    drawLayerRef.current.batchDraw();
    uiLayerRef.current?.batchDraw();
    persistKonvaJson();
  };

  const handleLayerOrderSelected = (dir: 'up' | 'down') => {
    const node = selectedNodeRef.current;
    if (!node || !drawLayerRef.current) return;
    if (dir === 'up') node.moveUp();
    else node.moveDown();
    drawLayerRef.current.batchDraw();
    persistKonvaJson();
  };

  const handleAddTextNode = () => {
    if (!drawLayerRef.current || !editMode) return;
    const text = new Konva.Text({
      x: 60 + Math.random() * 120,
      y: 60 + Math.random() * 100,
      text: 'Catatan estetis di sini...',
      fontSize: 22,
      fontFamily: currentPage?.fontFamily || 'Caveat',
      fill: strokeColor,
      draggable: !layerLocked,
    });
    hydrateCanvasNode(text, drawLayerRef.current);
    drawLayerRef.current.add(text);
    drawLayerRef.current.draw();
    setTool('select');
    selectCanvasNode(text);
    persistKonvaJson();
  };

  const handleAddSticker = (stickerId: VectorStickerId) => {
    if (!drawLayerRef.current || !editMode) return;
    const baseX = 72 + Math.random() * 160;
    const baseY = 48 + Math.random() * 110;
    const node = createStickerNode(
      stickerId,
      baseX,
      baseY,
      !layerLocked,
      currentPage?.fontFamily || 'Plus Jakarta Sans',
      toDateKey()
    );
    hydrateCanvasNode(node, drawLayerRef.current);
    drawLayerRef.current.add(node as Konva.Group | Konva.Shape);
    drawLayerRef.current.draw();
    setTool('select');
    selectCanvasNode(node);
    audioEngine.playClick();
    persistKonvaJson();
  };

  const handleDeleteSelectedNode = () => {
    if (!drawLayerRef.current || !selectedNodeRef.current) return;
    selectedNodeRef.current.destroy();
    selectCanvasNode(null);
    drawLayerRef.current.draw();
    persistKonvaJson();
  };

  const handleClearCanvas = () => {
    if (!drawLayerRef.current || !currentPage) return;
    drawLayerRef.current.destroyChildren();
    selectCanvasNode(null);
    drawLayerRef.current.draw();
    persistKonvaJson();
  };

  const handleUndoCanvas = () => {
    if (undoStackRef.current.length < 2) return;
    const popped = undoStackRef.current.pop();
    if (popped) redoStackRef.current.push(popped);
    const prevJson = undoStackRef.current[undoStackRef.current.length - 1];
    applyLayerSnapshot(prevJson);
    syncHistoryButtons();
  };

  const handleRedoCanvas = () => {
    if (redoStackRef.current.length === 0) return;
    const nextJson = redoStackRef.current.pop();
    if (!nextJson) return;
    undoStackRef.current.push(nextJson);
    applyLayerSnapshot(nextJson);
    syncHistoryButtons();
  };

  const addImageDataUrlToCanvas = (imgUrl: string, usePolaroid: boolean, caption = '') => {
    if (!drawLayerRef.current) return;
    const imgObj = new window.Image();
    imgObj.onload = () => {
      if (!drawLayerRef.current) return;
      const scale = Math.min(180 / imgObj.width, 180 / imgObj.height, 1);
      const w = imgObj.width * scale;
      const h = imgObj.height * scale;

      const grp = new Konva.Group({
        x: 60,
        y: 50,
        draggable: !layerLocked,
        ...(usePolaroid ? {name: 'bindexel-labeled-sticker'} : {}),
      });
      if (usePolaroid) {
        grp.add(
          new Konva.Rect({
            x: -10,
            y: -10,
            width: w + 20,
            height: h + 42,
            fill: '#ffffff',
            stroke: '#e2e8f0',
            strokeWidth: 1,
            cornerRadius: 4,
            shadowBlur: 6,
            shadowOpacity: 0.12,
          })
        );
      }
      const kImg = new Konva.Image({image: imgObj, width: w, height: h});
      kImg.setAttr('imageSrc', imgUrl);
      grp.add(kImg);
      if (usePolaroid) {
        const meta: LabeledStickerMeta = {
          kind: 'polaroid-photo',
          label: sanitizeCanvasText(caption, 80),
          fontFamily: currentPage?.fontFamily || 'Caveat',
          textColor: '#334155',
        };
        grp.setAttr('stickerMeta', JSON.stringify(meta));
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
            fontFamily: meta.fontFamily,
            fill: meta.textColor,
          })
        );
      }
      hydrateCanvasNode(grp, drawLayerRef.current);
      drawLayerRef.current.add(grp);
      drawLayerRef.current.draw();
      setTool('select');
      selectCanvasNode(grp);
      persistKonvaJson();
    };
    imgObj.src = imgUrl;
  };

  const openPhotoUploadPreview = async (file: File, defaultRemoveBg: boolean) => {
    setUploadFileRef(file);
    setUploadRemoveBg(defaultRemoveBg);
    setUploadPolaroid(!defaultRemoveBg && polaroidFrame);
    setUploadCaption('');
    setUploadCutUrl('');
    setUploadModalOpen(true);
    setUploadProcessing(true);
    try {
      const rawUrl = await fileToDataUrl(file);
      setUploadRawUrl(rawUrl);
      if (defaultRemoveBg) {
        const cut = await removeImageBackground(rawUrl, uploadTolerance);
        setUploadCutUrl(cut);
      }
    } finally {
      setUploadProcessing(false);
    }
  };

  const handleToggleUploadRemoveBg = async (enabled: boolean) => {
    setUploadRemoveBg(enabled);
    if (enabled && uploadRawUrl && !uploadCutUrl) {
      setUploadProcessing(true);
      try {
        const cut = await removeImageBackground(uploadRawUrl, uploadTolerance);
        setUploadCutUrl(cut);
      } finally {
        setUploadProcessing(false);
      }
    }
  };

  const handleChangeUploadTolerance = async (nextTol: number) => {
    setUploadTolerance(nextTol);
    if (!uploadRawUrl || !uploadRemoveBg) return;
    setUploadProcessing(true);
    try {
      const cut = await removeImageBackground(uploadRawUrl, nextTol);
      setUploadCutUrl(cut);
    } finally {
      setUploadProcessing(false);
    }
  };

  const handleConfirmInsertUpload = async () => {
    setUploadProcessing(true);
    try {
      if (uploadRemoveBg && uploadCutUrl) {
        addImageDataUrlToCanvas(uploadCutUrl, uploadPolaroid, uploadCaption);
      } else if (uploadFileRef) {
        const webpUrl = await compressImageToWebP(uploadFileRef);
        addImageDataUrlToCanvas(webpUrl, uploadPolaroid, uploadCaption);
      } else if (uploadRawUrl) {
        addImageDataUrlToCanvas(uploadRawUrl, uploadPolaroid, uploadCaption);
      }
      setUploadModalOpen(false);
      setUploadFileRef(null);
    } finally {
      setUploadProcessing(false);
    }
  };

  const handleExportPng = () => {
    const stage = stageRef.current;
    const bgLayer = bgLayerRef.current;
    if (!stage || !bgLayer || !currentPage) return;
    const pColor = currentPage.paperColor || '#FFFFFF';
    const patColor = currentPage.paperPatternColor || '#2563EB';
    const patOp = currentPage.paperPatternOpacity ?? 0.22;
    paintExportBackground(bgLayer, stage.width(), stage.height(), currentPage.paperTexture, pColor, patColor, patOp);
    uiLayerRef.current?.visible(false);
    const dataUrl = stage.toDataURL({pixelRatio: 2});
    uiLayerRef.current?.visible(true);
    bgLayer.destroyChildren();
    bgLayer.draw();
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `bindexel-${currentPage.date}.png`;
    a.click();
    onNotify?.('Kanvas berhasil diekspor ke PNG beserta warna kertas dan teks.');
  };

  const handleCreatePage = (template: JournalTemplate) => {
    audioEngine.playPageFlip();
    const titles: Record<JournalTemplate, string> = {
      curhat: 'Curhat Bebas Hari Ini',
      gratitude: 'Gratitude Journal',
      todo: 'To-Do List Harian',
      weekly: 'Evaluasi Mingguan',
      blank: 'Kanvas Bebas',
    };
    const newPage: JournalPage = {
      id: `page_${Date.now()}`,
      title: titles[template],
      template,
      paperTexture: 'dotted',
      paperColor: '#FFFFFF',
      paperPatternColor: '#2563EB',
      paperPatternOpacity: 0.22,
      fontFamily: 'Caveat',
      date: toDateKey(),
      contentText: TEMPLATE_PROMPTS[template],
      hashtags: ['#syukur'],
      konvaJson: '',
      isSecretLocked: false,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
    onSetPages([newPage, ...workspace.journalPages]);
    setSelectedId(newPage.id);
    setShowTrash(false);
  };

  const handleVoiceToJournal = () => {
    const SpeechRec =
      (window as unknown as {SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown})
        .SpeechRecognition ||
      (window as unknown as {webkitSpeechRecognition?: new () => unknown}).webkitSpeechRecognition;
    if (!SpeechRec || !currentPage) return;
    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      onresult: (ev: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void;
      onend: () => void;
      start: () => void;
    };
    rec.lang = 'id-ID';
    rec.interimResults = false;
    setRecordingVoice(true);
    rec.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript || '';
      if (transcript) {
        const nextText = `${draftText}${draftText ? '\n' : ''}${transcript}`;
        setDraftText(nextText);
        updateCurrentPage({contentText: nextText});
      }
    };
    rec.onend = () => setRecordingVoice(false);
    rec.start();
  };

  const handleToggleSecretLock = () => {
    if (!currentPage) return;
    if (!workspace.profile.secretPinHash) {
      setPinModalOpen(true);
      return;
    }
    setSecretActionPin('');
    setSecretActionErr('');
    setSecretActionMode(currentPage.isSecretLocked ? 'unlock' : 'lock');
  };

  const handleConfirmSecretAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPage || !secretActionMode) return;
    if (!/^\d{4}$/.test(secretActionPin)) {
      setSecretActionErr('Masukkan tepat 4 angka PIN.');
      return;
    }
    const hashed = await hashPin(secretActionPin);
    if (hashed !== workspace.profile.secretPinHash) {
      setSecretActionErr('PIN tidak cocok. Coba lagi.');
      return;
    }
    if (secretActionMode === 'lock') {
      const encrypted = await encryptSecretText(draftText, secretActionPin);
      updateCurrentPage({isSecretLocked: true, encryptedContent: encrypted, contentText: ''});
      setDraftText('');
    } else {
      const plain = currentPage.encryptedContent
        ? await decryptSecretText(currentPage.encryptedContent, secretActionPin)
        : draftText;
      updateCurrentPage({isSecretLocked: false, contentText: plain, encryptedContent: ''});
      setDraftText(plain);
    }
    setSecretActionMode(null);
    setSecretActionPin('');
    setSecretActionErr('');
  };

  const handleUnlockSecretView = async () => {
    if (!currentPage || !currentPage.encryptedContent) return;
    const hashed = await hashPin(pinInput);
    if (hashed !== workspace.profile.secretPinHash) return;
    const plain = await decryptSecretText(currentPage.encryptedContent, pinInput);
    setUnlockedSecrets((prev) => ({...prev, [currentPage.id]: plain}));
    setPinInput('');
  };

  const isTimeCapsuleLocked =
    Boolean(currentPage?.timeCapsuleUnlockDate) && currentPage!.timeCapsuleUnlockDate! > toDateKey();

  const effectivePaperColor = currentPage?.paperColor || '#FFFFFF';
  const effectivePatternColor = currentPage?.paperPatternColor || '#2563EB';
  const effectivePatternOpacity = currentPage?.paperPatternOpacity ?? 0.22;
  const paperIsLight = isLightHex(effectivePaperColor);

  const paperSurfaceStyle = {
    backgroundColor: effectivePaperColor,
    color: paperIsLight ? '#0F172A' : '#E2E8F0',
    ['--paper-pattern-color' as string]: hexToRgba(effectivePatternColor, effectivePatternOpacity),
  } as React.CSSProperties;

  const visibleStickers = STICKER_CATALOG.filter((s) => s.category === stickerCat);

  return (
    <div className="space-y-5">
      {/* Top Toolbar: Templates, Search, Trash */}
      <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[var(--text-muted)] mr-1">+ Halaman Baru:</span>
          {(
            [
              ['curhat', 'Curhat Bebas'],
              ['gratitude', 'Gratitude'],
              ['todo', 'To-Do'],
              ['weekly', 'Evaluasi'],
              ['blank', 'Kanvas Kosong'],
            ] as Array<[JournalTemplate, string]>
          ).map(([tpl, lbl]) => (
            <button
              key={tpl}
              type="button"
              onClick={() => handleCreatePage(tpl)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] text-xs font-medium hover:opacity-85 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> {lbl}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari catatan / tag..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs w-44"
            />
          </div>
          {tagFilter && (
            <button
              type="button"
              onClick={() => setTagFilter('')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium"
            >
              Reset {tagFilter} ×
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowTrash(!showTrash)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Sampah ({trashedPages.length})
          </button>
        </div>
      </div>

      {/* Main Split: Page List + Scrapbook Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Sidebar Page List */}
        <aside className="lg:col-span-3 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-2 max-h-[680px] overflow-y-auto">
          {showTrash ? (
            <>
              <h2 className="text-xs font-semibold text-[var(--text-muted)] mb-2">
                Tempat Sampah (Simpan 30 Hari)
              </h2>
              {trashedPages.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">Tempat sampah kosong.</p>
              ) : (
                trashedPages.map((p) => (
                  <div key={p.id} className="p-3 rounded-xl border border-[var(--border-subtle)] space-y-2">
                    <p className="text-xs font-semibold truncate">{p.title}</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onSetPages(workspace.journalPages.map((item) => (item.id === p.id ? {...item, deletedAt: undefined} : item)))
                        }
                        className="text-xs text-[var(--primary)] font-medium"
                      >
                        Pulihkan
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetPages(workspace.journalPages.filter((item) => item.id !== p.id))}
                        className="text-xs text-rose-600 font-medium"
                      >
                        Hapus Permanen
                      </button>
                    </div>
                  </div>
                ))
              )}
            </>
          ) : filteredPages.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] p-3 text-center">
              Belum ada halaman tersimpan.
            </p>
          ) : (
            filteredPages.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  audioEngine.playPageFlip();
                  setSelectedId(p.id);
                }}
                className={`w-full text-left p-3 rounded-xl border transition-colors ${
                  currentPage?.id === p.id
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                    : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold truncate">{p.title}</span>
                  {p.isSecretLocked && <Lock className="w-3 h-3 text-[var(--primary)] shrink-0" />}
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-1 font-mono-num">
                  {p.date} · {p.template}
                </p>
              </button>
            ))
          )}
        </aside>

        {/* Active Scrapbook Workspace */}
        <div className="lg:col-span-9 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 sm:p-6 space-y-4">
          {!currentPage ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-[var(--text-muted)]">
                Belum ada halaman scrapbook di ruangmu. Buat halaman jurnal pertama sekarang.
              </p>
              <button
                type="button"
                onClick={() => handleCreatePage('curhat')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" /> Buat Halaman Jurnal Pertama
              </button>
            </div>
          ) : (
            <>
              {/* Metadata Header */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[var(--border-subtle)]">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => {
                    setDraftTitle(e.target.value);
                    scheduleTextSave({title: e.target.value});
                  }}
                  className="text-lg font-editorial font-bold bg-transparent focus:outline-none flex-1 min-w-[180px]"
                  aria-label="Judul halaman jurnal"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={currentPage.date}
                    onChange={(e) => updateCurrentPage({date: e.target.value})}
                    aria-label="Tanggal halaman jurnal"
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPaperStyleBar((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                      showPaperStyleBar
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <Palette className="w-3.5 h-3.5" /> Kertas &amp; Gaya
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleSecretLock}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium"
                  >
                    {currentPage.isSecretLocked ? (
                      <>
                        <Unlock className="w-3.5 h-3.5 text-[var(--primary)]" /> Buka Kunci
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" /> Kunci AES
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const prev = workspace.journalPages;
                      onSetPages(
                        workspace.journalPages.map((p) =>
                          p.id === currentPage.id ? {...p, deletedAt: new Date().toISOString()} : p
                        )
                      );
                      onSoftDeleteToast('Halaman dipindah ke Sampah', () => onSetPages(prev));
                    }}
                    aria-label="Hapus halaman jurnal"
                    className="p-2 rounded-lg text-[var(--text-muted)] hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Collapsible Paper & Typography Bar */}
              {showPaperStyleBar && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-[var(--text-muted)] mr-1">Warna Kertas:</span>
                    {PAPER_COLOR_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.label}
                        onClick={() =>
                          updateCurrentPage({
                            paperColor: preset.color,
                            paperPatternColor: preset.patternColor,
                          })
                        }
                        className={`w-6 h-6 rounded-lg border ${
                          effectivePaperColor.toLowerCase() === preset.color.toLowerCase()
                            ? 'ring-2 ring-[var(--primary)] ring-offset-1'
                            : 'border-[var(--border-subtle)]'
                        }`}
                        style={{backgroundColor: preset.color}}
                        aria-label={`Pilih kertas ${preset.label}`}
                      />
                    ))}
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium pl-1 cursor-pointer">
                      <span className="text-[var(--text-muted)]">Custom:</span>
                      <input
                        type="color"
                        value={effectivePaperColor}
                        onChange={(e) => updateCurrentPage({paperColor: e.target.value})}
                        className="w-7 h-6 rounded border border-[var(--border-subtle)] cursor-pointer"
                        aria-label="Warna kertas kustom"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">Model Kertas</span>
                      <select
                        value={currentPage.paperTexture}
                        onChange={(e) => updateCurrentPage({paperTexture: e.target.value as PaperTexture})}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)]"
                      >
                        {PAPER_TEXTURE_OPTIONS.map((t) => (
                          <option key={t.id} value={t.id}>{t.label}</option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">Font Jurnal &amp; Stiker</span>
                      <select
                        value={currentPage.fontFamily}
                        onChange={(e) => updateCurrentPage({fontFamily: e.target.value as JournalFontFamily})}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)]"
                      >
                        {JOURNAL_FONT_OPTIONS.map((f) => (
                          <option key={f.id} value={f.id}>{f.label} — {f.styleLabel}</option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">Warna Pola</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={effectivePatternColor}
                          onChange={(e) => updateCurrentPage({paperPatternColor: e.target.value})}
                          className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] cursor-pointer"
                        />
                        <span className="font-mono-num text-[11px]">{effectivePatternColor}</span>
                      </div>
                    </label>

                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                        Opasitas Pola ({Math.round(effectivePatternOpacity * 100)}%)
                      </span>
                      <input
                        type="range"
                        min={0.05}
                        max={0.65}
                        step={0.05}
                        value={effectivePatternOpacity}
                        onChange={(e) => updateCurrentPage({paperPatternOpacity: Number(e.target.value)})}
                        className="w-full accent-[var(--primary)] mt-1.5"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Time Capsule & Secret Guard */}
              {isTimeCapsuleLocked ? (
                <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-8 text-center space-y-2">
                  <Lock className="w-7 h-7 mx-auto text-amber-600" />
                  <h3 className="text-base font-semibold">Time Capsule Terkunci</h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Surat untuk masa depan ini baru dapat dibuka pada{' '}
                    <strong className="font-mono-num">{currentPage.timeCapsuleUnlockDate}</strong>.
                  </p>
                </div>
              ) : currentPage.isSecretLocked && !unlockedSecrets[currentPage.id] ? (
                <div className="rounded-xl border border-[var(--primary)] bg-[var(--primary-soft)] p-6 text-center space-y-3">
                  <Lock className="w-6 h-6 mx-auto text-[var(--primary)]" />
                  <h3 className="text-sm font-semibold">Halaman Curhat Rahasia (Terenkripsi AES-GCM)</h3>
                  <div className="flex justify-center gap-2">
                    <input
                      type="password"
                      maxLength={4}
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="PIN 4-digit"
                      className="w-32 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-center text-sm font-mono-num"
                    />
                    <button
                      type="button"
                      onClick={() => void handleUnlockSecretView()}
                      className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-medium"
                    >
                      Buka
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Text Journal Area synced with Paper Color & Font */}
                  <div
                    className={`rounded-xl border border-[var(--border-subtle)] p-4 ${PAPER_CLASS_MAP[currentPage.paperTexture]}`}
                    style={paperSurfaceStyle}
                  >
                    <textarea
                      rows={3}
                      value={currentPage.isSecretLocked ? unlockedSecrets[currentPage.id] || '' : draftText}
                      readOnly={currentPage.isSecretLocked}
                      onChange={(e) => {
                        setDraftText(e.target.value);
                        scheduleTextSave({contentText: e.target.value});
                      }}
                      placeholder="Tuliskan isi hati, catatan syukur, atau dikte lewat suara..."
                      className={`w-full bg-transparent resize-y focus:outline-none leading-7 boss-blur-target ${
                        FONT_CLASS_MAP[currentPage.fontFamily] || 'text-sm'
                      }`}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleVoiceToJournal}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                          recordingVoice ? 'border-rose-500 text-rose-600 bg-rose-50' : 'border-[var(--border-subtle)]'
                        }`}
                      >
                        {recordingVoice ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                        {recordingVoice ? 'Mendengarkan...' : 'Voice-to-Journal'}
                      </button>

                      <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <span>Time Capsule:</span>
                        <input
                          type="date"
                          value={currentPage.timeCapsuleUnlockDate || ''}
                          onChange={(e) => updateCurrentPage({timeCapsuleUnlockDate: e.target.value})}
                          className="px-2 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {['#syukur', '#overthinking', '#ide', '#target'].map((ht) => {
                        const active = currentPage.hashtags.includes(ht);
                        return (
                          <button
                            key={ht}
                            type="button"
                            onClick={() =>
                              updateCurrentPage({
                                hashtags: active
                                  ? currentPage.hashtags.filter((x) => x !== ht)
                                  : [...currentPage.hashtags, ht],
                              })
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                              active ? 'bg-[var(--primary)] text-white' : 'bg-slate-100 dark:bg-slate-800 text-[var(--text-muted)]'
                            }`}
                          >
                            {ht}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* Konva.js Creative Scrapbook Canvas Toolbar */}
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditMode(!editMode)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        editMode ? 'bg-[var(--primary)] text-white' : 'bg-slate-200 dark:bg-slate-700 text-[var(--text-main)]'
                      }`}
                    >
                      {editMode ? <Pen className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {editMode ? 'Edit Mode' : 'View Mode'}
                    </button>

                    {(
                      [
                        ['pen', Pen, 'Pulpen'],
                        ['highlighter', Highlighter, 'Stabilo'],
                        ['eraser', Eraser, 'Penghapus'],
                        ['eyedropper', Pipette, 'Eyedropper'],
                        ['select', Sticker, 'Geser Elemen'],
                      ] as const
                    ).map(([id, Icon, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setTool(id)}
                        title={label}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                          tool === id
                            ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                            : 'border-[var(--border-subtle)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{label}</span>
                      </button>
                    ))}

                    <input
                      type="color"
                      value={strokeColor}
                      onChange={(e) => setStrokeColor(e.target.value)}
                      aria-label="Warna pena"
                      className="w-8 h-8 rounded-lg cursor-pointer border border-[var(--border-subtle)]"
                    />
                    <input
                      type="range"
                      min={1}
                      max={20}
                      value={strokeWidth}
                      onChange={(e) => setStrokeWidth(Number(e.target.value))}
                      aria-label="Ketebalan garis"
                      className="w-16 sm:w-20 accent-[var(--primary)]"
                    />
                    <input
                      type="range"
                      min={0.2}
                      max={1}
                      step={0.1}
                      value={opacity}
                      onChange={(e) => setOpacity(Number(e.target.value))}
                      aria-label="Transparansi"
                      className="w-14 accent-[var(--primary)]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleAddTextNode}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium"
                    >
                      <Type className="w-3.5 h-3.5" /> Teks
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTableGroup(null);
                        setTableConfig(createDefaultTableMeta(currentPage.fontFamily || 'Plus Jakarta Sans'));
                        setTableModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium hover:border-[var(--primary)]"
                    >
                      <Table2 className="w-3.5 h-3.5 text-[var(--primary)]" /> Tabel Custom
                    </button>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium cursor-pointer hover:border-[var(--primary)]">
                      <ImageIcon className="w-3.5 h-3.5" /> Foto WebP
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void openPhotoUploadPreview(file, false);
                        }}
                        className="hidden"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium cursor-pointer hover:border-[var(--primary)]">
                      <Scissors className="w-3.5 h-3.5 text-[var(--primary)]" /> Hapus BG Foto
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void openPhotoUploadPreview(file, true);
                        }}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setPolaroidFrame(!polaroidFrame)}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium ${
                        polaroidFrame ? 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--primary)]' : 'border-[var(--border-subtle)]'
                      }`}
                    >
                      Polaroid
                    </button>
                    <button
                      type="button"
                      onClick={() => setLayerLocked(!layerLocked)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium"
                    >
                      {layerLocked ? <Lock className="w-3.5 h-3.5 text-amber-600" /> : <Unlock className="w-3.5 h-3.5" />}
                      {layerLocked ? 'Terkunci' : 'Lock Layer'}
                    </button>
                    <button
                      type="button"
                      disabled={!canUndo}
                      onClick={handleUndoCanvas}
                      aria-label="Undo kanvas"
                      className="p-1.5 rounded-lg border border-[var(--border-subtle)] disabled:opacity-40"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canRedo}
                      onClick={handleRedoCanvas}
                      aria-label="Redo kanvas"
                      className="p-1.5 rounded-lg border border-[var(--border-subtle)] disabled:opacity-40"
                    >
                      <Redo2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleClearCanvas}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-muted)] hover:text-rose-600"
                    >
                      Bersihkan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !asmrMuted;
                        setAsmrMuted(next);
                        audioEngine.setMuted(next);
                      }}
                      aria-label="Mute atau aktifkan suara ASMR"
                      className="p-1.5 rounded-lg border border-[var(--border-subtle)]"
                    >
                      {asmrMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={handleExportPng}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-medium"
                    >
                      <Download className="w-3.5 h-3.5" /> PNG
                    </button>
                  </div>
                </div>

                {/* Categorized 31 Modern Aesthetic Stickers Drawer */}
                <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {STICKER_CATEGORIES.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setStickerCat(cat.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                            stickerCat === cat.id
                              ? 'bg-[var(--primary)] text-white'
                              : 'bg-[var(--bg-card)] text-[var(--text-muted)] border border-[var(--border-subtle)]'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {STICKER_CATALOG.length} stiker · Double-klik/tap teks &amp; tabel untuk edit
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {visibleStickers.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleAddSticker(st.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-medium hover:border-[var(--primary)] transition-colors"
                      >
                        <Sparkles className="w-3 h-3 shrink-0" style={{color: st.accent}} />
                        <span>{st.label}</span>
                        {st.editable && (
                          <span className="text-[9px] font-bold text-[var(--text-muted)] border border-[var(--border-subtle)] rounded px-1">
                            Teks
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Selected Element Transform + Edit Isi Toolbar */}
                {hasSelectedNode && editMode && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--primary-soft)] border border-[var(--primary)]/30">
                    <span className="text-[11px] font-semibold text-[var(--primary)]">
                      {layerLocked
                        ? 'Layer terkunci — buka kunci untuk mengubah'
                        : 'Elemen Dipilih · Tarik sudut atau gunakan kontrol di samping'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedNodeEditable && (
                        <button
                          type="button"
                          onClick={() => openEditorForNode(selectedNodeRef.current)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--primary)] text-white text-[11px] font-semibold hover:opacity-90"
                        >
                          <Edit3 className="w-3 h-3" /> Edit Isi
                        </button>
                      )}
                      {!layerLocked && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleScaleSelected(1.15)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] font-medium hover:border-[var(--primary)]"
                          >
                            <Maximize2 className="w-3 h-3" /> Perbesar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleScaleSelected(0.87)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] font-medium hover:border-[var(--primary)]"
                          >
                            <Minimize2 className="w-3 h-3" /> Perkecil
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRotateSelected(15)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] font-medium hover:border-[var(--primary)]"
                          >
                            <RotateCw className="w-3 h-3" /> Putar 15°
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLayerOrderSelected('up')}
                            className="px-2 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] font-medium"
                          >
                            Depan
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLayerOrderSelected('down')}
                            className="px-2 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] font-medium"
                          >
                            Belakang
                          </button>
                          <button
                            type="button"
                            onClick={handleDeleteSelectedNode}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-300 text-rose-600 text-[11px] font-medium"
                          >
                            <Trash2 className="w-3 h-3" /> Hapus
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Konva Canvas Mount */}
                <div
                  data-testid="konva-scrapbook-stage"
                  className={`rounded-xl border border-[var(--border-subtle)] overflow-hidden ${PAPER_CLASS_MAP[currentPage.paperTexture]}`}
                  style={{...paperSurfaceStyle, touchAction: editMode ? 'none' : 'pan-y'}}
                >
                  <div ref={containerRef} className="w-full h-[340px] sm:h-[420px] lg:h-[460px]" />
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Set PIN Modal if missing */}
      {pinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
            <h3 className="text-base font-semibold">Atur PIN 4-Digit Curhat Rahasia</h3>
            <p className="text-xs text-[var(--text-muted)]">
              PIN di-hash SHA-256 dan dipakai untuk mengenkripsi catatan dengan AES-GCM di perangkat Anda.
            </p>
            <input
              type="password"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder="Masukkan 4 angka"
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center font-mono-num text-lg"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPinModalOpen(false)} className="px-3 py-1.5 rounded-lg text-xs font-medium">
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!/^\d{4}$/.test(pinInput)) return;
                  const hashed = await hashPin(pinInput);
                  onUpdateProfile({secretPinHash: hashed});
                  setPinModalOpen(false);
                }}
                className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-medium"
              >
                Simpan PIN
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lock / Unlock Secret Page Modal */}
      {secretActionMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => void handleConfirmSecretAction(e)}
            className="w-full max-w-sm rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4"
          >
            <h3 className="text-base font-semibold">
              {secretActionMode === 'lock' ? 'Kunci & Enkripsi Halaman (AES-GCM)' : 'Buka Kunci Enkripsi Halaman'}
            </h3>
            <input
              type="password"
              maxLength={4}
              value={secretActionPin}
              onChange={(e) => setSecretActionPin(e.target.value.replace(/\D/g, ''))}
              placeholder="PIN 4 angka"
              autoFocus
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center font-mono-num text-lg"
            />
            {secretActionErr && <p className="text-xs text-rose-600">{secretActionErr}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSecretActionMode(null)} className="px-3 py-1.5 rounded-lg text-xs font-medium">
                Batal
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-medium">
                Konfirmasi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modular Text / Quote / Sticker / Checklist / Table / Photo Upload Modals */}
      {plainTextModal && (
        <PlainTextEditorModal
          value={plainTextModal.value}
          fontSize={plainTextModal.fontSize}
          fill={plainTextModal.fill}
          fontFamily={plainTextModal.fontFamily}
          onChangeValue={(value) => setPlainTextModal((m) => (m ? {...m, value} : null))}
          onChangeFontSize={(fontSize) => setPlainTextModal((m) => (m ? {...m, fontSize} : null))}
          onChangeFill={(fill) => setPlainTextModal((m) => (m ? {...m, fill} : null))}
          onChangeFontFamily={(fontFamily) => setPlainTextModal((m) => (m ? {...m, fontFamily} : null))}
          onSave={() => {
            plainTextModal.node.text(sanitizeCanvasText(plainTextModal.value));
            plainTextModal.node.fontSize(plainTextModal.fontSize);
            plainTextModal.node.fill(plainTextModal.fill);
            plainTextModal.node.fontFamily(plainTextModal.fontFamily);
            drawLayerRef.current?.draw();
            transformerRef.current?.forceUpdate();
            uiLayerRef.current?.batchDraw();
            persistKonvaJson();
            setPlainTextModal(null);
          }}
          onClose={() => setPlainTextModal(null)}
        />
      )}

      {quoteModal && (
        <QuoteBubbleEditorModal
          meta={quoteModal.meta}
          onChange={(meta) => setQuoteModal((m) => (m ? {...m, meta} : null))}
          onSave={() => {
            buildQuoteBubbleContent(quoteModal.group, quoteModal.meta);
            drawLayerRef.current?.draw();
            transformerRef.current?.forceUpdate();
            uiLayerRef.current?.batchDraw();
            persistKonvaJson();
            setQuoteModal(null);
          }}
          onClose={() => setQuoteModal(null)}
        />
      )}

      {labeledModal && (
        <LabeledStickerEditorModal
          meta={labeledModal.meta}
          onChange={(meta) => setLabeledModal((m) => (m ? {...m, meta} : null))}
          onSave={() => {
            buildLabeledStickerContent(labeledModal.group, labeledModal.meta);
            drawLayerRef.current?.draw();
            transformerRef.current?.forceUpdate();
            uiLayerRef.current?.batchDraw();
            persistKonvaJson();
            setLabeledModal(null);
          }}
          onClose={() => setLabeledModal(null)}
        />
      )}

      {checklistModal && (
        <ChecklistNoteEditorModal
          meta={checklistModal.meta}
          onChange={(meta) => setChecklistModal((m) => (m ? {...m, meta} : null))}
          onSave={() => {
            buildChecklistNoteContent(checklistModal.group, checklistModal.meta);
            drawLayerRef.current?.draw();
            transformerRef.current?.forceUpdate();
            uiLayerRef.current?.batchDraw();
            persistKonvaJson();
            setChecklistModal(null);
          }}
          onClose={() => setChecklistModal(null)}
        />
      )}

      {tableModalOpen && (
        <CustomTableEditorModal
          editing={Boolean(editingTableGroup)}
          meta={tableConfig}
          onChange={setTableConfig}
          onSave={() => {
            if (!drawLayerRef.current) return;
            const grp =
              editingTableGroup ||
              new Konva.Group({x: 60, y: 60, draggable: !layerLocked, name: 'bindexel-table'});
            buildTableGroupContent(grp, tableConfig);
            if (!editingTableGroup) {
              hydrateCanvasNode(grp, drawLayerRef.current);
              drawLayerRef.current.add(grp);
            }
            drawLayerRef.current.draw();
            setTool('select');
            selectCanvasNode(grp);
            persistKonvaJson();
            setTableModalOpen(false);
            setEditingTableGroup(null);
          }}
          onClose={() => {
            setTableModalOpen(false);
            setEditingTableGroup(null);
          }}
        />
      )}

      {uploadModalOpen && (
        <UploadPhotoPreviewModal
          rawUrl={uploadRawUrl}
          cutUrl={uploadCutUrl}
          enableRemoveBg={uploadRemoveBg}
          tolerance={uploadTolerance}
          processing={uploadProcessing}
          usePolaroid={uploadPolaroid}
          caption={uploadCaption}
          onToggleRemoveBg={(val) => void handleToggleUploadRemoveBg(val)}
          onChangeTolerance={(t) => void handleChangeUploadTolerance(t)}
          onTogglePolaroid={setUploadPolaroid}
          onChangeCaption={setUploadCaption}
          onInsert={() => void handleConfirmInsertUpload()}
          onClose={() => {
            setUploadModalOpen(false);
            setUploadFileRef(null);
          }}
        />
      )}
    </div>
  );
};
