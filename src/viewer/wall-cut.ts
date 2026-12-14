import type { ApartmentModel, ModelPart } from '../model/types.ts';

export type CutRoomId =
  'living' | 'study' | 'bedroom' | 'bath' | 'cloak' | 'entry' | 'hall' | 'ensuite';

export type CutSide = CutRoomId | 'outside';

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
const ANGULAR_INITIAL = 0.08;
const ANGULAR_DROP = 0.03;
const ANGULAR_RISE = 0.13;

export interface WallCutRule {
  normalAxis: 'x' | 'z';
  negSides: ReadonlySet<CutSide>;
  posSides: ReadonlySet<CutSide>;
  center: readonly [number, number];
  requireFocus?: CutRoomId;
}

export interface WallCutIndex {
  rules: readonly WallCutRule[];
  partRuleIndex: Int16Array;
  preferredNormalByObjectId: ReadonlyMap<string, readonly [number, number]>;
  targetOriginById: ReadonlyMap<string, readonly [number, number]>;
}

export interface AutoCutPose {
  /** Horizontal unit vector from target toward camera in world XZ. */
  camDir: readonly [number, number];
  /** Ground-plane aim point in world XZ. */
  aim: readonly [number, number];
  zoom: number;
  selectedObjectId?: string | null;
}

export interface AutoCutState {
  key: string;
  focusRoom: CutRoomId;
  ruleCut: readonly boolean[];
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

function probeSide(x: number, z: number): CutSide | null {
  const room = roomAtPoint(x, z);
  if (room) return room;
  if (isOutsideEnvelope(x, z)) return 'outside';
  return null;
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

function classifyWallPart(part: ModelPart): WallCutRule {
  const normalAxis: 'x' | 'z' = part.size[2] > part.size[0] ? 'x' : 'z';
  const [minX, minZ, maxX, maxZ] = partBoundsXZ(part);
  const negSides = new Set<CutSide>();
  const posSides = new Set<CutSide>();
  const offsets = [0.06, 0.2, 0.42];
  const samples = [0.1, 0.3, 0.5, 0.7, 0.9];
  for (const t of samples) {
    const sx = normalAxis === 'x' ? undefined : minX + (maxX - minX) * t;
    const sz = normalAxis === 'z' ? undefined : minZ + (maxZ - minZ) * t;
    for (const dir of [-1, 1] as const) {
      const target = dir < 0 ? negSides : posSides;
      for (const offset of offsets) {
        const px = normalAxis === 'x' ? (dir < 0 ? minX - offset : maxX + offset) : sx!;
        const pz = normalAxis === 'z' ? (dir < 0 ? minZ - offset : maxZ + offset) : sz!;
        const hit = probeSide(px, pz);
        if (hit) {
          target.add(hit);
          break;
        }
      }
    }
  }
  return {
    normalAxis,
    negSides,
    posSides,
    center: [part.pos[0], part.pos[2]],
  };
}

interface AttachedSpec {
  normalAxis: 'x' | 'z';
  negSides: readonly CutSide[];
  posSides: readonly CutSide[];
  preferredNormal: readonly [number, number];
  requireFocus?: CutRoomId;
  center?: readonly [number, number];
}

const DOOR_SPECS: Record<string, Omit<AttachedSpec, 'preferredNormal'>> = {
  'door-main-bathroom': { normalAxis: 'x', negSides: ['bath'], posSides: ['entry'] },
  'door-cloakroom': { normalAxis: 'x', negSides: ['cloak'], posSides: ['entry'] },
  'door-master-cloakroom': { normalAxis: 'x', negSides: ['entry'], posSides: ['hall'] },
  'door-study': { normalAxis: 'x', negSides: ['living'], posSides: ['study'] },
  'door-living-frame': { normalAxis: 'z', negSides: ['living'], posSides: ['entry'] },
  'door-living-left': { normalAxis: 'z', negSides: ['living'], posSides: ['entry'] },
  'door-living-right': { normalAxis: 'z', negSides: ['living'], posSides: ['entry'] },
  'door-entry-door-open': { normalAxis: 'z', negSides: ['entry'], posSides: ['outside'] },
  'door-balcony-door-open': { normalAxis: 'x', negSides: ['bedroom'], posSides: ['outside'] },
  'door-bedroom-sliding-leaf-open': { normalAxis: 'x', negSides: ['hall'], posSides: ['bedroom'] },
  'door-ensuite-door-open': { normalAxis: 'z', negSides: ['hall'], posSides: ['ensuite'] },
};

const FURNITURE_SPECS: Record<string, AttachedSpec> = {
  // North exterior
  'lounge-reveal': {
    normalAxis: 'z',
    negSides: ['outside'],
    posSides: ['living'],
    preferredNormal: [0, 1],
  },
  'lounge-shade': {
    normalAxis: 'z',
    negSides: ['outside'],
    posSides: ['living'],
    preferredNormal: [0, 1],
  },
  'window-garden': {
    normalAxis: 'z',
    negSides: ['outside'],
    posSides: ['living'],
    preferredNormal: [0, 1],
  },
  'dining-reveal': {
    normalAxis: 'z',
    negSides: ['outside'],
    posSides: ['living'],
    preferredNormal: [0, 1],
  },
  'dining-shade': {
    normalAxis: 'z',
    negSides: ['outside'],
    posSides: ['living'],
    preferredNormal: [0, 1],
  },
  'dining-green': {
    normalAxis: 'z',
    negSides: ['outside'],
    posSides: ['living'],
    preferredNormal: [0, 1],
  },
  'dining-shelf': {
    normalAxis: 'z',
    negSides: ['outside'],
    posSides: ['living'],
    preferredNormal: [0, 1],
  },
  // West exterior
  'living-garden': {
    normalAxis: 'x',
    negSides: ['outside'],
    posSides: ['living'],
    preferredNormal: [1, 0],
  },
  ac: {
    normalAxis: 'x',
    negSides: ['outside'],
    posSides: ['living'],
    preferredNormal: [1, 0],
  },
  // Bedroom east exterior
  'bedroom-curtains': {
    normalAxis: 'x',
    negSides: ['bedroom'],
    posSides: ['outside'],
    preferredNormal: [-1, 0],
  },
  // Living north pier sconces
  sconce: {
    normalAxis: 'x',
    negSides: ['living'],
    posSides: ['living'],
    center: [3.26, 0.54],
    preferredNormal: [-1, 0],
  },
  // Bathroom 1 north wall (projector screen faces north; curtain rod faces south into bath)
  'projector-screen': {
    normalAxis: 'z',
    negSides: ['living'],
    posSides: ['bath'],
    preferredNormal: [0, -1],
  },
  'bath-curtain-rod': {
    normalAxis: 'z',
    negSides: ['living'],
    posSides: ['bath'],
    requireFocus: 'bath',
    preferredNormal: [0, 1],
  },
  // Kitchen transverse wall
  'kitchen-upper-1': {
    normalAxis: 'z',
    negSides: ['living'],
    posSides: ['hall'],
    preferredNormal: [0, -1],
  },
  'kitchen-upper-2': {
    normalAxis: 'z',
    negSides: ['living'],
    posSides: ['hall'],
    preferredNormal: [0, -1],
  },
  'kitchen-upper-3': {
    normalAxis: 'z',
    negSides: ['living'],
    posSides: ['hall'],
    preferredNormal: [0, -1],
  },
  'kitchen-upper-4': {
    normalAxis: 'z',
    negSides: ['living'],
    posSides: ['hall'],
    preferredNormal: [0, -1],
  },
  'kitchen-upper-5': {
    normalAxis: 'z',
    negSides: ['living'],
    posSides: ['hall'],
    preferredNormal: [0, -1],
  },
  'kitchen-backsplash-main': {
    normalAxis: 'z',
    negSides: ['living'],
    posSides: ['hall'],
    preferredNormal: [0, -1],
  },
  'kitchen-light': {
    normalAxis: 'z',
    negSides: ['living'],
    posSides: ['hall'],
    preferredNormal: [0, -1],
  },
  // Hall wardrobes
  'hall-wardrobe': {
    normalAxis: 'z',
    negSides: ['living'],
    posSides: ['hall'],
    requireFocus: 'hall',
    preferredNormal: [0, 1],
  },
  'hall-shallow': {
    normalAxis: 'x',
    negSides: ['hall'],
    posSides: ['hall'],
    center: [3.72, 4.02],
    requireFocus: 'hall',
    preferredNormal: [-1, 0],
  },
  // Study partition & south overhead
  'study-upper': {
    normalAxis: 'z',
    negSides: ['study'],
    posSides: ['bedroom'],
    requireFocus: 'study',
    preferredNormal: [0, -1],
  },
  'study-plants': {
    normalAxis: 'x',
    negSides: ['living'],
    posSides: ['study'],
    requireFocus: 'study',
    preferredNormal: [1, 0],
  },
  'kitchen-backsplash-return': {
    normalAxis: 'x',
    negSides: ['living'],
    posSides: ['study'],
    requireFocus: 'living',
    preferredNormal: [-1, 0],
  },
  'kitchen-return': {
    normalAxis: 'x',
    negSides: ['living'],
    posSides: ['study'],
    requireFocus: 'living',
    preferredNormal: [-1, 0],
  },
  fridge: {
    normalAxis: 'x',
    negSides: ['living'],
    posSides: ['study'],
    requireFocus: 'living',
    preferredNormal: [-1, 0],
  },
  // Cloakroom built-ins
  'cloak-north': {
    normalAxis: 'z',
    negSides: ['bath'],
    posSides: ['cloak'],
    requireFocus: 'cloak',
    preferredNormal: [0, 1],
  },
  'cloak-clothes': {
    normalAxis: 'z',
    negSides: ['bath'],
    posSides: ['cloak'],
    requireFocus: 'cloak',
    preferredNormal: [0, 1],
  },
  'cloak-west': {
    normalAxis: 'x',
    negSides: ['outside'],
    posSides: ['cloak'],
    requireFocus: 'cloak',
    preferredNormal: [1, 0],
  },
  'cloak-south': {
    normalAxis: 'z',
    negSides: ['cloak'],
    posSides: ['outside'],
    requireFocus: 'cloak',
    preferredNormal: [0, -1],
  },
  // Hall laundry built-in
  'laundry-cabinet': {
    normalAxis: 'z',
    negSides: ['hall'],
    posSides: ['outside'],
    requireFocus: 'hall',
    preferredNormal: [0, -1],
  },
  dryer: {
    normalAxis: 'z',
    negSides: ['hall'],
    posSides: ['outside'],
    requireFocus: 'hall',
    preferredNormal: [0, -1],
  },
};

function ruleSignature(rule: WallCutRule): string {
  const neg = [...rule.negSides].sort().join(',');
  const pos = [...rule.posSides].sort().join(',');
  const pier = [...rule.negSides].some((s) => s !== 'outside' && rule.posSides.has(s))
    ? `${rule.center[0].toFixed(3)},${rule.center[1].toFixed(3)}`
    : '';
  return `${rule.normalAxis}|${neg}|${pos}|${rule.requireFocus ?? ''}|${pier}`;
}

export function buildWallCutIndex(model: ApartmentModel): WallCutIndex {
  const rules: WallCutRule[] = [];
  const ruleIndexBySig = new Map<string, number>();
  const addRule = (rule: WallCutRule): number => {
    const sig = ruleSignature(rule);
    const existing = ruleIndexBySig.get(sig);
    if (existing !== undefined) return existing;
    const index = rules.length;
    rules.push(rule);
    ruleIndexBySig.set(sig, index);
    return index;
  };

  const wallEntries: { bounds: RectXZ; ruleIndex: number; rule: WallCutRule }[] = [];
  const wallRuleByPartIndex = new Map<number, number>();
  model.parts.forEach((part, index) => {
    if (part.group !== 'walls') return;
    const rule = classifyWallPart(part);
    const ruleIndex = addRule(rule);
    wallRuleByPartIndex.set(index, ruleIndex);
    wallEntries.push({ bounds: partBoundsXZ(part), ruleIndex, rule });
  });

  const closestWallRuleIndex = (part: ModelPart): number => {
    const bounds = partBoundsXZ(part);
    let bestIndex = -1;
    let bestDist = Infinity;
    for (const entry of wallEntries) {
      const dist = distanceBetweenRects(bounds, entry.bounds);
      if (dist < bestDist) {
        bestDist = dist;
        bestIndex = entry.ruleIndex;
      }
    }
    return bestIndex;
  };

  const partRuleIndex = new Int16Array(model.parts.length);
  partRuleIndex.fill(-1);

  model.parts.forEach((part, index) => {
    if (part.group === 'walls') {
      partRuleIndex[index] = wallRuleByPartIndex.get(index) ?? -1;
      return;
    }
    if (part.group === 'windows') {
      partRuleIndex[index] = closestWallRuleIndex(part);
      return;
    }
    if (part.group === 'doors') {
      const spec = part.measurementId ? DOOR_SPECS[part.measurementId] : undefined;
      if (spec) {
        partRuleIndex[index] = addRule({
          normalAxis: spec.normalAxis,
          negSides: new Set(spec.negSides),
          posSides: new Set(spec.posSides),
          center: [part.pos[0], part.pos[2]],
        });
      } else {
        partRuleIndex[index] = closestWallRuleIndex(part);
      }
      return;
    }
    if (part.group === 'furniture' && part.measurementId) {
      const spec = FURNITURE_SPECS[part.measurementId];
      if (spec) {
        partRuleIndex[index] = addRule({
          normalAxis: spec.normalAxis,
          negSides: new Set(spec.negSides),
          posSides: new Set(spec.posSides),
          center: spec.center ?? [part.pos[0], part.pos[2]],
          requireFocus: spec.requireFocus,
        });
      }
    }
  });

  const preferredNormalByObjectId = new Map<string, readonly [number, number]>();
  for (const [id, spec] of Object.entries(FURNITURE_SPECS)) {
    preferredNormalByObjectId.set(id, spec.preferredNormal);
  }

  const targetOriginById = new Map<string, readonly [number, number]>();
  for (const target of model.measurements?.targets ?? []) {
    targetOriginById.set(target.id, [target.origin[0], target.origin[2]]);
  }

  return {
    rules,
    partRuleIndex,
    preferredNormalByObjectId,
    targetOriginById,
  };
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

function facesCamera(inwardDot: number, prevCut?: boolean): boolean {
  if (prevCut === undefined) return inwardDot > ANGULAR_INITIAL;
  return prevCut ? inwardDot > ANGULAR_RISE : inwardDot >= ANGULAR_DROP;
}

export function evaluateAutoWallCut(
  index: WallCutIndex,
  pose: AutoCutPose,
  previous?: AutoCutState,
): AutoCutState {
  const focusRoom = resolveFocusRoom(index, pose, previous);
  const len = Math.hypot(pose.camDir[0], pose.camDir[1]) || 1;
  const dx = pose.camDir[0] / len;
  const dz = pose.camDir[1] / len;
  const [ax, az] = pose.aim;
  const sameFocus = previous?.focusRoom === focusRoom;

  const ruleCut: boolean[] = new Array(index.rules.length);
  const bitChars: string[] = new Array(index.rules.length);

  for (let i = 0; i < index.rules.length; i++) {
    const rule = index.rules[i]!;
    const prevCut = sameFocus ? previous.ruleCut[i] : undefined;
    const dotPos = rule.normalAxis === 'x' ? dx : dz;
    const dotNeg = -dotPos;

    let cut: boolean;
    if (rule.requireFocus && focusRoom !== rule.requireFocus) {
      cut = true;
    } else {
      const negOut = rule.negSides.has('outside');
      const posOut = rule.posSides.has('outside');
      if (negOut !== posOut) {
        const inwardDot = negOut ? dotPos : dotNeg;
        cut = !facesCamera(inwardDot, prevCut);
      } else if (rule.negSides.has(focusRoom) && rule.posSides.has(focusRoom)) {
        const blockingAngle = Math.abs(dotNeg) > (prevCut ? 0.55 : 0.65);
        const between = (rule.center[0] - ax) * dx + (rule.center[1] - az) * dz;
        const inFront = between > (prevCut ? 0.18 : 0.28);
        cut = blockingAngle && inFront;
      } else if (rule.negSides.has(focusRoom)) {
        cut = !facesCamera(dotNeg, prevCut);
      } else if (rule.posSides.has(focusRoom)) {
        cut = !facesCamera(dotPos, prevCut);
      } else {
        cut = true;
      }
    }
    ruleCut[i] = cut;
    bitChars[i] = cut ? '1' : '0';
  }

  const key = `${focusRoom}:${bitChars.join('')}`;
  if (previous && previous.key === key) return previous;

  return {
    key,
    focusRoom,
    ruleCut,
    isPartCut(partIndex: number) {
      const ruleIndex = index.partRuleIndex[partIndex] ?? -1;
      return ruleIndex >= 0 ? !!ruleCut[ruleIndex] : false;
    },
  };
}
