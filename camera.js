// The eye over the board. Its distance fits the whole board from the view's home angle, so turning never changes the size.
const LENS = Math.tan(14 * Math.PI / 180);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const VIEWS = { '2d': { yaw: 0, pitch: 1.553, home: 1.553 }, '3d': { yaw: 0, pitch: 1.02, home: 1.02 } };

export function createCamera(width, depth) {
  const cam = { ...VIEWS['3d'], zoom: 1, x: 0, z: 0, w: 1, h: 1 };
  const corners = [-1, 1].flatMap(a => [-1, 1].map(b => [a * width / 2, 0, b * depth / 2]));
  let right, up, ahead, eye, dist, shift = [0, 0];

  // Where a point falls: -1 to 1 across and up the screen, and how far away it is.
  const place = p => {
    const d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]], far = dot(d, ahead);
    return [dot(d, right) / (LENS * cam.w / cam.h * far) + shift[0], dot(d, up) / (LENS * far) + shift[1], far];
  };
  const stand = (x, z, away) => { dist = away; eye = [x - ahead[0] * away, -ahead[1] * away, z - ahead[2] * away]; };
  const spread = () => [0, 1].map(i => { const v = corners.map(c => place(c)[i]); return [Math.min(...v), Math.max(...v)]; });

  const face = (yaw, pitch) => {
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
    right = [cy, 0, -sy];
    ahead = [-sy * cp, -sp, -cy * cp];
    up = [-sy * sp, cp, -cy * sp];
  };

  cam.aim = () => {
    face(0, cam.home);
    shift = [0, 0];
    let near = width * 0.8, far = width * 12;
    for (let i = 0; i < 24; i++) {
      const mid = (near + far) / 2;
      stand(0, 0, mid);
      if (spread().some(([a, b]) => b - a > 1.93)) near = mid; else far = mid;
    }
    stand(0, 0, far);
    shift = spread().map(([a, b]) => -(a + b) / 2 / cam.zoom);
    face(cam.yaw, cam.pitch);
    stand(cam.x, cam.z, far / cam.zoom);
  };

  cam.matrix = () => {
    const near = dist * 0.2, far = dist * 4, a = (far + near) / (far - near), b = -2 * far * near / (far - near);
    const row = (v, k) => [v[0] * k, v[1] * k, v[2] * k, -dot(v, eye) * k];
    const depth = row(ahead, 1), X = row(right, cam.h / (cam.w * LENS)), Y = row(up, 1 / LENS);
    const rows = [X.map((v, i) => v + shift[0] * depth[i]), Y.map((v, i) => v + shift[1] * depth[i]), depth.map((v, i) => v * a + (i === 3 ? b : 0)), depth];
    return new Float32Array([0, 1, 2, 3].flatMap(i => rows.map(r => r[i])));
  };

  cam.toScreen = p => { const [x, y] = place(p); return [(x + 1) / 2 * cam.w, (1 - y) / 2 * cam.h]; };

  // The point under the pointer, at a given height over the board.
  cam.toBoard = (sx, sy, height = 0) => {
    const x = (sx / cam.w * 2 - 1 - shift[0]) * LENS * cam.w / cam.h, y = (1 - sy / cam.h * 2 - shift[1]) * LENS;
    const ray = [0, 1, 2].map(i => ahead[i] + right[i] * x + up[i] * y), t = (height - eye[1]) / ray[1];
    return [eye[0] + ray[0] * t, eye[2] + ray[2] * t];
  };
  return cam;
}
