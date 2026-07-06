// =============================================================================
// @zakkster/lite-patternforge  v1.0.0
// -----------------------------------------------------------------------------
// Zero-GC seamless-repeat pattern kernel. Grid, halfdrop, brick, mirror, and
// deterministic random-scatter layouts. Motif seam-blend pre-processor and
// pattern seamless-score audit. Composes with @zakkster/lite-hueforge (for
// colorway variants), @zakkster/lite-color-engine/remap (for recolor), and
// @zakkster/lite-gradient-studio (for seamless mesh backgrounds).
//
// Every kernel is zero-allocation on the hot path. RGBA-LE Uint32 pixel
// convention throughout; direct-blit compatible with Canvas ImageData on
// little-endian machines and byte-identical to the output format of
// @zakkster/lite-color-engine/remap.
//
// MIT (c) Zahary Shinikchiev <shinikchiev@yahoo.com>
// =============================================================================


// -----------------------------------------------------------------------------
// Private helpers
// -----------------------------------------------------------------------------

/** Validate the shared parameter surface of every tileMotif*U32 kernel. */
function _validateTileInputs(motifU32, motifW, motifH, outU32, tilesX, tilesY) {
    if (!(motifU32 instanceof Uint32Array)) {
        throw new TypeError('motifU32 must be a Uint32Array');
    }
    if (!(outU32 instanceof Uint32Array)) {
        throw new TypeError('outU32 must be a Uint32Array');
    }
    if (!Number.isInteger(motifW) || motifW <= 0) {
        throw new RangeError('motifW must be a positive integer');
    }
    if (!Number.isInteger(motifH) || motifH <= 0) {
        throw new RangeError('motifH must be a positive integer');
    }
    if (!Number.isInteger(tilesX) || tilesX <= 0) {
        throw new RangeError('tilesX must be a positive integer');
    }
    if (!Number.isInteger(tilesY) || tilesY <= 0) {
        throw new RangeError('tilesY must be a positive integer');
    }
    if (motifU32.length < motifW * motifH) {
        throw new RangeError('motifU32 length ' + motifU32.length +
            ' < required ' + (motifW * motifH));
    }
    const required = motifW * motifH * tilesX * tilesY;
    if (outU32.length < required) {
        throw new RangeError('outU32 length ' + outU32.length +
            ' < required ' + required);
    }
}

/**
 * Normalize offsetFrac to `[0, 1)`. `undefined` / `null` → 0.5 default.
 * Any finite number is accepted and wrapped modulo 1. Non-finite rejected.
 */
function _normalizeFrac(f) {
    if (f == null) return 0.5;
    if (!Number.isFinite(f)) {
        throw new RangeError('offsetFrac must be a finite number');
    }
    return ((f % 1) + 1) % 1;
}

/**
 * Deterministic 32-bit hash of three integer inputs. Used by the scatter
 * kernel to pick a per-tile transform variant from a seed. Zero-alloc,
 * branchless-ish, avalanche-good enough for tile placement (not a crypto
 * PRNG).
 */
function _tileHash(seed, tx, ty) {
    let h = (seed | 0) ^ 0x9E3779B1;
    h = Math.imul(h ^ (tx | 0), 0x85EBCA77);
    h = Math.imul(h ^ (ty | 0), 0xC2B2AE3D);
    h ^= h >>> 16;
    h = Math.imul(h, 0x27D4EB2F);
    h ^= h >>> 15;
    return h >>> 0;
}


// -----------------------------------------------------------------------------
// tileMotifU32 — GRID layout
// -----------------------------------------------------------------------------

/**
 * Tile a motif into a larger output buffer using grid layout (straight
 * repeat). Copies `motifW × motifH` source pixels into an output of
 * `(motifW × tilesX) × (motifH × tilesY)`.
 *
 * Zero allocation on the hot path.
 */
export function tileMotifU32(motifU32, motifW, motifH, outU32, tilesX, tilesY) {
    _validateTileInputs(motifU32, motifW, motifH, outU32, tilesX, tilesY);
    const outW = motifW * tilesX;
    for (let ty = 0; ty < tilesY; ty++) {
        for (let my = 0; my < motifH; my++) {
            const srcRowOff = my * motifW;
            const dstRowOff = (ty * motifH + my) * outW;
            for (let tx = 0; tx < tilesX; tx++) {
                const dstOff = dstRowOff + tx * motifW;
                for (let mx = 0; mx < motifW; mx++) {
                    outU32[dstOff + mx] = motifU32[srcRowOff + mx];
                }
            }
        }
    }
}


// -----------------------------------------------------------------------------
// tileMotifHalfdropU32 — HALFDROP layout
// -----------------------------------------------------------------------------

/**
 * Halfdrop repeat: every other tile column is offset vertically by
 * `motifH × offsetFrac` pixels (rounded, wrapped). Common in textile
 * design; hides straight vertical seams.
 *
 * offsetFrac defaults to 0.5 (canonical halfdrop). Any finite number
 * accepted and normalized modulo 1.
 *
 * Zero allocation on the hot path.
 */
export function tileMotifHalfdropU32(motifU32, motifW, motifH, outU32, tilesX, tilesY, offsetFrac) {
    _validateTileInputs(motifU32, motifW, motifH, outU32, tilesX, tilesY);
    const frac = _normalizeFrac(offsetFrac);
    const offY = (Math.round(motifH * frac) % motifH + motifH) % motifH;
    const outW = motifW * tilesX;

    for (let ty = 0; ty < tilesY; ty++) {
        for (let dy = 0; dy < motifH; dy++) {
            const outRowOff = (ty * motifH + dy) * outW;
            const srcRowEven = dy;
            const srcRowOdd = (dy - offY + motifH) % motifH;
            const srcOffEven = srcRowEven * motifW;
            const srcOffOdd = srcRowOdd * motifW;

            for (let tx = 0; tx < tilesX; tx++) {
                const dstOff = outRowOff + tx * motifW;
                const srcOff = (tx & 1) ? srcOffOdd : srcOffEven;
                for (let mx = 0; mx < motifW; mx++) {
                    outU32[dstOff + mx] = motifU32[srcOff + mx];
                }
            }
        }
    }
}


// -----------------------------------------------------------------------------
// tileMotifBrickU32 — BRICK layout
// -----------------------------------------------------------------------------

/**
 * Brick repeat: every other tile row-band is offset horizontally by
 * `motifW × offsetFrac` pixels (rounded, wrapped). Odd row-bands appear
 * shifted right (with wrap-around).
 *
 * offsetFrac defaults to 0.5. Any finite number accepted.
 *
 * Zero allocation on the hot path.
 */
export function tileMotifBrickU32(motifU32, motifW, motifH, outU32, tilesX, tilesY, offsetFrac) {
    _validateTileInputs(motifU32, motifW, motifH, outU32, tilesX, tilesY);
    const frac = _normalizeFrac(offsetFrac);
    const offX = (Math.round(motifW * frac) % motifW + motifW) % motifW;
    const outW = motifW * tilesX;

    for (let ty = 0; ty < tilesY; ty++) {
        const rowOffX = (ty & 1) ? offX : 0;
        for (let dy = 0; dy < motifH; dy++) {
            const outRowOff = (ty * motifH + dy) * outW;
            const srcRowOff = dy * motifW;

            if (rowOffX === 0) {
                for (let tx = 0; tx < tilesX; tx++) {
                    const dstOff = outRowOff + tx * motifW;
                    for (let mx = 0; mx < motifW; mx++) {
                        outU32[dstOff + mx] = motifU32[srcRowOff + mx];
                    }
                }
            } else {
                // Shift-right: dst[0, rowOffX) ← src[motifW-rowOffX, motifW),
                // dst[rowOffX, motifW) ← src[0, motifW-rowOffX).
                const tailLen = rowOffX;
                const headLen = motifW - rowOffX;
                const srcTailStart = motifW - rowOffX;
                for (let tx = 0; tx < tilesX; tx++) {
                    const dstOff = outRowOff + tx * motifW;
                    for (let mx = 0; mx < tailLen; mx++) {
                        outU32[dstOff + mx] = motifU32[srcRowOff + srcTailStart + mx];
                    }
                    for (let mx = 0; mx < headLen; mx++) {
                        outU32[dstOff + tailLen + mx] = motifU32[srcRowOff + mx];
                    }
                }
            }
        }
    }
}


// -----------------------------------------------------------------------------
// tileMotifMirrorXU32 — MIRROR-X (horizontal flip on odd tile columns)
// -----------------------------------------------------------------------------

/**
 * Mirror-X repeat: every other tile column is the motif flipped
 * horizontally. Produces the "book-match" pattern where adjacent tiles
 * are reflections of each other, so the seam between them contains
 * identical pixel columns twice — visually invisible.
 *
 * Excellent for photographic motifs that would otherwise show harsh
 * vertical seams.
 *
 * Zero allocation on the hot path.
 */
export function tileMotifMirrorXU32(motifU32, motifW, motifH, outU32, tilesX, tilesY) {
    _validateTileInputs(motifU32, motifW, motifH, outU32, tilesX, tilesY);
    const outW = motifW * tilesX;
    const lastCol = motifW - 1;

    for (let ty = 0; ty < tilesY; ty++) {
        for (let my = 0; my < motifH; my++) {
            const srcRowOff = my * motifW;
            const dstRowOff = (ty * motifH + my) * outW;
            for (let tx = 0; tx < tilesX; tx++) {
                const dstOff = dstRowOff + tx * motifW;
                if (tx & 1) {
                    // Flipped: dst col k ← src col (motifW - 1 - k)
                    for (let mx = 0; mx < motifW; mx++) {
                        outU32[dstOff + mx] = motifU32[srcRowOff + lastCol - mx];
                    }
                } else {
                    for (let mx = 0; mx < motifW; mx++) {
                        outU32[dstOff + mx] = motifU32[srcRowOff + mx];
                    }
                }
            }
        }
    }
}


// -----------------------------------------------------------------------------
// tileMotifMirrorYU32 — MIRROR-Y (vertical flip on odd tile rows)
// -----------------------------------------------------------------------------

/**
 * Mirror-Y repeat: every other tile row-band is the motif flipped
 * vertically. Book-match on the vertical axis; hides horizontal seams
 * the same way Mirror-X hides vertical ones.
 *
 * Zero allocation on the hot path.
 */
export function tileMotifMirrorYU32(motifU32, motifW, motifH, outU32, tilesX, tilesY) {
    _validateTileInputs(motifU32, motifW, motifH, outU32, tilesX, tilesY);
    const outW = motifW * tilesX;
    const lastRow = motifH - 1;

    for (let ty = 0; ty < tilesY; ty++) {
        const flipY = (ty & 1) !== 0;
        for (let my = 0; my < motifH; my++) {
            const srcRow = flipY ? (lastRow - my) : my;
            const srcRowOff = srcRow * motifW;
            const dstRowOff = (ty * motifH + my) * outW;
            for (let tx = 0; tx < tilesX; tx++) {
                const dstOff = dstRowOff + tx * motifW;
                for (let mx = 0; mx < motifW; mx++) {
                    outU32[dstOff + mx] = motifU32[srcRowOff + mx];
                }
            }
        }
    }
}


// -----------------------------------------------------------------------------
// tileMotifMirrorXYU32 — MIRROR-XY (kaleidoscopic 2×2 book-match)
// -----------------------------------------------------------------------------

/**
 * Kaleidoscopic 2×2 book-match: each 2×2 tile block reads as one motif
 * plus its H-flip, V-flip, and HV-flip variants. Both seams (vertical
 * between tile columns, horizontal between tile rows) are invisible.
 *
 * The most flexible layout for photographic and highly-directional motifs
 * — no wrap-around blending required.
 *
 * Zero allocation on the hot path.
 */
export function tileMotifMirrorXYU32(motifU32, motifW, motifH, outU32, tilesX, tilesY) {
    _validateTileInputs(motifU32, motifW, motifH, outU32, tilesX, tilesY);
    const outW = motifW * tilesX;
    const lastCol = motifW - 1;
    const lastRow = motifH - 1;

    for (let ty = 0; ty < tilesY; ty++) {
        const flipY = (ty & 1) !== 0;
        for (let my = 0; my < motifH; my++) {
            const srcRow = flipY ? (lastRow - my) : my;
            const srcRowOff = srcRow * motifW;
            const dstRowOff = (ty * motifH + my) * outW;
            for (let tx = 0; tx < tilesX; tx++) {
                const flipX = (tx & 1) !== 0;
                const dstOff = dstRowOff + tx * motifW;
                if (flipX) {
                    for (let mx = 0; mx < motifW; mx++) {
                        outU32[dstOff + mx] = motifU32[srcRowOff + lastCol - mx];
                    }
                } else {
                    for (let mx = 0; mx < motifW; mx++) {
                        outU32[dstOff + mx] = motifU32[srcRowOff + mx];
                    }
                }
            }
        }
    }
}


// -----------------------------------------------------------------------------
// tileMotifScatterU32 — deterministic random-scatter with rotation set
// -----------------------------------------------------------------------------

/**
 * Random-scatter with per-tile rotation and optional flip variants.
 * Placement is grid-aligned (each tile fills its own slot); the "random"
 * is the deterministic pick, per tile, of one transform variant from
 * `opts.rotations` × optional flipH × optional flipV.
 *
 * Deterministic: same `opts.seed` + same tile grid always produces the
 * same output. Suitable for A/B testing pattern variants and version
 * control.
 *
 * Rotations of 90° and 270° swap tile dimensions, so they require a
 * SQUARE motif. For non-square motifs, restrict `rotations` to `[0, 180]`.
 *
 * opts: { rotations?: number[], flipH?: boolean, flipV?: boolean, seed?: number }
 *   rotations: subset of [0, 90, 180, 270]. Default [0, 180]. Non-empty.
 *   flipH: if true, half the variants get horizontal flip. Default false.
 *   flipV: if true, half the variants get vertical flip. Default false.
 *   seed: any 32-bit-safe integer. Default 0.
 *
 * Zero allocation on the hot path (variant selection uses inline hash).
 */
export function tileMotifScatterU32(motifU32, motifW, motifH, outU32, tilesX, tilesY, opts) {
    _validateTileInputs(motifU32, motifW, motifH, outU32, tilesX, tilesY);
    if (opts == null) opts = _EMPTY_OPTS;

    // Rotations: validate + non-square check.
    let rotations = opts.rotations;
    if (rotations == null) rotations = _DEFAULT_ROTS;
    if (!Array.isArray(rotations) || rotations.length === 0) {
        throw new TypeError('opts.rotations must be a non-empty array of 0, 90, 180, 270');
    }
    let has90 = false;
    for (let i = 0; i < rotations.length; i++) {
        const r = rotations[i];
        if (r !== 0 && r !== 90 && r !== 180 && r !== 270) {
            throw new RangeError('opts.rotations may contain only 0, 90, 180, 270 (got ' + r + ')');
        }
        if (r === 90 || r === 270) has90 = true;
    }
    if (has90 && motifW !== motifH) {
        throw new RangeError('rotations 90° / 270° require a square motif (got ' +
            motifW + '×' + motifH + ')');
    }

    const flipH = opts.flipH === true;
    const flipV = opts.flipV === true;
    const seed = (opts.seed | 0);

    const nRot = rotations.length;
    const nFlipH = flipH ? 2 : 1;
    const nFlipV = flipV ? 2 : 1;
    const nVariants = nRot * nFlipH * nFlipV;

    const outW = motifW * tilesX;
    const lastCol = motifW - 1;
    const lastRow = motifH - 1;

    for (let ty = 0; ty < tilesY; ty++) {
        for (let tx = 0; tx < tilesX; tx++) {
            // Deterministic variant selection
            const variant = _tileHash(seed, tx, ty) % nVariants;
            const rotIdx = variant % nRot;
            const flipBits = (variant / nRot) | 0;
            const rotation = rotations[rotIdx];
            const doFlipH = flipH && ((flipBits & 1) !== 0);
            const doFlipV = flipV && (((flipBits >>> (flipH ? 1 : 0)) & 1) !== 0);

            // Copy this tile with transformation applied.
            const dstX0 = tx * motifW;
            const dstY0 = ty * motifH;
            for (let dy = 0; dy < motifH; dy++) {
                const dstOff = (dstY0 + dy) * outW + dstX0;
                for (let dx = 0; dx < motifW; dx++) {
                    // Inverse-transform: (dx, dy) in tile ← which source pixel?
                    // First undo flips (they conceptually happen "last" in the composed
                    // transform, so unwinding them first is the inverse order).
                    const ux = doFlipH ? (lastCol - dx) : dx;
                    const uy = doFlipV ? (lastRow - dy) : dy;
                    let sx, sy;
                    // Then undo rotation.
                    if (rotation === 0) {
                        sx = ux;              sy = uy;
                    } else if (rotation === 90) {
                        sx = uy;              sy = lastCol - ux;
                    } else if (rotation === 180) {
                        sx = lastCol - ux;    sy = lastRow - uy;
                    } else { // 270
                        sx = lastRow - uy;    sy = ux;
                    }
                    outU32[dstOff + dx] = motifU32[sy * motifW + sx];
                }
            }
        }
    }
}
const _EMPTY_OPTS = Object.freeze({});
const _DEFAULT_ROTS = Object.freeze([0, 180]);


// -----------------------------------------------------------------------------
// makeMotifSeamlessU32 — motif pre-processor (crossfade opposite edges)
// -----------------------------------------------------------------------------

/**
 * Cross-blend a motif's opposing edges so the result tiles seamlessly
 * with the grid layout. The right band fades toward the left edge over
 * `motifW × bandFrac` pixels; the bottom band fades toward the top edge
 * over `motifH × bandFrac` pixels. Both symmetric — at the exact seam
 * (`x = motifW - 1` vs `x = 0`) the output is a 50/50 blend of both
 * edges, so any grid tiling has no visible boundary.
 *
 * Best used before `tileMotifU32` when the source motif is photographic
 * or otherwise doesn't naturally wrap. The mirror kernels (Mirror-X,
 * Mirror-Y, Mirror-XY) achieve seamlessness a different way (reflection)
 * and don't need this pre-processor.
 *
 * bandFrac: (0, 0.5], fraction of motif dimension used for the crossfade.
 *           Default 0.1 (10% band). Larger bands are softer but blur more
 *           of the motif; smaller bands are sharper but less forgiving.
 *
 * Horizontal and vertical blending are applied sequentially; the four
 * corners get double-blended and can exhibit a slight asymmetry — this
 * is documented and acceptable for a v1.0 blender. Blend uses a smooth
 * cosine ease for perceptually linear fading.
 *
 * Zero allocation on the hot path. `inU32` is not modified; `outU32`
 * receives the seamless variant.
 */
export function makeMotifSeamlessU32(inU32, motifW, motifH, outU32, bandFrac) {
    _validateTileInputs(inU32, motifW, motifH, outU32, 1, 1);
    const frac = (bandFrac == null) ? 0.1 : bandFrac;
    if (!Number.isFinite(frac) || frac <= 0 || frac > 0.5) {
        throw new RangeError('bandFrac must be in (0, 0.5]');
    }
    const bandW = Math.max(1, Math.min(motifW >>> 1, Math.round(motifW * frac)));
    const bandH = Math.max(1, Math.min(motifH >>> 1, Math.round(motifH * frac)));
    const total = motifW * motifH;

    // Copy source → output as the starting point. Fast typed-array copy.
    // (Uint32Array.set is native memcpy; not a hot-path allocation.)
    outU32.set(inU32.subarray(0, total));

    // --- Horizontal seam blend ---
    // For the RIGHT band (x in [motifW - bandW, motifW)): fade toward the
    // MIRRORED position on the LEFT edge (col = motifW - 1 - x → 0..bandW-1).
    // Weight at outer edge = 0.5, tapering to 0 at inner band boundary.
    // Symmetric application on the LEFT band gives a perfect 50/50 at the seam.
    for (let y = 0; y < motifH; y++) {
        const rowOff = y * motifW;
        // Right band
        for (let i = 0; i < bandW; i++) {
            const x = motifW - bandW + i;
            const t = (bandW === 1) ? 1 : (i / (bandW - 1)); // 0..1
            const alpha = 0.5 * 0.5 * (1 - Math.cos(Math.PI * t)); // 0..0.5, cosine ease
            const oppositeX = motifW - 1 - x; // 0..bandW-1
            outU32[rowOff + x] = _blendU32(outU32[rowOff + x], inU32[rowOff + oppositeX], alpha);
        }
        // Left band (symmetric)
        for (let i = 0; i < bandW; i++) {
            const x = i;
            const t = (bandW === 1) ? 1 : (1 - i / (bandW - 1)); // 1..0
            const alpha = 0.5 * 0.5 * (1 - Math.cos(Math.PI * t));
            const oppositeX = motifW - 1 - x;
            outU32[rowOff + x] = _blendU32(outU32[rowOff + x], inU32[rowOff + oppositeX], alpha);
        }
    }

    // --- Vertical seam blend --- (same idea, other axis)
    for (let x = 0; x < motifW; x++) {
        // Bottom band
        for (let j = 0; j < bandH; j++) {
            const y = motifH - bandH + j;
            const t = (bandH === 1) ? 1 : (j / (bandH - 1));
            const alpha = 0.5 * 0.5 * (1 - Math.cos(Math.PI * t));
            const oppositeY = motifH - 1 - y;
            outU32[y * motifW + x] = _blendU32(outU32[y * motifW + x], inU32[oppositeY * motifW + x], alpha);
        }
        // Top band (symmetric)
        for (let j = 0; j < bandH; j++) {
            const y = j;
            const t = (bandH === 1) ? 1 : (1 - j / (bandH - 1));
            const alpha = 0.5 * 0.5 * (1 - Math.cos(Math.PI * t));
            const oppositeY = motifH - 1 - y;
            outU32[y * motifW + x] = _blendU32(outU32[y * motifW + x], inU32[oppositeY * motifW + x], alpha);
        }
    }
}

/** Zero-alloc RGBA-LE blend of two Uint32 pixels. inline-friendly. */
function _blendU32(a, b, alpha) {
    const inv = 1 - alpha;
    const aA = (a >>> 24) & 0xFF;
    const aB = (a >>> 16) & 0xFF;
    const aG = (a >>> 8)  & 0xFF;
    const aR =  a         & 0xFF;
    const bA = (b >>> 24) & 0xFF;
    const bB = (b >>> 16) & 0xFF;
    const bG = (b >>> 8)  & 0xFF;
    const bR =  b         & 0xFF;
    const R = (aR * inv + bR * alpha + 0.5) | 0;
    const G = (aG * inv + bG * alpha + 0.5) | 0;
    const B = (aB * inv + bB * alpha + 0.5) | 0;
    const A = (aA * inv + bA * alpha + 0.5) | 0;
    return (((A & 0xFF) << 24) | ((B & 0xFF) << 16) | ((G & 0xFF) << 8) | (R & 0xFF)) >>> 0;
}


// -----------------------------------------------------------------------------
// seamlessScore — audit whether a motif tiles cleanly under grid layout
// -----------------------------------------------------------------------------

/**
 * Analyze how visible the seams would be if this motif were tiled with
 * the grid layout. Returns three scores in `[0, 1]` where lower is
 * better (0 = perfectly seamless, 1 = maximum discontinuity):
 *
 *   horizontal: RMS ΔRGB across the horizontal seam
 *               (right edge column vs left edge column, position-matched)
 *   vertical:   RMS ΔRGB across the vertical seam (bottom row vs top row)
 *   overall:    Euclidean combination sqrt(h² + v²) / sqrt(2), also in [0, 1]
 *
 * A perfectly-seamless motif (already wrap-safe, or produced by
 * makeMotifSeamlessU32) will score near 0 on both axes. A photograph
 * without seam treatment typically scores > 0.15 on both.
 *
 * Rule of thumb (empirically calibrated on textile and photo motifs):
 *   < 0.02  : imperceptible
 *   0.02 – 0.05 : visible on close inspection
 *   0.05 – 0.15 : obvious seam
 *   > 0.15  : disruptive; needs seam blend or mirror layout
 *
 * Alpha channel is ignored. Zero allocation.
 */
export function seamlessScore(motifU32, motifW, motifH) {
    if (!(motifU32 instanceof Uint32Array)) {
        throw new TypeError('motifU32 must be a Uint32Array');
    }
    if (!Number.isInteger(motifW) || motifW <= 0) {
        throw new RangeError('motifW must be a positive integer');
    }
    if (!Number.isInteger(motifH) || motifH <= 0) {
        throw new RangeError('motifH must be a positive integer');
    }
    if (motifU32.length < motifW * motifH) {
        throw new RangeError('motifU32 length ' + motifU32.length +
            ' < required ' + (motifW * motifH));
    }

    // Horizontal seam: last column (x = motifW - 1) vs first column (x = 0)
    let sumH = 0;
    const lastCol = motifW - 1;
    for (let y = 0; y < motifH; y++) {
        const rowOff = y * motifW;
        const a = motifU32[rowOff + lastCol];
        const b = motifU32[rowOff];
        const dR = (a & 0xFF) - (b & 0xFF);
        const dG = ((a >>> 8) & 0xFF) - ((b >>> 8) & 0xFF);
        const dB = ((a >>> 16) & 0xFF) - ((b >>> 16) & 0xFF);
        sumH += dR * dR + dG * dG + dB * dB;
    }
    // Normalize: max possible SSE per pixel is 3 × 255² = 195,075; mean-square
    // over motifH pixels; RMS → sqrt(...) / 255 → [0, sqrt(3)] → /sqrt(3) → [0, 1]
    const meanSqH = sumH / motifH;
    const horizontal = Math.sqrt(meanSqH) / (255 * Math.sqrt(3));

    // Vertical seam: last row (y = motifH - 1) vs first row (y = 0)
    let sumV = 0;
    const lastRowOff = (motifH - 1) * motifW;
    for (let x = 0; x < motifW; x++) {
        const a = motifU32[lastRowOff + x];
        const b = motifU32[x];
        const dR = (a & 0xFF) - (b & 0xFF);
        const dG = ((a >>> 8) & 0xFF) - ((b >>> 8) & 0xFF);
        const dB = ((a >>> 16) & 0xFF) - ((b >>> 16) & 0xFF);
        sumV += dR * dR + dG * dG + dB * dB;
    }
    const meanSqV = sumV / motifW;
    const vertical = Math.sqrt(meanSqV) / (255 * Math.sqrt(3));

    const overall = Math.sqrt(horizontal * horizontal + vertical * vertical) / Math.SQRT2;
    return { horizontal, vertical, overall };
}


// -----------------------------------------------------------------------------
// tileMotif — ImageData wrapper (dispatches on `layout`)
// -----------------------------------------------------------------------------

/**
 * ImageData-shaped convenience over the flat-array kernels. Dispatches on
 * `opts.layout`. Available layouts:
 *   'grid'      (default)
 *   'halfdrop'  (opts.offsetFrac, default 0.5)
 *   'brick'     (opts.offsetFrac, default 0.5)
 *   'mirror-x'
 *   'mirror-y'
 *   'mirror-xy'
 *   'scatter'   (opts.rotations, opts.flipH, opts.flipV, opts.seed)
 *
 * Output dimensions must be exactly (motif.width × tilesX, motif.height × tilesY).
 */
export function tileMotif(motif, opts, out) {
    if (!motif || typeof motif.width !== 'number' || !motif.data) {
        throw new TypeError('motif must be an ImageData');
    }
    if (!out || typeof out.width !== 'number' || !out.data) {
        throw new TypeError('out must be an ImageData');
    }
    const tilesX = (opts && opts.tilesX != null) ? opts.tilesX : 1;
    const tilesY = (opts && opts.tilesY != null) ? opts.tilesY : 1;
    const layout = (opts && opts.layout) ? opts.layout : 'grid';
    if (out.width !== motif.width * tilesX || out.height !== motif.height * tilesY) {
        throw new RangeError('out dimensions must equal (motif.width × tilesX, motif.height × tilesY): ' +
            'expected ' + (motif.width * tilesX) + '×' + (motif.height * tilesY) +
            ', got ' + out.width + '×' + out.height);
    }
    const motifU32 = new Uint32Array(motif.data.buffer, motif.data.byteOffset, motif.data.byteLength / 4);
    const outU32 = new Uint32Array(out.data.buffer, out.data.byteOffset, out.data.byteLength / 4);
    const mW = motif.width, mH = motif.height;
    const offsetFrac = opts ? opts.offsetFrac : undefined;

    switch (layout) {
        case 'grid':
            tileMotifU32(motifU32, mW, mH, outU32, tilesX, tilesY);
            return;
        case 'halfdrop':
            tileMotifHalfdropU32(motifU32, mW, mH, outU32, tilesX, tilesY, offsetFrac);
            return;
        case 'brick':
            tileMotifBrickU32(motifU32, mW, mH, outU32, tilesX, tilesY, offsetFrac);
            return;
        case 'mirror-x':
            tileMotifMirrorXU32(motifU32, mW, mH, outU32, tilesX, tilesY);
            return;
        case 'mirror-y':
            tileMotifMirrorYU32(motifU32, mW, mH, outU32, tilesX, tilesY);
            return;
        case 'mirror-xy':
            tileMotifMirrorXYU32(motifU32, mW, mH, outU32, tilesX, tilesY);
            return;
        case 'scatter':
            tileMotifScatterU32(motifU32, mW, mH, outU32, tilesX, tilesY, opts);
            return;
        default:
            throw new Error("Unsupported layout '" + layout + "'. Available: " +
                "'grid', 'halfdrop', 'brick', 'mirror-x', 'mirror-y', 'mirror-xy', 'scatter'.");
    }
}


// -----------------------------------------------------------------------------
// LAYOUTS — frozen enum of layout string constants
// -----------------------------------------------------------------------------

/**
 * String constants for the layouts accepted by `tileMotif`. Use these
 * instead of raw strings for autocomplete and typo protection.
 */
export const LAYOUTS = Object.freeze({
    GRID:      'grid',
    HALFDROP:  'halfdrop',
    BRICK:     'brick',
    MIRROR_X:  'mirror-x',
    MIRROR_Y:  'mirror-y',
    MIRROR_XY: 'mirror-xy',
    SCATTER:   'scatter'
});
