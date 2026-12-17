import { useEffect, useState, type ReactNode, type WheelEvent } from "react";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const MIN_SCALE = 1;
const MAX_SCALE = 3;
const SCALE_STEP = 0.25;

interface ImageZoomDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  src: string;
  alt: string;
  title?: string;
  footer?: ReactNode;
}

const clampScale = (scale: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

export default function ImageZoomDialog({
  open,
  onOpenChange,
  src,
  alt,
  title,
  footer,
}: ImageZoomDialogProps) {
  const [scale, setScale] = useState(MIN_SCALE);

  useEffect(() => {
    if (!open) setScale(MIN_SCALE);
  }, [open]);

  const changeScale = (delta: number) => {
    setScale((current) => clampScale(Number((current + delta).toFixed(2))));
  };

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    changeScale(event.deltaY < 0 ? SCALE_STEP : -SCALE_STEP);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[90vh] w-[min(96vw,1100px)] max-w-none flex-col gap-3 overflow-hidden p-4">
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle className="truncate text-sm font-normal" title={title || alt}>
            {title || alt}
          </DialogTitle>
        </DialogHeader>

        <div
          className="flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-md bg-black/40 p-2"
          onWheel={handleWheel}
          title="Use the mouse wheel to zoom"
        >
          {src && (
            <img
              src={src}
              alt={alt}
              onDoubleClick={() => setScale((current) => (current === MIN_SCALE ? 2 : MIN_SCALE))}
              className="max-h-full max-w-full origin-center object-contain transition-transform duration-150"
              style={{ transform: `scale(${scale})` }}
            />
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3">
          <div>{footer}</div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => changeScale(-SCALE_STEP)}
              disabled={scale <= MIN_SCALE}
              aria-label="Zoom out"
              title="Zoom out"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border text-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setScale(MIN_SCALE)}
              aria-label="Reset image zoom"
              title="Reset zoom"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border text-foreground transition-colors hover:bg-accent"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <span className="min-w-12 text-center text-sm text-muted-foreground">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => changeScale(SCALE_STEP)}
              disabled={scale >= MAX_SCALE}
              aria-label="Zoom in"
              title="Zoom in"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border text-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
