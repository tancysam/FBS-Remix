import {
  AmbientLight,
  BufferGeometry,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PCFShadowMap,
  Path,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShadowMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { Floor } from "./floors";
import { extent, grow, outline, type Point, unitOf } from "./geometry";

/**
 * Wall height and thickness, slab thickness and the space left around the floor, for a floor 940 units across,
 * which is what the first one traced measures. `unitOf` scales them to any other, so every floor has the same build.
 */
const WALL = 22;
const THICK = 5;
const SLAB = 12;
const MARGIN = 30;
/** A wide lens, so the walls lean away from the middle the way they do when a model is seen from above. */
const FOV = 45;
/** How far the eye drifts from straight above when the pointer is at an edge, as a share of its height: about 4 degrees. */
const DRIFT = 0.07;
/** Milliseconds for the eye to cover most of the way to where the pointer asks. */
const SETTLE = 140;
/** How bright a floor in shadow is next to one in the light. */
const SHADE = 0.84;
/** How far in the plan can be zoomed past fitting the whole floor. */
const MOST_ZOOM = 5;
/** Where the light comes from: the top left of the plan, high up. */
const SUN = new Vector3(-0.35, 0.45, 1).normalize();

export interface FloorView {
  /** Fits the drawing to the canvas's box and draws it. */
  resize(): void;
  setSelected(id: string | undefined): void;
  setHover(id: string | undefined): void;
  /** Reads the theme's colours again and draws. */
  recolour(): void;
  /** Where the pointer is, from -1 to 1 across the canvas. No arguments once it has left. */
  look(x?: number, y?: number): void;
  /** The bookable room under a point of the canvas, in CSS pixels from its top left. */
  pick(x: number, y: number): string | undefined;
  /** How many CSS pixels one unit of the plan takes on the canvas, with the eye straight above. */
  scale(): number;
  /** Where a point of the plan is on the canvas, at floor height, in CSS pixels. */
  place(point: Point): { x: number; y: number } | undefined;
  /** How far in the view is zoomed: 1 shows the whole floor. */
  zoom(): number;
  /**
   * Zooms by `factor`, keeping the plan under a point of the canvas (CSS pixels, its middle when left out) where it is.
   * Labels are only moved; `settle` fits them to the new size once the gesture is over.
   */
  zoomBy(factor: number, x?: number, y?: number): void;
  /** Slides the plan by this many CSS pixels, as a finger dragging it would. */
  panBy(dx: number, dy: number): void;
  /** Brings a point of the plan into view when the view is zoomed and it is outside, then settles. */
  show(point: Point): void;
  /** Back to the whole floor. */
  reset(): void;
  /** Draws once more with labels fitted to the current size, after a zoom or drag. */
  settle(): void;
  dispose(): void;
}

const srgb = (c: Color) => c.getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
/** `t` of `a` over `b`, mixed the way CSS mixes them. */
function mix(a: Color, b: Color, t: number): Color {
  const A = srgb(a);
  const B = srgb(b);
  return new Color().setRGB(A.r * t + B.r * (1 - t), A.g * t + B.g * (1 - t), A.b * t + B.b * (1 - t), SRGBColorSpace);
}

/** The plan's colours, all made from the theme's brand and surface tokens so both themes work. */
function palette(root: HTMLElement) {
  const style = getComputedStyle(root);
  const read = (name: string, fallback: string) => new Color().setStyle(style.getPropertyValue(name).trim() || fallback);
  const brand = read("--brand", "#26348c");
  const surface = read("--surface", "#ffffff");
  const tint = (t: number) => mix(brand, surface, t);
  return root.classList.contains("dark")
    ? { slab: tint(0.16), room: tint(0.34), hover: tint(0.48), other: tint(0.1), top: tint(0.66), side: tint(0.44), on: brand, ring: mix(new Color("#ffffff"), brand, 0.35), shadow: new Color("#000000"), ground: 0.5 }
    : { slab: tint(0.13), room: tint(0.27), hover: tint(0.4), other: tint(0.06), top: tint(0.02), side: tint(0.42), on: brand, ring: tint(0.62), shadow: mix(brand, new Color("#000000"), 0.6), ground: 0.2 };
}

/**
 * One floor as a small model seen from straight above: a slab, a floor and a ring of walls for each room.
 * It draws only when something changes. Throws when the browser cannot give a WebGL canvas.
 * `onFrame` runs after each drawing, which is when anything laid over the canvas should be moved.
 * It is told whether the eye is still on its way somewhere, so more drawings follow at once.
 */
export function createFloorView(canvas: HTMLCanvasElement, floor: Floor, onFrame: (moving: boolean) => void): FloorView {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  // three.js 0.18x dropped PCFSoftShadowMap: PCFShadowMap is now the soft one, and its softness is the light's `shadow.radius`.
  renderer.shadowMap.type = PCFShadowMap;
  // Nothing that throws a shadow ever moves, so the shadows are worked out once.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new Scene();
  const slab = outline(floor.slab);
  const box = extent(slab);
  const unit = unitOf(box);
  const [wall, thick, deep, margin] = [WALL * unit, THICK * unit, SLAB * unit, MARGIN * unit];
  const cx = (box.minX + box.maxX) / 2;
  const cy = (box.minY + box.maxY) / 2;
  // The plan's y runs down the screen; the model's runs up, so the top of the plan stays at the top.
  const at = ([x, y]: Point) => new Vector2(x - cx, cy - y);
  const shape = (pts: Point[]) => new Shape(pts.map(at));

  const slabMaterial = new MeshLambertMaterial();
  const plate = shape(slab);
  for (const hole of floor.voids ?? []) plate.holes.push(new Path(outline(hole).map(at)));
  const base = new Mesh(new ExtrudeGeometry(plate, { depth: deep, bevelEnabled: false }), slabMaterial);
  base.position.z = -deep;
  base.castShadow = true;
  base.receiveShadow = true;
  const groundMaterial = new ShadowMaterial();
  const ground = new Mesh(new PlaneGeometry(6000, 6000), groundMaterial);
  ground.position.z = -deep - 1;
  ground.receiveShadow = true;
  scene.add(base, ground);

  const top = new MeshLambertMaterial();
  const side = new MeshLambertMaterial();
  const rooms = new Map<string, { bookable: boolean; material: MeshLambertMaterial; ring: Shape }>();
  const targets: Mesh[] = [];
  for (const space of floor.spaces) {
    const pts = outline(space.d);
    const material = new MeshLambertMaterial();
    const carpet = new Mesh(new ShapeGeometry(shape(pts)), material);
    carpet.position.z = 0.4;
    carpet.receiveShadow = true;
    const ring = shape(grow(pts, thick / 2));
    ring.holes.push(new Path(grow(pts, -thick / 2).map(at)));
    // An extruded shape has two groups of faces: its two flat ends, then its sides.
    const walls = new Mesh(new ExtrudeGeometry(ring, { depth: wall, bevelEnabled: false }), [top, side]);
    walls.castShadow = true;
    walls.receiveShadow = true;
    scene.add(carpet, walls);
    const bookable = space.kind !== "other";
    if (bookable) {
      carpet.userData["id"] = walls.userData["id"] = space.id;
      targets.push(carpet, walls);
    }
    rooms.set(space.id, { bookable, material, ring });
  }

  // The chosen room's walls get a coloured cap, laid just above them.
  const capMaterial = new MeshBasicMaterial();
  const cap = new Mesh<BufferGeometry>(new BufferGeometry(), capMaterial);
  cap.position.z = wall + 0.5;
  cap.visible = false;
  scene.add(cap);

  // A floor in the light shows exactly its own colour: the two lights add up to one, and three.js divides by pi.
  const size = Math.max(box.maxX - box.minX, box.maxY - box.minY);
  const sky = new AmbientLight(0xffffff, Math.PI * SHADE);
  const sun = new DirectionalLight(0xffffff, (Math.PI * (1 - SHADE)) / SUN.z);
  sun.position.copy(SUN).multiplyScalar(size * 1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.5;
  sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -size * 0.75, right: size * 0.75, top: size * 0.75, bottom: -size * 0.75, near: 1, far: size * 4 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sky, sun);

  const camera = new PerspectiveCamera(FOV, 1, 10, 20000);
  const eye = { x: 0, y: 0 };
  const want = { x: 0, y: 0 };
  let height = 1000;
  /** Zoom past fitting the whole floor, and where the middle of the view is on the model. */
  let zoom = 1;
  const pan = { x: 0, y: 0 };
  const reach = Math.tan((FOV * Math.PI) / 360);
  const near = () => height / zoom;
  let width = 0;
  let depth = 0;
  let frame = 0;
  let last = 0;
  let selected: string | undefined;
  let hover: string | undefined;
  let colours = palette(canvas.ownerDocument.documentElement);

  const paint = () => {
    slabMaterial.color.copy(colours.slab);
    top.color.copy(colours.top);
    side.color.copy(colours.side);
    capMaterial.color.copy(colours.ring);
    groundMaterial.color.copy(colours.shadow);
    groundMaterial.opacity = colours.ground;
    for (const [id, room] of rooms) {
      room.material.color.copy(id === selected ? colours.on : !room.bookable ? colours.other : id === hover ? colours.hover : colours.room);
    }
  };
  const aim = () => {
    const h = near();
    camera.position.set(pan.x + eye.x * DRIFT * h, pan.y - eye.y * DRIFT * h, h);
    camera.lookAt(pan.x, pan.y, 0);
  };
  /** CSS pixels per unit of the plan, with the eye straight above. */
  const pixels = () => (width ? depth / (2 * reach * near()) : 0);
  /** Keeps some of the floor in view: the middle of the view never leaves the floor and its margin. */
  const hold = () => {
    const vy = reach * near();
    const vx = vy * camera.aspect;
    const fx = Math.max(0, (box.maxX - box.minX) / 2 + margin - vx);
    const fy = Math.max(0, (box.maxY - box.minY) / 2 + margin - vy);
    pan.x = Math.max(-fx, Math.min(fx, pan.x));
    pan.y = Math.max(-fy, Math.min(fy, pan.y));
  };
  const draw = (moving = false) => {
    if (!width) return;
    renderer.render(scene, camera);
    onFrame(moving);
  };
  const step = (now: number) => {
    const k = 1 - Math.exp(-(now - last) / SETTLE);
    last = now;
    eye.x += (want.x - eye.x) * k;
    eye.y += (want.y - eye.y) * k;
    const there = Math.abs(want.x - eye.x) + Math.abs(want.y - eye.y) < 0.002;
    if (there) Object.assign(eye, want);
    aim();
    draw(!there);
    frame = there ? 0 : requestAnimationFrame(step);
  };

  paint();
  return {
    resize() {
      width = canvas.clientWidth;
      depth = canvas.clientHeight;
      if (!width || !depth) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, depth, false);
      camera.aspect = width / depth;
      camera.updateProjectionMatrix();
      const halfW = (box.maxX - box.minX) / 2 + margin;
      const halfH = (box.maxY - box.minY) / 2 + margin;
      // High enough for the whole floor at this shape of canvas, with room for the wall tops and the drift.
      height = Math.max(halfH / reach, halfW / (reach * camera.aspect)) * (1 + DRIFT / 2) + wall;
      hold();
      aim();
      draw();
    },
    setSelected(id) {
      if (id === selected) return;
      selected = id;
      const room = id ? rooms.get(id) : undefined;
      cap.visible = Boolean(room);
      if (room) {
        cap.geometry.dispose();
        cap.geometry = new ShapeGeometry(room.ring);
      }
      paint();
      draw();
    },
    setHover(id) {
      if (id === hover) return;
      hover = id;
      paint();
      draw(frame !== 0);
    },
    recolour() {
      colours = palette(canvas.ownerDocument.documentElement);
      paint();
      draw();
    },
    look(x = 0, y = 0) {
      want.x = x;
      want.y = y;
      if (frame || (eye.x === x && eye.y === y)) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    },
    pick(x, y) {
      if (!width) return undefined;
      const ray = new Raycaster();
      ray.setFromCamera(new Vector2((x / width) * 2 - 1, 1 - (y / depth) * 2), camera);
      return ray.intersectObjects(targets, false)[0]?.object.userData["id"] as string | undefined;
    },
    scale() {
      return pixels();
    },
    place(point) {
      if (!width) return undefined;
      const flat = at(point);
      const p = new Vector3(flat.x, flat.y, 0.4).project(camera);
      return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * depth };
    },
    zoom() {
      return zoom;
    },
    zoomBy(factor, x = width / 2, y = depth / 2) {
      const before = pixels();
      if (!before) return;
      // The point of the model under (x, y) stays under it.
      const mx = pan.x + (x - width / 2) / before;
      const my = pan.y - (y - depth / 2) / before;
      zoom = Math.max(1, Math.min(MOST_ZOOM, zoom * factor));
      const after = pixels();
      pan.x = mx - (x - width / 2) / after;
      pan.y = my + (y - depth / 2) / after;
      hold();
      aim();
      draw(true);
    },
    panBy(dx, dy) {
      const k = pixels();
      if (!k) return;
      pan.x -= dx / k;
      pan.y += dy / k;
      hold();
      aim();
      draw(true);
    },
    show(point) {
      if (zoom <= 1 || !width) return;
      const p = at(point);
      const k = pixels();
      const [vx, vy] = [(width / 2) * 0.8, (depth / 2) * 0.8];
      if (Math.abs(p.x - pan.x) * k <= vx && Math.abs(p.y - pan.y) * k <= vy) return;
      pan.x = p.x;
      pan.y = p.y;
      hold();
      aim();
      draw();
    },
    reset() {
      zoom = 1;
      pan.x = pan.y = 0;
      aim();
      draw();
    },
    settle() {
      draw();
    },
    dispose() {
      cancelAnimationFrame(frame);
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        object.geometry.dispose();
        for (const material of [object.material].flat()) material.dispose();
      });
      renderer.dispose();
    },
  };
}
