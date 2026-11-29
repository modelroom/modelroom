// Leader lines: a thin curve from a behaviour row in the rail to the marker on
// the element the promise is about.
//
// The two ends live in different panes, so the curve is drawn once, in one SVG
// layer over the whole surface. Each end registers its own element and the layer
// measures both against the surface's box — nothing is derived from the
// artifact's geometry, so the line follows the layout through a split, a scroll,
// a resize or a device change. A promise with no marker simply has no line.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

interface AnchorApi {
  /** The numbered dot drawn over the element, or null when it goes away. */
  setMarker: (id: string, element: HTMLElement | null) => void;
  /** The row's number badge in the rail, or null when it goes away. */
  setRow: (id: string, element: HTMLElement | null) => void;
  /** Re-measure now, for an anchor that moved without the layout changing. */
  remeasure: () => void;
}

const NOOP: AnchorApi = { setMarker: () => {}, setRow: () => {}, remeasure: () => {} };
const Anchors = createContext<AnchorApi>(NOOP);

/** Where a component registers its end of a line; a no-op outside `Connectors`. */
export const useConnectors = (): AnchorApi => useContext(Anchors);

interface Line {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** A smooth curve between the two ends, leaving each along the shorter axis. */
function curve({ x1, y1, x2, y2 }: Line): string {
  const dx = x1 - x2;
  const dy = y2 - y1;
  if (Math.abs(dx) >= Math.abs(dy)) {
    const c = Math.max(20, Math.min(160, Math.abs(dx) * 0.4));
    return `M ${x1} ${y1} C ${x1 - c} ${y1}, ${x2 + c} ${y2}, ${x2} ${y2}`;
  }
  const c = Math.max(20, Math.min(160, Math.abs(dy) * 0.4));
  const s = Math.sign(dy) || 1;
  return `M ${x1} ${y1} C ${x1} ${y1 + c * s}, ${x2} ${y2 - c * s}, ${x2} ${y2}`;
}

export function Connectors({
  enabled,
  lit,
  children,
}: {
  enabled: boolean;
  /** The promise to emphasise: the active one, or the one under the pointer. */
  lit: string | null;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const markers = useRef(new Map<string, HTMLElement>());
  const rows = useRef(new Map<string, HTMLElement>());
  const frame = useRef(0);
  const [lines, setLines] = useState<Line[]>([]);

  const measure = useCallback(() => {
    const container = box.current;
    if (!container) return;
    const c = container.getBoundingClientRect();
    const next: Line[] = [];
    for (const [id, marker] of markers.current) {
      const row = rows.current.get(id);
      if (!row) continue;
      const m = marker.getBoundingClientRect();
      const r = row.getBoundingClientRect();
      const y1 = r.top + r.height / 2 - c.top;
      const y2 = m.top + m.height / 2 - c.top;
      // An end scrolled out of its pane is not drawn: a line to nowhere reads
      // worse than no line.
      if (y1 < 0 || y1 > c.height || y2 < 0 || y2 > c.height) continue;
      next.push({ id, x1: r.left - c.left, y1, x2: m.right - c.left, y2 });
    }
    setLines(next);
  }, []);

  const schedule = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(measure);
  }, [measure]);

  const api = useMemo<AnchorApi>(
    () => ({
      setMarker: (id, element) => {
        if (element) markers.current.set(id, element);
        else markers.current.delete(id);
        schedule();
      },
      setRow: (id, element) => {
        if (element) rows.current.set(id, element);
        else rows.current.delete(id);
        schedule();
      },
      remeasure: schedule,
    }),
    [schedule],
  );

  useEffect(() => {
    if (!enabled) return undefined;
    const container = box.current;
    if (!container) return undefined;
    const observer = new ResizeObserver(schedule);
    observer.observe(container);
    // The panes scroll on their own; a capture listener hears both.
    container.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      observer.disconnect();
      container.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame.current);
    };
  }, [enabled, schedule]);

  useEffect(() => {
    if (!enabled) setLines([]);
  }, [enabled]);

  return (
    <Anchors.Provider value={api}>
      <div ref={box} className="mr-surface">
        {children}
        {enabled && lines.length > 0 && (
          <svg className="mr-connectors" aria-hidden="true">
            {lines.map((line) => (
              <path
                key={line.id}
                className={`mr-connector${lit === line.id ? ' mr-connector-lit' : ''}`}
                d={curve(line)}
              />
            ))}
          </svg>
        )}
      </div>
    </Anchors.Provider>
  );
}
