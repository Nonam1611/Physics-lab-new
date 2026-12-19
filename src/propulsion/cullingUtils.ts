import type { PropulsionEngineId } from './types';

export interface Phase3OcclusionInput {
  engineId: PropulsionEngineId;
  cutawayPct: number;
  /** Normalized vector from controls target to camera position */
  camDirX: number;
  camDirY: number;
  camDirZ: number;
  jetMode?: 'turbofan' | 'ramjet_scramjet';
  fusionConcept?: 'fusion_mirror' | 'mhd_channel';
}

export interface Phase3OcclusionFlags {
  /** True when interior core/chamber geometry is visible to the camera */
  showCoreInternals: boolean;
  /** True when front-facing fan or discharge ring/grid is not occluded from behind */
  showFrontStage: boolean;
  /** True when exhaust plume isn't completely occluded behind a closed nose/casing */
  showExhaustPlume: boolean;
  /** True when cutaway slider slices open the front (+Z) shell */
  useCutawayDoubleSide: boolean;
}

/**
 * Evaluates whether Phase 3 engine internal sub-assemblies or exhaust plumes
 * sit inside camera blind spots (behind a closed outer shell or behind the
 * un-clipped -Z back wall) so they can be hidden (`visible = false`) and
 * skipped by both CPU kinematics and GPU rasterization.
 */
export function evaluatePhase3Occlusion(input: Phase3OcclusionInput): Phase3OcclusionFlags {
  const { engineId, cutawayPct, camDirX, camDirZ, fusionConcept } = input;
  const shellClosed = cutawayPct < 8;
  const useCutawayDoubleSide = cutawayPct > 4;

  // Clipping plane slices +Z away; rotating behind the model (camDirZ < -0.28)
  // exposes only the un-sliced opaque back half of cylindrical/box casings.
  const lookingAtUncutBackShell = camDirZ < -0.28;
  const isSideBlindAngle = Math.abs(camDirX) < 0.42;
  const shellBlocksSide = (shellClosed || lookingAtUncutBackShell) && isSideBlindAngle;

  const isDeadAheadNose = camDirX < -0.86;
  const isBehindBody = camDirX < -0.35;

  if (engineId === 'turbofan_scramjet') {
    const showCoreInternals = !shellBlocksSide;
    const showFrontStage = !(shellClosed && camDirX > 0.55);
    const showExhaustPlume = !(cutawayPct < 5 && isDeadAheadNose);
    return {
      showCoreInternals,
      showFrontStage,
      showExhaustPlume,
      useCutawayDoubleSide,
    };
  }

  if (engineId === 'ion_hall') {
    const showCoreInternals = !(shellBlocksSide || (shellClosed && isBehindBody));
    const showFrontStage = !(shellClosed && isBehindBody);
    const showExhaustPlume = !(cutawayPct < 5 && camDirX < -0.82);
    return {
      showCoreInternals,
      showFrontStage,
      showExhaustPlume,
      useCutawayDoubleSide,
    };
  }

  if (engineId === 'fusion_mhd') {
    if (fusionConcept === 'mhd_channel') {
      const showCoreInternals = !shellBlocksSide;
      const showExhaustPlume = !(cutawayPct < 5 && isDeadAheadNose);
      return {
        showCoreInternals,
        showFrontStage: true,
        showExhaustPlume,
        useCutawayDoubleSide,
      };
    }
    // Magnetic mirror uses an open superconducting coil cage — plasma core stays visible
    return {
      showCoreInternals: true,
      showFrontStage: true,
      showExhaustPlume: !(cutawayPct < 5 && isDeadAheadNose),
      useCutawayDoubleSide,
    };
  }

  return {
    showCoreInternals: true,
    showFrontStage: true,
    showExhaustPlume: true,
    useCutawayDoubleSide,
  };
}
