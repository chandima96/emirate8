import type { CSSProperties, PointerEvent } from 'react';
import './ai-scene.css';

/* CSS 3D objects of the AI theme (sky → indigo → violet). Decorative: hidden from assistive technology, still
 * under prefers-reduced-motion, paused while inside an inert (closed) panel. */

/** Spread on a container to tilt the 3D objects inside it towards the pointer. */
export const tiltHandlers = {
  onPointerMove(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === 'touch') return;
    const el = event.currentTarget;
    const box = el.getBoundingClientRect();
    el.style.setProperty('--tilt-x', String((2 * (event.clientX - box.left)) / box.width - 1));
    el.style.setProperty('--tilt-y', String((2 * (event.clientY - box.top)) / box.height - 1));
  },
  onPointerLeave(event: PointerEvent<HTMLElement>) {
    event.currentTarget.style.removeProperty('--tilt-x');
    event.currentTarget.style.removeProperty('--tilt-y');
  },
};

/** Glass orb with rings orbiting through it; `busy` speeds the rings up. */
export function AiOrb3D({ size, busy = false, className = '' }: { size: number; busy?: boolean; className?: string }) {
  return (
    <span
      className={'ai3-orb' + (busy ? ' is-busy' : '') + (size < 60 ? ' is-mini' : '') + (className ? ' ' + className : '')}
      style={{ '--s': size + 'px' } as CSSProperties}
      aria-hidden="true"
    >
      <span className="ai3-orb__glow" />
      <span className="ai3-orb__scene">
        <span className="ai3-ball" />
        <span className="ai3-ring ai3-ring--a" />
        <span className="ai3-ring ai3-ring--b" />
        <span className="ai3-ring ai3-ring--c" />
      </span>
    </span>
  );
}

function Tower({ w, d, h, x, z }: { w: number; d: number; h: number; x: number; z: number }) {
  const px = (n: number) => n + 'px';
  return (
    <span className="ai3-box" style={{ '--w': px(w), '--d': px(d), '--h': px(h), '--x': px(x), '--z': px(z) } as CSSProperties}>
      <span className="ai3-face ai3-face--back" />
      <span className="ai3-face ai3-face--left" />
      <span className="ai3-face ai3-face--right" />
      <span className="ai3-face ai3-face--front" />
      <span className="ai3-face ai3-face--top" />
    </span>
  );
}

/** Glass towers on a lit plinth, with source pages floating in. */
export function AiTowers3D() {
  return (
    <span className="ai3-city" aria-hidden="true">
      <span className="ai3-city__tilt">
        <span className="ai3-city__scene">
          <span className="ai3-ground" />
          <span className="ai3-ground ai3-ground--ring" />
          <Tower w={46} d={46} h={138} x={0} z={-8} />
          <Tower w={40} d={40} h={92} x={-54} z={6} />
          <Tower w={42} d={42} h={64} x={48} z={22} />
          <Tower w={30} d={30} h={42} x={-12} z={58} />
          <span className="ai3-page ai3-page--a"><i /><i /><i /><i /></span>
          <span className="ai3-page ai3-page--b"><i /><i /><i /></span>
        </span>
      </span>
      <AiOrb3D size={54} className="ai3-city__orb" />
    </span>
  );
}
