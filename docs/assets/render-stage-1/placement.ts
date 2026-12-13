import type { ApartmentModel, ModelPart } from '../../../src/model/types.ts';
import type { MeasurementTarget, PlanPoint } from '../../../src/model/measurement-types.ts';

export const PLACEMENT_OBJECTS = ['sofa', 'dining-chair-south'] as const;
export type PlacementObjectId = (typeof PLACEMENT_OBJECTS)[number];
export type ChairPose = 'base' | 'moved' | 'turned';

const CHAIR_ID: PlacementObjectId = 'dining-chair-south';
const MOVE_Z = 0.4;
const TURN = Math.PI / 2;

function transformPoint(point: PlanPoint, pivot: PlanPoint, angle: number, dz: number): PlanPoint {
  const dx = point[0] - pivot[0];
  const dz0 = point[1] - pivot[1];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [pivot[0] + c * dx + s * dz0, pivot[1] - s * dx + c * dz0 + dz];
}

function transformTarget(
  target: MeasurementTarget,
  pivot: PlanPoint,
  angle: number,
  dz: number,
): MeasurementTarget {
  const [x, z] = transformPoint([target.origin[0], target.origin[2]], pivot, angle, dz);
  return {
    ...target,
    origin: [x, target.origin[1], z],
    rotation: target.rotation + angle,
    // Footprints are stored in the target's local axes. The target rotation carries
    // the same world transform as its parts, so local vertices remain unchanged.
    footprint: target.footprint,
  };
}

/**
 * Temporary placement experiment for the render pilot. The source model remains immutable.
 * The pose is deliberately limited to the explicit sofa/chair registry until the object contract exists.
 */
export function withChairPose(model: ApartmentModel, pose: ChairPose): ApartmentModel {
  if (pose === 'base') return model;
  const chairParts = model.parts.filter((part) => part.measurementId === CHAIR_ID);
  const seat = chairParts.find((part) => part.shape === 'sphere');
  if (!seat) throw new Error(`Placement object is missing: ${CHAIR_ID}`);
  const pivot: PlanPoint = [seat.pos[0], seat.pos[2]];
  const angle = pose === 'turned' ? TURN : 0;
  const parts = model.parts.map((part): ModelPart => {
    if (part.measurementId !== CHAIR_ID) return part;
    const [x, z] = transformPoint([part.pos[0], part.pos[2]], pivot, angle, MOVE_Z);
    return { ...part, pos: [x, part.pos[1], z], rot: part.rot + angle };
  });
  const measurements = model.measurements && {
    ...model.measurements,
    targets: model.measurements.targets.map((target) =>
      target.id === CHAIR_ID ? transformTarget(target, pivot, angle, MOVE_Z) : target,
    ),
  };
  return { ...model, parts, ...(measurements ? { measurements } : {}) };
}
