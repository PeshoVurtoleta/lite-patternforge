import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    tileMotifU32,
    tileMotifHalfdropU32,
    tileMotifBrickU32,
    tileMotifMirrorXU32,
    tileMotifMirrorYU32,
    tileMotifMirrorXYU32,
    tileMotifScatterU32,
    makeMotifSeamlessU32,
    seamlessScore,
    tileMotif,
    LAYOUTS
} from '../Patternforge.js';


// -----------------------------------------------------------------------------
// LAYOUTS enum
// -----------------------------------------------------------------------------

test('LAYOUTS: exposes all v1.0 layouts and is frozen', () => {
    assert.equal(LAYOUTS.GRID, 'grid');
    assert.equal(LAYOUTS.HALFDROP, 'halfdrop');
    assert.equal(LAYOUTS.BRICK, 'brick');
    assert.equal(LAYOUTS.MIRROR_X, 'mirror-x');
    assert.equal(LAYOUTS.MIRROR_Y, 'mirror-y');
    assert.equal(LAYOUTS.MIRROR_XY, 'mirror-xy');
    assert.equal(LAYOUTS.SCATTER, 'scatter');
    assert.throws(() => { LAYOUTS.NEW = 'x'; });
});


// -----------------------------------------------------------------------------
// GRID (Session 1 coverage)
// -----------------------------------------------------------------------------

test('tileMotifU32: throws on non-Uint32Array inputs', () => {
    const out = new Uint32Array(16);
    assert.throws(() => tileMotifU32([1, 2, 3, 4], 2, 2, out, 2, 2), TypeError);
    assert.throws(() => tileMotifU32(new Uint32Array(4), 2, 2, [], 2, 2), TypeError);
});

test('tileMotifU32: throws on non-positive/integer dimensions', () => {
    const motif = new Uint32Array(4);
    const out = new Uint32Array(16);
    assert.throws(() => tileMotifU32(motif, 0, 2, out, 2, 2), RangeError);
    assert.throws(() => tileMotifU32(motif, 2, 2, out, 2.5, 2), RangeError);
});

test('tileMotifU32: throws on undersized motif or out', () => {
    assert.throws(() => tileMotifU32(new Uint32Array(3), 2, 2, new Uint32Array(16), 2, 2), RangeError);
    assert.throws(() => tileMotifU32(new Uint32Array(4), 2, 2, new Uint32Array(15), 2, 2), RangeError);
});

test('tileMotifU32: 1×1 tile is identity copy', () => {
    const motif = new Uint32Array([0x11, 0x22, 0x33, 0x44]);
    const out = new Uint32Array(4);
    tileMotifU32(motif, 2, 2, out, 1, 1);
    for (let i = 0; i < 4; i++) assert.equal(out[i], motif[i]);
});

test('tileMotifU32: 2×2 tile of 2×2 motif — pixel-exact', () => {
    const [A, B, C, D] = [0xAA, 0xBB, 0xCC, 0xDD];
    const motif = new Uint32Array([A, B, C, D]);
    const out = new Uint32Array(16);
    tileMotifU32(motif, 2, 2, out, 2, 2);
    const expected = [A, B, A, B,  C, D, C, D,  A, B, A, B,  C, D, C, D];
    for (let i = 0; i < 16; i++) assert.equal(out[i], expected[i], 'idx ' + i);
});

test('tileMotifU32: asymmetric grid 3×1 of 2×3 motif', () => {
    const motif = new Uint32Array([1, 2, 3, 4, 5, 6]);
    const out = new Uint32Array(18);
    tileMotifU32(motif, 2, 3, out, 3, 1);
    const expected = [1, 2, 1, 2, 1, 2,  3, 4, 3, 4, 3, 4,  5, 6, 5, 6, 5, 6];
    for (let i = 0; i < 18; i++) assert.equal(out[i], expected[i]);
});


// -----------------------------------------------------------------------------
// HALFDROP (Session 2 coverage)
// -----------------------------------------------------------------------------

test('tileMotifHalfdropU32: default 0.5 offset on 2×2 motif × 2×2 grid', () => {
    const [A, B, C, D] = [0xA, 0xB, 0xC, 0xD];
    const motif = new Uint32Array([A, B, C, D]);
    const out = new Uint32Array(16);
    tileMotifHalfdropU32(motif, 2, 2, out, 2, 2, 0.5);
    const expected = [A, B, C, D,  C, D, A, B,  A, B, C, D,  C, D, A, B];
    for (let i = 0; i < 16; i++) assert.equal(out[i], expected[i], 'idx ' + i);
});

test('tileMotifHalfdropU32: undefined offsetFrac defaults to 0.5', () => {
    const motif = new Uint32Array([1, 2, 3, 4]);
    const a = new Uint32Array(16), b = new Uint32Array(16);
    tileMotifHalfdropU32(motif, 2, 2, a, 2, 2);
    tileMotifHalfdropU32(motif, 2, 2, b, 2, 2, 0.5);
    for (let i = 0; i < 16; i++) assert.equal(a[i], b[i]);
});

test('tileMotifHalfdropU32: offsetFrac 0 falls back to grid', () => {
    const motif = new Uint32Array([1, 2, 3, 4]);
    const h = new Uint32Array(16), g = new Uint32Array(16);
    tileMotifHalfdropU32(motif, 2, 2, h, 2, 2, 0);
    tileMotifU32(motif, 2, 2, g, 2, 2);
    for (let i = 0; i < 16; i++) assert.equal(h[i], g[i]);
});

test('tileMotifHalfdropU32: offsetFrac wraps modulo 1 (1.5 ≡ 0.5)', () => {
    const motif = new Uint32Array([1, 2, 3, 4]);
    const a = new Uint32Array(16), b = new Uint32Array(16);
    tileMotifHalfdropU32(motif, 2, 2, a, 2, 2, 0.5);
    tileMotifHalfdropU32(motif, 2, 2, b, 2, 2, 1.5);
    for (let i = 0; i < 16; i++) assert.equal(a[i], b[i]);
});

test('tileMotifHalfdropU32: NaN / Infinity offsetFrac throws', () => {
    const motif = new Uint32Array(4);
    const out = new Uint32Array(16);
    assert.throws(() => tileMotifHalfdropU32(motif, 2, 2, out, 2, 2, NaN), RangeError);
    assert.throws(() => tileMotifHalfdropU32(motif, 2, 2, out, 2, 2, Infinity), RangeError);
});

test('tileMotifHalfdropU32: 4×4 motif × 2×2 grid — full pixel check', () => {
    const R = [
        [0x00, 0x01, 0x02, 0x03],
        [0x10, 0x11, 0x12, 0x13],
        [0x20, 0x21, 0x22, 0x23],
        [0x30, 0x31, 0x32, 0x33]
    ];
    const motif = new Uint32Array(16);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) motif[y * 4 + x] = R[y][x];
    const out = new Uint32Array(64);
    tileMotifHalfdropU32(motif, 4, 4, out, 2, 2, 0.5);
    const rowPattern = [[0, 2], [1, 3], [2, 0], [3, 1]];
    const expected = new Uint32Array(64);
    for (let ty = 0; ty < 2; ty++)
        for (let dy = 0; dy < 4; dy++) {
            const [eR, oR] = rowPattern[dy];
            const off = (ty * 4 + dy) * 8;
            for (let x = 0; x < 4; x++) expected[off + x]     = R[eR][x];
            for (let x = 0; x < 4; x++) expected[off + 4 + x] = R[oR][x];
        }
    for (let i = 0; i < 64; i++) assert.equal(out[i], expected[i], 'idx ' + i);
});


// -----------------------------------------------------------------------------
// BRICK (Session 2 coverage)
// -----------------------------------------------------------------------------

test('tileMotifBrickU32: default 0.5 offset — 2×2 motif × 2×2 grid', () => {
    const [A, B, C, D] = [0xA, 0xB, 0xC, 0xD];
    const motif = new Uint32Array([A, B, C, D]);
    const out = new Uint32Array(16);
    tileMotifBrickU32(motif, 2, 2, out, 2, 2, 0.5);
    const expected = [A, B, A, B,  C, D, C, D,  B, A, B, A,  D, C, D, C];
    for (let i = 0; i < 16; i++) assert.equal(out[i], expected[i], 'idx ' + i);
});

test('tileMotifBrickU32: offsetFrac 0 falls back to grid', () => {
    const motif = new Uint32Array([1, 2, 3, 4]);
    const b = new Uint32Array(16), g = new Uint32Array(16);
    tileMotifBrickU32(motif, 2, 2, b, 2, 2, 0);
    tileMotifU32(motif, 2, 2, g, 2, 2);
    for (let i = 0; i < 16; i++) assert.equal(b[i], g[i]);
});

test('tileMotifBrickU32: 6-column motif with 1/3 offset — shift-right verified', () => {
    const motif = new Uint32Array([0, 1, 2, 3, 4, 5,   10, 11, 12, 13, 14, 15]);
    const out = new Uint32Array(24);
    tileMotifBrickU32(motif, 6, 2, out, 1, 2, 1 / 3);
    const expected = [
        0, 1, 2, 3, 4, 5,
        10, 11, 12, 13, 14, 15,
        4, 5, 0, 1, 2, 3,           // motif row 0 shifted right by 2
        14, 15, 10, 11, 12, 13
    ];
    for (let i = 0; i < 24; i++) assert.equal(out[i], expected[i], 'idx ' + i);
});


// -----------------------------------------------------------------------------
// MIRROR-X (Session 3)
// -----------------------------------------------------------------------------

test('tileMotifMirrorXU32: 2×2 motif × 2×1 grid — odd column is H-flipped', () => {
    const [A, B, C, D] = [0xA, 0xB, 0xC, 0xD];
    const motif = new Uint32Array([A, B, C, D]);
    const out = new Uint32Array(8);
    tileMotifMirrorXU32(motif, 2, 2, out, 2, 1);
    // Tile 0: [A B / C D]. Tile 1 (H-flipped): [B A / D C].
    const expected = [A, B, B, A,   C, D, D, C];
    for (let i = 0; i < 8; i++) assert.equal(out[i], expected[i], 'idx ' + i);
});

test('tileMotifMirrorXU32: adjacent tile columns share their inner column (invisible seam)', () => {
    // For any motif, the last column of tile 0 must equal the first column of tile 1
    // (because tile 1 is the H-flip: its first col comes from motif's last col).
    const motif = new Uint32Array([11, 22, 33, 44,  55, 66, 77, 88]);
    const out = new Uint32Array(8 * 4);
    tileMotifMirrorXU32(motif, 4, 2, out, 2, 1);
    // Row 0 of output: [motif[0..3], reverse of motif[0..3]] = [11,22,33,44, 44,33,22,11]
    // Column 3 (last of tile 0) = 44. Column 4 (first of tile 1) = 44. Seam invisible.
    assert.equal(out[3], out[4]);
    assert.equal(out[8 + 3], out[8 + 4]);
});


// -----------------------------------------------------------------------------
// MIRROR-Y (Session 3)
// -----------------------------------------------------------------------------

test('tileMotifMirrorYU32: 2×2 motif × 1×2 grid — odd row-band is V-flipped', () => {
    const [A, B, C, D] = [0xA, 0xB, 0xC, 0xD];
    const motif = new Uint32Array([A, B, C, D]);
    const out = new Uint32Array(8);
    tileMotifMirrorYU32(motif, 2, 2, out, 1, 2);
    // Row-band 0: [A B / C D]. Row-band 1 (V-flipped): [C D / A B].
    const expected = [A, B,  C, D,  C, D,  A, B];
    for (let i = 0; i < 8; i++) assert.equal(out[i], expected[i], 'idx ' + i);
});


// -----------------------------------------------------------------------------
// MIRROR-XY (Session 3)
// -----------------------------------------------------------------------------

test('tileMotifMirrorXYU32: 2×2 motif × 2×2 grid — kaleidoscopic 4-way', () => {
    const [A, B, C, D] = [0xA, 0xB, 0xC, 0xD];
    const motif = new Uint32Array([A, B, C, D]);
    const out = new Uint32Array(16);
    tileMotifMirrorXYU32(motif, 2, 2, out, 2, 2);
    // ty=0: row-band 0. tx=0 → [A B / C D]. tx=1 (H-flip) → [B A / D C].
    //   Row 0: [A B B A]. Row 1: [C D D C].
    // ty=1: row-band 1 (V-flipped). tx=0 → [C D / A B]. tx=1 (H-flip of V-flip) → [D C / B A].
    //   Row 2: [C D D C]. Row 3: [A B B A].
    const expected = [
        A, B, B, A,
        C, D, D, C,
        C, D, D, C,
        A, B, B, A
    ];
    for (let i = 0; i < 16; i++) assert.equal(out[i], expected[i], 'idx ' + i);
});

test('tileMotifMirrorXYU32: 2×2 block corners are the same pixel (kaleidoscope contract)', () => {
    // In a proper 4-way kaleidoscope, the four tile corners meeting at the
    // 2×2 block center must all be the SAME pixel (source[motifW-1, motifH-1]).
    const motif = new Uint32Array([11, 22, 33, 44,   55, 66, 77, 88,
                                     99, 0xAA, 0xBB, 0xCC,  0xDD, 0xEE, 0xFF, 0x100]);
    const out = new Uint32Array(8 * 8);
    tileMotifMirrorXYU32(motif, 4, 4, out, 2, 2);
    // Center is at (4, 4) in output: 8-wide grid, so pixels (3, 3), (4, 3), (3, 4), (4, 4)
    // meet at the center. All should equal motif[3, 3] = motif[15] = 0x100.
    const centerVal = motif[15];
    assert.equal(out[3 * 8 + 3], centerVal);
    assert.equal(out[3 * 8 + 4], centerVal);
    assert.equal(out[4 * 8 + 3], centerVal);
    assert.equal(out[4 * 8 + 4], centerVal);
});


// -----------------------------------------------------------------------------
// SCATTER (Session 4)
// -----------------------------------------------------------------------------

test('tileMotifScatterU32: deterministic — same seed gives same output', () => {
    const motif = new Uint32Array([1, 2, 3, 4, 5, 6, 7, 8, 9]);   // 3×3 square
    const a = new Uint32Array(9 * 9), b = new Uint32Array(9 * 9);
    const opts = { rotations: [0, 90, 180, 270], seed: 42 };
    tileMotifScatterU32(motif, 3, 3, a, 3, 3, opts);
    tileMotifScatterU32(motif, 3, 3, b, 3, 3, opts);
    for (let i = 0; i < a.length; i++) assert.equal(a[i], b[i], 'determinism failed at idx ' + i);
});

test('tileMotifScatterU32: different seeds produce different output', () => {
    const motif = new Uint32Array([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const a = new Uint32Array(81), b = new Uint32Array(81);
    tileMotifScatterU32(motif, 3, 3, a, 3, 3, { rotations: [0, 90, 180, 270], seed: 1 });
    tileMotifScatterU32(motif, 3, 3, b, 3, 3, { rotations: [0, 90, 180, 270], seed: 999 });
    let differs = false;
    for (let i = 0; i < 81; i++) if (a[i] !== b[i]) { differs = true; break; }
    assert.ok(differs, 'different seeds should produce different scatters');
});

test('tileMotifScatterU32: rotations=[0] is identity — same as grid', () => {
    const motif = new Uint32Array([1, 2, 3, 4]);
    const s = new Uint32Array(16), g = new Uint32Array(16);
    tileMotifScatterU32(motif, 2, 2, s, 2, 2, { rotations: [0], seed: 42 });
    tileMotifU32(motif, 2, 2, g, 2, 2);
    for (let i = 0; i < 16; i++) assert.equal(s[i], g[i], 'idx ' + i);
});

test('tileMotifScatterU32: 90° / 270° rotation on non-square motif throws', () => {
    const motif = new Uint32Array(6);   // 3×2 non-square
    const out = new Uint32Array(24);
    assert.throws(() =>
        tileMotifScatterU32(motif, 3, 2, out, 2, 2, { rotations: [0, 90] }), /square/);
    assert.throws(() =>
        tileMotifScatterU32(motif, 3, 2, out, 2, 2, { rotations: [270] }), /square/);
});

test('tileMotifScatterU32: 90° / 270° on square motif is valid', () => {
    const motif = new Uint32Array([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const out = new Uint32Array(81);
    assert.doesNotThrow(() =>
        tileMotifScatterU32(motif, 3, 3, out, 3, 3, { rotations: [0, 90, 180, 270] }));
});

test('tileMotifScatterU32: rotation 180 produces expected transform', () => {
    // Use rotations=[180] to force every tile to be 180° rotated.
    const motif = new Uint32Array([1, 2, 3, 4, 5, 6, 7, 8, 9]);   // 3×3
    const out = new Uint32Array(9);
    tileMotifScatterU32(motif, 3, 3, out, 1, 1, { rotations: [180] });
    // 180°: each dst pixel (dx, dy) comes from src (2 - dx, 2 - dy).
    // dst(0,0) ← src(2,2) = 9. dst(2,2) ← src(0,0) = 1.
    const expected = [9, 8, 7,   6, 5, 4,   3, 2, 1];
    for (let i = 0; i < 9; i++) assert.equal(out[i], expected[i], 'idx ' + i);
});

test('tileMotifScatterU32: invalid rotation angle throws', () => {
    const motif = new Uint32Array(9);
    const out = new Uint32Array(9);
    assert.throws(() => tileMotifScatterU32(motif, 3, 3, out, 1, 1, { rotations: [45] }), RangeError);
    assert.throws(() => tileMotifScatterU32(motif, 3, 3, out, 1, 1, { rotations: [] }), TypeError);
});

test('tileMotifScatterU32: default opts (undefined) uses [0, 180]', () => {
    const motif = new Uint32Array([1, 2, 3, 4]);   // 2×2
    const out = new Uint32Array(16);
    // Default rotations [0, 180] work on any motif (no dim swap).
    assert.doesNotThrow(() => tileMotifScatterU32(motif, 2, 2, out, 2, 2, undefined));
});


// -----------------------------------------------------------------------------
// makeMotifSeamlessU32 (Session 5)
// -----------------------------------------------------------------------------

test('makeMotifSeamlessU32: reduces seamlessScore vs original', () => {
    // Create a motif with a genuinely mismatched edge: left half red, right half blue.
    // Grid-tiled, this shows a harsh vertical seam.
    const W = 32, H = 32;
    const motif = new Uint32Array(W * H);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            // Left half: red opaque (R=255, alpha=255) → 0xFF0000FF (RGBA-LE)
            // Right half: blue opaque (B=255, alpha=255) → 0xFFFF0000
            motif[y * W + x] = x < W / 2 ? 0xFF0000FF : 0xFFFF0000;
        }
    }
    const before = seamlessScore(motif, W, H);
    // The motif is uniform vertically (all rows identical), so top-bottom seam
    // is already perfect. The horizontal seam has red-vs-blue mismatch = large.
    assert.ok(before.horizontal > 0.15, 'setup: horizontal score should be > 0.15 (harsh seam)');

    const smooth = new Uint32Array(W * H);
    makeMotifSeamlessU32(motif, W, H, smooth, 0.25);
    const after = seamlessScore(smooth, W, H);
    assert.ok(after.horizontal < before.horizontal,
        'seam blend should reduce horizontal score (' + before.horizontal.toFixed(3) +
        ' → ' + after.horizontal.toFixed(3) + ')');
});

test('makeMotifSeamlessU32: bandFrac out of (0, 0.5] throws', () => {
    const motif = new Uint32Array(16);
    const out = new Uint32Array(16);
    assert.throws(() => makeMotifSeamlessU32(motif, 4, 4, out, 0), RangeError);
    assert.throws(() => makeMotifSeamlessU32(motif, 4, 4, out, 0.6), RangeError);
    assert.throws(() => makeMotifSeamlessU32(motif, 4, 4, out, -0.1), RangeError);
    assert.throws(() => makeMotifSeamlessU32(motif, 4, 4, out, NaN), RangeError);
});

test('makeMotifSeamlessU32: bandFrac defaults to 0.1', () => {
    const motif = new Uint32Array(16);
    for (let i = 0; i < 16; i++) motif[i] = (i * 0x10101010) >>> 0;
    const a = new Uint32Array(16), b = new Uint32Array(16);
    makeMotifSeamlessU32(motif, 4, 4, a, 0.1);
    makeMotifSeamlessU32(motif, 4, 4, b);   // default
    for (let i = 0; i < 16; i++) assert.equal(a[i], b[i]);
});

test('makeMotifSeamlessU32: interior pixels (outside bands) unchanged', () => {
    // With bandFrac=0.1 on 20×20, band = round(20*0.1) = 2 pixels each side.
    // Interior columns [2, 17] and rows [2, 17] should be untouched.
    const W = 20, H = 20;
    const motif = new Uint32Array(W * H);
    for (let i = 0; i < W * H; i++) motif[i] = (i + 1) >>> 0;
    const out = new Uint32Array(W * H);
    makeMotifSeamlessU32(motif, W, H, out, 0.1);
    // Sample an interior pixel — should equal source.
    const iCenter = 10 * W + 10;
    assert.equal(out[iCenter], motif[iCenter]);
});


// -----------------------------------------------------------------------------
// seamlessScore (Session 6)
// -----------------------------------------------------------------------------

test('seamlessScore: uniform motif scores 0 on both axes', () => {
    const motif = new Uint32Array(64);
    motif.fill(0xFF7788AA);
    const s = seamlessScore(motif, 8, 8);
    assert.equal(s.horizontal, 0);
    assert.equal(s.vertical, 0);
    assert.equal(s.overall, 0);
});

test('seamlessScore: red-vs-blue vertical seam scores high on horizontal axis', () => {
    // Motif: left half red, right half blue → grid tiling produces harsh vertical seam
    const W = 16, H = 16;
    const motif = new Uint32Array(W * H);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            motif[y * W + x] = x < W / 2 ? 0xFF0000FF : 0xFFFF0000;
        }
    }
    const s = seamlessScore(motif, W, H);
    assert.ok(s.horizontal > 0.4, 'horizontal seam should be very high (got ' + s.horizontal + ')');
    assert.equal(s.vertical, 0, 'vertical seam should be perfect');
});

test('seamlessScore: perfect wrap-safe gradient (left = right) scores 0 horizontal', () => {
    const W = 8, H = 8;
    const motif = new Uint32Array(W * H);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            // Wrap-safe: source(0) == source(W-1)... force it by making cyclic gradient
            const t = (x / W) * 2 * Math.PI;
            const grey = (128 + 127 * Math.sin(t)) | 0;
            motif[y * W + x] = ((0xFF << 24) | (grey << 16) | (grey << 8) | grey) >>> 0;
        }
    }
    // Force the last column to equal the first column exactly (fix rounding drift)
    for (let y = 0; y < H; y++) motif[y * W + (W - 1)] = motif[y * W];
    const s = seamlessScore(motif, W, H);
    assert.equal(s.horizontal, 0);
});

test('seamlessScore: overall score respects Euclidean combination', () => {
    // Manually verify: if h and v are both 0.5, overall = sqrt(0.5² + 0.5²) / sqrt(2) = 0.5.
    // Symmetric red-vs-blue in both axes should give roughly equal h and v.
    const W = 16, H = 16;
    const motif = new Uint32Array(W * H);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            // Quadrant coloring: top-left red, elsewhere blue
            motif[y * W + x] = (x < W / 2 && y < H / 2) ? 0xFF0000FF : 0xFFFF0000;
        }
    }
    const s = seamlessScore(motif, W, H);
    // Symmetric seams, so h ≈ v; overall should be roughly sqrt(2 h²) / sqrt(2) = h.
    // We don't need exact equality — just verify overall is in a plausible range.
    assert.ok(s.overall > 0 && s.overall <= 1);
    const expected = Math.sqrt(s.horizontal * s.horizontal + s.vertical * s.vertical) / Math.SQRT2;
    assert.ok(Math.abs(s.overall - expected) < 1e-9);
});

test('seamlessScore: throws on invalid inputs', () => {
    assert.throws(() => seamlessScore([1, 2], 1, 2), TypeError);
    assert.throws(() => seamlessScore(new Uint32Array(4), 0, 2), RangeError);
    assert.throws(() => seamlessScore(new Uint32Array(2), 4, 4), RangeError);  // undersized
});


// -----------------------------------------------------------------------------
// tileMotif — wrapper dispatch
// -----------------------------------------------------------------------------

function mockImageData(w, h, fill) {
    const data = new Uint8ClampedArray(w * h * 4);
    if (fill !== undefined) for (let i = 0; i < data.length; i++) data[i] = fill;
    return { width: w, height: h, data };
}

test('tileMotif: dispatches to all v1.0 layouts without throwing', () => {
    const motif = mockImageData(4, 4, 0xAB);
    const out = mockImageData(8, 8);
    // Square motif so scatter with all rotations works
    for (const layout of ['grid', 'halfdrop', 'brick', 'mirror-x', 'mirror-y', 'mirror-xy']) {
        assert.doesNotThrow(() => tileMotif(motif, { tilesX: 2, tilesY: 2, layout }, out));
    }
    assert.doesNotThrow(() =>
        tileMotif(motif, { tilesX: 2, tilesY: 2, layout: 'scatter', rotations: [0, 90, 180, 270], seed: 7 }, out));
});

test('tileMotif: throws on unknown layout', () => {
    const motif = mockImageData(2, 2), out = mockImageData(4, 4);
    assert.throws(() => tileMotif(motif, { tilesX: 2, tilesY: 2, layout: 'nonsense' }, out));
});

test('tileMotif: throws on dimension mismatch', () => {
    const motif = mockImageData(2, 2);
    const wrong = mockImageData(4, 6);
    assert.throws(() => tileMotif(motif, { tilesX: 2, tilesY: 2 }, wrong), RangeError);
});


// -----------------------------------------------------------------------------
// Realistic zero-alloc heuristic across all layouts
// -----------------------------------------------------------------------------

test('all layouts: run at realistic scale (128² motif × 4×4 grid × 20 iters)', () => {
    const N = 128;
    const motif = new Uint32Array(N * N);
    for (let i = 0; i < motif.length; i++) motif[i] = (i * 0x9E3779B1) >>> 0;
    const out = new Uint32Array(4 * N * 4 * N);
    for (let i = 0; i < 20; i++) {
        tileMotifU32(motif, N, N, out, 4, 4);
        tileMotifHalfdropU32(motif, N, N, out, 4, 4, 0.5);
        tileMotifBrickU32(motif, N, N, out, 4, 4, 0.5);
        tileMotifMirrorXU32(motif, N, N, out, 4, 4);
        tileMotifMirrorYU32(motif, N, N, out, 4, 4);
        tileMotifMirrorXYU32(motif, N, N, out, 4, 4);
        tileMotifScatterU32(motif, N, N, out, 4, 4, { rotations: [0, 90, 180, 270], seed: 1 });
    }
    // Sanity: last write left some non-zero content
    assert.ok(out[0] !== 0 || out[1] !== 0);
});
