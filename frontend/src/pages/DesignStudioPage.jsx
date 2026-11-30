import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { fabric } from 'fabric';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Check,
  Circle as CircleIcon,
  Copy,
  Download,
  Image as ImageIcon,
  Italic,
  Layers,
  LayoutTemplate,
  Maximize2,
  Minus,
  Plus,
  Redo2,
  RotateCw,
  Save,
  ShoppingBag,
  Square,
  Trash2,
  Type,
  Underline,
  Undo2,
  Upload,
  ZoomIn,
  AlertTriangle,
  X
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { buildStarterTemplates } from '../utils/DesignTemplates';

const FONTS = ['Space Grotesk', 'Inter', 'JetBrains Mono', 'Arial', 'Georgia'];
const COLORS = ['#141416', '#F4F1EA', '#D97706', '#DC2626', '#2563EB', '#059669', '#FFFFFF'];
const BG_COLORS = ['#FFFFFF', '#F4F1EA', '#FEF3C7', '#E0F2FE', '#DCFCE7', '#141416'];
const MIN_FONT_SIZE = 8;
const MAX_FONT_SIZE = 180;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 1.6;

const TEXT_TYPES = ['i-text', 'textbox', 'text'];

/* ---------- tiny UI helpers (presentation only) ---------- */

function IconBtn({ title, onClick, disabled, active, danger, children, className = '' }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={[
        'inline-flex items-center justify-center h-8 min-w-8 px-2 rounded-lg text-sm transition-colors',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500',
        'disabled:opacity-30 disabled:cursor-not-allowed',
        active
          ? 'bg-[#141416] text-white'
          : danger
            ? 'text-red-600 hover:bg-red-50'
            : 'text-zinc-700 hover:bg-zinc-100',
        className
      ].join(' ')}
    >
      {children}
    </button>
  );
}

function PanelSection({ title, children, aside }) {
  return (
    <section className="px-4 py-4 border-b border-zinc-100 last:border-b-0">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[13px] font-semibold text-zinc-900">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function FieldLabel({ children }) {
  return <label className="block text-xs text-zinc-500 mb-1.5">{children}</label>;
}

const fieldCls =
  'w-full h-9 px-2.5 rounded-lg border border-zinc-200 bg-white text-sm text-zinc-900 ' +
  'focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition';

/** Number input that lets you type freely and only commits (clamped) on blur / Enter */
function NumberField({ value, min, max, step = 1, onCommit, suffix }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    let n = Number(draft);
    if (!Number.isFinite(n)) n = value;
    if (min !== undefined) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(max, n);
    setDraft(String(n));
    if (n !== value) onCommit(n);
  };
  return (
    <div className="relative">
      <input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className={`${fieldCls} ${suffix ? 'pr-9' : ''}`}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
          {suffix}
        </span>
      )}
    </div>
  );
}

function Swatches({ colors, value, onPick }) {
  return (
    <div className="flex flex-wrap gap-2">
      {colors.map((hex) => (
        <button
          key={hex}
          type="button"
          onClick={() => onPick(hex)}
          style={{ backgroundColor: hex }}
          title={hex}
          aria-label={`Color ${hex}`}
          className={[
            'w-7 h-7 rounded-full border transition-transform hover:scale-110',
            'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500',
            String(value).toLowerCase() === hex.toLowerCase()
              ? 'ring-2 ring-offset-2 ring-amber-500 border-zinc-300'
              : 'border-zinc-300'
          ].join(' ')}
        />
      ))}
    </div>
  );
}

/**
 * Fabric 5 expects inline text styles to be an object shaped as:
 * { [lineIndex]: { [charIndex]: { fill, fontWeight, ... } } }.
 * Product templates can contain incomplete or incompatible style data.
 * Normalize a cloned JSON payload before passing it to Fabric so the
 * template can still be loaded and edited without mutating the API response.
 */
function normalizeFabricObject(object) {
  if (!object || typeof object !== 'object' || Array.isArray(object)) {
    return object;
  }

  // Fabric groups store their children in `objects`.
  if (Array.isArray(object.objects)) {
    object.objects = object.objects
      .filter((child) => child && typeof child === 'object')
      .map((child) => normalizeFabricObject(child));
  }

  const type = String(object.type || '').toLowerCase();
  if (TEXT_TYPES.includes(type)) {
    const styles = object.styles;

    // Fabric 5's runtime text styles are a nested line/character map.
    if (!styles || typeof styles !== 'object' || Array.isArray(styles)) {
      object.styles = {};
    } else {
      const normalizedStyles = {};

      Object.entries(styles).forEach(([lineIndex, lineStyles]) => {
        if (!lineStyles || typeof lineStyles !== 'object' || Array.isArray(lineStyles)) {
          return;
        }

        const normalizedLine = {};
        Object.entries(lineStyles).forEach(([charIndex, style]) => {
          if (style && typeof style === 'object' && !Array.isArray(style)) {
            normalizedLine[charIndex] = style;
          }
        });

        if (Object.keys(normalizedLine).length > 0) {
          normalizedStyles[lineIndex] = normalizedLine;
        }
      });

      object.styles = normalizedStyles;
    }
  }

  return object;
}

function normalizeFabricCanvas(canvasJson) {
  let data = canvasJson;

  if (typeof data === 'string') {
    data = JSON.parse(data);
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Template canvas data is missing or invalid.');
  }

  // Clone first: never mutate the template object returned by the API.
  data = JSON.parse(JSON.stringify(data));

  if (!Array.isArray(data.objects)) {
    throw new Error('Template canvas does not contain a valid objects array.');
  }

  data.objects = data.objects
    .filter((object) => object && typeof object === 'object')
    .map((object) => normalizeFabricObject(object));

  return data;
}


/**
 * Small, read-only Fabric preview for the template picker.
 * It renders the actual template JSON rather than a hand-made placeholder.
 */
function TemplatePreview({ template, width, height }) {
  const previewElRef = useRef(null);

  useEffect(() => {
    const element = previewElRef.current;
    if (!element || !template?.canvas_json) return undefined;

    const previewWidth = 100;
    const previewHeight = 112;
    const preview = new fabric.StaticCanvas(element, {
      width: previewWidth,
      height: previewHeight,
      selection: false,
      renderOnAddRemove: false,
      enableRetinaScaling: false
    });

    try {
      const safeJson = normalizeFabricCanvas(template.canvas_json);
      const sourceWidth = Number(safeJson.width) || width || 620;
      const sourceHeight = Number(safeJson.height) || height || 440;
      const scale = Math.min(
        (previewWidth - 12) / sourceWidth,
        (previewHeight - 12) / sourceHeight
      );

      preview.setZoom(scale);
      preview.loadFromJSON(safeJson, () => {
        preview.renderAll();
      });
    } catch (error) {
      console.warn('Template preview could not be rendered:', error);
      preview.setBackgroundColor('#F4F4F5', preview.renderAll.bind(preview));
    }

    return () => {
      preview.dispose();
    };
  }, [template?.id, template?.canvas_json, width, height]);

  return (
    <div className="w-full h-28 rounded-lg bg-zinc-100 border border-zinc-200 overflow-hidden flex items-center justify-center">
      <canvas ref={previewElRef} />
    </div>
  );
}

function layerName(obj) {
  if (TEXT_TYPES.includes(obj.type)) {
    const t = (obj.text || '').replace(/\s+/g, ' ').trim();
    return t ? (t.length > 22 ? `${t.slice(0, 22)}…` : t) : 'Text';
  }
  if (obj.type === 'rect') return 'Rectangle';
  if (obj.type === 'circle') return 'Circle';
  if (obj.type === 'image') return 'Image';
  if (obj.type === 'group' || obj.type === 'path') return 'Vector artwork';
  return 'Element';
}

function LayerIcon({ obj }) {
  const cls = 'w-4 h-4';
  if (TEXT_TYPES.includes(obj.type)) return <Type className={cls} />;
  if (obj.type === 'rect') return <Square className={cls} />;
  if (obj.type === 'circle') return <CircleIcon className={cls} />;
  return <ImageIcon className={cls} />;
}

/* ---------- page ---------- */

export default function DesignStudioPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addItem } = useCart();

  const canvasElRef = useRef(null);
  const fabricRef = useRef(null);
  const historyRef = useRef({ stack: [], index: -1, locked: false });
  const actionsRef = useRef({});

  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [designId, setDesignId] = useState(searchParams.get('designId') || null);
  const [designName, setDesignName] = useState('Untitled Artwork');
  const [widthMm, setWidthMm] = useState(Number(searchParams.get('widthMm')) || 100);
  const [heightMm, setHeightMm] = useState(Number(searchParams.get('heightMm')) || 100);
  const [quantity, setQuantity] = useState(Number(searchParams.get('quantity')) || 50);
  const [selectedOptionIds, setSelectedOptionIds] = useState(() => {
    const raw = searchParams.get('options');
    return raw ? raw.split(',').filter(Boolean) : [];
  });

  const [activeObj, setActiveObj] = useState(null);
  const [objOpacity, setObjOpacity] = useState(1);
  const [layers, setLayers] = useState([]);
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [textProps, setTextProps] = useState({
    fontFamily: 'Space Grotesk',
    fontSize: 32,
    fill: '#141416',
    charSpacing: 0,
    fontWeight: 'normal',
    fontStyle: 'normal',
    underline: false
  });
  const [statusMsg, setStatusMsg] = useState('');
  const [uploadNotice, setUploadNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [leftTab, setLeftTab] = useState('elements');
  const [zoom, setZoom] = useState(1);

  // Compute canvas pixel dimensions proportional to physical mm
  const maxStageW = 620;
  const maxStageH = 440;
  const ratio = widthMm / heightMm;
  let stageW = maxStageW;
  let stageH = Math.round(maxStageW / ratio);
  if (stageH > maxStageH) {
    stageH = maxStageH;
    stageW = Math.round(maxStageH * ratio);
  }
  const safePadPx = 22; // Printable safe zone inset

  const isText = !!activeObj && TEXT_TYPES.includes(activeObj.type);
  const isShape = !!activeObj && (activeObj.type === 'rect' || activeObj.type === 'circle');

  const pushHistory = useCallback(() => {
    const c = fabricRef.current;
    if (!c || historyRef.current.locked) return;
    const json = JSON.stringify(c.toJSON(['isGuide', 'maxChars']));
    const h = historyRef.current;
    h.stack = h.stack.slice(0, h.index + 1);
    h.stack.push(json);
    h.index = h.stack.length - 1;
  }, []);

  // Fetch products & optionally existing design
  useEffect(() => {
    api.get('/products').then((res) => {
      const list = res.data.data || [];
      setProducts(list);
      const paramProdId = searchParams.get('productId');
      const found = list.find((p) => p.id === paramProdId) || list[0];
      if (found) {
        setSelectedProduct(found);
        if (!searchParams.get('widthMm')) setWidthMm(Number(found.default_width_mm));
        if (!searchParams.get('heightMm')) setHeightMm(Number(found.default_height_mm));
        if (!searchParams.get('quantity')) setQuantity(Math.max(Number(found.min_order_qty), 50));
      }
    });
  }, [searchParams]);

  // Initialize Fabric.js canvas
  useEffect(() => {
    if (!canvasElRef.current) return;
    const canvas = new fabric.Canvas(canvasElRef.current, {
      width: stageW,
      height: stageH,
      backgroundColor: '#FFFFFF',
      preserveObjectStacking: true
    });
    fabricRef.current = canvas;

    // Enforce printable boundary on move
    canvas.on('object:moving', (e) => {
      const obj = e.target;
      if (!obj || obj.isGuide) return;
      obj.setCoords();
      const bound = obj.getBoundingRect(true);
      const minX = safePadPx;
      const minY = safePadPx;
      const maxX = canvas.width - safePadPx;
      const maxY = canvas.height - safePadPx;

      if (bound.left < minX) obj.left += minX - bound.left;
      if (bound.top < minY) obj.top += minY - bound.top;
      if (bound.left + bound.width > maxX) obj.left -= bound.left + bound.width - maxX;
      if (bound.top + bound.height > maxY) obj.top -= bound.top + bound.height - maxY;
    });

    // Enforce printable boundary on scale
    canvas.on('object:scaling', (e) => {
      const obj = e.target;
      if (!obj || obj.isGuide) return;
      const maxW = canvas.width - safePadPx * 2;
      const maxH = canvas.height - safePadPx * 2;
      if (obj.getScaledWidth() > maxW) {
        obj.scaleX = maxW / obj.width;
      }
      if (obj.getScaledHeight() > maxH) {
        obj.scaleY = maxH / obj.height;
      }
    });

    const syncSelection = () => {
      const sel = canvas.getActiveObject();
      setActiveObj(sel || null);
      setObjOpacity(sel ? (sel.opacity ?? 1) : 1);
      if (sel && (sel.type === 'i-text' || sel.type === 'textbox')) {
        setTextProps({
          fontFamily: sel.fontFamily || 'Space Grotesk',
          fontSize: Math.round(sel.fontSize || 32),
          fill: sel.fill || '#141416',
          charSpacing: sel.charSpacing || 0,
          fontWeight: sel.fontWeight || 'normal',
          fontStyle: sel.fontStyle || 'normal',
          underline: !!sel.underline
        });
      }
    };

    // Keep the layers list in sync with the canvas
    const syncLayers = () => {
      setLayers(canvas.getObjects().filter((o) => !o.isGuide));
    };

    canvas.on('selection:created', syncSelection);
    canvas.on('selection:updated', syncSelection);
    canvas.on('selection:cleared', () => {
      setActiveObj(null);
      setObjOpacity(1);
    });
    canvas.on('object:modified', pushHistory);
    canvas.on('object:added', pushHistory);
    canvas.on('object:removed', pushHistory);
    [
      'object:added',
      'object:removed',
      'object:modified',
      'text:changed',
      'selection:created',
      'selection:updated',
      'selection:cleared'
    ].forEach((ev) => canvas.on(ev, syncLayers));

    // Add initial sample text if blank
    const starter = new fabric.IText('DIGITAL HEROES', {
      left: safePadPx + 20,
      top: safePadPx + 20,
      fontFamily: 'Space Grotesk',
      fontSize: 32,
      fontWeight: 'bold',
      fill: '#141416'
    });
    canvas.add(starter);
    pushHistory();

    return () => {
      canvas.dispose();
      fabricRef.current = null;
    };
  }, [pushHistory]);

  // Resize canvas smoothly without wiping unsaved objects when dimensions change
  useEffect(() => {
    const c = fabricRef.current;
    if (!c) return;
    c.setDimensions({ width: stageW, height: stageH });
    c.getObjects().forEach((obj) => {
      obj.setCoords();
      const bound = obj.getBoundingRect(true);
      if (bound.left + bound.width > stageW - safePadPx) {
        obj.left = Math.max(safePadPx, stageW - safePadPx - bound.width);
      }
      if (bound.top + bound.height > stageH - safePadPx) {
        obj.top = Math.max(safePadPx, stageH - safePadPx - bound.height);
      }
    });
    c.renderAll();
  }, [stageW, stageH]);

  // Reopen existing design if designId provided
  useEffect(() => {
    if (!designId || !fabricRef.current) return;
    api.get(`/designs/${designId}`).then((res) => {
      const d = res.data.data;
      setDesignName(d.name);
      if (d.config_json?.widthMm) setWidthMm(Number(d.config_json.widthMm));
      if (d.config_json?.heightMm) setHeightMm(Number(d.config_json.heightMm));
      if (d.config_json?.quantity) setQuantity(Number(d.config_json.quantity));
      if (Array.isArray(d.config_json?.selectedOptionIds)) {
        setSelectedOptionIds(d.config_json.selectedOptionIds);
      }
      const latestVer = (d.design_versions || []).sort((a, b) => b.version_number - a.version_number)[0];
      if (latestVer?.canvas_json) {
        try {
          const safeCanvasJson = normalizeFabricCanvas(latestVer.canvas_json);
          historyRef.current.locked = true;
          fabricRef.current.loadFromJSON(safeCanvasJson, () => {
            const canvas = fabricRef.current;
            if (!canvas) return;
            canvas.renderAll();
            historyRef.current.locked = false;
            historyRef.current.stack = [];
            historyRef.current.index = -1;
            pushHistory();
            setLayers(canvas.getObjects().filter((o) => !o.isGuide));
          });
        } catch (error) {
          historyRef.current.locked = false;
          console.error('Saved design loading failed:', error);
          setStatusMsg('Could not load this saved design');
        }
      }
    }).catch(() => {});
  }, [designId, pushHistory]);

  // Auto-hide status toast
  useEffect(() => {
    if (!statusMsg) return undefined;
    const t = setTimeout(() => setStatusMsg(''), 4000);
    return () => clearTimeout(t);
  }, [statusMsg]);

  /* ---------- actions (unchanged logic) ---------- */

  const addText = () => {
    const c = fabricRef.current;
    if (!c) return;
    const t = new fabric.IText('Double-click to edit', {
      left: safePadPx + 24,
      top: safePadPx + 24,
      fontFamily: textProps.fontFamily,
      fontSize: Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, textProps.fontSize)),
      fill: textProps.fill,
      charSpacing: textProps.charSpacing
    });
    c.add(t);
    c.setActiveObject(t);
    c.renderAll();
  };

  const addRect = () => {
    const c = fabricRef.current;
    if (!c) return;
    const rect = new fabric.Rect({
      left: safePadPx + 30,
      top: safePadPx + 30,
      width: 120,
      height: 80,
      fill: textProps.fill,
      rx: 6,
      ry: 6
    });
    c.add(rect);
    c.setActiveObject(rect);
    c.renderAll();
  };

  const addCircle = () => {
    const c = fabricRef.current;
    if (!c) return;
    const circle = new fabric.Circle({
      left: safePadPx + 40,
      top: safePadPx + 40,
      radius: 45,
      fill: textProps.fill
    });
    c.add(circle);
    c.setActiveObject(circle);
    c.renderAll();
  };

  const updateSelectedText = (patch) => {
    const c = fabricRef.current;
    const sel = c?.getActiveObject();
    const next = { ...textProps, ...patch };
    if (next.fontSize < MIN_FONT_SIZE) next.fontSize = MIN_FONT_SIZE;
    if (next.fontSize > MAX_FONT_SIZE) next.fontSize = MAX_FONT_SIZE;
    setTextProps(next);
    if (sel && (sel.type === 'i-text' || sel.type === 'textbox' || sel.type === 'text')) {
      sel.set(patch);
      c.renderAll();
      pushHistory();
    }
  };

  // New: style any selected object (shape fill, opacity) without touching text logic
  const updateSelectedObject = (patch) => {
    const c = fabricRef.current;
    const sel = c?.getActiveObject();
    if (!sel) return;
    sel.set(patch);
    c.renderAll();
    pushHistory();
    setActiveObj(sel);
    if (patch.opacity !== undefined) setObjOpacity(patch.opacity);
  };

  const setCanvasBackground = (hex) => {
    const c = fabricRef.current;
    if (!c) return;
    setBgColor(hex);
    c.setBackgroundColor(hex, () => {
      c.renderAll();
      pushHistory();
    });
  };

  const shrinkToFitSelected = () => {
    const c = fabricRef.current;
    const sel = c?.getActiveObject();
    if (!sel) return;
    const maxW = c.width - safePadPx * 2;
    if (sel.getScaledWidth() > maxW) {
      const factor = maxW / sel.getScaledWidth();
      if (sel.type === 'i-text' || sel.type === 'textbox') {
        const newFs = Math.max(MIN_FONT_SIZE, Math.floor(sel.fontSize * factor));
        sel.set({ fontSize: newFs, left: safePadPx });
        setTextProps((p) => ({ ...p, fontSize: newFs }));
      } else {
        sel.scale(sel.scaleX * factor);
      }
      c.renderAll();
      pushHistory();
    }
  };

  const alignSelected = (pos) => {
    const c = fabricRef.current;
    const sel = c?.getActiveObject();
    if (!sel) return;
    const w = sel.getScaledWidth();
    if (pos === 'left') sel.set({ left: safePadPx });
    if (pos === 'center') sel.set({ left: (c.width - w) / 2 });
    if (pos === 'right') sel.set({ left: c.width - safePadPx - w });
    sel.setCoords();
    c.renderAll();
    pushHistory();
  };

  const duplicateSelected = () => {
    const c = fabricRef.current;
    const sel = c?.getActiveObject();
    if (!sel) return;
    sel.clone((cloned) => {
      cloned.set({ left: sel.left + 16, top: sel.top + 16 });
      c.add(cloned);
      c.setActiveObject(cloned);
      c.renderAll();
    });
  };

  const deleteSelected = () => {
    const c = fabricRef.current;
    const sel = c?.getActiveObject();
    if (!sel) return;
    c.remove(sel);
    c.renderAll();
  };

  const rotateSelected = () => {
    const c = fabricRef.current;
    const sel = c?.getActiveObject();
    if (!sel) return;
    sel.rotate(((sel.angle || 0) + 45) % 360);
    sel.setCoords();
    c.renderAll();
    pushHistory();
  };

  const bringForward = () => {
    const c = fabricRef.current;
    const sel = c?.getActiveObject();
    if (!sel) return;
    c.bringForward(sel);
    c.renderAll();
    pushHistory();
    setLayers(c.getObjects().filter((o) => !o.isGuide));
  };

  const sendBackward = () => {
    const c = fabricRef.current;
    const sel = c?.getActiveObject();
    if (!sel) return;
    c.sendBackwards(sel);
    c.renderAll();
    pushHistory();
    setLayers(c.getObjects().filter((o) => !o.isGuide));
  };

  const undo = () => {
    const h = historyRef.current;
    const c = fabricRef.current;
    if (!c || h.index <= 0) return;
    h.index -= 1;
    h.locked = true;
    c.loadFromJSON(h.stack[h.index], () => {
      c.renderAll();
      h.locked = false;
    });
  };

  const redo = () => {
    const h = historyRef.current;
    const c = fabricRef.current;
    if (!c || h.index >= h.stack.length - 1) return;
    h.index += 1;
    h.locked = true;
    c.loadFromJSON(h.stack[h.index], () => {
      c.renderAll();
      h.locked = false;
    });
  };

  const handleArtworkUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadNotice('');

    if (!user) {
      // Local preview fallback for PNG/JPG before login
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = () => {
          fabric.Image.fromURL(reader.result, (img) => {
            img.scaleToWidth(Math.min(200, stageW - safePadPx * 2));
            img.set({ left: safePadPx + 10, top: safePadPx + 10 });
            fabricRef.current.add(img);
            fabricRef.current.renderAll();
          });
        };
        reader.readAsDataURL(file);
      } else {
        setUploadNotice('Sign in to upload PDF/SVG/AI files to our prepress server.');
      }
      e.target.value = '';
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await api.post('/designs/upload-artwork', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const data = res.data.data;
      if (data.previewNotice) {
        setUploadNotice(data.previewNotice);
      } else if (data.sanitizedSvg) {
        fabric.loadSVGFromString(data.sanitizedSvg, (objects, options) => {
          const group = fabric.util.groupSVGElements(objects, options);
          group.scaleToWidth(Math.min(200, stageW - safePadPx * 2));
          group.set({ left: safePadPx + 10, top: safePadPx + 10 });
          fabricRef.current.add(group);
          fabricRef.current.renderAll();
        });
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          fabric.Image.fromURL(reader.result, (img) => {
            img.scaleToWidth(Math.min(220, stageW - safePadPx * 2));
            img.set({ left: safePadPx + 10, top: safePadPx + 10 });
            fabricRef.current.add(img);
            fabricRef.current.renderAll();
          });
        };
        reader.readAsDataURL(file);
      }
    } catch (err) {
      setUploadNotice(err.response?.data?.error?.message || 'Upload failed');
    }
    e.target.value = '';
  };

  const applyTemplate = (tpl) => {
    const canvas = fabricRef.current;
    if (!tpl?.canvas_json || !canvas) return;

    try {
      const safeCanvasJson = normalizeFabricCanvas(tpl.canvas_json);
      historyRef.current.locked = true;

      canvas.loadFromJSON(safeCanvasJson, () => {
        const currentCanvas = fabricRef.current;
        if (!currentCanvas) {
          historyRef.current.locked = false;
          return;
        }

        currentCanvas.renderAll();
        historyRef.current.locked = false;
        historyRef.current.stack = [];
        historyRef.current.index = -1;

        // Keep the editor controls in sync with the applied template.
        if (typeof safeCanvasJson.background === 'string') {
          setBgColor(safeCanvasJson.background);
        }
        if (tpl.name) {
          setDesignName(tpl.name);
        }

        pushHistory();
        setLayers(currentCanvas.getObjects().filter((o) => !o.isGuide));
        setActiveObj(null);
        setObjOpacity(1);
        // setStatusMsg(`${tpl.name || 'Template'} loaded successfully`);
      });
    } catch (error) {
      historyRef.current.locked = false;
      console.error('Template loading failed:', error);
      setStatusMsg('Could not load this template');
    }
  };

  const handleSaveDesign = async () => {
    if (!user) {
      navigate('/login');
      return null;
    }
    if (!selectedProduct) return null;
    setSaving(true);
    setStatusMsg('');
    try {
      const c = fabricRef.current;
      const canvasJson = { ...c.toJSON(), width: c.width, height: c.height };
      const previewDataUrl = c.toDataURL({ format: 'png', multiplier: 1 });
      const payload = {
        productId: selectedProduct.id,
        name: designName,
        configJson: { widthMm, heightMm, quantity, selectedOptionIds },
        canvasJson,
        previewDataUrl
      };
      if (designId) {
        const res = await api.put(`/designs/${designId}`, payload);
        setStatusMsg(`Saved v${res.data.data.current_version}`);
        return res.data.data;
      } else {
        const res = await api.post('/designs', payload);
        setDesignId(res.data.data.id);
        setStatusMsg('Design saved (v1)');
        return res.data.data;
      }
    } catch (err) {
      setStatusMsg(err.response?.data?.error?.message || 'Save failed');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleAddDesignToCart = async () => {
    if (!selectedProduct) return;
    let savedDesignId = designId;
    if (user && !savedDesignId) {
      const saved = await handleSaveDesign();
      savedDesignId = saved?.id || null;
    }

    const res = await api.post('/pricing/calculate', {
      productId: selectedProduct.id,
      widthMm: Number(widthMm),
      heightMm: Number(heightMm),
      quantity: Number(quantity),
      selectedOptionIds
    });

    const selectedOptionLabels = (selectedProduct.product_options || [])
      .filter((o) => selectedOptionIds.includes(o.id))
      .map((o) => `${o.option_group}: ${o.label}`);

    addItem({
      productId: selectedProduct.id,
      productName: selectedProduct.name,
      productSlug: selectedProduct.slug,
      imageUrl: fabricRef.current?.toDataURL({ format: 'png', multiplier: 0.5 }) || selectedProduct.image_url,
      designId: savedDesignId,
      designName,
      widthMm: Number(widthMm),
      heightMm: Number(heightMm),
      quantity: Number(quantity),
      selectedOptionIds,
      selectedOptionLabels: [`Custom Artwork: ${designName}`, ...selectedOptionLabels],
      pricing: res.data.data
    });
    navigate('/cart');
  };

  const exportPng = () => {
    const dataUrl = fabricRef.current?.toDataURL({ format: 'png', multiplier: 2 });
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${designName.replace(/\s+/g, '_')}_preview.png`;
    a.click();
  };

  /* ---------- new, additive helpers ---------- */

  const selectLayer = (obj) => {
    const c = fabricRef.current;
    if (!c) return;
    c.setActiveObject(obj);
    c.renderAll();
  };

  const toggleOption = (group, optionId) => {
    // one choice per option group; click again to clear
    const groupIds = (selectedProduct?.product_options || [])
      .filter((o) => o.option_group === group)
      .map((o) => o.id);
    setSelectedOptionIds((prev) => {
      const without = prev.filter((id) => !groupIds.includes(id));
      return prev.includes(optionId) ? without : [...without, optionId];
    });
  };

  const changeProduct = (id) => {
    const p = products.find((x) => x.id === id);
    if (p) {
      setSelectedProduct(p);
      setWidthMm(Number(p.default_width_mm));
      setHeightMm(Number(p.default_height_mm));
      setQuantity(Math.max(Number(p.min_order_qty), 50));
    }
  };

  const clampZoom = (z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));

  // Keyboard shortcuts (always call the latest handlers)
  actionsRef.current = { undo, redo, duplicateSelected, deleteSelected, handleSaveDesign };
  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select'].includes(tag) || e.target?.isContentEditable) return;
      const c = fabricRef.current;
      const sel = c?.getActiveObject();
      if (sel?.isEditing) return;
      const mod = e.ctrlKey || e.metaKey;
      const a = actionsRef.current;

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? a.redo() : a.undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        a.redo();
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        a.duplicateSelected();
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        a.handleSaveDesign();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) {
        e.preventDefault();
        a.deleteSelected();
      } else if (sel && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowLeft') sel.left -= step;
        if (e.key === 'ArrowRight') sel.left += step;
        if (e.key === 'ArrowUp') sel.top -= step;
        if (e.key === 'ArrowDown') sel.top += step;
        sel.setCoords();
        c.fire('object:moving', { target: sel });
        c.renderAll();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const productOptionGroups = (selectedProduct?.product_options || []).reduce((acc, o) => {
    (acc[o.option_group] = acc[o.option_group] || []).push(o);
    return acc;
  }, {});
  const templates = selectedProduct?.design_templates || [];
  // Built-in templates are generated for the current canvas dimensions.
  const starterTemplates = useMemo(() => buildStarterTemplates(stageW, stageH), [stageW, stageH]);

  const railTabs = [
    { id: 'elements', label: 'Add', icon: Plus },
    { id: 'templates', label: 'Templates', icon: LayoutTemplate },
    { id: 'layers', label: 'Layers', icon: Layers }
  ];

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-5 py-4">
      <style>{`
        @keyframes studio-stage-in {
          from { opacity: 0; transform: translateY(12px) scale(.985); }
          to   { opacity: 1; transform: none; }
        }
        @keyframes studio-panel-in {
          from { opacity: 0; transform: translateX(-8px); }
          to   { opacity: 1; transform: none; }
        }
        @keyframes studio-toast-in {
          from { opacity: 0; transform: translateY(-6px); }
          to   { opacity: 1; transform: none; }
        }
        @keyframes studio-zone-draw {
          from { clip-path: inset(0 100% 100% 0); }
          to   { clip-path: inset(0 0 0 0); }
        }
        .studio-stage-in { animation: studio-stage-in .55s cubic-bezier(.2,.8,.2,1) both; }
        .studio-panel-in { animation: studio-panel-in .22s ease-out both; }
        .studio-toast-in { animation: studio-toast-in .2s ease-out both; }
        .studio-zone     { animation: studio-zone-draw 1.1s .35s cubic-bezier(.6,0,.2,1) both; }
        .studio-dots {
          background-color: #ECEDEF;
          background-image: radial-gradient(#C9CBD1 1px, transparent 1px);
          background-size: 18px 18px;
        }
        @media (prefers-reduced-motion: reduce) {
          .studio-stage-in, .studio-panel-in, .studio-toast-in, .studio-zone { animation: none; }
        }
      `}</style>

      <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm overflow-hidden flex flex-col lg:h-[calc(100vh-120px)] lg:min-h-[640px]">
        {/* ============ Top bar ============ */}
        <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-200 bg-white">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <input
              type="text"
              value={designName}
              onChange={(e) => setDesignName(e.target.value)}
              aria-label="Design name"
              className="w-48 sm:w-60 h-9 px-2.5 rounded-lg bg-transparent text-[15px] font-semibold text-zinc-900 border border-transparent hover:border-zinc-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none transition"
            />
            <select
              value={selectedProduct?.id || ''}
              onChange={(e) => changeProduct(e.target.value)}
              aria-label="Product"
              className="h-9 max-w-[16rem] px-2.5 rounded-lg border border-zinc-200 bg-white text-sm text-zinc-800 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <span className="hidden md:inline-flex items-center h-7 px-2.5 rounded-full bg-zinc-100 text-xs text-zinc-600">
              {widthMm}×{heightMm} mm, {selectedProduct?.bleed_mm ?? 3} mm bleed
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {statusMsg && (
              <span className="studio-toast-in inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-amber-50 text-amber-800 text-xs border border-amber-200">
                <Check className="w-3.5 h-3.5" /> {statusMsg}
              </span>
            )}
            <div className="flex items-center gap-0.5 mr-1">
              <IconBtn title="Undo (Ctrl+Z)" onClick={undo}><Undo2 className="w-4 h-4" /></IconBtn>
              <IconBtn title="Redo (Ctrl+Shift+Z)" onClick={redo}><Redo2 className="w-4 h-4" /></IconBtn>
            </div>
            <button
              onClick={exportPng}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-zinc-200 text-sm text-zinc-800 hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 transition-colors"
            >
              <Download className="w-4 h-4" /> Export PNG
            </button>
            <button
              onClick={handleSaveDesign}
              disabled={saving}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#141416] text-white text-sm font-medium hover:bg-zinc-800 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 transition-colors"
            >
              <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save design'}
            </button>
            <button
              onClick={handleAddDesignToCart}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-amber-500 text-[#141416] text-sm font-semibold hover:bg-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2 transition-colors"
            >
              <ShoppingBag className="w-4 h-4" /> Order this design
            </button>
          </div>
        </header>

        {uploadNotice && (
          <div
            role="alert"
            className="mx-4 mt-3 p-3 bg-amber-50 border border-amber-200 text-amber-900 text-sm rounded-xl flex items-start gap-3"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1">{uploadNotice}</div>
            <button
              onClick={() => setUploadNotice('')}
              aria-label="Dismiss"
              className="text-amber-700 hover:text-amber-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ============ Workspace ============ */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          {/* ---- Icon rail ---- */}
          <nav
            aria-label="Studio tools"
            className="flex lg:flex-col gap-1 p-2 border-b lg:border-b-0 lg:border-r border-zinc-200 bg-zinc-50/70 lg:w-[72px] overflow-x-auto"
          >
            {railTabs.map((t) => {
              const Icon = t.icon;
              const active = leftTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setLeftTab(t.id)}
                  aria-pressed={active}
                  className={[
                    'flex flex-col items-center justify-center gap-1 rounded-xl px-3 py-2.5 lg:w-full text-[11px] font-medium transition-colors',
                    'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500',
                    active ? 'bg-[#141416] text-white' : 'text-zinc-600 hover:bg-zinc-200/70'
                  ].join(' ')}
                >
                  <Icon className="w-[18px] h-[18px]" />
                  {t.label}
                </button>
              );
            })}
          </nav>

          {/* ---- Left panel ---- */}
          <aside className="lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200 bg-white overflow-y-auto max-h-80 lg:max-h-none">
            <div key={leftTab} className="studio-panel-in">
              {leftTab === 'elements' && (
                <>
                  <PanelSection title="Text">
                    <button
                      onClick={addText}
                      className="w-full flex items-center gap-3 p-3 rounded-xl border border-zinc-200 hover:border-amber-500 hover:bg-amber-50/40 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      <span className="w-9 h-9 rounded-lg bg-zinc-100 grid place-items-center">
                        <Type className="w-4 h-4 text-zinc-700" />
                      </span>
                      <span>
                        <span className="block text-sm font-medium text-zinc-900">Add text</span>
                        <span className="block text-xs text-zinc-500">Double-click it on the canvas to edit</span>
                      </span>
                    </button>
                  </PanelSection>

                  <PanelSection title="Shapes">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={addRect}
                        className="flex flex-col items-center gap-2 py-4 rounded-xl border border-zinc-200 hover:border-amber-500 hover:bg-amber-50/40 text-xs text-zinc-700 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                      >
                        <Square className="w-6 h-6" /> Rectangle
                      </button>
                      <button
                        onClick={addCircle}
                        className="flex flex-col items-center gap-2 py-4 rounded-xl border border-zinc-200 hover:border-amber-500 hover:bg-amber-50/40 text-xs text-zinc-700 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                      >
                        <CircleIcon className="w-6 h-6" /> Circle
                      </button>
                    </div>
                  </PanelSection>

                  <PanelSection title="Your artwork">
                    <label className="flex flex-col items-center justify-center gap-2 py-6 px-3 rounded-xl border-2 border-dashed border-zinc-300 hover:border-amber-500 hover:bg-amber-50/40 text-center cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-amber-500">
                      <Upload className="w-5 h-5 text-zinc-600" />
                      <span className="text-sm font-medium text-zinc-900">Upload artwork</span>
                      <span className="text-xs text-zinc-500">PNG, JPG, SVG, PDF or AI</span>
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.svg,.pdf,.ai"
                        onChange={handleArtworkUpload}
                        className="sr-only"
                      />
                    </label>
                  </PanelSection>
                </>
              )}

              {leftTab === 'templates' && (
                <>
                  <PanelSection
                    title="Ready-made templates"
                    aside={<span className="text-[10px] text-zinc-400">{starterTemplates.length} included</span>}
                  >
                    <p className="text-xs text-zinc-500 mb-3">
                      Choose a starter layout, then edit every text and shape on the canvas.
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      {starterTemplates.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => applyTemplate(tpl)}
                          title={`Use ${tpl.name}`}
                          className="group min-w-0 text-left p-2 rounded-xl border border-zinc-200 bg-white hover:border-amber-500 hover:bg-amber-50/40 hover:shadow-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                        >
                          <div className="pointer-events-none">
                            <TemplatePreview template={tpl} width={stageW} height={stageH} />
                          </div>
                          <div className="mt-2 flex items-start justify-between gap-1">
                            <span className="text-xs leading-4 font-semibold text-zinc-900 group-hover:text-amber-800">
                              {tpl.name}
                            </span>
                            <span className="shrink-0 text-[9px] uppercase tracking-wide text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                              Starter
                            </span>
                          </div>
                          {tpl.description && (
                            <div className="text-[10px] leading-4 text-zinc-500 mt-1 line-clamp-2">
                              {tpl.description}
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </PanelSection>

                  <PanelSection
                    title="Product templates"
                    aside={<span className="text-[10px] text-zinc-400">{templates.length} available</span>}
                  >
                    {templates.length > 0 ? (
                      <div className="grid grid-cols-2 gap-3">
                        {templates.map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => applyTemplate(tpl)}
                            title={`Use ${tpl.name}`}
                            className="group min-w-0 text-left p-2 rounded-xl border border-zinc-200 bg-white hover:border-amber-500 hover:bg-amber-50/40 hover:shadow-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                          >
                            <div className="pointer-events-none">
                              <TemplatePreview template={tpl} width={stageW} height={stageH} />
                            </div>
                            <div className="mt-2 text-xs leading-4 font-semibold text-zinc-900 group-hover:text-amber-800">
                              {tpl.name}
                            </div>
                            {tpl.description && (
                              <div className="text-[10px] leading-4 text-zinc-500 mt-1 line-clamp-2">
                                {tpl.description}
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-zinc-500">
                        No product-specific templates are available for this product yet.
                      </p>
                    )}
                  </PanelSection>
                </>
              )}

              {leftTab === 'layers' && (
                <PanelSection title="Layers" aside={<span className="text-xs text-zinc-400">{layers.length}</span>}>
                  {layers.length > 0 ? (
                    <ul className="space-y-1">
                      {[...layers].reverse().map((obj, i) => {
                        const selected = activeObj === obj;
                        return (
                          <li key={`${i}-${obj.type}`}>
                            <button
                              onClick={() => selectLayer(obj)}
                              className={[
                                'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-left transition-colors',
                                'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500',
                                selected ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-300' : 'text-zinc-700 hover:bg-zinc-100'
                              ].join(' ')}
                            >
                              <LayerIcon obj={obj} />
                              <span className="truncate">{layerName(obj)}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="text-sm text-zinc-500">
                      Nothing on the canvas yet. Add text, a shape or your artwork.
                    </p>
                  )}
                </PanelSection>
              )}
            </div>
          </aside>

          {/* ---- Center stage ---- */}
          <main className="flex-1 min-w-0 min-h-[460px] flex flex-col studio-dots">
            {/* Floating context toolbar */}
            <div className="flex justify-center px-3 pt-3">
              <div className="flex flex-wrap items-center justify-center gap-0.5 p-1 rounded-xl bg-white border border-zinc-200 shadow-sm">
                <IconBtn title="Align left" onClick={() => alignSelected('left')} disabled={!activeObj}><AlignLeft className="w-4 h-4" /></IconBtn>
                <IconBtn title="Align center" onClick={() => alignSelected('center')} disabled={!activeObj}><AlignCenter className="w-4 h-4" /></IconBtn>
                <IconBtn title="Align right" onClick={() => alignSelected('right')} disabled={!activeObj}><AlignRight className="w-4 h-4" /></IconBtn>
                <IconBtn title="Shrink to fit" onClick={shrinkToFitSelected} disabled={!activeObj} className="gap-1.5 text-xs">
                  <Maximize2 className="w-3.5 h-3.5" /> Fit
                </IconBtn>
                <span className="w-px h-5 bg-zinc-200 mx-1" />
                <IconBtn title="Rotate 45°" onClick={rotateSelected} disabled={!activeObj}><RotateCw className="w-4 h-4" /></IconBtn>
                <IconBtn title="Bring forward" onClick={bringForward} disabled={!activeObj}><ArrowUp className="w-4 h-4" /></IconBtn>
                <IconBtn title="Send backward" onClick={sendBackward} disabled={!activeObj}><ArrowDown className="w-4 h-4" /></IconBtn>
                <span className="w-px h-5 bg-zinc-200 mx-1" />
                <IconBtn title="Duplicate (Ctrl+D)" onClick={duplicateSelected} disabled={!activeObj}><Copy className="w-4 h-4" /></IconBtn>
                <IconBtn title="Delete (Del)" onClick={deleteSelected} disabled={!activeObj} danger><Trash2 className="w-4 h-4" /></IconBtn>
              </div>
            </div>

            {/* Canvas area */}
            <div className="flex-1 overflow-auto p-6 sm:p-10 grid place-items-center">
              <div
                className="studio-stage-in"
                style={{ width: stageW * zoom, height: stageH * zoom }}
              >
                <div
                  className="relative bg-white shadow-[0_12px_40px_-12px_rgba(20,20,22,.35)] ring-1 ring-zinc-300"
                  style={{
                    width: stageW,
                    height: stageH,
                    transform: `scale(${zoom})`,
                    transformOrigin: 'top left'
                  }}
                >
                  <canvas ref={canvasElRef} />
                  {/* Safe Printable Area Indicator */}
                  <div
                    style={{
                      top: `${safePadPx}px`,
                      left: `${safePadPx}px`,
                      right: `${safePadPx}px`,
                      bottom: `${safePadPx}px`
                    }}
                    className="studio-zone pointer-events-none absolute border border-dashed border-amber-600/80"
                  >
                    <span className="absolute -top-5 left-0 text-[10px] text-amber-700 bg-white/95 px-1.5 py-0.5 rounded">
                      Safe zone {widthMm}×{heightMm} mm
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-t border-zinc-200 bg-white/90 backdrop-blur">
              <p className="text-xs text-zinc-500">
                Everything stays inside the dashed safe zone. Arrow keys nudge, Shift moves 10 px.
              </p>
              <div className="flex items-center gap-1">
                <IconBtn title="Zoom out" onClick={() => setZoom((z) => clampZoom(z - 0.1))}><Minus className="w-4 h-4" /></IconBtn>
                <button
                  onClick={() => setZoom(1)}
                  title="Reset zoom"
                  className="h-8 w-14 rounded-lg text-xs font-medium text-zinc-700 hover:bg-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <IconBtn title="Zoom in" onClick={() => setZoom((z) => clampZoom(z + 0.1))}><ZoomIn className="w-4 h-4" /></IconBtn>
              </div>
            </div>
          </main>

          {/* ---- Right properties panel ---- */}
          <aside className="lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-zinc-200 bg-white overflow-y-auto max-h-[28rem] lg:max-h-none">
            {!activeObj && (
              <div className="studio-panel-in">
                <PanelSection title="Canvas">
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <div>
                      <FieldLabel>Width</FieldLabel>
                      <NumberField value={widthMm} min={10} max={2000} suffix="mm" onCommit={setWidthMm} />
                    </div>
                    <div>
                      <FieldLabel>Height</FieldLabel>
                      <NumberField value={heightMm} min={10} max={2000} suffix="mm" onCommit={setHeightMm} />
                    </div>
                  </div>
                  <div className="mb-4">
                    <FieldLabel>Quantity</FieldLabel>
                    <NumberField
                      value={quantity}
                      min={Math.max(1, Number(selectedProduct?.min_order_qty) || 1)}
                      step={10}
                      onCommit={setQuantity}
                    />
                  </div>
                  <FieldLabel>Background</FieldLabel>
                  <Swatches colors={BG_COLORS} value={bgColor} onPick={setCanvasBackground} />
                </PanelSection>

                {Object.keys(productOptionGroups).length > 0 && (
                  <PanelSection title="Print options">
                    <div className="space-y-4">
                      {Object.entries(productOptionGroups).map(([group, opts]) => (
                        <div key={group}>
                          <FieldLabel>{group}</FieldLabel>
                          <div className="flex flex-wrap gap-1.5">
                            {opts.map((o) => {
                              const on = selectedOptionIds.includes(o.id);
                              return (
                                <button
                                  key={o.id}
                                  onClick={() => toggleOption(group, o.id)}
                                  aria-pressed={on}
                                  className={[
                                    'h-8 px-3 rounded-full text-xs border transition-colors',
                                    'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500',
                                    on
                                      ? 'bg-[#141416] text-white border-[#141416]'
                                      : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400'
                                  ].join(' ')}
                                >
                                  {o.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </PanelSection>
                )}

                <PanelSection title="Shortcuts">
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs text-zinc-600">
                    <dt className="font-medium text-zinc-800">Ctrl + Z / Y</dt><dd>Undo / redo</dd>
                    <dt className="font-medium text-zinc-800">Ctrl + D</dt><dd>Duplicate</dd>
                    <dt className="font-medium text-zinc-800">Ctrl + S</dt><dd>Save design</dd>
                    <dt className="font-medium text-zinc-800">Delete</dt><dd>Remove selected</dd>
                  </dl>
                </PanelSection>
              </div>
            )}

            {activeObj && (
              <div className="studio-panel-in">
                {isText && (
                  <PanelSection title="Text">
                    <div className="mb-3">
                      <FieldLabel>Font</FieldLabel>
                      <select
                        value={textProps.fontFamily}
                        onChange={(e) => updateSelectedText({ fontFamily: e.target.value })}
                        className={fieldCls}
                      >
                        {FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3 mb-3">
                      <div>
                        <FieldLabel>Size</FieldLabel>
                        <input
                          type="number"
                          min={MIN_FONT_SIZE}
                          max={MAX_FONT_SIZE}
                          value={textProps.fontSize}
                          onChange={(e) => updateSelectedText({ fontSize: Number(e.target.value) })}
                          className={fieldCls}
                        />
                      </div>
                      <div>
                        <FieldLabel>Letter spacing</FieldLabel>
                        <input
                          type="number"
                          min={-50}
                          max={400}
                          step={10}
                          value={textProps.charSpacing}
                          onChange={(e) => updateSelectedText({ charSpacing: Number(e.target.value) })}
                          className={fieldCls}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-1 mb-4">
                      <IconBtn
                        title="Bold"
                        active={textProps.fontWeight === 'bold'}
                        onClick={() => updateSelectedText({ fontWeight: textProps.fontWeight === 'bold' ? 'normal' : 'bold' })}
                      >
                        <Bold className="w-4 h-4" />
                      </IconBtn>
                      <IconBtn
                        title="Italic"
                        active={textProps.fontStyle === 'italic'}
                        onClick={() => updateSelectedText({ fontStyle: textProps.fontStyle === 'italic' ? 'normal' : 'italic' })}
                      >
                        <Italic className="w-4 h-4" />
                      </IconBtn>
                      <IconBtn
                        title="Underline"
                        active={!!textProps.underline}
                        onClick={() => updateSelectedText({ underline: !textProps.underline })}
                      >
                        <Underline className="w-4 h-4" />
                      </IconBtn>
                    </div>
                    <FieldLabel>Color</FieldLabel>
                    <Swatches colors={COLORS} value={textProps.fill} onPick={(hex) => updateSelectedText({ fill: hex })} />
                  </PanelSection>
                )}

                {isShape && (
                  <PanelSection title="Fill">
                    <Swatches
                      colors={COLORS}
                      value={activeObj.fill || ''}
                      onPick={(hex) => updateSelectedObject({ fill: hex })}
                    />
                  </PanelSection>
                )}

                <PanelSection title="Appearance">
                  <div className="flex items-center justify-between mb-1.5">
                    <FieldLabel>Opacity</FieldLabel>
                    <span className="text-xs text-zinc-500 mb-1.5">{Math.round(objOpacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={objOpacity}
                    onChange={(e) => updateSelectedObject({ opacity: Number(e.target.value) })}
                    className="w-full accent-amber-500"
                    aria-label="Opacity"
                  />
                </PanelSection>

                <PanelSection title="Select something else">
                  <p className="text-xs text-zinc-500">
                    Click an empty part of the canvas to go back to canvas size, quantity and print options.
                  </p>
                </PanelSection>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}