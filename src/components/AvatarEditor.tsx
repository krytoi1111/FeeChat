import { useState, useRef, useCallback, useEffect } from 'react';
import { ZoomIn, ZoomOut, Check, X, Loader2 } from 'lucide-react';
import { cropToSquareWithControls } from '@/lib/image';
import { useI18n } from '@/lib/i18n';

interface AvatarEditorProps {
  file: File;
  onSave: (blob: Blob) => Promise<void>;
  onCancel: () => void;
}

export function AvatarEditor({ file, onSave, onCancel }: AvatarEditorProps) {
  const { t } = useI18n();
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [imgUrl, setImgUrl] = useState('');
  const [imgDim, setImgDim] = useState({ w: 0, h: 0 });
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImgDim({ w: img.width, h: img.height });
      setImgUrl(url);
    };
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  }, [offset]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragging) return;
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const dx = (e.clientX - dragStart.current.x) / rect.width;
    const dy = (e.clientY - dragStart.current.y) / rect.height;
    setOffset({
      x: Math.max(-1, Math.min(1, dragStart.current.ox + dx)),
      y: Math.max(-1, Math.min(1, dragStart.current.oy + dy)),
    });
  }, [dragging]);

  const handlePointerUp = useCallback(() => setDragging(false), []);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const blob = await cropToSquareWithControls(file, zoom, offset, 400, 0.85);
      await onSave(blob);
    } catch {
      setError(t('avatar.errProcess'));
    }
    setSaving(false);
  };

  const baseSize = Math.min(imgDim.w, imgDim.h);
  const displaySize = baseSize / zoom;
  const maxOffsetX = (imgDim.w - displaySize) / 2;
  const maxOffsetY = (imgDim.h - displaySize) / 2;
  const bgX = -(imgDim.w / 2 - displaySize / 2) + maxOffsetX * offset.x;
  const bgY = -(imgDim.h / 2 - displaySize / 2) + maxOffsetY * offset.y;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm animate-fade-in p-4">
      <div className="card p-5 max-w-sm w-full">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">{t('avatar.title')}</h2>
          <button onClick={onCancel} className="text-gray-400 hover:text-white transition-colors" disabled={saving}>
            <X size={20} />
          </button>
        </div>

        <p className="text-xs text-gray-500 mb-3">{t('avatar.hint')}</p>

        {/* Preview circle */}
        <div
          ref={containerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="relative w-48 h-48 mx-auto rounded-full overflow-hidden bg-black cursor-grab active:cursor-grabbing ring-2 ring-white/10"
          style={{ touchAction: 'none' }}
        >
          {imgUrl && (
            <div
              className="absolute top-1/2 left-1/2"
              style={{
                width: `${displaySize}px`,
                height: `${displaySize}px`,
                transform: `translate(calc(-50% + ${bgX}px), calc(-50% + ${bgY}px))`,
              }}
            >
              <img
                src={imgUrl}
                alt="avatar preview"
                className="w-full h-full object-cover pointer-events-none select-none"
                draggable={false}
              />
            </div>
          )}
        </div>

        {/* Zoom controls */}
        <div className="flex items-center justify-center gap-3 mt-4">
          <button
            onClick={() => setZoom((z) => Math.max(1, z - 0.1))}
            className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors"
            disabled={saving}
          >
            <ZoomOut size={18} />
          </button>
          <input
            type="range"
            min="1"
            max="3"
            step="0.05"
            value={zoom}
            onChange={(e) => setZoom(parseFloat(e.target.value))}
            className="w-32 accent-brand-violet"
            disabled={saving}
          />
          <button
            onClick={() => setZoom((z) => Math.min(3, z + 0.1))}
            className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors"
            disabled={saving}
          >
            <ZoomIn size={18} />
          </button>
        </div>

        {error && (
          <p className="text-sm text-red-400 mt-3 text-center">{error}</p>
        )}

        {/* Actions */}
        <div className="flex gap-3 mt-5">
          <button
            onClick={onCancel}
            className="btn-ghost flex-1"
            disabled={saving}
          >
            {t('avatar.cancel')}
          </button>
          <button
            onClick={handleSave}
            className="btn-primary flex-1"
            disabled={saving}
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
            {t('avatar.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
