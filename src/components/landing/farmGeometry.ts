// Model units describe width (x), height (y) and depth (z).
export type Point = readonly [number, number, number];
type Material = "grass" | "earth" | "wood" | "wall" | "roof" | "leaf" | "water" | "paper" | "ink";
type Face = { vertices: readonly Point[]; normal: Point; material: Material };

export const farmView = { width: 640, height: 420 };
export const farmSpots = {
  hens: [-3.15, 2.65, -1.7],
  ducks: [2.9, .55, -1.95],
  rabbits: [1.25, 1.8, 2.25],
  stockroom: [.25, 2.2, -3.55],
  rounds: [-.05, .75, .5],
  workshop: [-2.65, 1.1, 2.8],
} as const satisfies Record<string, Point>;

function box(x: number, y: number, z: number, w: number, h: number, d: number, material: Material): Face[] {
  const a: Point = [x, y, z];
  const b: Point = [x+w, y, z];
  const c: Point = [x+w, y, z+d];
  const e: Point = [x, y, z+d];
  const top = ([px, py, pz]: Point): Point => [px, py+h, pz];
  const [at, bt, ct, et] = [a,b,c,e].map(top);
  return [
    { vertices: [at, bt, ct, et], normal: [0,1,0], material },
    { vertices: [a,b,bt,at], normal: [0,0,-1], material },
    { vertices: [b,c,ct,bt], normal: [1,0,0], material },
    { vertices: [c,e,et,ct], normal: [0,0,1], material },
    { vertices: [e,a,at,et], normal: [-1,0,0], material },
  ];
}

function barn(x: number, z: number, w: number, d: number, h: number): Face[] {
  const left = x-.16;
  const right = x+w+.16;
  const peak = x+w/2;
  const back = z-.18;
  const front = z+d+.18;
  return [
    ...box(x,0,z,w,h,d,"wall"),
    ...box(x+w*.37,0,z+d+.01,w*.35,h*.77,.025,"wood"),
    ...box(x+w*.11,h*.54,z+d+.01,w*.17,h*.23,.035,"ink"),
    ...box(x+w*.76,h*.43,z+d+.035,.24,.24,.06,"paper"),
    { vertices: [[x,h,z],[x+w,h,z],[peak,h+.75,z]], normal:[0,0,-1], material:"wall" },
    { vertices: [[x,h,z+d],[x+w,h,z+d],[peak,h+.75,z+d]], normal:[0,0,1], material:"wall" },
    { vertices: [[left,h,back],[peak,h+.83,back],[peak,h+.83,front],[left,h,front]], normal:[-.55,1,0], material:"roof" },
    { vertices: [[peak,h+.83,back],[right,h,back],[right,h,front],[peak,h+.83,front]], normal:[.55,1,0], material:"roof" },
  ];
}

function fence(x: number, z: number, width: number, depth: number): Face[] {
  const posts: Face[] = [];
  for (const px of [x,x+width/2,x+width]) {
    for (const pz of [z,z+depth]) posts.push(...box(px,0,pz,.08,.55,.08,"wood"));
  }
  for (const height of [.19,.39]) {
    for (const pz of [z,z+depth]) posts.push(...box(x,height,pz,width,.065,.055,"wood"));
    for (const px of [x,x+width]) posts.push(...box(px,height,z,.055,.065,depth,"wood"));
  }
  return posts;
}

function flatOval(x: number, z: number, width: number, depth: number, y: number, material: Material): Face {
  const vertices = Array.from({length: 18}, (_, index): Point => {
    const angle = index * Math.PI * 2 / 18;
    return [x + Math.cos(angle)*width, y, z + Math.sin(angle)*depth];
  });
  return { vertices, normal:[0,1,0], material };
}

function tree(x: number, z: number): Face[] {
  return [
    ...box(x,0,z,.15,1.25,.15,"wood"),
    ...box(x-.32,.72,z-.26,.82,.60,.76,"leaf"),
    ...box(x-.18,1.32,z-.14,.56,.40,.54,"grass"),
  ];
}

export const farmFaces: Face[] = [
  ...box(-5.6,-.48,-4.25,11.2,.48,8.5,"grass"),
  ...box(-5.15,.012,.08,10.3,.012,.65,"earth"),
  ...box(-.47,.014,-3.95,.67,.012,7.65,"earth"),
  ...barn(-4.7,-3.7,3,2.6,1.62),
  ...fence(1.16,-3.66,3.81,2.83),
  flatOval(3.15,-2.13,1.44,.98,.046,"water"),
  flatOval(3.24,-2.23,.94,.64,.055,"water"),
  ...box(2.55,.06,-2.06,.32,.13,.19,"paper"),
  ...box(2.75,.16,-2.06,.14,.16,.14,"paper"),
  ...box(2.87,.20,-2.04,.10,.06,.09,"earth"),
  ...box(3.62,.06,-2.43,.36,.14,.20,"paper"),
  ...box(3.62,.17,-2.43,.13,.15,.13,"paper"),
  ...box(3.53,.21,-2.40,.10,.06,.09,"earth"),
  ...fence(.64,1.09,3.85,2.5),
  ...box(.99,0,1.22,.1,.78,.1,"wood"),
  ...box(2.95,0,1.22,.1,.78,.1,"wood"),
  ...box(.99,0,2.40,.1,.78,.1,"wood"),
  ...box(2.95,0,2.40,.1,.78,.1,"wood"),
  ...box(.89,.41,1.15,2.32,.63,1.45,"wood"),
  ...box(1.11,.53,2.605,1.78,.38,.025,"ink"),
  ...box(1.75,.53,2.633,.055,.38,.025,"paper"),
  ...box(2.30,.53,2.633,.055,.38,.025,"paper"),
  ...box(.76,1.04,1.02,2.57,.16,1.71,"roof"),
  ...box(3.55,.03,2.28,.40,.23,.24,"paper"),
  ...box(3.77,.20,2.32,.18,.23,.15,"paper"),
  ...box(3.80,.42,2.34,.043,.19,.065,"paper"),
  ...box(3.88,.41,2.38,.043,.17,.065,"paper"),
  ...barn(-.62,-3.98,1.52,1.55,.94),
  ...box(-3.30,0,2.48,.10,.62,.10,"wood"),
  ...box(-2.05,0,2.48,.10,.62,.10,"wood"),
  ...box(-3.30,0,3.02,.10,.62,.10,"wood"),
  ...box(-2.05,0,3.02,.10,.62,.10,"wood"),
  ...box(-3.38,.58,2.40,1.55,.12,.80,"wood"),
  ...box(-2.95,.7,2.59,.33,.09,.30,"paper"),
  ...tree(-4.89,2.54),
  ...tree(-4.96,-.47),
  ...tree(4.80,3.10),
  ...tree(4.67,-3.83),
];

for (const z of [1.15,1.85,3.4]) {
  farmFaces.push(...box(-3.7,.025,z,2.49,.11,.40,"earth"));
  for (const x of [-3.48,-3.03,-2.58,-2.13,-1.68]) {
    farmFaces.push(...box(x,.13,z+.09,.22,.14,.21,"leaf"));
  }
}

export function farmProjection(rotation: number) {
  const angle = rotation * Math.PI / 180;
  const elevation = Math.PI * .205;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const up = Math.sin(elevation);
  const forward = Math.cos(elevation);
  const camera: Point = [sin*forward, up, cos*forward];
  const dot = (point: Point) => point[0]*camera[0] + point[1]*camera[1] + point[2]*camera[2];

  return {
    project([x,y,z]: Point) {
      return {
        x: 320 + (x*cos-z*sin)*38,
        y: 228 + ((x*sin+z*cos)*up-y*forward)*38,
      };
    },
    faces: farmFaces.flatMap((face, index) => {
      if (dot(face.normal) <= .001) return [];
      const depth = face.vertices.reduce((total, point) => total+dot(point),0)/face.vertices.length;
      const shade = face.normal[1] > .9 ? 1 : face.normal[0] !== 0 ? .74 : .88;
      const layer = index < 5 ? 0 : index < 15 || face.material === "water" ? 1 : 2;
      return [{ ...face, index, depth, shade, layer }];
    }).sort((a,b) => a.layer-b.layer || a.depth-b.depth),
  };
}
