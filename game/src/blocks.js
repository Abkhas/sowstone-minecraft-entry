import { TILES } from './atlas.js';

export const AIR = 0;

export const ID = {
  GRASS: 1,
  LOAM: 2,
  STONE: 3,
  BASALT: 4,
  CINDER: 5,
  GLIMMER: 6,
  CRYSTAL: 7,
  PLANK: 8,
  BARK: 9,
  LANTERN: 10,
  BLOOM: 11,
  PLANTER: 12,
  SEEDSTONE: 13,
  ROOF: 14,
  BEACON: 15,
};

// tiles: [top, side, bottom]; seed: chance a broken block yields a Sown Seed;
// drops: the hotbar block a broken block is carried as.
export const BLOCKS = [];
BLOCKS[ID.GRASS] = { key: 'sowgrass', name: 'Sowgrass', tiles: [TILES.GRASS_TOP, TILES.GRASS_SIDE, TILES.LOAM], seed: 0.05, drops: ID.LOAM };
BLOCKS[ID.LOAM] = { key: 'loam', name: 'Loam', tiles: [TILES.LOAM, TILES.LOAM, TILES.LOAM], seed: 0.06, drops: ID.LOAM };
BLOCKS[ID.STONE] = { key: 'stone', name: 'Sky Stone', tiles: [TILES.STONE, TILES.STONE, TILES.STONE], seed: 0.13, drops: ID.STONE };
BLOCKS[ID.BASALT] = { key: 'basalt', name: 'Deep Basalt', tiles: [TILES.BASALT, TILES.BASALT, TILES.BASALT], seed: 0.08, drops: ID.STONE };
BLOCKS[ID.CINDER] = { key: 'cinder', name: 'Cinder', tiles: [TILES.CINDER, TILES.CINDER, TILES.CINDER], seed: 0.22, drops: ID.STONE };
BLOCKS[ID.GLIMMER] = { key: 'glimmer', name: 'Glimmer Ore', tiles: [TILES.GLIMMER, TILES.GLIMMER, TILES.GLIMMER], seed: 0.5, drops: ID.STONE };
BLOCKS[ID.CRYSTAL] = { key: 'crystal', name: 'Sky Crystal', tiles: [TILES.CRYSTAL, TILES.CRYSTAL, TILES.CRYSTAL], seed: 1, drops: ID.CRYSTAL };
BLOCKS[ID.PLANK] = { key: 'plank', name: 'Bridge Plank', tiles: [TILES.PLANK, TILES.PLANK, TILES.PLANK], seed: 0, drops: ID.PLANK };
BLOCKS[ID.BARK] = { key: 'bark', name: 'Lantern Bark', tiles: [TILES.BARK, TILES.BARK, TILES.BARK], seed: 0, drops: ID.PLANK };
BLOCKS[ID.LANTERN] = { key: 'lantern', name: 'Warm Lantern', tiles: [TILES.LANTERN, TILES.LANTERN, TILES.LANTERN], seed: 0, drops: ID.LANTERN };
BLOCKS[ID.BLOOM] = { key: 'bloom', name: 'Bloom Moss', tiles: [TILES.BLOOM, TILES.BLOOM, TILES.BLOOM], seed: 0, drops: ID.BLOOM };
BLOCKS[ID.PLANTER] = { key: 'planter', name: 'Old Planter', tiles: [TILES.PLANTER, TILES.PLANTER, TILES.PLANTER], seed: 0, drops: ID.BLOOM };
BLOCKS[ID.SEEDSTONE] = { key: 'seedstone', name: 'Seed Stone', tiles: [TILES.SEEDSTONE, TILES.SEEDSTONE, TILES.SEEDSTONE], seed: 1, drops: ID.STONE };
BLOCKS[ID.ROOF] = { key: 'roof', name: 'Clay Shingle', tiles: [TILES.ROOF, TILES.ROOF, TILES.ROOF], seed: 0, drops: ID.PLANK };
BLOCKS[ID.BEACON] = { key: 'beacon', name: 'Beacon Stone', tiles: [TILES.BEACON, TILES.BEACON, TILES.BEACON], seed: 0, drops: ID.LANTERN };

export function isSolid(id) { return id !== AIR; }

export function blockDef(id) { return BLOCKS[id] || BLOCKS[ID.STONE]; }

// The six blocks that can be carried, in hotbar order.
export const CARRY = [ID.LOAM, ID.STONE, ID.PLANK, ID.LANTERN, ID.BLOOM, ID.CRYSTAL];

export const START_STACK = {
  [ID.LOAM]: 12,
  [ID.STONE]: 8,
  [ID.PLANK]: 10,
  [ID.LANTERN]: 3,
  [ID.BLOOM]: 1,
  [ID.CRYSTAL]: 0,
};
