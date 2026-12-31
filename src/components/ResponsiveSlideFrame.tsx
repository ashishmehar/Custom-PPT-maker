import { useEffect, useRef, useState } from 'react';
import { BrandKit, Slide, SlideImageOverlay } from '../types/deck';
import SlideCanvas from './SlideCanvas';

interface ResponsiveSlideFrameProps {
  slide: Slide;
  slideNumber: number;
  totalSlides: number;
  brandKit: BrandKit;
  showAnswer?: boolean;
  className?: string;
  editable?: boolean;
  onUpdateSlide?: (patch: Partial<Slide>) => void;
  interactionMode?: 'edit' | 'move';
  selectedElementId?: string | null;
  onSelectElement?: (id: string | null) => void;
  selectedOverlayId?: string | null;
  onSelectOverlay?: (id: string | null) => void;
  onConvertOverlayToMap?: (overlay: SlideImageOverlay) => void;
  selectedPinId?: string | null;
  onSelectPin?: (id: string | null) => void;
  addPinMode?: boolean;
  showGrid?: boolean;
  showLabelsOverride?: boolean;
  onSwitchToEdit?: () => void;
}

const LOGICAL_WIDTH = 920;
const LOGICAL_HEIGHT = (LOGICAL_WIDTH * 9) / 16; // 517.5px exact 16:9

/**
 * Renders SlideCanvas at its exact 16:9 logical classroom-board size (920×517.5)
 * and proportionally scales it with CSS transform so phones, tablets, and
 * desktops all show the exact slide composition without clipping or text overflow.
 */
export default function ResponsiveSlideFrame({
  slide,
  slideNumber,
  totalSlides,
  brandKit,
  showAnswer = true,
  className = '',
  editable = false,
  onUpdateSlide,
  interactionMode = 'edit',
  selectedElementId = null,
  onSelectElement,
  selectedOverlayId = null,
  onSelectOverlay,
  onConvertOverlayToMap,
  selectedPinId = null,
  onSelectPin,
  addPinMode = false,
  showGrid = false,
  showLabelsOverride,
  onSwitchToEdit,
}: ResponsiveSlideFrameProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) {
        setScale(w / LOGICAL_WIDTH);
      }
    };

    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  return (
    <div
      ref={hostRef}
      className={`relative w-full aspect-video overflow-hidden ${className}`}
    >
      <div
        style={{
          width: `${LOGICAL_WIDTH}px`,
          height: `${LOGICAL_HEIGHT}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        <SlideCanvas
          slide={slide}
          slideNumber={slideNumber}
          totalSlides={totalSlides}
          brandKit={brandKit}
          showAnswer={showAnswer}
          editable={editable}
          onUpdateSlide={onUpdateSlide}
          interactionMode={interactionMode}
          selectedElementId={selectedElementId}
          onSelectElement={onSelectElement}
          selectedOverlayId={selectedOverlayId}
          onSelectOverlay={onSelectOverlay}
          onConvertOverlayToMap={onConvertOverlayToMap}
          selectedPinId={selectedPinId}
          onSelectPin={onSelectPin}
          addPinMode={addPinMode}
          showGrid={showGrid}
          showLabelsOverride={showLabelsOverride}
          onSwitchToEdit={onSwitchToEdit}
        />
      </div>
    </div>
  );
}
