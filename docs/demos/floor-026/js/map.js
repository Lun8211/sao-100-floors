// Floor 26 places, copied from floors/floor-026/map.yaml. Metres from the trunk of the
// Great Tree: [east, north]. In three.js x is east, y is up and z is minus north.
export const FLOOR_RADIUS = 3750;
export const HILLTOP = 110;
export const TREE = { height: 86, crown: 60, trunk: 7 };

export const PLACES = {
  bellwether: { at: [0, -1000], radius: 130, level: 0 },
  longfold: { at: [-1900, -400], radius: 90, level: 12 },
  eastfallow: { at: [1800, -500], radius: 90, level: 15 },
  beamwright: { at: [500, -2000], radius: 80, level: -6 },
  stairhead: { at: [0, 2200], radius: 20, level: 28 },
  northRidge: { at: [-600, 3400], radius: 150, level: 40 },
  hollowTower: { at: [800, -2800], radius: 32, level: -12 },
};

export const SOUTH_PATH = [[0, -1000], [20, -780], [0, -560], [0, -60]];
export const NORTH_PATH = [[0, 2200], [30, 1600], [-20, 1000], [0, 420], [0, 60]];
export const FLOCK_TRAIL = [[-1812, -382], [-1000, 250], [-400, 650], [0, 420], [250, 330], [450, 50], [380, -250], [0, -560], [-160, -880], [-900, -650]];
// The scout's lantern: from the inn, up the south path, then the flock's trail the other way round.
export const LANTERN_ROUTE = [[-28, -992], [-15, -986], [-1, -974.5], [1.5, -958], [13, -897], [20, -780], [0, -560], [380, -250], [450, 50], [250, 330], [0, 420], [-400, 650], [-1000, 250], [-1812, -382]];
// Where Halden sits in the afternoon: outside the branches, to the south-east, looking at the east slope.
export const HALDEN_SEAT = { at: [50, -55], facing: 1.75 }; // radians from south toward east
// The east slope, where the ground is most hollow: [east, north], and how far it reaches.
export const EAST_SLOPE = { at: [400, 60], radius: 320 };
export const ROADS = [
  [[-130, -1000], [-800, -760], [-1500, -480], [-1812, -382]],
  [[130, -990], [800, -760], [1300, -720], [1712, -482]],
  [[0, -1130], [120, -1500], [470, -1922]],
  [[500, -2080], [640, -2400], [800, -2768]],
];
// Fields outside Eastfallow, and the round patches that look like ponds from the hilltop.
export const GRANDPARENTS_FIELD = { at: [1560, -470], size: [110, 80] };
export const DARK_PATCHES = [[1480, -560, 12], [1600, -390, 9], [1430, -430, 14]];

// A visit begins in the town, on the north step of the Teleport Gate, looking at the tree.
export const START = [0, -996.6];
export const ON_THE_PATH = [0, -560]; // where the flock's trail crosses the south path
// Where this version lets you walk: the great hill, the town and a little way round its wall, and the
// slope between them, this far to each side of the south path.
export const WALK_LIMIT = { hill: 640, town: 152, slope: 175 };
