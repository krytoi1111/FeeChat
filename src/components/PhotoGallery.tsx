import { useState, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

interface PhotoGalleryProps {
  images: string[];
  className?: string;
}

export function PhotoGallery({ images, className = '' }: PhotoGalleryProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const closeLightbox = useCallback(() => setLightboxIndex(null), []);
  const nextImage = useCallback(() => {
    setLightboxIndex((prev) => (prev === null ? prev : (prev + 1) % images.length));
  }, [images.length]);
  const prevImage = useCallback(() => {
    setLightboxIndex((prev) => (prev === null ? prev : (prev - 1 + images.length) % images.length));
  }, [images.length]);

  if (!images || images.length === 0) return null;

  const count = images.length;

  // Single image — full width, like before
  if (count === 1) {
    return (
      <>
        <div className={`mt-3 rounded-xl overflow-hidden bg-black/20 ${className}`}>
          <img
            src={images[0]}
            alt="post photo"
            className="w-full max-h-[600px] object-contain rounded-xl cursor-zoom-in"
            loading="lazy"
            onClick={() => setLightboxIndex(0)}
          />
        </div>
        {lightboxIndex !== null && (
          <Lightbox images={images} index={lightboxIndex} onClose={closeLightbox} onNext={nextImage} onPrev={prevImage} />
        )}
      </>
    );
  }

  // 2 images — side by side
  if (count === 2) {
    return (
      <>
        <div className={`mt-3 grid grid-cols-2 gap-0.5 rounded-xl overflow-hidden bg-black/20 ${className}`}>
          {images.map((src, i) => (
            <div key={i} className="relative aspect-square overflow-hidden">
              <img src={src} alt={`photo ${i + 1}`} className="w-full h-full object-cover cursor-zoom-in" loading="lazy" onClick={() => setLightboxIndex(i)} />
            </div>
          ))}
        </div>
        {lightboxIndex !== null && (
          <Lightbox images={images} index={lightboxIndex} onClose={closeLightbox} onNext={nextImage} onPrev={prevImage} />
        )}
      </>
    );
  }

  // 3 images — one large on left, two stacked on right
  if (count === 3) {
    return (
      <>
        <div className={`mt-3 grid grid-cols-2 gap-0.5 rounded-xl overflow-hidden bg-black/20 ${className}`} style={{ maxHeight: '400px' }}>
          <div className="relative overflow-hidden cursor-zoom-in" onClick={() => setLightboxIndex(0)}>
            <img src={images[0]} alt="photo 1" className="w-full h-full object-cover" loading="lazy" />
          </div>
          <div className="grid grid-rows-2 gap-0.5">
            {images.slice(1).map((src, i) => (
              <div key={i} className="relative overflow-hidden cursor-zoom-in" onClick={() => setLightboxIndex(i + 1)}>
                <img src={src} alt={`photo ${i + 2}`} className="w-full h-full object-cover" loading="lazy" />
              </div>
            ))}
          </div>
        </div>
        {lightboxIndex !== null && (
          <Lightbox images={images} index={lightboxIndex} onClose={closeLightbox} onNext={nextImage} onPrev={prevImage} />
        )}
      </>
    );
  }

  // 4 images — 2x2 grid
  if (count === 4) {
    return (
      <>
        <div className={`mt-3 grid grid-cols-2 gap-0.5 rounded-xl overflow-hidden bg-black/20 ${className}`}>
          {images.map((src, i) => (
            <div key={i} className="relative aspect-square overflow-hidden cursor-zoom-in" onClick={() => setLightboxIndex(i)}>
              <img src={src} alt={`photo ${i + 1}`} className="w-full h-full object-cover" loading="lazy" />
            </div>
          ))}
        </div>
        {lightboxIndex !== null && (
          <Lightbox images={images} index={lightboxIndex} onClose={closeLightbox} onNext={nextImage} onPrev={prevImage} />
        )}
      </>
    );
  }

  // 5+ images — 3-column grid, max 3 rows, with "+N" overlay on last visible
  const maxVisible = 9;
  const visible = images.slice(0, maxVisible);
  const remaining = count - maxVisible;

  return (
    <>
      <div className={`mt-3 grid grid-cols-3 gap-0.5 rounded-xl overflow-hidden bg-black/20 ${className}`}>
        {visible.map((src, i) => (
          <div
            key={i}
            className="relative aspect-square overflow-hidden cursor-zoom-in"
            onClick={() => setLightboxIndex(i)}
          >
            <img src={src} alt={`photo ${i + 1}`} className="w-full h-full object-cover" loading="lazy" />
            {i === maxVisible - 1 && remaining > 0 && (
              <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                <span className="text-white text-2xl font-bold">+{remaining}</span>
              </div>
            )}
          </div>
        ))}
      </div>
      {lightboxIndex !== null && (
        <Lightbox images={images} index={lightboxIndex} onClose={closeLightbox} onNext={nextImage} onPrev={prevImage} />
      )}
    </>
  );
}

interface LightboxProps {
  images: string[];
  index: number;
  onClose: () => void;
  onNext: () => void;
  onPrev: () => void;
}

function Lightbox({ images, index, onClose, onNext, onPrev }: LightboxProps) {
  return (
    <div
      className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center animate-fade-in"
      onClick={onClose}
    >
      <button onClick={(e) => { e.stopPropagation(); onClose(); }} className="absolute top-4 right-4 p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors z-10">
        <X size={24} className="text-white" />
      </button>
      {images.length > 1 && (
        <>
          <button onClick={(e) => { e.stopPropagation(); onPrev(); }} className="absolute left-4 p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors z-10">
            <ChevronLeft size={28} className="text-white" />
          </button>
          <button onClick={(e) => { e.stopPropagation(); onNext(); }} className="absolute right-4 p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors z-10">
            <ChevronRight size={28} className="text-white" />
          </button>
        </>
      )}
      <img
        src={images[index]}
        alt={`photo ${index + 1}`}
        className="max-w-[90vw] max-h-[90vh] object-contain"
        onClick={(e) => e.stopPropagation()}
      />
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white/80 text-sm">
        {index + 1} / {images.length}
      </div>
    </div>
  );
}
