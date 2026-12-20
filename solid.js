// Draws solid shapes with WebGL: shapes are turned into triangles once, then lit by one lamp.
export const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

// Spins a profile of [radius, height] points around the vertical axis, from the bottom up.
export function lathe(profile, sides = 28) {
  const out = [];
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1], [r1, y1] = profile[i];
    const long = Math.hypot(r1 - r0, y1 - y0), nr = (y1 - y0) / long, ny = (r0 - r1) / long;
    for (let k = 0; k < sides; k++) {
      const at = (r, y, turn) => {
        const a = turn / sides * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
        return [r * c, y, r * s, nr * c, ny, nr * s];
      };
      const a = at(r0, y0, k), b = at(r0, y0, k + 1), c = at(r1, y1, k), d = at(r1, y1, k + 1);
      out.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
  }
  return out;
}

// A unit box standing on the ground.
export const BOX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]].flatMap(n => {
  const u = n[1] ? [1, 0, 0] : [0, 1, 0];
  const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  return [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => {
    const p = [0, 1, 2].map(i => (n[i] + u[i] * a + v[i] * b) / 2);
    return [p[0], p[1] + 0.5, p[2], ...n];
  });
});

// A flat plate with any outline: its top is cut into triangles one corner at a time, its edge is a wall.
export function plate(points, height) {
  const out = [], cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const turn = Math.sign(points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0));
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length], long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const n = [(q[1] - p[1]) / long * turn, 0, (p[0] - q[0]) / long * turn];
    for (const [c, y] of [[p, 0], [q, 0], [q, height], [p, 0], [q, height], [p, height]]) out.push(c[0], y, c[1], ...n);
  });
  const left = [...points];
  for (let i = 0, misses = 0; left.length > 2 && misses <= left.length;) {
    const k = i % left.length, a = left.at(k - 1), b = left[k], c = left[(k + 1) % left.length];
    const hit = p => p !== a && p !== b && p !== c && [[a, b], [b, c], [c, a]].every(([u, v]) => cross(u, v, p) * turn >= 0);
    if (cross(a, b, c) * turn > 0 && !left.some(hit)) {
      for (const p of [a, b, c]) out.push(p[0], height, p[1], 0, 1, 0);
      left.splice(k, 1);
      misses = 0;
    } else { i++; misses++; }
  }
  return out;
}

// Places shapes in the world as one list of numbers: position, normal and color per corner.
export function bake(pieces) {
  const out = [];
  for (const { shape, x = 0, y = 0, z = 0, size = [1, 1, 1], turn = 0, color } of pieces) {
    const c = Math.cos(turn), s = Math.sin(turn), [w, h, d] = size;
    for (let i = 0; i < shape.length; i += 6) {
      const px = shape[i] * w, pz = shape[i + 2] * d;
      const nx = shape[i + 3] / w, ny = shape[i + 4] / h, nz = shape[i + 5] / d, n = Math.hypot(nx, ny, nz);
      out.push(x + px * c + pz * s, y + shape[i + 1] * h, z - px * s + pz * c, (nx * c + nz * s) / n, ny / n, (nz * c - nx * s) / n, ...color);
    }
  }
  return new Float32Array(out);
}

const SOLID = [`#version 300 es
layout(location=0) in vec3 pos; layout(location=1) in vec3 normal; layout(location=2) in vec3 color;
uniform mat4 view; out vec3 n; out vec3 c;
void main() { gl_Position = view * vec4(pos, 1.); n = normal; c = color; }`, `#version 300 es
precision mediump float; in vec3 n; in vec3 c; out vec4 o;
void main() { float lamp = max(dot(normalize(n), normalize(vec3(-.45, .85, .35))), 0.); o = vec4(c * (.46 + .64 * lamp), 1.); }`];

const FLAT = [`#version 300 es
layout(location=0) in vec3 pos; layout(location=1) in vec2 spot;
uniform mat4 view; out vec2 s;
void main() { gl_Position = view * vec4(pos, 1.); s = spot; }`, `#version 300 es
precision mediump float; in vec2 s; uniform sampler2D image; out vec4 o;
void main() { o = texture(image, s); }`];

export function createPainter(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!gl) return null;
  const program = sources => {
    const p = gl.createProgram();
    sources.forEach((source, i) => {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(p, shader);
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return { p, view: gl.getUniformLocation(p, 'view') };
  };
  const solid = program(SOLID), flat = program(FLAT);
  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  // A list of triangles that can be filled again; parts are the numbers of each field of a corner.
  function batch(parts) {
    const vao = gl.createVertexArray(), buffer = gl.createBuffer(), stride = parts.reduce((a, b) => a + b);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    parts.reduce((from, n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, from * 4);
      return from + n;
    }, 0);
    let count = 0;
    return {
      fill(data) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
        count = data.length / stride;
      },
      draw() { gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, count); },
    };
  }

  return {
    solids: () => batch([3, 3, 3]),
    flats: () => batch([3, 2]),
    image(source) {
      const texture = gl.createTexture(), sharp = gl.getExtension('EXT_texture_filter_anisotropic');
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      return texture;
    },
    begin() {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    solid(view, ...batches) {
      gl.useProgram(solid.p);
      gl.uniformMatrix4fv(solid.view, false, view);
      batches.forEach(b => b.draw());
    },
    flat(view, texture, b) {
      gl.useProgram(flat.p);
      gl.uniformMatrix4fv(flat.view, false, view);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      b.draw();
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
  };
}

// A rectangle lying on the board, as two triangles showing a part of an image, from its left to its right.
export const sheet = (x, z, w, d, y, from = 0, to = 1) => [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]
  .flatMap(([u, v]) => [x + (u - 0.5) * w, y, z + (v - 0.5) * d, from + u * (to - from), v]);
