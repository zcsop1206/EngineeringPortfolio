// The SO-101 in 3D: the official URDF's link meshes (so101.bin, built by so101_mesh.py), posed by the
// URDF joint chain. World frame = URDF base frame: metres, z up, the arm reaches along +x at zero pose.
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Euler,
  GridHelper,
  Group,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export async function createArm(canvas, { manifest, binUrl }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(1);                       // the caller sizes the canvas in device pixels
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.01, 10);
  camera.up.set(0, 0, 1);
  const hemi = new HemisphereLight(0xffffff, 0x777777, 2.2);
  hemi.position.set(0, 0, 1);
  const sun = new DirectionalLight(0xffffff, 1.8);
  scene.add(hemi, sun, sun.target);
  const grid = new GridHelper(0.6, 12);
  grid.rotation.x = Math.PI / 2;
  grid.position.set(0.12, 0, 0);
  scene.add(grid);

  const buf = await (await fetch(binUrl)).arrayBuffer();
  const pos = new Float32Array(buf, 0, manifest.posBytes / 4);
  const idx = new Uint16Array(buf, manifest.posBytes, manifest.idxBytes / 2);
  const mats = { '3d_printed': new MeshLambertMaterial({ side: DoubleSide }), sts3215: new MeshLambertMaterial({ side: DoubleSide }) };   // decimation leaves a few open seams
  const links = {};
  const link = (name) => (links[name] ??= new Group());
  for (const m of manifest.meshes) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos.slice(m.v[0] * 3, (m.v[0] + m.v[1]) * 3), 3));
    g.setIndex(new BufferAttribute(idx.slice(m.i[0], m.i[0] + m.i[1]), 1));
    link(m.link).add(new Mesh(toCreasedNormals(g, Math.PI / 6), mats[m.mat]));
  }
  // joints: parent link -> fixed frame (xyz, rpy) -> rotor turning about its z -> child link
  const rotors = {};
  for (const j of manifest.joints) {
    const frame = new Object3D();
    frame.position.set(...j.xyz);
    frame.quaternion.setFromEuler(new Euler(j.rpy[0], j.rpy[1], j.rpy[2], 'ZYX'));   // URDF rpy = Rz(y) Ry(p) Rx(r)
    const rotor = new Object3D();
    frame.add(rotor);
    rotor.add(link(j.child));
    link(j.parent).add(frame);
    rotors[j.name] = { rotor, limit: j.limit };
  }
  const base = link('base_link');
  scene.add(base);
  const tip = link('gripper_frame_link');
  const jaw = new Vector3(0, 0, 0.012);           // a point between the jaws, in the gripper frame

  function setPose(q) {                           // q: URDF joint angles in radians, by joint name
    for (const [name, v] of Object.entries(q)) {
      const r = rotors[name];
      if (!r) continue;
      r.rotor.rotation.z = r.limit ? Math.min(r.limit[1], Math.max(r.limit[0], v)) : v;
    }
    base.updateMatrixWorld(true);
  }
  const shoulder = new Vector3();
  function tipWorld(q) {
    setPose(q);
    return tip.localToWorld(jaw.clone());
  }
  let W = 1, H = 1;
  function toScreen(p) {
    const v = p.clone().project(camera);
    return [(v.x + 1) * 0.5 * W, (1 - v.y) * 0.5 * H];
  }
  // "straight back and a little up" from the gripper, toward the shoulder, as a screen direction
  function backDir(q) {
    const t = tipWorld(q);
    rotors.shoulder_pan.rotor.getWorldPosition(shoulder);
    const back = new Vector3(shoulder.x - t.x, shoulder.y - t.y, 0).normalize().multiplyScalar(0.1);
    const a = toScreen(t), b = toScreen(t.clone().add(back).add(new Vector3(0, 0, 0.035)));
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  }

  // camera on a sphere about the arm, from the front-left, framed to fit the pane
  const target = new Vector3(0.21, 0, 0.19);
  const az = -1.15, el = 0.3, radius = 0.29;
  function resize(w, h) {
    W = w; H = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const vfov = (camera.fov * Math.PI) / 180, hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    const dist = radius / Math.sin(Math.min(vfov, hfov) / 2);
    camera.position.set(target.x + dist * Math.cos(el) * Math.cos(az), target.y + dist * Math.cos(el) * Math.sin(az), target.z + dist * Math.sin(el));
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sun.position.copy(camera.position).add(new Vector3(0, 0, 0.6));
    sun.target.position.copy(target);
    sun.target.updateMatrixWorld();
  }
  function colors(c) {
    renderer.setClearColor(new Color(c.bg));
    mats['3d_printed'].color.set(c.printed);
    mats.sts3215.color.set(c.servo);
    grid.material.color = new Color(c.grid);
    grid.material.vertexColors = false;
  }
  function render(q) {
    setPose(q);
    renderer.render(scene, camera);
    return toScreen(tip.localToWorld(jaw.clone()));
  }
  return { setPose, tipScreen: (q) => toScreen(tipWorld(q)), backDir, resize, colors, render };
}
