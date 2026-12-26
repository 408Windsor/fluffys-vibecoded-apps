/**
 * Pure pointer tap-vs-orbit-drag discriminator for 3D viewport picking tools
 * (Measure points & Manual Edge Selection).
 */

export const DEFAULT_TAP_MAX_MOVE_PX = 6;

export class PointerTapTracker {
  constructor(maxMovePx = DEFAULT_TAP_MAX_MOVE_PX) {
    this.pointers = new Map();
    this.gestureHadMultiTouch = false;
    this.maxMovePx = maxMovePx;
  }

  onPointerDown(pointerId, clientX, clientY, button) {
    const isMulti = this.pointers.size > 0;
    if (isMulti) {
      this.gestureHadMultiTouch = true;
      for (const p of this.pointers.values()) {
        p.multiTouch = true;
      }
    }
    this.pointers.set(pointerId, {
      startX: clientX,
      startY: clientY,
      maxDistPx: 0,
      button,
      multiTouch: this.gestureHadMultiTouch
    });
  }

  onPointerMove(pointerId, clientX, clientY) {
    const entry = this.pointers.get(pointerId);
    if (!entry) return false;
    const dist = Math.hypot(clientX - entry.startX, clientY - entry.startY);
    if (dist > entry.maxDistPx) {
      entry.maxDistPx = dist;
    }
    return entry.maxDistPx >= this.maxMovePx;
  }

  onPointerCancel(pointerId) {
    this.pointers.delete(pointerId);
    if (this.pointers.size === 0) {
      this.gestureHadMultiTouch = false;
    }
  }

  onPointerUp(pointerId, clientX, clientY, button) {
    const entry = this.pointers.get(pointerId);
    this.pointers.delete(pointerId);
    const wasMultiTouch = this.gestureHadMultiTouch || Boolean(entry?.multiTouch);

    if (this.pointers.size === 0) {
      this.gestureHadMultiTouch = false;
    }

    if (!entry) return false;
    if (wasMultiTouch) return false;
    if (button !== 0 || entry.button !== 0) return false;

    const endDist = Math.hypot(clientX - entry.startX, clientY - entry.startY);
    const totalMoved = Math.max(entry.maxDistPx, endDist);
    return totalMoved < this.maxMovePx;
  }

  reset() {
    this.pointers.clear();
    this.gestureHadMultiTouch = false;
  }
}
