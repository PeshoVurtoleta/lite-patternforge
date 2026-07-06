# Changelog

All notable changes to `@zakkster/lite-patternforge` will be documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] — 2026-07-XX

Initial stable release. Complete pattern-authoring kernel: seven layouts,
motif seam-blend pre-processor, seamless-score audit.

### Added

#### Layout kernels (flat-array primitives, zero-alloc hot path)

- **`tileMotifU32(motifU32, motifW, motifH, outU32, tilesX, tilesY)`** —
  Grid layout (straight repeat). Row-by-row cache-friendly copy loop.
- **`tileMotifHalfdropU32(...)`** — Halfdrop layout: alternating tile
  columns offset vertically by `motifH × offsetFrac` pixels. Common in
  textile design; hides straight vertical seams.
- **`tileMotifBrickU32(...)`** — Brick layout: alternating tile row-bands
  offset horizontally by `motifW × offsetFrac` pixels, shifted right with
  wrap-around. Classic masonry pattern.
- **`tileMotifMirrorXU32(...)`** — H-flip on alternating tile columns.
  Book-match pattern; adjacent columns are reflections, hiding vertical
  seams.
- **`tileMotifMirrorYU32(...)`** — V-flip on alternating tile row-bands.
  Book-match on the horizontal axis.
- **`tileMotifMirrorXYU32(...)`** — Kaleidoscopic 2×2 book-match. Each 2×2
  tile block reads as motif + H-flip + V-flip + HV-flip. Both seams
  invisible; most forgiving for photographic motifs.
- **`tileMotifScatterU32(motifU32, motifW, motifH, outU32, tilesX, tilesY, opts?)`** —
  Deterministic random-scatter with per-tile rotation from
  `opts.rotations` × optional `flipH` × optional `flipV`. Seeded PRNG
  guarantees same-seed reproducibility across machines. Rotations of 90°
  and 270° require a square motif (dimension swap constraint).

#### Wrapper

- **`tileMotif(motif, opts, out)`** — `ImageData`-shaped convenience over
  the seven flat-array kernels. Dispatches on `opts.layout`. Strict
  output-size contract: throws `RangeError` if `out.width !== motif.width
  × tilesX` or `out.height !== motif.height × tilesY`.
- **`LAYOUTS`** — frozen enum of layout string constants:
  `{ GRID, HALFDROP, BRICK, MIRROR_X, MIRROR_Y, MIRROR_XY, SCATTER }`.

#### Motif pre-processor

- **`makeMotifSeamlessU32(inU32, motifW, motifH, outU32, bandFrac?)`** —
  Cross-blend a motif's opposing edges so it grid-tiles without visible
  seams. Cosine-eased, symmetric on all four edges. Default `bandFrac =
  0.1` (10% band). At the exact seam positions, output is a 50/50 blend
  of both edges.

#### Audit

- **`seamlessScore(motifU32, motifW, motifH)`** — Returns `{ horizontal,
  vertical, overall }` in `[0, 1]` where lower is better. Empirically
  calibrated thresholds: `< 0.02` imperceptible; `0.02-0.05` visible on
  close inspection; `0.05-0.15` obvious; `> 0.15` disruptive.

### Design decisions

- **RGBA-LE `Uint32` pixel convention throughout.** Byte-identical to
  Canvas `ImageData` on little-endian machines and to the output format
  of `@zakkster/lite-color-engine/remap`. Direct-blit compatible,
  zero-copy composition.
- **Single-file ESM.** Matches the rest of the ecosystem. No sub-exports
  in v1.0; if the surface swells, `/layouts` and `/seamcheck` sub-exports
  can be carved without breaking anything.
- **Flat-array primitives are the real API.** The `ImageData` wrapper
  (`tileMotif`) is a convenience layer over the zero-GC kernels.
  Real-time preview scrubbing skips the wrapper.
- **Zero allocation on every hot path.** Verified by a realistic-scale
  test (128² motif × 4×4 grid × 20 iters across all seven kernels).
- **Strict output-size contract.** `tileMotif` throws on dimension
  mismatch rather than silently truncating — silent truncation is the
  enemy of deterministic graphics tools.
- **`offsetFrac` wraps modulo 1.** `1.5 ≡ 0.5`, `-0.25 ≡ 0.75`. Any
  finite number accepted; only `NaN` and `Infinity` throw.
- **Rotations at 90° increments only.** Arbitrary rotations require
  pixel resampling — out of scope for a zero-GC kernel. 90° / 270°
  require square motifs (documented, enforced with `RangeError`).
- **Scatter is grid-aligned deterministic.** Each tile picks one of `N =
  rotations × flipVariants` transforms from a seeded hash of `(seed, tx,
  ty)`. Same seed + same grid = same output, on any machine, forever.

### Tests

**42 deterministic tests, all pass.** Ships tests for:
- Every kernel's input validation surface (TypeError / RangeError paths)
- Pixel-exact correctness on small motifs (2×2, 3×3, 4×4) with expected
  outputs computed by hand
- Asymmetric grid shapes to catch axis-swap bugs
- Halfdrop's between-tile offset semantics (full 4×4-motif 2×2-grid check)
- Brick's shift direction with `motifW = 6, offsetFrac = 1/3` — the case
  that breaks left/right symmetry and would have hidden a direction bug
- Mirror layouts' invisible-seam property (adjacent pixels across a
  mirrored seam must match)
- Mirror-XY's kaleidoscopic corner-meeting contract
- Scatter determinism, non-determinism, and dimension-swap rejection
- `makeMotifSeamlessU32` reducing `seamlessScore.horizontal` on a hard
  red/blue seam
- `seamlessScore` returning 0 on uniform motifs and cyclic gradients
- Realistic-scale zero-allocation heuristic across all seven kernels

### Not yet in this release

Some capabilities are deliberately out of scope for v1.0 and will be
considered for later minor versions:

- **Sub-exports** (`/layouts`, `/audit`). Flat single-file keeps
  cognitive overhead low for v1.0. If the API surface grows past ~1000
  lines or tree-shaking becomes a real concern, sub-exports get carved.
- **Arbitrary rotation angles** (needs pixel resampling; would violate
  zero-alloc).
- **Free-position scatter** (tiles at arbitrary non-grid-aligned
  positions). Grid-aligned scatter covers the deterministic-authoring
  use case; free scatter needs collision handling and hole management
  that's a design project of its own.
- **Aperiodic tilings** (Penrose, Wang tiles, etc.). Fascinating and
  probably a separate library.

### Composability

Designed to compose with the rest of the `@zakkster` stack via
zero-copy typed-array pipelines:

- **`@zakkster/lite-hueforge`** — extract palette from motif, generate
  CVD-safe colorway variants, then Patternforge tiles it.
- **`@zakkster/lite-color-engine/remap`** — tile once with Patternforge,
  then recolor to each palette variant via `remapPixelsToPalette`.
- **`@zakkster/lite-gradient-studio`** — mesh backgrounds under
  Patternforge motifs.
- **`@zakkster/lite-signal`** — drive real-time preview scrubbing
  reactively.

### License

MIT © Zahary Shinikchiev &lt;shinikchiev@yahoo.com&gt;.
