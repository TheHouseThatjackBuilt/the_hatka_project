import { Plane, Vector3 } from 'three';
import { AUTO_CUT_HEIGHT } from './cut-height.ts';
import type { AutoCutState } from './wall-cut.ts';

const DURATION_MS = 240;
interface Transition {
  from: number;
  to: number;
  start: number;
  planes: Plane[];
}

// A shared clipping plane moves the whole run and its attachments. Only
// transitioning parts leave instanced batches, and only until they settle.
export class WallMotion {
  private moves = new Map<number, Transition>();
  private target?: AutoCutState;
  get active() {
    return this.moves.size > 0;
  }
  planesFor(index: number) {
    return this.moves.get(this.target?.partRuleIndex[index] ?? -1)?.planes;
  }
  update(previous: AutoCutState | undefined, next: AutoCutState, ceiling: number, now?: number) {
    const from = previous ?? this.target;
    this.target = next;
    if (now === undefined || !from) {
      this.moves.clear();
      return true;
    }
    let changed = false;
    for (const [i, move] of this.moves) {
      const t = Math.min(1, Math.max(0, (now - move.start) / DURATION_MS));
      const progress = t * t * (3 - 2 * t);
      move.planes[0]!.constant = move.from + (move.to - move.from) * progress;
      if (t === 1) {
        this.moves.delete(i);
        changed = true;
      }
    }
    if (from.key !== next.key) {
      next.ruleCut.forEach((cut, i) => {
        if (cut === from.ruleCut[i]) return;
        const y =
          this.moves.get(i)?.planes[0]?.constant ?? (from.ruleCut[i] ? AUTO_CUT_HEIGHT : ceiling);
        const to = cut ? AUTO_CUT_HEIGHT : ceiling;
        if (Math.abs(y - to) < 1e-6) this.moves.delete(i);
        else
          this.moves.set(i, {
            from: y,
            to,
            start: now,
            planes: [new Plane(new Vector3(0, -1, 0), y)],
          });
        changed = true;
      });
    }
    return changed;
  }
}
