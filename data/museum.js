/**
 * Museum Architectural Layout & Room Configuration
 *
 * Coordinate system:
 *   X: East (+X) / West (-X)
 *   Z: South (+Z) / North (-Z)
 *   Y: Up (+Y). Floor 0 = 0.0m, Floor 1 = 5.2m.
 *
 * Walls on each room are referenced by 'N' (zMin), 'S' (zMax), 'W' (xMin), 'E' (xMax).
 * Offsets along a wall are measured in meters from the wall's midpoint along its tangent
 * (positive = East for N/S walls, positive = South for W/E walls).
 */

export const FLOOR_HEIGHT = 6.0;
export const DEFAULT_CEILING = 5.4;
export const WALL_THICKNESS = 0.32;
export const PLAYER_EYE_HEIGHT = 1.68;
export const SIT_EYE_HEIGHT = 1.38;

export const MUSEUM_INTRO = {
  title: 'Quadrets',
  subtitle: 'Inktober 2026 & Beyond',
  body: 'A personal collection of pixel art, arranged across several floors by theme. Wander freely through the wings, sit on a gallery bench to linger, or use the chronological bar below to step from Day 1 to the latest piece.'
};

export const ROOMS = [
  // =========================================================================
  // FLOOR 0 — GROUND FLOOR
  // =========================================================================
  {
    id: 'atrium',
    number: '0',
    name: 'Grand Atrium',
    floor: 0,
    bounds: { xMin: -5, xMax: 5, zMin: -6, zMax: 10.5 },
    ceilingHeight: 11.6, // Double-height Great Court with skylight!
    skylight: true,
    // Upper Mezzanine owns the Floor 1 walls on N, and W/E for z in [-6, -2.4]
    // Terminate Atrium lower wall 0.12m below Floor 1 slab top to prevent threshold z-fighting
    wallHeightOverrides: { N: FLOOR_HEIGHT - 0.12 },
    upperCutouts: [
      { wall: 'W', start: -8.25, end: -4.65, bottom: FLOOR_HEIGHT - 0.12 },
      { wall: 'E', start: -8.25, end: -4.65, bottom: FLOOR_HEIGHT - 0.12 }
    ],
    placard: {
      wall: 'W',
      offset: 4.2,
      title: 'Quadrets',
      body: 'A personal museum for my pixel art, which I started during Inktober 2026 and will be growing from there. Pieces are curated across two floors by theme rather than date, from early light studies and historical artifacts to 16×16 portraits and large post-Inktober works. Wander freely, sit on any bench, or use the bar below to follow the chronological progression.'
    },
    doors: [
      { wall: 'W', offset: -2.25, width: 2.6, height: 3.4, to: 'first-steps', label: 'I · First Steps' },
      { wall: 'N', offset: -1.5, width: 2.6, height: 3.4, to: 'museum-vibes', label: 'II · Museum Vibes' },
      { wall: 'E', offset: 6.55, width: 2.2, height: 3.2, to: 'cat-room', label: 'IV · The Cat Room' },
      { wall: 'S', offset: 0.0, width: 2.4, height: 3.4, to: 'garden', label: 'Garden', gardenDoors: true }
    ],
    windows: [
      { wall: 'S', offset: -3.1, width: 2.1, height: 2.8, sill: 1.0 },
      { wall: 'S', offset: 3.1, width: 2.1, height: 2.8, sill: 1.0 }
    ],
    artworks: [],
    benches: []
  },

  {
    id: 'first-steps',
    number: 'I',
    name: 'First Steps & Light',
    floor: 0,
    bounds: { xMin: -14, xMax: -5, zMin: -5, zMax: 5 },
    ceilingHeight: DEFAULT_CEILING,
    placard: {
      wall: 'E',
      offset: 2.9,
      title: 'Room I — First Steps & Light',
      body: 'Where the Inktober 2026 journey started. From a bare 14-color market stall on Day 1, these four pieces trace the earliest leaps in dithering, full-body motion on the basketball court, and observing how light bends through glass. Also a swap of tools, which helped me improve (Pixquare has way more features than Pixaki)'
    },
    doors: [
      { wall: 'E', offset: 0.0, width: 2.6, height: 3.4, to: 'atrium' },
      { wall: 'N', offset: 0.0, width: 2.4, height: 3.2, to: 'circular-things', label: 'III · Circular Things' }
    ],
    windows: [
      { wall: 'W', offset: 3.0, width: 2.0, height: 2.6, sill: 1.0 }
    ],
    artworks: [
      { artworkId: 'ink-01', wall: 'S', offset: -2.2 },
      { artworkId: 'ink-09', wall: 'S', offset: 2.2 },
      { artworkId: 'ink-05', wall: 'W', offset: -1.2 },
      { artworkId: 'ink-13', wall: 'N', offset: -2.8 }
    ],
    benches: []
  },

  {
    id: 'museum-vibes',
    number: 'II',
    name: 'Museum Vibes',
    floor: 0,
    bounds: { xMin: -5, xMax: 5, zMin: -16, zMax: -6 },
    ceilingHeight: DEFAULT_CEILING,
    placard: {
      wall: 'S',
      offset: 2.3,
      title: 'Room II — Museum Vibes',
      body: 'Antiquities, decorative ceramics, natural history. A wing of historical artifacts that emerged naturally during Inktober, from a Day 2 Grecian amphora and a geometric tile to a painterly Dodo and the medieval Lewis Chessmen.'
    },
    doors: [
      { wall: 'S', offset: -1.5, width: 2.6, height: 3.4, to: 'atrium' },
      { wall: 'W', offset: 0.5, width: 2.4, height: 3.2, to: 'circular-things', label: 'III · Circular Things' },
      { wall: 'E', offset: 0.0, width: 2.4, height: 3.4, to: 'room-46', secretDoor: true }
    ],
    windows: [
      { wall: 'N', offset: -3.3, width: 1.8, height: 2.8, sill: 1.0 }
    ],
    artworks: [
      { artworkId: 'ink-02', wall: 'W', offset: -2.7 },
      { artworkId: 'ink-29', wall: 'N', offset: 0.4 },
      { artworkId: 'ink-18', wall: 'E', offset: -2.9 },
      { artworkId: 'ink-16', wall: 'E', offset: 2.9 }
    ],
    benches: []
  },

  {
    id: 'circular-things',
    number: 'III',
    name: 'The Circular Things',
    floor: 0,
    bounds: { xMin: -14, xMax: -5, zMin: -15, zMax: -5 },
    ceilingHeight: DEFAULT_CEILING,
    placard: {
      wall: 'E',
      offset: 3.0,
      title: 'Room III — The Circular Things',
      body: 'Two round, gleaming metal breakthroughs. The Moët & Chandon cap on Day 15 was the first piece that sparked a real "I\'m getting it" moment. Two weeks later, the Nobel Peace Prize pushed gold relief even further, even if I almost gave up on that one.'
    },
    doors: [
      { wall: 'S', offset: 0.0, width: 2.4, height: 3.2, to: 'first-steps' },
      { wall: 'E', offset: -0.5, width: 2.4, height: 3.2, to: 'museum-vibes' }
    ],
    windows: [
      { wall: 'N', offset: -2.8, width: 2.0, height: 2.6, sill: 1.0 }
    ],
    artworks: [
      { artworkId: 'ink-15', wall: 'W', offset: 0.0 },
      { artworkId: 'ink-28', wall: 'N', offset: 1.5 }
    ],
    benches: [
      { x: -9.5, z: -10.0, facing: 'W', targetArtworkId: 'ink-15' }
    ]
  },

  {
    id: 'cat-room',
    number: 'IV',
    name: 'The Cat Room',
    floor: 0,
    bounds: { xMin: 5, xMax: 13, zMin: 2, zMax: 10 },
    ceilingHeight: DEFAULT_CEILING,
    placard: {
      wall: 'W',
      offset: -1.6,
      title: 'Room IV — The Cat Room',
      body: 'A quiet solo room dedicated to my cat, Onix. Painted on Day 11 of Inktober against dappled afternoon light, because she clearly deserves a gallery of her own. She likely will get a few more to add here.'
    },
    doors: [
      { wall: 'W', offset: 2.8, width: 2.2, height: 3.2, to: 'atrium' }
    ],
    windows: [
      { wall: 'S', offset: 0.0, width: 3.2, height: 2.7, sill: 1.0 },
      { wall: 'N', offset: 0.0, width: 2.4, height: 2.7, sill: 1.0 }
    ],
    artworks: [
      { artworkId: 'ink-11', wall: 'E', offset: 0.0 }
    ],
    benches: [
      { x: 9.2, z: 6.0, facing: 'E', targetArtworkId: 'ink-11' }
    ]
  },

  {
    id: 'room-46',
    number: '46',
    name: 'Salon des Refusés',
    floor: 0,
    secret: true,
    artDeco: true, // Warm tan/gold & charcoal Art Deco fan-leaf wallpaper!
    bounds: { xMin: 5, xMax: 21, zMin: -16, zMax: -6 },
    ceilingHeight: DEFAULT_CEILING,
    placard: {
      wall: 'W',
      offset: 3.1,
      title: 'Room 46 — Salon des Refusés',
      body: 'You found both levers. Welcome to the hidden vault beneath Nighthawks: the secret storage room holding the fourteen Inktober 2026 pieces that didn\'t make the upstairs cut.'
    },
    doors: [
      { wall: 'W', offset: 0.0, width: 2.4, height: 3.4, to: 'museum-vibes', secretDoor: true }
    ],
    windows: [],
    artworks: [
      // North wall (16m wide: x from 5 to 21, offsets -7.5..+7.5) — 5 pieces
      { artworkId: 'vault-04', wall: 'N', offset: -5.8 },
      { artworkId: 'vault-06', wall: 'N', offset: -2.9 },
      { artworkId: 'vault-07', wall: 'N', offset: 0.0 },
      { artworkId: 'vault-08', wall: 'N', offset: 2.9 },
      { artworkId: 'vault-10', wall: 'N', offset: 5.8 },
      // East wall (10m wide: z from -16 to -6, offsets -4.5..+4.5) — 4 pieces
      { artworkId: 'vault-12', wall: 'E', offset: -3.4 },
      { artworkId: 'vault-19', wall: 'E', offset: -1.1 },
      { artworkId: 'vault-20', wall: 'E', offset: 1.2 },
      { artworkId: 'vault-21', wall: 'E', offset: 3.5 },
      // South wall (16m wide: offsets -7.5..+7.5) — 5 pieces
      { artworkId: 'vault-22', wall: 'S', offset: 5.8 },
      { artworkId: 'vault-24', wall: 'S', offset: 2.9 },
      { artworkId: 'vault-25', wall: 'S', offset: 0.0 },
      { artworkId: 'vault-26', wall: 'S', offset: -2.9 },
      { artworkId: 'vault-30', wall: 'S', offset: -5.8 }
    ],
    benches: []
  },

  // =========================================================================
  // FLOOR 1 — UPPER FLOOR (y = 5.2m)
  // =========================================================================
  {
    id: 'upper-hall',
    number: 'U',
    name: 'Upper Mezzanine',
    floor: 1,
    bounds: { xMin: -5, xMax: 5, zMin: -6, zMax: -2.4 },
    ceilingHeight: 5.6,
    openSouthBalcony: true, // Overlooks the double-height Grand Atrium!
    stairGapX: { min: 2.1, max: 4.7 }, // Opening in balcony railing where stairs arrive
    placard: {
      wall: 'E',
      offset: 0.0,
      title: 'Upper Floor',
      body: 'From the mezzanine overlooking the atrium, step west into the miniature portrait gallery, or head north through Mood & Interiors toward the Nighthawks room.'
    },
    doors: [
      { wall: 'W', offset: 0.2, width: 2.4, height: 3.2, to: 'low-res-people', label: 'V · Low-Res People' },
      { wall: 'N', offset: -1.4, width: 2.6, height: 3.4, to: 'mood-interiors', label: 'VI · Mood & Interiors' }
    ],
    windows: [],
    artworks: [],
    benches: []
  },

  {
    id: 'low-res-people',
    number: 'V',
    name: 'People in Very Low Res',
    floor: 1,
    bounds: { xMin: -14, xMax: -5, zMin: -8, zMax: 1 },
    ceilingHeight: DEFAULT_CEILING,
    placard: {
      wall: 'E',
      offset: 2.4,
      title: 'Room V — People in Very Low Res',
      body: 'How few pixels does it take for a face to become unmistakable? Sixteen by sixteen. Begun midway through Inktober and continued afterward as I feel the need.'
    },
    doors: [
      { wall: 'E', offset: -0.5, width: 2.4, height: 3.2, to: 'upper-hall' }
    ],
    windows: [
      { wall: 'S', offset: 0.0, width: 3.2, height: 2.6, sill: 1.0 }
    ],
    artworks: [
      { artworkId: 'ink-14', wall: 'N', offset: 0.0 },
      { artworkId: 'picard', wall: 'W', offset: 0.0 }
    ],
    benches: []
  },

  {
    id: 'mood-interiors',
    number: 'VI',
    name: 'Mood & Interiors',
    floor: 1,
    bounds: { xMin: -5, xMax: 5, zMin: -16, zMax: -6 },
    ceilingHeight: DEFAULT_CEILING,
    placard: {
      wall: 'S',
      offset: 2.3,
      title: 'Room VI — Screen & Mood',
      body: 'Four samples drawn from film and television. It\'s easier to nail a comic character though.'
    },
    doors: [
      { wall: 'S', offset: -1.4, width: 2.6, height: 3.4, to: 'upper-hall' },
      { wall: 'E', offset: 0.0, width: 3.2, height: 4.0, to: 'nighthawks', label: 'VII · Nighthawks' }
    ],
    windows: [
      { wall: 'N', offset: -3.4, width: 1.8, height: 2.8, sill: 1.0 }
    ],
    artworks: [
      { artworkId: 'ink-03', wall: 'W', offset: -2.1 },
      { artworkId: 'ink-17', wall: 'W', offset: 2.5 },
      { artworkId: 'ink-31', wall: 'N', offset: 0.8 },
      { artworkId: 'ink-23', wall: 'E', offset: -3.3 }
    ],
    benches: []
  },

  {
    id: 'nighthawks',
    number: 'VII',
    name: 'Nighthawks Sanctuary',
    floor: 1,
    bounds: { xMin: 5, xMax: 23, zMin: -18, zMax: -4 },
    ceilingHeight: 8.0,
    heroSanctuary: true, // Monumental colonnaded hall with coffered skylight!
    placard: {
      wall: 'W',
      offset: 4.2,
      title: 'Room VII — Nighthawks',
      body: 'Nighthawks is one of my favorite paintings—simple colors, striking shadows. Since Inktober I hadn\'t drawn anything, too busy and out of ideas. Then I landed on a Literary Hub excerpt from Louis Shadwick\'s biography of Hopper about the process and time when it was painted, and it became the obvious next piece. Drawn in 2 hours in Pixquare on an iPad Mini. I\'ll likely revisit it now that I\'ve seen the colors up close and fought with the perspective once.'
    },
    doors: [
      { wall: 'W', offset: 0.0, width: 3.2, height: 4.0, to: 'mood-interiors' }
    ],
    windows: [
      { wall: 'N', offset: -3.6, width: 4.2, height: 4.4, sill: 0.9 },
      { wall: 'N', offset: 3.6, width: 4.2, height: 4.4, sill: 0.9 },
      { wall: 'S', offset: -3.6, width: 4.2, height: 4.4, sill: 0.9 },
      { wall: 'S', offset: 3.6, width: 4.2, height: 4.4, sill: 0.9 }
    ],
    artworks: [
      { artworkId: 'nighthawks', wall: 'E', offset: 0.0 }
    ],
    benches: [
      { x: 16.4, z: -11.0, facing: 'E', targetArtworkId: 'nighthawks', large: true }
    ]
  }
];

/**
 * Grand Staircase connecting Ground Floor Atrium (y=0) to Upper Mezzanine (y=5.2).
 * Runs along the East side of the Atrium from z = +3.2 (bottom) to z = -2.2 (top).
 */
export const STAIRCASE = {
  xMin: 2.2,
  xMax: 4.6,
  zBottom: 7.2, // Floor 0 entry (gentle 9.6m run for 6.0m rise ≈ 32° grand museum stairs!)
  zTop: -2.4,   // Floor 1 landing (meets upper-hall south edge!)
  yBottom: 0,
  yTop: FLOOR_HEIGHT,
  steps: 28
};
