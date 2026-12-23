/** Mesh quality of opened STEP/IGES/BREP files: chord deviation as a share of the model's box diagonal, angle in radians. */
export const IMPORT_QUALITY = {
  draft: { linearDeflection: 0.002, angularDeflection: 0.5 },
  normal: { linearDeflection: 0.0008, angularDeflection: 0.25 },
  fine: { linearDeflection: 0.0002, angularDeflection: 0.12 },
};
