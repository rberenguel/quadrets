# Quadrets

A multi-floor, 3D cel-shaded virtual museum for pixel art built with vanilla JS, HTML, CSS, and Three.js (plus WebXR support for Meta Quest 2).

This document is written so either a human or a future coding agent with zero prior context can cleanly add artworks, attach studies, revisit motifs, expand rooms, or build new wings without breaking geometry or collisions.

---

## File Structure

- `index.html` — Entry page, Three.js ES module importmap (`three@0.170.0`), HUD markup.
- `style.css` — Stark white/black editorial UI styling, full-screen artwork inspection modal, mid-grey blur transition veil.
- `manifest.json` — PWA metadata.
- `art/` — Source pixel art PNGs (`1×1` exports or integer-upscaled exports).
- `data/artworks.js` — **Single source of truth for the art catalog** (titles, dates, dimensions, colors, time spent, medium, display size, frame style, chronological `order`, notes).
- `data/museum.js` — **Single source of truth for the building architecture** (floors, rooms, bounds, doorways, windows, entrance placards, artwork placements, benches, staircase).
- `js/textures.js` — Procedural cel-shading gradient map, crisp floor tile texture, entrance placards, artwork plaques, doorway signs, and integer pre-upscaling pixel-art loader.
- `js/scene.js` — Builds the entire 3D museum from `ROOMS`, `STAIRCASE`, and `ARTWORKS`, plus the cel-shaded botanical courtyard and Day/Dusk sky.
- `js/app.js` — Navigation (mouse click-to-walk, scroll wheel, click-and-drag look, WASD, mobile D-pad, WebXR VR), collisions, benches, chronological tour, floorplan mini-map, and inspect modals.

---

## Coordinate System & Architectural Rules

- **Units**: `1 Three.js unit = 1 meter`.
- **Axes**:
  - `+X` = East, `-X` = West
  - `+Z` = South, `-Z` = North
  - `+Y` = Up (`Floor 0 = 0.0m`, `Floor 1 = 6.0m`, `FLOOR_HEIGHT = 6.0`)
- **Walls**: Referenced as `'N'` (`zMin`), `'S'` (`zMax`), `'W'` (`xMin`), `'E'` (`xMax`).
- **`offset` along a wall**: Measured in meters from the **midpoint** of that wall along its tangent:
  - For `'N'` and `'S'` walls: negative = West (`-X`), positive = East (`+X`).
  - For `'W'` and `'E'` walls: negative = North (`-Z`), positive = South (`+Z`).
- **Wall thickness (`INSET = 0.14m`)**: Each room builds its walls `0.14m` *inward* from its `bounds`. Two adjacent rooms that share a boundary coordinate (e.g. `xMax: -5` and `xMin: -5`) meet cleanly with a `0.28m` combined wall and zero z-fighting.
- **Double-height spaces**: If a room on Floor 0 spans into Floor 1 (like `atrium`), use `wallHeightOverrides` and `upperCutouts` with `FLOOR_HEIGHT - 0.12` so the lower wall stops cleanly beneath the Floor 1 slab (preventing doorway threshold z-fighting).

---

## Current Floorplan Map (Bounds Reference)

### Floor 0 (`y = 0.0m`)
| Room ID | # | Name | `xMin..xMax` | `zMin..zMax` | Ceiling | Connects To |
| --- | --- | --- | --- | --- | --- | --- |
| `atrium` | `0` | Grand Atrium | `-5 .. 5` | `-6 .. 10.5` | `11.6m` (skylight) | `first-steps` (W), `museum-vibes` (N), `cat-room` (E), Stairs → `upper-hall` |
| `first-steps` | `I` | First Steps & Light | `-14 .. -5` | `-5 .. 5` | `5.4m` | `atrium` (E), `circular-things` (N) |
| `museum-vibes` | `II` | Museum Vibes | `-5 .. 5` | `-16 .. -6` | `5.4m` | `atrium` (S), `circular-things` (W) |
| `circular-things` | `III` | The Circular Things | `-14 .. -5` | `-15 .. -5` | `5.4m` | `first-steps` (S), `museum-vibes` (E) |
| `cat-room` | `IV` | The Cat Room | `5 .. 13` | `2 .. 10` | `5.4m` | `atrium` (W) |

### Floor 1 (`y = 6.0m`)
| Room ID | # | Name | `xMin..xMax` | `zMin..zMax` | Ceiling | Connects To |
| --- | --- | --- | --- | --- | --- | --- |
| `upper-hall` | `U` | Upper Mezzanine | `-5 .. 5` | `-6 .. -2.4` | `5.6m` (open S balcony) | Stairs ← `atrium`, `low-res-people` (W), `mood-interiors` (N) |
| `low-res-people` | `V` | People in Very Low Res | `-14 .. -5` | `-8 .. 1` | `5.4m` | `upper-hall` (E) |
| `mood-interiors` | `VI` | Mood & Interiors | `-5 .. 5` | `-16 .. -6` | `5.4m` | `upper-hall` (S), `nighthawks` (E) |
| `nighthawks` | `VII` | Nighthawks Sanctuary | `5 .. 23` | `-18 .. -4` | `8.0m` (colonnade + skylight) | `mood-interiors` (W) |

**Exterior garden clearance**: All trees, bushes, paths, and reflecting ponds in `buildBotanicalExterior()` (`js/scene.js`) must stay strictly outside the combined building footprints above.

---

## Common Tasks

### 1. Edit Titles, Dates, or Metadata
Edit `data/artworks.js`. Every field updates both the 3D wall plaque and the full-screen Inspect Modal automatically:
```js
{
  id: 'my-piece',
  order: 16,                         // Position in the chronological tour
  file: 'art/my-piece.png',          // 1x1 or integer-upscaled PNG
  title: 'Piece Title',
  subtitle: 'Inktober Day 5 · Prompt', // Optional italic subtitle beneath the title
  date: 'December 2026',
  dimensions: '64 × 64 px',
  colors: 32,
  timeSpent: '1h 30m',               // Optional; omitted from plaque if empty
  medium: 'Pixquare on iPad Mini · 1×1 pixel art',
  displayWidth: 2.0,                 // Width in meters on the 3D wall
  frameStyle: 'gallery',             // 'gallery' | 'museum' | 'miniature' | 'print'
  timelapse: 'movs/piece.mp4',       // Optional making-of video (lazy-loaded on click)
  notes: 'Short curatorial note.'
}
```
> **Pixel art upscaling**: You do **not** need to export 20× PNGs. `loadPixelArtTexture()` in `js/textures.js` automatically integer-upscales any PNG smaller than `1024px` onto an offscreen canvas (`imageSmoothingEnabled = false`) and applies anisotropic mipmapping, keeping pixels perfectly square and wobble-free in 3D. It also auto-resizes the 3D frame to the loaded PNG's true aspect ratio.

### 2. Add a Painting to an Existing Room
1. Copy the PNG into `art/`.
2. Add its catalog entry to `ARTWORKS` in `data/artworks.js` with the next `order` number.
3. Add a placement slot to the target room's `artworks` array in `data/museum.js`:
   ```js
   artworks: [
     { artworkId: 'my-piece', wall: 'W', offset: 1.5 }
   ]
   ```
   Check that `offset ± (displayWidth / 2)` does not collide with doors, windows, or placards on the same wall.

### 3. Add a Making-Of Timelapse Video
1. Pixquare / iPad `.MOV` exports are already H.264, so remux them losslessly into web-friendly fast-start `.mp4` inside `movs/` (takes < 1 second, zero quality loss):
   ```sh
   ffmpeg -y -i input.MOV -c copy -movflags +faststart movs/my-piece.mp4
   ```
   *(If a future export uses HEVC/ProRes instead of H.264, transcode with `-c:v libx264 -pix_fmt yuv420p -crf 22 -movflags +faststart`.)*
2. Add `timelapse: 'movs/my-piece.mp4'` to the artwork's entry in `data/artworks.js`.
   - The 3D wall plaque automatically gains a `▶ MAKING-OF` badge and the Inspect Modal adds an **`Artwork | ▶ Making-of`** toggle (lazy-loaded on click).

### 4. Add 16×16 Studies Beside a Large Painting (or Revisit a Motif)
- **Studies**: Add each 16×16 study as a normal artwork in `data/artworks.js` with `frameStyle: 'miniature'` and `displayWidth: 0.85` (or `1.05`), and list their IDs in the hero piece's `studies: ['study-1', ...]`. Place them on an adjacent wall in the same room (e.g. the West or North/South wall piers of `nighthawks`).
- **Revisiting a motif**: Add the new version to `data/artworks.js`, then either swap the `artworkId` in the primary wall slot of `data/museum.js` (demoting the earlier version to a side wall) or adjust each piece's `displayWidth` to reflect which one is now the main work.

### 5. Resize an Existing Room
- Adjust the room's exterior `bounds` in `data/museum.js`. Floor, ceiling, baseboards, corner posts, collisions, and the 2D floorplan map all rebuild automatically.
- **Important**: Because wall `offset` values are relative to a wall's midpoint, if you expand a wall asymmetrically, update the `offset` of any doors/windows/artworks on that wall so they still line up with adjacent rooms.
- Verify no exterior trees/ponds/paths in `js/scene.js` fall inside the new bounds.

### 6. Add a New Room (or a 3rd Floor)
1. Append a new room object to `ROOMS` in `data/museum.js` whose `bounds` touch an existing room along one shared wall (same `floor`).
2. Add a matching `door` entry on **both** rooms' shared wall at the exact same world coordinate (`wallMidpoint + offset`).
3. Keep all `windows` on strictly exterior walls (never facing another room or under an overhanging upper floor).
4. If the new room extends beyond `x: [-16, 25]` or `z: [-20, 12.5]`, update `minX/maxX/minZ/maxZ` in `renderFloorplan()` and its click handler in `js/app.js`.
5. If adding a 3rd floor (`floor: 2`), add a new tab button (`data-floor="2"`) in `index.html` and a connecting staircase.

---

## Controls & VR (Meta Quest 2)

- **Desktop**: Click any floor or staircase to walk there; scroll wheel to step forward/back; click & drag to look; click paintings/placards/benches to interact; `WASD`/Arrows optional; `[` / `]` for chronological tour; `M` for floorplan map.
- **VR (WebXR)**: Serve over HTTPS and open in the Quest 2 browser—an **ENTER VR** button appears automatically.
  - **Point + Trigger** on floor/stairs to teleport, or on a bench to sit facing the painting.
  - **Left Thumbstick** to walk smoothly; **Right Thumbstick** for 30° snap-turn.
  - **Grip / Squeeze** to step to the next piece chronologically.

---

## License

- **Code:** [MIT License](LICENSE)
- **Artwork & Timelapses (`art/`, `movs/`):** Copyright (c) 2025–2026 Ruben Berenguel — **All Rights Reserved** ([art/LICENSE](art/LICENSE)). Explicitly excluded from the MIT License.
