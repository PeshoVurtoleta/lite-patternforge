// =============================================================================
// @zakkster/lite-patternforge v1.0.0
// -----------------------------------------------------------------------------
// Zero-GC seamless-repeat pattern kernel with grid, halfdrop, brick, mirror,
// and scatter layouts, plus motif seam-blend pre-processor and seamless-score
// audit.
// =============================================================================


// -----------------------------------------------------------------------------
// Layout enum + string union
// -----------------------------------------------------------------------------

/** String union of every layout accepted by `tileMotif`. */
export type PatternLayout =
    | 'grid'
    | 'halfdrop'
    | 'brick'
    | 'mirror-x'
    | 'mirror-y'
    | 'mirror-xy'
    | 'scatter';

/** Frozen constants for the layouts accepted by `tileMotif`. */
export const LAYOUTS: Readonly<{
    GRID:      'grid';
    HALFDROP:  'halfdrop';
    BRICK:     'brick';
    MIRROR_X:  'mirror-x';
    MIRROR_Y:  'mirror-y';
    MIRROR_XY: 'mirror-xy';
    SCATTER:   'scatter';
}>;


// -----------------------------------------------------------------------------
// Options
// -----------------------------------------------------------------------------

export interface ScatterOptions {
    /**
     * Rotations chosen per tile from this set, deterministically via `seed`.
     * Must be a non-empty subset of `[0, 90, 180, 270]`. Rotations of 90° or
     * 270° swap tile dimensions and therefore require a SQUARE motif.
     * Default: `[0, 180]`.
     */
    rotations?: readonly (0 | 90 | 180 | 270)[];
    /** If true, half the variants include a horizontal flip. Default false. */
    flipH?: boolean;
    /** If true, half the variants include a vertical flip. Default false. */
    flipV?: boolean;
    /** Any 32-bit-safe integer. Default 0. */
    seed?: number;
}

export interface TileMotifOptions extends ScatterOptions {
    /** Number of tile columns. Default 1. */
    tilesX?: number;
    /** Number of tile rows. Default 1. */
    tilesY?: number;
    /** Layout algorithm. Default `'grid'`. */
    layout?: PatternLayout;
    /**
     * Fractional offset for `halfdrop` and `brick`. Default 0.5. Any finite
     * number accepted (wrapped modulo 1). Ignored by other layouts.
     */
    offsetFrac?: number;
}


// -----------------------------------------------------------------------------
// Layout kernels — flat-array primitives
// -----------------------------------------------------------------------------

/** Grid layout: straight repeat. */
export function tileMotifU32(
    motifU32: Uint32Array, motifW: number, motifH: number,
    outU32: Uint32Array, tilesX: number, tilesY: number
): void;

/**
 * Halfdrop layout: alternating tile columns offset vertically by
 * `motifH × offsetFrac` pixels (default 0.5). Wraps modulo 1.
 */
export function tileMotifHalfdropU32(
    motifU32: Uint32Array, motifW: number, motifH: number,
    outU32: Uint32Array, tilesX: number, tilesY: number,
    offsetFrac?: number
): void;

/**
 * Brick layout: alternating tile row-bands offset horizontally by
 * `motifW × offsetFrac` pixels (default 0.5). Shifts right, wraps modulo 1.
 */
export function tileMotifBrickU32(
    motifU32: Uint32Array, motifW: number, motifH: number,
    outU32: Uint32Array, tilesX: number, tilesY: number,
    offsetFrac?: number
): void;

/** Mirror-X: alternating tile columns are horizontally flipped (book-match). */
export function tileMotifMirrorXU32(
    motifU32: Uint32Array, motifW: number, motifH: number,
    outU32: Uint32Array, tilesX: number, tilesY: number
): void;

/** Mirror-Y: alternating tile row-bands are vertically flipped (book-match). */
export function tileMotifMirrorYU32(
    motifU32: Uint32Array, motifW: number, motifH: number,
    outU32: Uint32Array, tilesX: number, tilesY: number
): void;

/**
 * Mirror-XY: kaleidoscopic 2×2 book-match — each 2×2 tile block reads as one
 * motif plus its H-flip, V-flip, and HV-flip. Both seams invisible.
 */
export function tileMotifMirrorXYU32(
    motifU32: Uint32Array, motifW: number, motifH: number,
    outU32: Uint32Array, tilesX: number, tilesY: number
): void;

/**
 * Deterministic random-scatter: per-tile rotation from `opts.rotations`,
 * optional flip variants, seeded PRNG. Rotations of 90° and 270° require
 * a square motif.
 */
export function tileMotifScatterU32(
    motifU32: Uint32Array, motifW: number, motifH: number,
    outU32: Uint32Array, tilesX: number, tilesY: number,
    opts?: ScatterOptions
): void;


// -----------------------------------------------------------------------------
// Motif pre-processor
// -----------------------------------------------------------------------------

/**
 * Cross-blend a motif's opposing edges so the result tiles seamlessly under
 * grid layout. Symmetric fade on all four edges (with double-blended corners).
 *
 * @param bandFrac Fraction of motif dimension to use as the crossfade band.
 *                 Must be in `(0, 0.5]`. Default 0.1 (10%).
 */
export function makeMotifSeamlessU32(
    inU32: Uint32Array, motifW: number, motifH: number,
    outU32: Uint32Array, bandFrac?: number
): void;


// -----------------------------------------------------------------------------
// Audit
// -----------------------------------------------------------------------------

export interface SeamlessScoreResult {
    /** RMS RGB discontinuity across the horizontal seam. Range [0, 1]. */
    horizontal: number;
    /** RMS RGB discontinuity across the vertical seam. Range [0, 1]. */
    vertical: number;
    /** Euclidean combination `sqrt(h² + v²) / sqrt(2)`. Range [0, 1]. */
    overall: number;
}

/**
 * Score how visible the seams would be if this motif were grid-tiled.
 * Lower is better. Alpha channel ignored.
 */
export function seamlessScore(
    motifU32: Uint32Array, motifW: number, motifH: number
): SeamlessScoreResult;


// -----------------------------------------------------------------------------
// ImageData wrapper — dispatches on `layout`
// -----------------------------------------------------------------------------

/**
 * `ImageData`-shaped convenience over the flat-array kernels. Dispatches on
 * `opts.layout`. Output dimensions must equal `(motif.width × tilesX,
 * motif.height × tilesY)` — throws `RangeError` otherwise.
 */
export function tileMotif(motif: ImageData, opts: TileMotifOptions, out: ImageData): void;
