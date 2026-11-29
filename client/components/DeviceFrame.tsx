// The device frame: the CSS chrome that makes a room read as a mock.
//
// Browser, phone and tablet chrome are drawn here, in CSS, from the theme's
// tokens — no image assets. The frame's natural box is the device's width plus
// the bezel, and it is scaled as a whole by the caller (`scale`), with the
// origin at the top-left so the caller can size a box around it.
//
// `CHROME` is the one place the bezel metrics live: the caller adds them to the
// device's width and height to get the frame's natural box, so the frame and the
// overlay that points into it agree on where the viewport is.

import type { CSSProperties, ReactNode, Ref } from 'react';
import type { DeviceInfo, FrameKind } from '../lib/api.ts';

export interface FrameMetrics {
  /** Bezel on each side, in CSS px. */
  x: number;
  /** Chrome above the viewport. */
  top: number;
  /** Chrome below the viewport. */
  bottom: number;
}

/** The bezel a frame kind draws. Kept in step with `client/modelroom.css`. */
export const CHROME: Record<FrameKind, FrameMetrics> = {
  browser: { x: 0, top: 38, bottom: 0 },
  phone: { x: 10, top: 12, bottom: 18 },
  tablet: { x: 14, top: 14, bottom: 14 },
  none: { x: 0, top: 0, bottom: 0 },
};

export interface DeviceFrameProps {
  device: DeviceInfo;
  /** Draw the chrome; when false (or the device's frame is `none`) a plain border. */
  frame: boolean;
  /** Scale applied to the whole frame, origin top-left. */
  scale: number;
  /** The viewport's height in CSS px (the artifact's measured height). */
  height: number;
  /** The artifact path, shown in the browser frame's address bar. */
  path?: string;
  children: ReactNode;
  viewportRef?: Ref<HTMLDivElement>;
}

function BrowserChrome({ path }: { path?: string }) {
  return (
    <div className="mr-chrome mr-chrome-browser">
      <span className="mr-chrome-lights" aria-hidden>
        <i />
        <i />
        <i />
      </span>
      <span className="mr-chrome-tab">mock</span>
      {/* The address bar carries the room's path: it is what makes the frame
       * read as a browser rather than a floating card, and it is the one place
       * the artifact's real address is visible while the callouts are on. */}
      <span className="mr-chrome-address" title={path}>
        <span className="mr-chrome-address-scheme" aria-hidden>
          ⌂
        </span>
        <span className="mr-chrome-address-path">{path}</span>
      </span>
      <span className="mr-chrome-cluster" aria-hidden>
        <i />
        <i />
        <i className="mr-chrome-reload" />
      </span>
    </div>
  );
}

export function DeviceFrame({
  device,
  frame,
  scale,
  height,
  path,
  children,
  viewportRef,
}: DeviceFrameProps) {
  const kind: FrameKind = frame ? device.frame : 'none';
  const { x, top, bottom } = CHROME[kind];
  const width = device.width;
  const frameWidth = width + x * 2;
  const frameHeight = height + top + bottom;
  const padded = kind === 'phone' || kind === 'tablet';

  const style: CSSProperties = {
    width: frameWidth,
    height: frameHeight,
    transform: `scale(${scale})`,
    transformOrigin: 'top left',
    padding: padded ? `${top}px ${x}px ${bottom}px` : undefined,
  };

  return (
    <div className={`mr-frame mr-frame-${kind}`} style={style} data-frame={kind}>
      {kind === 'browser' && <BrowserChrome path={path} />}
      {kind === 'phone' && <span className="mr-frame-notch" aria-hidden />}
      {kind === 'tablet' && <span className="mr-frame-camera" aria-hidden />}
      <div className="mr-frame-viewport" ref={viewportRef} style={{ width, height }}>
        {children}
      </div>
      {kind === 'phone' && <span className="mr-frame-home" aria-hidden />}
    </div>
  );
}
