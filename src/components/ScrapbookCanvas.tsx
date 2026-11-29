import React, {useEffect, useMemo, useRef, useState} from 'react';
import Konva from 'konva';
import {
  Bookmark,
  CheckCircle2,
  CircleDot,
  Coffee,
  Download,
  Eraser,
  Eye,
  Flower2,
  Frame,
  Highlighter,
  Image as ImageIcon,
  Leaf,
  Lock,
  Maximize2,
  MessageSquareQuote,
  Mic,
  MicOff,
  Minimize2,
  Moon,
  MoveDown,
  MoveUp,
  Pen,
  Pipette,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  Search,
  Sparkles,
  Stamp,
  Star,
  Sticker,
  StickyNote,
  Table2,
  Trash2,
  Type,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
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

interface ScrapbookCanvasProps {
  workspace: WorkspaceState;
  initialTagFilter?: string | null;
  onSetPages: (pages: JournalPage[]) => void;
  onUpdateProfile: (patch: Partial<WorkspaceState['profile']>) => void;
  onSoftDeleteToast: (label: string, undo: () => void) => void;
}

type ToolMode = 'select' | 'pen' | 'highlighter' | 'eraser' | 'eyedropper';

const TEMPLATE_PROMPTS: Record<JournalTemplate, string> = {
  curhat: 'Apa yang sedang paling memenuhi pikiranmu hari ini?',
  gratitude: '1. Hal kecil yang bikin tersenyum:\n2. Seseorang yang aku syukuri:\n3. Kemajuan diri hari ini:',
  todo: '[ ] Prioritas utama 1\n[ ] Prioritas utama 2\n[ ] Waktu istirahat sejenak',
  weekly: 'Hal terbaik minggu ini:\nPelajaran berharga:\nFokus utama minggu depan:',
  blank: '',
};

type VectorStickerId =
  | 'washi-blue'
  | 'washi-mint'
  | 'washi-grid'
  | 'washi-lavender'
  | 'star-vector'
  | 'moon-crescent'
  | 'sparkle-trio'
  | 'bookmark-ribbon'
  | 'focus-seal'
  | 'check-badge'
  | 'minimal-frame'
  | 'botanical-leaf'
  | 'flower-bloom'
  | 'coffee-cup'
  | 'postage-stamp'
  | 'polaroid-tape'
  | 'quote-bubble'
  | 'checklist-note';

const STICKER_PACK: Array<{
  id: VectorStickerId;
  label: string;
  accent: string;
}> = [
  {id: 'washi-blue', label: 'Washi Blue', accent: '#60A5FA'},
  {id: 'washi-mint', label: 'Washi Mint', accent: '#34D399'},
  {id: 'washi-grid', label: 'Washi Grid', accent: '#2563EB'},
  {id: 'washi-lavender', label: 'Washi Sky', accent: '#818CF8'},
  {id: 'star-vector', label: 'Star Gold', accent: '#F59E0B'},
  {id: 'moon-crescent', label: 'Crescent Moon', accent: '#38BDF8'},
  {id: 'sparkle-trio', label: 'Sparkle Trio', accent: '#0EA5E9'},
  {id: 'bookmark-ribbon', label: 'Bookmark', accent: '#2563EB'},
  {id: 'focus-seal', label: 'Focus Seal', accent: '#0284C7'},
  {id: 'check-badge', label: 'Done Badge', accent: '#10B981'},
  {id: 'minimal-frame', label: 'Card Frame', accent: '#64748B'},
  {id: 'botanical-leaf', label: 'Daun Estetik', accent: '#10B981'},
  {id: 'flower-bloom', label: 'Bunga Pastel', accent: '#60A5FA'},
  {id: 'coffee-cup', label: 'Kopi Hangat', accent: '#92400E'},
  {id: 'postage-stamp', label: 'Prangko Pos', accent: '#1D4ED8'},
  {id: 'polaroid-tape', label: 'Sudut Polaroid', accent: '#94A3B8'},
  {id: 'quote-bubble', label: 'Gelembung Kutipan', accent: '#0EA5E9'},
  {id: 'checklist-note', label: 'Memo Checklist', accent: '#2563EB'},
];

interface CustomTableConfig {
  title: string;
  rows: number;
  cols: number;
  accent: string;
  cells: string[][];
}

function createDefaultTableCells(rows: number, cols: number): string[][] {
  return Array.from({length: rows}, (_, r) =>
    Array.from({length: cols}, (_, c) => (r === 0 ? `Kolom ${c + 1}` : ''))
  );
}

export const ScrapbookCanvas: React.FC<ScrapbookCanvasProps> = ({
  workspace,
  initialTagFilter,
  onSetPages,
  onUpdateProfile,
  onSoftDeleteToast,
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

  // Canvas states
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

  // Secret PIN & Inline Modal states (no window.prompt)
  const [pinInput, setPinInput] = useState('');
  const [unlockedSecrets, setUnlockedSecrets] = useState<Record<string, string>>({});
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [secretActionMode, setSecretActionMode] = useState<'lock' | 'unlock' | null>(null);
  const [secretActionPin, setSecretActionPin] = useState('');
  const [secretActionErr, setSecretActionErr] = useState('');
  const [textEditModal, setTextEditModal] = useState<{node: Konva.Text; value: string} | null>(null);

  // Custom Table Modal State
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [editingTableGroup, setEditingTableGroup] = useState<Konva.Group | null>(null);
  const [tableConfig, setTableConfig] = useState<CustomTableConfig>({
    title: 'Jadwal / Rencana',
    rows: 4,
    cols: 3,
    accent: '#2563EB',
    cells: createDefaultTableCells(4, 3),
  });

  // Background Remover Modal State
  const [bgModalOpen, setBgModalOpen] = useState(false);
  const [bgSourceDataUrl, setBgSourceDataUrl] = useState('');
  const [bgResultDataUrl, setBgResultDataUrl] = useState('');
  const [bgTolerance, setBgTolerance] = useState(36);
  const [bgProcessing, setBgProcessing] = useState(false);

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

  useEffect(() => {
    if (initialTagFilter) setTagFilter(initialTagFilter);
  }, [initialTagFilter]);

  const currentPage = useMemo(
    () => activePages.find((p) => p.id === selectedId) || activePages[0] || null,
    [activePages, selectedId]
  );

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
      workspace.journalPages.map((p) =>
        p.id === currentPage.id ? {...p, ...patch, updatedAtMs: Date.now()} : p
      )
    );
  };

  const persistKonvaJson = () => {
    if (!drawLayerRef.current || !currentPage) return;
    const json = drawLayerRef.current.toJSON();
    undoStackRef.current.push(json);
    if (undoStackRef.current.length > 20) undoStackRef.current.shift();
    updateCurrentPage({konvaJson: json});
  };

  const selectCanvasNode = (node: Konva.Node | null) => {
    selectedNodeRef.current = node;
    setHasSelectedNode(Boolean(node));
    const tr = transformerRef.current;
    if (tr) {
      tr.nodes(node && editMode && !layerLocked ? [node] : []);
      uiLayerRef.current?.batchDraw();
    }
  };

  const hydrateCanvasNode = (node: Konva.Node, drawLayer: Konva.Layer) => {
    node.draggable(editMode && !layerLocked && tool === 'select');
    if (node instanceof Konva.Text) {
      node.on('dblclick dbltap', () => {
        setTextEditModal({node, value: node.text()});
      });
    }
    if (node instanceof Konva.Group && node.name() === 'bindexel-table') {
      node.on('dblclick dbltap', () => {
        const rawMeta = node.getAttr('tableMeta');
        if (typeof rawMeta === 'string') {
          try {
            const meta = JSON.parse(rawMeta) as CustomTableConfig;
            setEditingTableGroup(node);
            setTableConfig(meta);
            setTableModalOpen(true);
          } catch {
            // Ignore malformed meta
          }
        }
      });
    }
    // Re-hydrate persisted Konva.Image pixels via saved imageSrc attr
    const imageNodes: Konva.Image[] = [];
    if (node instanceof Konva.Image) {
      imageNodes.push(node);
    } else if (node instanceof Konva.Group) {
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

  // Mount Konva stage when currentPage changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !currentPage) return;

    const width = Math.max(280, el.clientWidth || 720);
    const height = Math.max(320, el.clientHeight || 420);

    const stage = new Konva.Stage({
      container: el,
      width,
      height,
    });

    const bgLayer = new Konva.Layer();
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
        if (Math.abs(newBox.width) < 18 || Math.abs(newBox.height) < 18) {
          return oldBox;
        }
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
          const children = [...parsed.getChildren()];
          children.forEach((child: Konva.Node) => {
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

    stageRef.current = stage;
    bgLayerRef.current = bgLayer;
    drawLayerRef.current = drawLayer;
    uiLayerRef.current = uiLayer;
    transformerRef.current = transformer;
    selectedNodeRef.current = null;
    setHasSelectedNode(false);

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (!containerRef.current || !stageRef.current) return;
            const nextW = Math.max(280, containerRef.current.clientWidth || 720);
            const nextH = Math.max(320, containerRef.current.clientHeight || 420);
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
    // Re-init on page switch only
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

    stage.off('mousedown touchstart mousemove touchmove mouseup touchend click tap');

    stage.on('click tap', (e) => {
      if (!editMode) return;
      if (tool === 'eyedropper') {
        const pos = stage.getPointerPosition();
        if (!pos) return;
        const canvas = stage.toCanvas({pixelRatio: 1});
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const px = ctx.getImageData(Math.round(pos.x), Math.round(pos.y), 1, 1).data;
          const hex = `#${[px[0], px[1], px[2]]
            .map((c) => c.toString(16).padStart(2, '0'))
            .join('')}`;
          if (px[3] > 0) setStrokeColor(hex);
        }
        if (e.target && e.target !== stage) {
          const fill = (e.target as Konva.Shape).fill?.();
          if (typeof fill === 'string' && fill.startsWith('#')) {
            setStrokeColor(fill);
          }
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
      if (e.target !== stage && tool !== 'pen' && tool !== 'highlighter' && tool !== 'eraser') {
        return;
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
        const pts = line.points().concat([pos.x, pos.y]);
        line.points(pts);
      }
      drawLayer.batchDraw();

      // Auto-straighten if user holds endpoint stationary for 1s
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
    const nextX = Math.max(0.25, Math.min(4, node.scaleX() * factor));
    const nextY = Math.max(0.25, Math.min(4, node.scaleY() * factor));
    node.scaleX(nextX);
    node.scaleY(nextY);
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
    text.on('dblclick dbltap', () => {
      setTextEditModal({node: text, value: text.text()});
    });
    drawLayerRef.current.add(text);
    drawLayerRef.current.draw();
    setTool('select');
    selectCanvasNode(text);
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

  const handleAddSticker = (stickerId: VectorStickerId) => {
    if (!drawLayerRef.current || !editMode) return;
    const baseX = 90 + Math.random() * 180;
    const baseY = 50 + Math.random() * 120;

    if (
      stickerId === 'washi-blue' ||
      stickerId === 'washi-mint' ||
      stickerId === 'washi-grid' ||
      stickerId === 'washi-lavender'
    ) {
      const fillMap: Record<string, string> = {
        'washi-blue': '#93C5FD',
        'washi-mint': '#A7F3D0',
        'washi-grid': '#DBEAFE',
        'washi-lavender': '#C7D2FE',
      };
      const labelMap: Record<string, string> = {
        'washi-blue': 'WASHI // BINDEXEL',
        'washi-mint': 'MINT // JOURNAL',
        'washi-grid': 'GRID // ESTETIK',
        'washi-lavender': 'SKY // SERENE',
      };
      const grp = new Konva.Group({
        x: baseX,
        y: baseY,
        draggable: !layerLocked,
        rotation: -5 + Math.random() * 10,
      });
      grp.add(
        new Konva.Rect({
          width: 146,
          height: 26,
          fill: fillMap[stickerId],
          opacity: 0.86,
          cornerRadius: 3,
          ...(stickerId === 'washi-grid' ? {stroke: '#3B82F6', strokeWidth: 1, dash: [4, 2]} : {}),
        })
      );
      grp.add(
        new Konva.Text({
          text: labelMap[stickerId],
          width: 146,
          height: 26,
          align: 'center',
          verticalAlign: 'middle',
          fontSize: 10,
          fontFamily: 'Plus Jakarta Sans',
          fontStyle: 'bold',
          letterSpacing: 1.2,
          fill: '#0F172A',
        })
      );
      drawLayerRef.current.add(grp);
    } else if (stickerId === 'star-vector') {
      const star = new Konva.Star({
        x: baseX + 30,
        y: baseY + 30,
        numPoints: 5,
        innerRadius: 14,
        outerRadius: 28,
        fill: '#FBBF24',
        stroke: '#D97706',
        strokeWidth: 2,
        draggable: !layerLocked,
      });
      drawLayerRef.current.add(star);
    } else if (stickerId === 'moon-crescent') {
      const grp = new Konva.Group({x: baseX, y: baseY, draggable: !layerLocked});
      grp.add(
        new Konva.Path({
          data: 'M 34 6 A 24 24 0 1 0 54 42 A 19 19 0 1 1 34 6 Z',
          fill: '#38BDF8',
          stroke: '#0284C7',
          strokeWidth: 1.5,
        })
      );
      drawLayerRef.current.add(grp);
    } else if (stickerId === 'sparkle-trio') {
      const grp = new Konva.Group({x: baseX, y: baseY, draggable: !layerLocked});
      grp.add(new Konva.Star({x: 24, y: 24, numPoints: 4, innerRadius: 5, outerRadius: 18, fill: '#38BDF8'}));
      grp.add(new Konva.Star({x: 48, y: 12, numPoints: 4, innerRadius: 3, outerRadius: 10, fill: '#2563EB'}));
      grp.add(new Konva.Star({x: 46, y: 38, numPoints: 4, innerRadius: 2.5, outerRadius: 8, fill: '#FBBF24'}));
      drawLayerRef.current.add(grp);
    } else if (stickerId === 'bookmark-ribbon') {
      const grp = new Konva.Group({
        x: baseX,
        y: baseY,
        draggable: !layerLocked,
      });
      grp.add(
        new Konva.Path({
          data: 'M 0 0 H 44 V 74 L 22 58 L 0 74 Z',
          fill: '#2563EB',
          opacity: 0.9,
        })
      );
      grp.add(
        new Konva.Text({
          x: 0,
          y: 14,
          width: 44,
          align: 'center',
          text: 'TOP',
          fontSize: 10,
          fontStyle: 'bold',
          fontFamily: 'Plus Jakarta Sans',
          fill: '#FFFFFF',
        })
      );
      drawLayerRef.current.add(grp);
    } else if (stickerId === 'focus-seal') {
      const grp = new Konva.Group({
        x: baseX + 32,
        y: baseY + 32,
        draggable: !layerLocked,
      });
      grp.add(
        new Konva.Circle({
          radius: 30,
          fill: '#EFF6FF',
          stroke: '#0EA5E9',
          strokeWidth: 2.5,
        })
      );
      grp.add(
        new Konva.Text({
          x: -28,
          y: -7,
          width: 56,
          align: 'center',
          text: 'FOKUS',
          fontSize: 11,
          fontStyle: 'bold',
          fontFamily: 'Plus Jakarta Sans',
          fill: '#0369A1',
        })
      );
      drawLayerRef.current.add(grp);
    } else if (stickerId === 'check-badge') {
      const grp = new Konva.Group({
        x: baseX,
        y: baseY,
        draggable: !layerLocked,
      });
      grp.add(
        new Konva.Rect({
          width: 84,
          height: 28,
          cornerRadius: 8,
          fill: '#D1FAE5',
          stroke: '#10B981',
          strokeWidth: 1.5,
        })
      );
      grp.add(
        new Konva.Text({
          width: 84,
          height: 28,
          align: 'center',
          verticalAlign: 'middle',
          text: 'SELESAI',
          fontSize: 11,
          fontStyle: 'bold',
          fontFamily: 'Plus Jakarta Sans',
          fill: '#065F46',
        })
      );
      drawLayerRef.current.add(grp);
    } else if (stickerId === 'botanical-leaf') {
      const grp = new Konva.Group({x: baseX, y: baseY, draggable: !layerLocked});
      grp.add(
        new Konva.Path({
          data: 'M 10 52 Q 6 14 48 6 Q 44 46 10 52 Z',
          fill: '#6EE7B7',
          stroke: '#059669',
          strokeWidth: 1.8,
        })
      );
      grp.add(new Konva.Line({points: [10, 52, 42, 12], stroke: '#047857', strokeWidth: 1.5}));
      drawLayerRef.current.add(grp);
    } else if (stickerId === 'flower-bloom') {
      const grp = new Konva.Group({x: baseX + 28, y: baseY + 28, draggable: !layerLocked});
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        grp.add(
          new Konva.Circle({
            x: Math.cos(angle) * 14,
            y: Math.sin(angle) * 14,
            radius: 10,
            fill: '#BFDBFE',
            stroke: '#3B82F6',
            strokeWidth: 1.2,
          })
        );
      }
      grp.add(new Konva.Circle({radius: 8, fill: '#FBBF24', stroke: '#D97706', strokeWidth: 1.2}));
      drawLayerRef.current.add(grp);
    } else if (stickerId === 'coffee-cup') {
      const grp = new Konva.Group({x: baseX, y: baseY, draggable: !layerLocked});
      grp.add(new Konva.Rect({x: 6, y: 18, width: 42, height: 34, cornerRadius: 8, fill: '#FDE68A', stroke: '#92400E', strokeWidth: 2}));
      grp.add(new Konva.Circle({x: 50, y: 34, radius: 7, stroke: '#92400E', strokeWidth: 2}));
      grp.add(new Konva.Line({points: [16, 12, 19, 4], stroke: '#64748B', strokeWidth: 1.5, lineCap: 'round'}));
      grp.add(new Konva.Line({points: [28, 12, 31, 4], stroke: '#64748B', strokeWidth: 1.5, lineCap: 'round'}));
      drawLayerRef.current.add(grp);
    } else if (stickerId === 'postage-stamp') {
      const grp = new Konva.Group({x: baseX, y: baseY, draggable: !layerLocked});
      grp.add(new Konva.Rect({width: 82, height: 96, fill: '#EFF6FF', stroke: '#1D4ED8', strokeWidth: 2, dash: [4, 3], cornerRadius: 4}));
      grp.add(new Konva.Rect({x: 8, y: 8, width: 66, height: 58, fill: '#DBEAFE', cornerRadius: 2}));
      grp.add(new Konva.Text({x: 8, y: 72, width: 66, align: 'center', text: 'MEMORI', fontSize: 10, fontStyle: 'bold', fontFamily: 'Plus Jakarta Sans', fill: '#1E40AF'}));
      drawLayerRef.current.add(grp);
    } else if (stickerId === 'polaroid-tape') {
      const grp = new Konva.Group({x: baseX, y: baseY, draggable: !layerLocked, rotation: -18});
      grp.add(new Konva.Rect({width: 72, height: 22, fill: '#CBD5E1', opacity: 0.78, stroke: '#64748B', strokeWidth: 1}));
      grp.add(new Konva.Line({points: [8, 0, 12, 22], stroke: '#94A3B8', strokeWidth: 1}));
      grp.add(new Konva.Line({points: [60, 0, 64, 22], stroke: '#94A3B8', strokeWidth: 1}));
      drawLayerRef.current.add(grp);
    } else if (stickerId === 'quote-bubble') {
      const grp = new Konva.Group({x: baseX, y: baseY, draggable: !layerLocked});
      grp.add(new Konva.Rect({width: 156, height: 54, cornerRadius: 12, fill: '#E0F2FE', stroke: '#0EA5E9', strokeWidth: 1.5}));
      grp.add(new Konva.Text({x: 10, y: 12, width: 136, text: '"Hari ini cukup lakukan yang terbaik."', fontSize: 12, fontFamily: 'Caveat', fill: '#0369A1'}));
      drawLayerRef.current.add(grp);
    } else if (stickerId === 'checklist-note') {
      const grp = new Konva.Group({x: baseX, y: baseY, draggable: !layerLocked});
      grp.add(new Konva.Rect({width: 146, height: 96, cornerRadius: 8, fill: '#FEF9C3', stroke: '#EAB308', strokeWidth: 1.5}));
      grp.add(new Konva.Text({x: 12, y: 10, text: 'TO-DO MINI', fontSize: 10, fontStyle: 'bold', fontFamily: 'Plus Jakarta Sans', fill: '#854D0E'}));
      grp.add(new Konva.Text({x: 12, y: 30, text: '[ ] Target 1\n[ ] Target 2\n[ ] Syukur', fontSize: 12, fontFamily: 'Patrick Hand', fill: '#713F12', lineHeight: 1.35}));
      drawLayerRef.current.add(grp);
    } else {
      const grp = new Konva.Group({
        x: baseX,
        y: baseY,
        draggable: !layerLocked,
      });
      grp.add(
        new Konva.Rect({
          width: 150,
          height: 92,
          cornerRadius: 8,
          fill: '#FFFFFF',
          stroke: '#64748B',
          strokeWidth: 1.5,
          dash: [5, 4],
        })
      );
      grp.add(
        new Konva.Text({
          x: 10,
          y: 10,
          text: 'CATATAN',
          fontSize: 10,
          fontStyle: 'bold',
          fontFamily: 'Plus Jakarta Sans',
          fill: '#64748B',
        })
      );
      drawLayerRef.current.add(grp);
    }
    drawLayerRef.current.draw();
    setTool('select');
    const children = drawLayerRef.current.getChildren();
    const addedNode = children[children.length - 1] || null;
    if (addedNode) {
      selectCanvasNode(addedNode);
    }
    audioEngine.playClick();
    persistKonvaJson();
  };

  const renderTableGroup = (cfg: CustomTableConfig, targetGroup?: Konva.Group | null) => {
    if (!drawLayerRef.current) return;
    const colW = 104;
    const rowH = 30;
    const titleH = cfg.title.trim() ? 26 : 0;
    const totalW = cfg.cols * colW;
    const totalH = titleH + cfg.rows * rowH;

    const grp =
      targetGroup ||
      new Konva.Group({
        x: 60,
        y: 60,
        draggable: !layerLocked,
        name: 'bindexel-table',
      });

    if (targetGroup) {
      targetGroup.destroyChildren();
    }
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
          x: 8,
          y: 0,
          width: totalW - 16,
          height: titleH,
          verticalAlign: 'middle',
          text: cfg.title,
          fontSize: 11,
          fontStyle: 'bold',
          fontFamily: 'Plus Jakarta Sans',
          fill: '#FFFFFF',
        })
      );
    }

    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        const cx = c * colW;
        const cy = titleH + r * rowH;
        const isHeader = r === 0;
        grp.add(
          new Konva.Rect({
            x: cx,
            y: cy,
            width: colW,
            height: rowH,
            fill: isHeader ? '#EFF6FF' : r % 2 === 1 ? '#FFFFFF' : '#F8FAFC',
            stroke: '#CBD5E1',
            strokeWidth: 1,
          })
        );
        grp.add(
          new Konva.Text({
            x: cx + 6,
            y: cy,
            width: colW - 12,
            height: rowH,
            verticalAlign: 'middle',
            text: cfg.cells[r]?.[c] ?? '',
            fontSize: 11,
            fontStyle: isHeader ? 'bold' : 'normal',
            fontFamily: 'Plus Jakarta Sans',
            fill: isHeader ? '#1E3A8A' : '#0F172A',
          })
        );
      }
    }

    if (!targetGroup) {
      grp.on('dblclick dbltap', () => {
        const rawMeta = grp.getAttr('tableMeta');
        if (typeof rawMeta === 'string') {
          try {
            setEditingTableGroup(grp);
            setTableConfig(JSON.parse(rawMeta) as CustomTableConfig);
            setTableModalOpen(true);
          } catch {
            // Ignore
          }
        }
      });
      drawLayerRef.current.add(grp);
    }
    drawLayerRef.current.draw();
    setTool('select');
    selectCanvasNode(grp);
    persistKonvaJson();
  };

  const addImageDataUrlToCanvas = (imgUrl: string, usePolaroid: boolean) => {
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
      });
      if (usePolaroid) {
        grp.add(
          new Konva.Rect({
            x: -10,
            y: -10,
            width: w + 20,
            height: h + 38,
            fill: '#ffffff',
            stroke: '#e2e8f0',
            strokeWidth: 1,
            cornerRadius: 4,
            shadowBlur: 6,
            shadowOpacity: 0.12,
          })
        );
      }
      const kImg = new Konva.Image({
        image: imgObj,
        width: w,
        height: h,
      });
      kImg.setAttr('imageSrc', imgUrl);
      grp.add(kImg);
      drawLayerRef.current.add(grp);
      drawLayerRef.current.draw();
      setTool('select');
      selectCanvasNode(grp);
      persistKonvaJson();
    };
    imgObj.src = imgUrl;
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !drawLayerRef.current) return;
    const webpUrl = await compressImageToWebP(file);
    addImageDataUrlToCanvas(webpUrl, polaroidFrame);
    e.target.value = '';
  };

  const handleStartBgRemoval = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setBgProcessing(true);
    try {
      const rawUrl = await fileToDataUrl(file);
      setBgSourceDataUrl(rawUrl);
      const cutUrl = await removeImageBackground(rawUrl, bgTolerance);
      setBgResultDataUrl(cutUrl);
      setBgModalOpen(true);
    } finally {
      setBgProcessing(false);
    }
  };

  const handleRecomputeBgRemoval = async (nextTolerance: number) => {
    setBgTolerance(nextTolerance);
    if (!bgSourceDataUrl) return;
    setBgProcessing(true);
    try {
      const cutUrl = await removeImageBackground(bgSourceDataUrl, nextTolerance);
      setBgResultDataUrl(cutUrl);
    } finally {
      setBgProcessing(false);
    }
  };

  const handleExportPng = () => {
    if (!stageRef.current || !currentPage) return;
    uiLayerRef.current?.visible(false);
    const dataUrl = stageRef.current.toDataURL({pixelRatio: 2});
    uiLayerRef.current?.visible(true);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `bindexel-${currentPage.date}.png`;
    a.click();
  };

  const handleUndoCanvas = () => {
    if (!drawLayerRef.current || undoStackRef.current.length < 2) return;
    undoStackRef.current.pop();
    const prevJson = undoStackRef.current[undoStackRef.current.length - 1];
    drawLayerRef.current.destroyChildren();
    selectCanvasNode(null);
    try {
      const parsed = Konva.Node.create(prevJson);
      parsed.getChildren().forEach((c: Konva.Node) => {
        if (drawLayerRef.current) {
          hydrateCanvasNode(c, drawLayerRef.current);
          drawLayerRef.current.add(c as Konva.Shape | Konva.Group);
        }
      });
    } catch {
      // Ignore
    }
    drawLayerRef.current.draw();
    updateCurrentPage({konvaJson: prevJson});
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
    if (!SpeechRec || !currentPage) {
      return;
    }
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
        updateCurrentPage({
          contentText: `${currentPage.contentText}${currentPage.contentText ? '\n' : ''}${transcript}`,
        });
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
      const encrypted = await encryptSecretText(currentPage.contentText, secretActionPin);
      updateCurrentPage({
        isSecretLocked: true,
        encryptedContent: encrypted,
        contentText: '',
      });
    } else {
      const plain = currentPage.encryptedContent
        ? await decryptSecretText(currentPage.encryptedContent, secretActionPin)
        : currentPage.contentText;
      updateCurrentPage({
        isSecretLocked: false,
        contentText: plain,
        encryptedContent: '',
      });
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
    Boolean(currentPage?.timeCapsuleUnlockDate) &&
    currentPage!.timeCapsuleUnlockDate! > toDateKey();

  const paperClass: Record<PaperTexture, string> = {
    dotted: 'paper-dotted',
    grid: 'paper-grid',
    lined: 'paper-lined',
    plain: '',
  };

  const fontClassMap = {
    Caveat: 'font-caveat text-xl',
    'Patrick Hand': 'font-patrick text-lg',
    'Playfair Display': 'font-editorial text-base',
    'Plus Jakarta Sans': 'text-sm',
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Templates, Search, Trash */}
      <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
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

      {/* Main Split: Page List + Scrapbook Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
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
                          onSetPages(
                            workspace.journalPages.map((item) =>
                              item.id === p.id ? {...item, deletedAt: undefined} : item
                            )
                          )
                        }
                        className="text-xs text-[var(--primary)] font-medium"
                      >
                        Pulihkan
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSetPages(workspace.journalPages.filter((item) => item.id !== p.id))
                        }
                        className="text-xs text-rose-600 font-medium"
                      >
                        Hapus Permanen
                      </button>
                    </div>
                  </div>
                ))
              )}
            </>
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
        <div className="lg:col-span-9 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-5">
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
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
                <input
                  type="text"
                  value={currentPage.title}
                  onChange={(e) => updateCurrentPage({title: e.target.value})}
                  className="text-lg font-editorial font-bold bg-transparent focus:outline-none flex-1 min-w-[200px]"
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
                  <select
                    value={currentPage.paperTexture}
                    onChange={(e) => updateCurrentPage({paperTexture: e.target.value as PaperTexture})}
                    aria-label="Tekstur kertas"
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                  >
                    <option value="dotted">Kertas Dotted</option>
                    <option value="grid">Kertas Grid</option>
                    <option value="lined">Kertas Lined</option>
                    <option value="plain">Kertas Polos</option>
                  </select>
                  <select
                    value={currentPage.fontFamily}
                    onChange={(e) =>
                      updateCurrentPage({
                        fontFamily: e.target.value as JournalPage['fontFamily'],
                      })
                    }
                    aria-label="Pilih font jurnal"
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                  >
                    <option value="Caveat">Caveat (Handwriting)</option>
                    <option value="Patrick Hand">Patrick Hand</option>
                    <option value="Playfair Display">Playfair Display</option>
                    <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                  </select>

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
                          p.id === currentPage.id
                            ? {...p, deletedAt: new Date().toISOString()}
                            : p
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
                  {/* Text Journal Area + Voice-to-Journal + Time Capsule + Hashtags */}
                  <div className={`rounded-xl border border-[var(--border-subtle)] p-4 bg-white dark:bg-slate-900/70 ${paperClass[currentPage.paperTexture]}`}>
                    <textarea
                      rows={3}
                      value={
                        currentPage.isSecretLocked
                          ? unlockedSecrets[currentPage.id] || ''
                          : currentPage.contentText
                      }
                      readOnly={currentPage.isSecretLocked}
                      onChange={(e) => updateCurrentPage({contentText: e.target.value})}
                      placeholder="Tuliskan isi hati, catatan syukur, atau dikte lewat suara..."
                      className={`w-full bg-transparent resize-y focus:outline-none leading-7 boss-blur-target ${fontClassMap[currentPage.fontFamily]}`}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleVoiceToJournal}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                          recordingVoice
                            ? 'border-rose-500 text-rose-600 bg-rose-50'
                            : 'border-[var(--border-subtle)]'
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
                              active
                                ? 'bg-[var(--primary)] text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-[var(--text-muted)]'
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
              <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditMode(!editMode)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        editMode
                          ? 'bg-[var(--primary)] text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-[var(--text-main)]'
                      }`}
                    >
                      {editMode ? <Pen className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {editMode ? 'Edit Mode' : 'View Mode (Aman Scroll)'}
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
                      className="w-20 accent-[var(--primary)]"
                    />
                    <input
                      type="range"
                      min={0.2}
                      max={1}
                      step={0.1}
                      value={opacity}
                      onChange={(e) => setOpacity(Number(e.target.value))}
                      aria-label="Transparansi"
                      className="w-16 accent-[var(--primary)]"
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
                        setTableConfig({
                          title: 'Jadwal / Rencana',
                          rows: 4,
                          cols: 3,
                          accent: '#2563EB',
                          cells: createDefaultTableCells(4, 3),
                        });
                        setTableModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium hover:border-[var(--primary)]"
                    >
                      <Table2 className="w-3.5 h-3.5 text-[var(--primary)]" /> Tabel Custom
                    </button>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium cursor-pointer">
                      <ImageIcon className="w-3.5 h-3.5" /> Foto WebP
                      <input type="file" accept="image/*" onChange={(e) => void handleUploadImage(e)} className="hidden" />
                    </label>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium cursor-pointer hover:border-[var(--primary)]">
                      <Scissors className="w-3.5 h-3.5 text-[var(--primary)]" /> Hapus BG Foto
                      <input type="file" accept="image/*" onChange={(e) => void handleStartBgRemoval(e)} className="hidden" />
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
                      onClick={handleUndoCanvas}
                      aria-label="Undo kanvas"
                      className="p-1.5 rounded-lg border border-[var(--border-subtle)]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    {hasSelectedNode && (
                      <button
                        type="button"
                        onClick={handleDeleteSelectedNode}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-600 text-xs font-medium"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Hapus Elemen
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleClearCanvas}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-muted)] hover:text-rose-600"
                    >
                      Bersihkan Kanvas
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

                {/* Sticker & Washi Tape Drawer (18 Aesthetic Stickers) */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">
                      Stiker Estetik &amp; Washi Tape ({STICKER_PACK.length}):
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Tips: Tahan Shift 1 detik untuk garis lurus · Double-klik teks/tabel untuk edit
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 max-h-28 overflow-y-auto pr-1">
                    {STICKER_PACK.map((st) => {
                      const renderPreviewIcon = () => {
                        if (st.id === 'star-vector') return <Star className="w-3.5 h-3.5" style={{color: st.accent}} />;
                        if (st.id === 'moon-crescent') return <Moon className="w-3.5 h-3.5" style={{color: st.accent}} />;
                        if (st.id === 'bookmark-ribbon') return <Bookmark className="w-3.5 h-3.5" style={{color: st.accent}} />;
                        if (st.id === 'focus-seal') return <CircleDot className="w-3.5 h-3.5" style={{color: st.accent}} />;
                        if (st.id === 'check-badge') return <CheckCircle2 className="w-3.5 h-3.5" style={{color: st.accent}} />;
                        if (st.id === 'minimal-frame') return <Frame className="w-3.5 h-3.5" style={{color: st.accent}} />;
                        if (st.id === 'botanical-leaf') return <Leaf className="w-3.5 h-3.5" style={{color: st.accent}} />;
                        if (st.id === 'flower-bloom') return <Flower2 className="w-3.5 h-3.5" style={{color: st.accent}} />;
                        if (st.id === 'coffee-cup') return <Coffee className="w-3.5 h-3.5" style={{color: st.accent}} />;
                        if (st.id === 'postage-stamp') return <Stamp className="w-3.5 h-3.5" style={{color: st.accent}} />;
                        if (st.id === 'quote-bubble') return <MessageSquareQuote className="w-3.5 h-3.5" style={{color: st.accent}} />;
                        if (st.id === 'checklist-note') return <StickyNote className="w-3.5 h-3.5" style={{color: st.accent}} />;
                        return <Sparkles className="w-3.5 h-3.5" style={{color: st.accent}} />;
                      };
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => handleAddSticker(st.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium hover:border-[var(--primary)]"
                        >
                          {renderPreviewIcon()}
                          <span>{st.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Selected Element Transform Toolbar */}
                {hasSelectedNode && editMode && !layerLocked && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--primary-soft)] border border-[var(--primary)]/30">
                    <span className="text-[11px] font-semibold text-[var(--primary)]">
                      Elemen Dipilih · Tarik sudut untuk ubah ukuran / putar
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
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
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] font-medium"
                        title="Pindah ke depan"
                      >
                        <MoveUp className="w-3 h-3" /> Depan
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLayerOrderSelected('down')}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] font-medium"
                        title="Pindah ke belakang"
                      >
                        <MoveDown className="w-3 h-3" /> Belakang
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteSelectedNode}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-300 text-rose-600 text-[11px] font-medium"
                      >
                        <Trash2 className="w-3 h-3" /> Hapus
                      </button>
                    </div>
                  </div>
                )}

                {/* Konva Canvas Mount */}
                <div
                  data-testid="konva-scrapbook-stage"
                  className={`rounded-xl border border-[var(--border-subtle)] overflow-hidden bg-white dark:bg-slate-900 ${paperClass[currentPage.paperTexture]}`}
                  style={{touchAction: editMode ? 'none' : 'pan-y'}}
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
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium"
              >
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
              {secretActionMode === 'lock'
                ? 'Kunci & Enkripsi Halaman (AES-GCM)'
                : 'Buka Kunci Enkripsi Halaman'}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Masukkan PIN 4-digit untuk {secretActionMode === 'lock' ? 'mengenkripsi' : 'membuka'} catatan ini.
            </p>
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
              <button
                type="button"
                onClick={() => setSecretActionMode(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-medium"
              >
                Konfirmasi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inline Text Node Editor Modal */}
      {textEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              textEditModal.node.text(textEditModal.value);
              drawLayerRef.current?.draw();
              persistKonvaJson();
              setTextEditModal(null);
            }}
            className="w-full max-w-sm rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4"
          >
            <h3 className="text-base font-semibold">Edit Teks Kanvas</h3>
            <input
              type="text"
              value={textEditModal.value}
              onChange={(e) => setTextEditModal((m) => (m ? {...m, value: e.target.value} : null))}
              autoFocus
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTextEditModal(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-medium"
              >
                Simpan Teks
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Custom Table Builder / Editor Modal */}
      {tableModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              renderTableGroup(tableConfig, editingTableGroup);
              setTableModalOpen(false);
              setEditingTableGroup(null);
            }}
            className="w-full max-w-2xl rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {editingTableGroup ? 'Edit Tabel Custom di Kanvas' : 'Buat Tabel Custom Estetik'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setTableModalOpen(false);
                  setEditingTableGroup(null);
                }}
                className="text-xs text-[var(--text-muted)]"
              >
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={tableConfig.title}
                onChange={(e) => setTableConfig((c) => ({...c, title: e.target.value}))}
                placeholder="Judul Tabel"
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
              />
              <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs">
                <span>Baris:</span>
                <input
                  type="number"
                  min={2}
                  max={8}
                  value={tableConfig.rows}
                  onChange={(e) => {
                    const nextRows = Math.max(2, Math.min(8, Number(e.target.value) || 2));
                    setTableConfig((c) => ({
                      ...c,
                      rows: nextRows,
                      cells: Array.from({length: nextRows}, (_, r) =>
                        Array.from({length: c.cols}, (_, col) => c.cells[r]?.[col] ?? (r === 0 ? `Kolom ${col + 1}` : ''))
                      ),
                    }));
                  }}
                  className="w-12 bg-transparent font-mono-num font-bold"
                />
              </label>
              <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs">
                <span>Kolom:</span>
                <input
                  type="number"
                  min={2}
                  max={5}
                  value={tableConfig.cols}
                  onChange={(e) => {
                    const nextCols = Math.max(2, Math.min(5, Number(e.target.value) || 2));
                    setTableConfig((c) => ({
                      ...c,
                      cols: nextCols,
                      cells: Array.from({length: c.rows}, (_, r) =>
                        Array.from({length: nextCols}, (_, col) => c.cells[r]?.[col] ?? (r === 0 ? `Kolom ${col + 1}` : ''))
                      ),
                    }));
                  }}
                  className="w-12 bg-transparent font-mono-num font-bold"
                />
              </label>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-[var(--text-muted)]">Warna Aksen Header:</span>
              {['#2563EB', '#0EA5E9', '#059669', '#6366F1', '#475569'].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setTableConfig((c) => ({...c, accent: hex}))}
                  style={{backgroundColor: hex}}
                  className={`w-6 h-6 rounded-lg ${tableConfig.accent === hex ? 'ring-2 ring-offset-2 ring-blue-500' : ''}`}
                />
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <tbody>
                  {Array.from({length: tableConfig.rows}).map((_, rIdx) => (
                    <tr key={rIdx}>
                      {Array.from({length: tableConfig.cols}).map((__, cIdx) => (
                        <td key={cIdx} className="p-1">
                          <input
                            type="text"
                            value={tableConfig.cells[rIdx]?.[cIdx] ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setTableConfig((c) => {
                                const nextCells = c.cells.map((row) => [...row]);
                                if (!nextCells[rIdx]) nextCells[rIdx] = [];
                                nextCells[rIdx][cIdx] = val;
                                return {...c, cells: nextCells};
                              });
                            }}
                            placeholder={rIdx === 0 ? `Header ${cIdx + 1}` : 'Isi sel...'}
                            className={`w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs ${
                              rIdx === 0 ? 'bg-blue-50 dark:bg-blue-950/40 font-semibold' : 'bg-[var(--bg-surface)]'
                            }`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setTableModalOpen(false);
                  setEditingTableGroup(null);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold"
              >
                {editingTableGroup ? 'Perbarui Tabel' : 'Masukkan ke Kanvas'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Photo Background Removal Modal */}
      {bgModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
            <h3 className="text-base font-semibold">Hapus Background Foto Otomatis</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Sesuaikan sensitivitas pemotongan latar belakang sebelum menempelkan stiker foto transparan ke kanvas scrapbook.
            </p>

            <div
              className="w-full h-56 rounded-xl border border-[var(--border-subtle)] flex items-center justify-center overflow-hidden p-3"
              style={{
                backgroundImage:
                  'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
                backgroundSize: '16px 16px',
                backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
              }}
            >
              {bgProcessing ? (
                <span className="text-xs font-semibold text-[var(--primary)]">Memproses transparansi...</span>
              ) : (
                bgResultDataUrl && (
                  <img
                    src={bgResultDataUrl}
                    alt="Preview foto tanpa background"
                    className="max-h-full max-w-full object-contain"
                  />
                )
              )}
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Toleransi Hapus Latar</span>
                <span className="font-mono-num font-bold">{bgTolerance}</span>
              </div>
              <input
                type="range"
                min={10}
                max={90}
                value={bgTolerance}
                onChange={(e) => void handleRecomputeBgRemoval(Number(e.target.value))}
                className="w-full accent-[var(--primary)]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBgModalOpen(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!bgResultDataUrl || bgProcessing}
                onClick={() => {
                  if (bgResultDataUrl) {
                    addImageDataUrlToCanvas(bgResultDataUrl, false);
                  }
                  setBgModalOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold disabled:opacity-50"
              >
                Tempelkan ke Kanvas
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
