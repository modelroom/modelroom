// The markers: numbered dots over the artifact's `data-part` elements.
//
// The text of a promise lives in the rail, not over the screen — a bubble would
// cover the very thing it describes. What the screen gets is the number, and the
// leader line `Connectors` draws from that number to the promise's row. The
// overlay never touches the iframe's document: it reads the element's position
// through `getBoundingClientRect()` (same-origin, the artifact is served from
// this server). A promise with no `part`, or one whose part is not in the
// artifact, draws no marker; it is still listed in the rail. Every
// `contentDocument` access is guarded: it throws while loading.

import { useEffect, useState, type RefObject } from 'react';
import type { BehaviourPromise } from '../lib/api.ts';
import { useI18n } from '../lib/i18n.tsx';
import { useConnectors } from './Connectors.tsx';

interface Placed {
  id: string;
  part: string | null;
  callout: string | null;
  scenario: string | null;
  /** The promise's place in the whole list: the number on the marker. */
  index: number;
  /** The element's top-left, in the iframe's own coordinates. */
  x: number;
  y: number;
}

/**
 * The name a promise goes by. A rail row is named by its own content — the
 * number, the title, the callout, the part — and this rebuilds that same name
 * for the marker over the artifact, so a screen reader hears the dot and the row
 * as one promise. The marker's visible text is its number, which the name starts
 * with, so the label stays inside the name (WCAG 2.5.3, Label in Name).
 */
export function promiseLabel(index: number, promise: BehaviourPromise, noPart: string): string {
  return [
    String(index + 1),
    promise.scenario ?? promise.id,
    ...(promise.callout ? [promise.callout] : []),
    promise.part ?? noPart,
  ].join(' ');
}

export interface BehaviourOverlayProps {
  iframe: RefObject<HTMLIFrameElement | null>;
  promises: BehaviourPromise[];
  scale: number;
  /** Where the viewport sits inside the frame, in natural px (unscaled). */
  frameOffset: { x: number; y: number };
  active: string | null;
  hover: string | null;
  onActivate: (id: string | null) => void;
  onHover: (id: string | null) => void;
  /** Bumped by the caller to re-measure (load, device, frame, fit, change). */
  nonce: number;
}

export function BehaviourOverlay({
  iframe,
  promises,
  scale,
  frameOffset,
  active,
  hover,
  onActivate,
  onHover,
  nonce,
}: BehaviourOverlayProps) {
  const { t } = useI18n();
  const { setMarker, remeasure } = useConnectors();
  const [placed, setPlaced] = useState<Placed[]>([]);

  useEffect(() => {
    const frame = iframe.current;
    if (!frame) return undefined;
    const measure = () => {
      let doc: Document | null = null;
      try {
        doc = frame.contentDocument;
      } catch {
        doc = null;
      }
      if (!doc) {
        setPlaced([]);
        return;
      }
      const next: Placed[] = [];
      promises.forEach((promise, index) => {
        if (!promise.part) return;
        let el: Element | null = null;
        try {
          el = doc.querySelector(`[data-part="${promise.part}"]`);
        } catch {
          el = null;
        }
        if (!el) return;
        const rect = el.getBoundingClientRect();
        next.push({ ...promise, index, x: rect.left, y: rect.top });
      });
      setPlaced(next);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    frame.addEventListener('load', measure);
    return () => {
      observer.disconnect();
      frame.removeEventListener('load', measure);
    };
  }, [iframe, promises, nonce]);

  // The markers just moved; the lines that end on them have to follow.
  useEffect(() => {
    remeasure();
  }, [placed, remeasure]);

  // A marker's number is its promise's place in the whole list, and its label is
  // the same one the rail row carries, so the dot and the row are announced as
  // the same thing.
  const lit = active ?? hover;

  return (
    <div className="mr-overlay" aria-hidden={false}>
      {placed.map((marker) => {
        const isLit = lit === marker.id;
        const isActive = active === marker.id;
        const left = (frameOffset.x + marker.x) * scale;
        const top = (frameOffset.y + marker.y) * scale;
        return (
          <div
            key={marker.id}
            className={`mr-marker${isLit ? ' mr-marker-lit' : ''}${isActive ? ' mr-marker-active' : ''}`}
            style={{ left, top }}
          >
            <button
              type="button"
              ref={(element) => setMarker(marker.id, element)}
              className="mr-marker-dot"
              aria-label={promiseLabel(marker.index, marker, t('behaviour.noPart'))}
              title={marker.callout ?? marker.scenario ?? undefined}
              onMouseEnter={() => onHover(marker.id)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(marker.id)}
              onBlur={() => onHover(null)}
              onClick={() => onActivate(isActive ? null : marker.id)}
            >
              {marker.index + 1}
            </button>
          </div>
        );
      })}
    </div>
  );
}
