import type { ApartmentModel, ModelPart } from '../model/types.ts';

export type CutRoomId =
  'living' | 'study' | 'bedroom' | 'bath' | 'cloak' | 'entry' | 'hall' | 'ensuite';

type RectXZ = readonly [minX: number, minZ: number, maxX: number, maxZ: number];

export const CUT_ROOM_LABELS: Record<CutRoomId, string> = {
  living: 'Кухня-гостиная',
  study: 'Кабинет',
  bedroom: 'Спальня',
  bath: 'Большой санузел',
  cloak: 'Гардеробная',
  entry: 'Прихожая',
  hall: 'Холл',
  ensuite: 'Малый санузел',
};

const ROOM_RECTS: Record<CutRoomId, readonly RectXZ[]> = {
  living: [
    [0, 0, 3.135, 3.171],
    [3.135, 1.075, 3.385, 2.399],
    [3.385, 0, 6.579, 3.168],
  ],
  study: [[6.724, 0, 10.002, 3.168]],
  bedroom: [[6.783, 3.418, 10.002, 6.599]],
  bath: [[0, 3.271, 1.835, 5.676]],
  cloak: [[0, 5.776, 1.835, 7.897]],
  entry: [[1.935, 3.171, 3.135, 7.897]],
  hall: [
    [3.385, 3.418, 6.638, 4.943],
    [3.385, 4.943, 4.917, 6.545],
  ],
  ensuite: [[5.017, 5.043, 6.638, 6.545]],
};

const ROOM_IDS = Object.keys(ROOM_RECTS) as CutRoomId[];
const OVERVIEW_ZOOM_THRESHOLD = 1.35;
const SPATIAL_HYSTERESIS = 0.12;
export interface WallCutRule {
  axis: 0 | 1;
  bounds: RectXZ;
  exterior: number;
  top: number;
}
export interface WallCutIndex {
  rules: readonly WallCutRule[];
  partRuleIndex: Int16Array;
  ruleByObjectId: ReadonlyMap<string, number>;
  preferredNormalByObjectId: ReadonlyMap<string, readonly [number, number]>;
  targetOriginById: ReadonlyMap<string, readonly [number, number]>;
}

export interface AutoCutPose {
  /** Horizontal unit vector from target toward camera in world XZ. */
  camDir: readonly [number, number];
  /** Ground-plane aim point in world XZ. */
  aim: readonly [number, number];
  zoom: number;
  elevation?: number;
  selectedObjectId?: string | null;
}

export interface AutoCutState {
  key: string;
  focusRoom: CutRoomId;
  ruleCut: readonly boolean[];
  partRuleIndex: Int16Array;
  isPartCut(index: number): boolean;
}

export const DEFAULT_AUTO_CUT_POSE: AutoCutPose = {
  camDir: [Math.sin(-0.2), Math.cos(-0.2)],
  aim: [5.12, 3.92],
  zoom: 1,
};

const EPS = 1e-4;

export function isOutsideEnvelope(x: number, z: number): boolean {
  if (x < -EPS || z < -EPS || x > 10.002 + EPS || z > 7.897 + EPS) return true;
  if (z > 6.545 + EPS && x >= 3.135 - EPS && x < 6.783 - EPS) return true;
  if (z > 6.599 + EPS && x >= 6.783 - EPS) return true;
  return false;
}

function pointInRect(x: number, z: number, [minX, minZ, maxX, maxZ]: RectXZ, margin = 0): boolean {
  return x >= minX - margin && x <= maxX + margin && z >= minZ - margin && z <= maxZ + margin;
}

function distanceToRect(x: number, z: number, [minX, minZ, maxX, maxZ]: RectXZ): number {
  const dx = x < minX ? minX - x : x > maxX ? x - maxX : 0;
  const dz = z < minZ ? minZ - z : z > maxZ ? z - maxZ : 0;
  return Math.hypot(dx, dz);
}

export function roomAtPoint(x: number, z: number): CutRoomId | null {
  for (const room of ROOM_IDS) {
    for (const rect of ROOM_RECTS[room]) {
      if (pointInRect(x, z, rect)) return room;
    }
  }
  return null;
}

function distanceToRoom(x: number, z: number, room: CutRoomId): number {
  let best = Infinity;
  for (const rect of ROOM_RECTS[room]) {
    const d = distanceToRect(x, z, rect);
    if (d < best) best = d;
  }
  return best;
}

function nearestRoom(x: number, z: number): CutRoomId {
  let bestRoom: CutRoomId = 'living';
  let bestDist = Infinity;
  for (const room of ROOM_IDS) {
    const d = distanceToRoom(x, z, room);
    if (d < bestDist) {
      bestDist = d;
      bestRoom = room;
    }
  }
  return bestRoom;
}

function partBoundsXZ(part: ModelPart): RectXZ {
  const cos = Math.abs(Math.cos(part.rot));
  const sin = Math.abs(Math.sin(part.rot));
  const halfX = (cos * part.size[0] + sin * part.size[2]) / 2;
  const halfZ = (sin * part.size[0] + cos * part.size[2]) / 2;
  return [part.pos[0] - halfX, part.pos[2] - halfZ, part.pos[0] + halfX, part.pos[2] + halfZ];
}

function distanceBetweenRects(a: RectXZ, b: RectXZ): number {
  const dx = a[2] < b[0] ? b[0] - a[2] : b[2] < a[0] ? a[0] - b[2] : 0;
  const dz = a[3] < b[1] ? b[1] - a[3] : b[3] < a[1] ? a[1] - b[3] : 0;
  return Math.hypot(dx, dz);
}

// A run includes the jambs, sill and lintel of the same wall. Work in plan
// coordinates once when loading the apartment, never raycast the full scene per frame.
function span(bounds: RectXZ, axis: 0 | 1) {
  return bounds[axis + 2]! - bounds[axis];
}
function centre(bounds: RectXZ, axis: 0 | 1) {
  return (bounds[axis] + bounds[axis + 2]!) / 2;
}
function union(a: RectXZ, b: RectXZ): RectXZ {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}

function outsideSign(bounds: RectXZ, axis: 0 | 1) {
  const x = centre(bounds, 0),
    z = centre(bounds, 1);
  const before =
    axis === 0 ? isOutsideEnvelope(bounds[0] - 0.02, z) : isOutsideEnvelope(x, bounds[1] - 0.02);
  const after =
    axis === 0 ? isOutsideEnvelope(bounds[2] + 0.02, z) : isOutsideEnvelope(x, bounds[3] + 0.02);
  return before === after ? 0 : before ? -1 : 1;
}

// Share the host wall's exact cut decision, including its focus and angular hysteresis.
// The returns and lintels around an opening have the same facing as the adjoining wall.
const WET_WALL_ATTACHMENTS = [
  ['wall-west-exterior-1', [1, 0], ['main-west', 'main-mirror', 'main-sconces', 'main-ledge']],
  ['wall-bathroom-1-north-wall-1', [0, 1], ['main-north', 'main-taps']],
  ['wall-bathroom-1-east-wall-upper-1', [-1, 0], ['main-east']],
  ['wall-bathroom-1-south-wall-1', [0, -1], ['main-storage', 'main-towel']],
  [
    'wall-south-utility-exterior-1',
    [0, -1],
    ['ensuite-south', 'ensuite-niches', 'ensuite-fittings', 'ensuite-cupboard'],
  ],
  [
    'wall-bedroom-ensuite-partition-1',
    [-1, 0],
    ['ensuite-east', 'ensuite-blocks', 'ensuite-controls'],
  ],
  ['wall-ensuite-west-wall-1', [1, 0], ['ensuite-west', 'ensuite-towel']],
  ['wall-ensuite-north-wall-right-1', [0, 1], ['ensuite-north']],
] as const;

// Normals point out of the front. Wall-mounted objects and built-ins share
// the wall's rule and moving plane. Freestanding furniture stays whole.
const MOUNTED = [
  [
    [0, 1],
    [
      'lounge-reveal',
      'lounge-shade',
      'window-garden',
      'dining-reveal',
      'dining-shade',
      'dining-green',
      'dining-shelf',
      'hall-wardrobe',
      'cloak-north',
      'cloak-clothes',
    ],
  ],
  [
    [1, 0],
    ['living-garden', 'ac', 'study-plants', 'cloak-west'],
  ],
  [
    [-1, 0],
    [
      'bedroom-curtains',
      'sconce',
      'kitchen-backsplash-return',
      'kitchen-return',
      'fridge',
      'hall-shallow',
    ],
  ],
  [
    [0, -1],
    [
      'projector-screen',
      'kitchen-backsplash-main',
      'kitchen-light',
      'study-upper',
      'kitchen-upper-1',
      'kitchen-upper-2',
      'kitchen-upper-3',
      'kitchen-upper-4',
      'kitchen-upper-5',
      'cloak-south',
      'laundry-cabinet',
      'washing-machine',
      'dryer',
    ],
  ],
] as const;
const FREESTANDING_SCREENS = [
  [[-1, 0], ['ensuite-screen']],
  [
    [0, 1],
    ['bath-curtain-rod', 'main-curtain'],
  ],
] as const;

export function buildWallCutIndex(model: ApartmentModel): WallCutIndex {
  const rules: WallCutRule[] = [];
  const partRuleIndex = new Int16Array(model.parts.length);
  partRuleIndex.fill(-1);
  const wallRuleById = new Map<string, number>();
  const ruleByObjectId = new Map<string, number>();
  const objects = new Map<string, { bounds: RectXZ; indices: number[]; top: number }>();
  const preferredNormalByObjectId = new Map<string, readonly [number, number]>();
  const targetOriginById = new Map<string, readonly [number, number]>();
  for (const target of model.measurements?.targets ?? [])
    targetOriginById.set(target.id, [target.origin[0], target.origin[2]]);

  // Visit each run from one end. Short square jambs join the established spans last.
  const walls = model.parts.flatMap((part, i) =>
    part.group === 'walls' ? [{ part, i, b: partBoundsXZ(part) }] : [],
  );
  const order = (b: RectXZ) =>
    Math.max(span(b, 0), span(b, 1)) <= 0.26 ? Infinity : span(b, 0) > span(b, 1) ? b[0] : b[1];
  walls.sort((a, b) => order(a.b) - order(b.b));
  for (const { part, i, b } of walls) {
    let run = rules.findIndex(
      ({ bounds, axis }) =>
        Math.abs(centre(bounds, axis) - centre(b, axis)) < 0.052 &&
        span(b, axis) <= 0.26 &&
        distanceBetweenRects(bounds, b) < 0.01,
    );
    if (run < 0) {
      const axis = span(b, 1) > span(b, 0) ? 0 : 1;
      run =
        rules.push({
          axis,
          bounds: b,
          exterior: outsideSign(b, axis),
          top: model.metadata.ceilingHeight,
        }) - 1;
    } else {
      rules[run]!.bounds = union(rules[run]!.bounds, b);
    }
    partRuleIndex[i] = run;
    if (part.measurementId) wallRuleById.set(part.measurementId, run);
  }
  const wallCount = rules.length;
  function nearest(b: RectXZ, axis?: 0 | 1) {
    let nearest = -1,
      distance = Infinity;
    for (let i = 0; i < wallCount; i++) {
      const rule = rules[i]!;
      if (axis !== undefined && rule.axis !== axis) continue;
      const dist = distanceBetweenRects(b, rule.bounds);
      if (dist < distance) {
        distance = dist;
        nearest = i;
      }
    }
    return nearest;
  }
  model.parts.forEach((part, i) => {
    const id = part.measurementId;
    if (part.group === 'windows' || part.group === 'doors') {
      if (!id) {
        partRuleIndex[i] = nearest(partBoundsXZ(part));
        return;
      }
    } else if (part.group !== 'furniture' || !id) return;
    const b = partBoundsXZ(part),
      top = part.pos[1] + part.size[1] / 2;
    const entry = objects.get(id);
    if (entry) {
      entry.bounds = union(entry.bounds, b);
      entry.indices.push(i);
      entry.top = Math.max(entry.top, top);
    } else objects.set(id, { bounds: b, indices: [i], top });
  });
  function attach(id: string, rule: number) {
    ruleByObjectId.set(id, rule);
    for (const i of objects.get(id)?.indices ?? []) partRuleIndex[i] = rule;
  }
  for (const [id, object] of objects) {
    const group = model.parts[object.indices[0]!]!.group;
    if (group === 'windows' || group === 'doors') {
      // The glazed entrance is freestanding. Its leaves must move with the frame.
      if (id.startsWith('door-living-')) continue;
      const axis =
        id === 'door-ensuite' || id === 'door-entry-door-open'
          ? 1
          : id === 'door-balcony-door-open'
            ? 0
            : span(object.bounds, 1) > span(object.bounds, 0)
              ? 0
              : 1;
      attach(id, nearest(object.bounds, axis));
    }
  }
  const frame = objects.get('door-living-frame');
  if (frame) {
    const rule = rules.push({ axis: 1, bounds: frame.bounds, exterior: 0, top: frame.top }) - 1;
    for (const id of ['door-living-frame', 'door-living-left', 'door-living-right'])
      attach(id, rule);
  }
  for (const [wallId, normal, ids] of WET_WALL_ATTACHMENTS) {
    const rule = wallRuleById.get(wallId);
    if (rule === undefined) continue;
    for (const id of ids) {
      attach(id, rule);
      preferredNormalByObjectId.set(id, normal);
    }
  }
  for (const [normal, ids] of MOUNTED)
    for (const id of ids) {
      const obj = objects.get(id);
      if (!obj) continue;
      // A cabinet in a niche can touch parallel partitions on both sides.
      // Measure from its back, not the entire footprint or the front edge.
      const axis = normal[0] ? 0 : 1;
      const x = centre(obj.bounds, 0) - (normal[0] * span(obj.bounds, 0)) / 2;
      const z = centre(obj.bounds, 1) - (normal[1] * span(obj.bounds, 1)) / 2;
      attach(id, nearest([x, z, x, z], axis));
      preferredNormalByObjectId.set(id, normal);
    }
  for (const [normal, ids] of FREESTANDING_SCREENS)
    for (const id of ids) {
      const obj = objects.get(id);
      if (!obj) continue;
      const rule =
        rules.push({ axis: normal[0] ? 0 : 1, bounds: obj.bounds, exterior: 0, top: obj.top }) - 1;
      attach(id, rule);
      preferredNormalByObjectId.set(id, normal);
    }
  return { rules, partRuleIndex, ruleByObjectId, preferredNormalByObjectId, targetOriginById };
}
function resolveFocusRoom(
  index: WallCutIndex,
  pose: AutoCutPose,
  previous?: AutoCutState,
): CutRoomId {
  if (pose.selectedObjectId) {
    const origin = index.targetOriginById.get(pose.selectedObjectId);
    if (origin) {
      return roomAtPoint(origin[0], origin[1]) ?? nearestRoom(origin[0], origin[1]);
    }
  }
  const [ax, az] = pose.aim;
  const [dx, dz] = pose.camDir;
  const rawHit = roomAtPoint(ax, az);
  if (
    previous &&
    !(
      (previous.focusRoom === 'hall' || previous.focusRoom === 'entry') &&
      pose.zoom < OVERVIEW_ZOOM_THRESHOLD
    )
  ) {
    if (rawHit === previous.focusRoom) return previous.focusRoom;
    if (distanceToRoom(ax, az, previous.focusRoom) <= SPATIAL_HYSTERESIS) {
      return previous.focusRoom;
    }
  }
  let resolved: CutRoomId;
  if (rawHit) {
    resolved = rawHit;
  } else {
    const forward = roomAtPoint(ax - dx * 0.2, az - dz * 0.2);
    const nearest = nearestRoom(ax, az);
    resolved = forward && distanceToRoom(ax, az, forward) < 0.25 ? forward : nearest;
  }
  if (pose.zoom < OVERVIEW_ZOOM_THRESHOLD && (resolved === 'hall' || resolved === 'entry')) {
    return 'living';
  }
  return resolved;
}

// The orthographic sight line from the floor target reaches a wall only
// before it rises above its top. Widen the centre ray to cover nearby objects.
// Different enter/exit margins avoid toggles from tiny pans and grazing angles.
function obstructs(
  rule: WallCutRule,
  pose: AutoCutPose,
  dx: number,
  dz: number,
  wasCut: boolean | undefined,
) {
  const { axis, bounds, exterior } = rule;
  const along = axis === 0 ? dx : dz;
  if (exterior !== 0) {
    return along * exterior > (wasCut ? 0.045 : 0.16);
  }
  if (Math.abs(along) < (wasCut ? 0.12 : 0.22)) return false;
  const across = axis === 0 ? 1 : 0;
  const padding = wasCut ? 0.27 : 0;
  const halfWidth = 1.15; // metres. Zoom alone cannot hide another wall.
  const delta = (centre(bounds, axis) - pose.aim[axis]) * Math.sign(along);
  const halfThickness = span(bounds, axis) / 2;
  if (delta < -halfThickness - padding) return false;
  const reach = (rule.top - 0.35) / Math.tan(pose.elevation ?? 1.04);
  const t = Math.max(0, (delta - halfThickness) / Math.abs(along));
  if (t > reach + halfWidth * 0.65 + padding) return false;
  const hit = pose.aim[across] + t * (axis === 0 ? dz : dx);
  return (
    hit >= bounds[across] - halfWidth - padding && hit <= bounds[across + 2]! + halfWidth + padding
  );
}

export function evaluateAutoWallCut(
  index: WallCutIndex,
  pose: AutoCutPose,
  previous?: AutoCutState,
): AutoCutState {
  const focusRoom = resolveFocusRoom(index, pose, previous);
  const len = Math.hypot(...pose.camDir) || 1;
  const dx = pose.camDir[0] / len,
    dz = pose.camDir[1] / len;
  const ruleCut = index.rules.map((rule, i) => obstructs(rule, pose, dx, dz, previous?.ruleCut[i]));
  // When framing a high cabinet, the centre ray meets the floor behind its wall.
  // Keep just that support standing while viewing the selected object's front.
  if (pose.selectedObjectId) {
    const normal = index.preferredNormalByObjectId.get(pose.selectedObjectId);
    const host = index.ruleByObjectId.get(pose.selectedObjectId);
    if (normal && host !== undefined && normal[0] * dx + normal[1] * dz > 0.2)
      ruleCut[host] = false;
  }
  // Focus is informational only. A badge change must never rebuild scene batches.
  const key = ruleCut.map((cut) => (cut ? '1' : '0')).join('');
  if (previous?.key === key)
    return previous.focusRoom === focusRoom ? previous : { ...previous, focusRoom };
  return {
    key,
    focusRoom,
    ruleCut,
    partRuleIndex: index.partRuleIndex,
    isPartCut(i) {
      return ruleCut[index.partRuleIndex[i] ?? -1] ?? false;
    },
  };
}
