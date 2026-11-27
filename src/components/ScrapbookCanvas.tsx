import React, {useEffect, useMemo, useRef, useState} from 'react';
import Konva from 'konva';
import {
  Bookmark,
  CheckCircle2,
  CircleDot,
  Download,
  Eraser,
  Eye,
  Frame,
  Highlighter,
  Image as ImageIcon,
  Lock,
  Mic,
  MicOff,
  Pen,
  Pipette,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Sticker,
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
  hashPin,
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
  | 'star-vector'
  | 'bookmark-ribbon'
  | 'focus-seal'
  | 'check-badge'
  | 'minimal-frame';

const STICKER_PACK: Array<{
  id: VectorStickerId;
  label: string;
  accent: string;
}> = [
  {id: 'washi-blue', label: 'Washi Blue', accent: '#60A5FA'},
  {id: 'washi-mint', label: 'Washi Mint', accent: '#34D399'},
  {id: 'star-vector', label: 'Star Vector', accent: '#F59E0B'},
  {id: 'bookmark-ribbon', label: 'Bookmark', accent: '#2563EB'},
  {id: 'focus-seal', label: 'Focus Seal', accent: '#0EA5E9'},
  {id: 'check-badge', label: 'Done Badge', accent: '#10B981'},
  {id: 'minimal-frame', label: 'Card Frame', accent: '#64748B'},
];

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

  // Konva refs
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const bgLayerRef = useRef<Konva.Layer | null>(null);
  const drawLayerRef = useRef<Konva.Layer | null>(null);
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

  // Mount Konva stage when currentPage changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !currentPage) return;

    const width = Math.max(320, el.clientWidth || 720);
    const height = 420;

    const stage = new Konva.Stage({
      container: el,
      width,
      height,
    });

    const bgLayer = new Konva.Layer();
    const drawLayer = new Konva.Layer();
    stage.add(bgLayer);
    stage.add(drawLayer);

    if (currentPage.konvaJson) {
      try {
        const parsed = Konva.Node.create(currentPage.konvaJson);
        if (parsed && typeof parsed.getChildren === 'function') {
          const children = [...parsed.getChildren()];
          children.forEach((child: Konva.Node) => {
            child.draggable(!layerLocked && editMode);
            drawLayer.add(child as Konva.Shape | Konva.Group);
          });
        }
      } catch {
        // Ignore malformed legacy JSON
      }
    }
    drawLayer.draw();

    stageRef.current = stage;
    bgLayerRef.current = bgLayer;
    drawLayerRef.current = drawLayer;

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (!containerRef.current || !stageRef.current) return;
            const nextW = Math.max(280, containerRef.current.clientWidth || 720);
            stageRef.current.width(nextW);
          })
        : null;
    if (ro) ro.observe(el);

    return () => {
      if (ro) ro.disconnect();
      stage.destroy();
      stageRef.current = null;
      bgLayerRef.current = null;
      drawLayerRef.current = null;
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

    stage.off('mousedown touchstart mousemove touchmove mouseup touchend click');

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
          const topNode =
            e.target.getParent() && e.target.getParent() !== drawLayer
              ? e.target.getParent()
              : e.target;
          selectedNodeRef.current = topNode || null;
          setHasSelectedNode(Boolean(topNode));
        } else {
          selectedNodeRef.current = null;
          setHasSelectedNode(false);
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

    drawLayer.on('dragend transformend', () => {
      persistKonvaJson();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editMode, tool, strokeColor, strokeWidth, opacity, layerLocked, currentPage?.id]);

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
    selectedNodeRef.current = text;
    setHasSelectedNode(true);
    setTool('select');
    persistKonvaJson();
  };

  const handleDeleteSelectedNode = () => {
    if (!drawLayerRef.current || !selectedNodeRef.current) return;
    selectedNodeRef.current.destroy();
    selectedNodeRef.current = null;
    setHasSelectedNode(false);
    drawLayerRef.current.draw();
    persistKonvaJson();
  };

  const handleClearCanvas = () => {
    if (!drawLayerRef.current || !currentPage) return;
    drawLayerRef.current.destroyChildren();
    selectedNodeRef.current = null;
    setHasSelectedNode(false);
    drawLayerRef.current.draw();
    persistKonvaJson();
  };

  const handleAddSticker = (stickerId: VectorStickerId) => {
    if (!drawLayerRef.current || !editMode) return;
    const baseX = 90 + Math.random() * 180;
    const baseY = 50 + Math.random() * 120;

    if (stickerId === 'washi-blue' || stickerId === 'washi-mint') {
      const isBlue = stickerId === 'washi-blue';
      const grp = new Konva.Group({
        x: baseX,
        y: baseY,
        draggable: !layerLocked,
        rotation: -5 + Math.random() * 10,
      });
      grp.add(
        new Konva.Rect({
          width: 136,
          height: 26,
          fill: isBlue ? '#93C5FD' : '#A7F3D0',
          opacity: 0.82,
          cornerRadius: 3,
        })
      );
      grp.add(
        new Konva.Text({
          text: isBlue ? 'WASHI // BINDEXEL' : 'MINT // JOURNAL',
          width: 136,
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
    audioEngine.playClick();
    persistKonvaJson();
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !drawLayerRef.current) return;
    const webpUrl = await compressImageToWebP(file);
    const imgObj = new window.Image();
    imgObj.onload = () => {
      if (!drawLayerRef.current) return;
      const scale = Math.min(180 / imgObj.width, 180 / imgObj.height, 1);
      const w = imgObj.width * scale;
      const h = imgObj.height * scale;

      const grp = new Konva.Group({
        x: 80,
        y: 60,
        draggable: !layerLocked,
      });
      if (polaroidFrame) {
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
      grp.add(
        new Konva.Image({
          image: imgObj,
          width: w,
          height: h,
        })
      );
      drawLayerRef.current.add(grp);
      drawLayerRef.current.draw();
      setTool('select');
      persistKonvaJson();
    };
    imgObj.src = webpUrl;
    e.target.value = '';
  };

  const handleExportPng = () => {
    if (!stageRef.current || !currentPage) return;
    const dataUrl = stageRef.current.toDataURL({pixelRatio: 2});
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
    try {
      const parsed = Konva.Node.create(prevJson);
      parsed.getChildren().forEach((c: Konva.Node) => {
        drawLayerRef.current?.add(c as Konva.Shape | Konva.Group);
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
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium cursor-pointer">
                      <ImageIcon className="w-3.5 h-3.5" /> Foto WebP
                      <input type="file" accept="image/*" onChange={(e) => void handleUploadImage(e)} className="hidden" />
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

                {/* Sticker & Washi Tape Drawer */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[var(--text-muted)]">Elemen Vektor &amp; Washi Tape:</span>
                  {STICKER_PACK.map((st) => {
                    const renderPreviewIcon = () => {
                      if (st.id === 'star-vector') return <Star className="w-3.5 h-3.5" style={{color: st.accent}} />;
                      if (st.id === 'bookmark-ribbon') return <Bookmark className="w-3.5 h-3.5" style={{color: st.accent}} />;
                      if (st.id === 'focus-seal') return <CircleDot className="w-3.5 h-3.5" style={{color: st.accent}} />;
                      if (st.id === 'check-badge') return <CheckCircle2 className="w-3.5 h-3.5" style={{color: st.accent}} />;
                      if (st.id === 'minimal-frame') return <Frame className="w-3.5 h-3.5" style={{color: st.accent}} />;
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
                  <span className="text-[11px] text-[var(--text-muted)] ml-auto">
                    Tips: Tahan Shift atau tahan ujung garis 1 detik untuk Auto-Straighten Line
                  </span>
                </div>

                {/* Konva Canvas Mount */}
                <div
                  data-testid="konva-scrapbook-stage"
                  className={`rounded-xl border border-[var(--border-subtle)] overflow-hidden bg-white dark:bg-slate-900 ${paperClass[currentPage.paperTexture]}`}
                  style={{touchAction: editMode ? 'none' : 'pan-y'}}
                >
                  <div ref={containerRef} className="w-full h-[420px]" />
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
    </div>
  );
};
