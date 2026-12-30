/**
 * The planet: the page's own scroll unwinds the ribbon of Reels and Shorts from a small green
 * planet and then carries a rider around it. Hand-written WebGL 2, no libraries. Without WebGL,
 * without JavaScript or with reduced motion the page stays a plain column with a still picture
 * (see planet.css).
 */
(() => {
  const root = document.documentElement;
  const flight = document.querySelector('.flight');
  const stage = document.querySelector('.stage');
  const canvas = document.querySelector('.sky');
  const stops = [...document.querySelectorAll('.stop')];
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) return;

  const LAST = stops.length - 1;
  const AWAY = 4.2; // from the eye to the middle of the planet, in its radii
  const EDGE = Math.sqrt(AWAY * AWAY - 1);
  const TURNS = 5; // of the ribbon
  const TILT = 0.3;
  const FREE = 1.72; // the stop at which the ribbon is gone

  // For every stop: the middle of the planet (shares of the screen) and its radius (a share of
  // the height, on a narrow screen of the width).
  const WIDE = [
    [0.73, 0.55, 0.37],
    [0.67, 0.68, 0.24],
    [0.36, 0.73, 0.17],
    [0.64, 0.72, 0.19],
    [0.35, 0.76, 0.17],
    [0.64, 0.72, 0.2],
    [0.5, 1.98, 1.26],
  ];
  const TALL = [
    [0.5, 0.74, 0.37],
    [0.42, 0.76, 0.27],
    [0.12, 0.78, 0.28],
    [0.88, 0.78, 0.28],
    [0.12, 0.78, 0.28],
    [0.88, 0.78, 0.28],
    [0.5, 1.36, 1.3],
  ];
  // A phone on its side: the words take the left.
  const FLAT = [...Array(LAST)]
    .map((_, i) => (i ? [0.8, 0.66, 0.25] : [0.78, 0.56, 0.33]))
    .concat([[0.7, 1.98, 1.3]]);

  // The rider with the eagle, cut from assets/scene/rider.webp. A row is
  // "row:first half-column:dot sizes 0-9"; the picture is 84 dots across.
  const PARTS = {
    eagle: [
      '2:49:554',
      '3:48:4787',
      '4:49:68885000000057',
      '5:50:79989500000798',
      '6:51:8887885000888',
      '7:52:786888604887',
      '8:55:9999968995',
      '9:56:88888988',
      '10:57:788889653',
      '11:58:499999873',
      '12:61:88996',
      '13:56:6889996',
      '14:55:8897989',
      '15:56:66038655',
    ],
    tail: [
      '27:52:54',
      '28:47:3999',
      '29:46:68888',
      '30:45:88887',
      '31:44:99997',
      '32:39:788998',
      '33:38:879999',
      '34:39:8999',
      '35:38:8889',
    ],
    body: [
      '14:83:8',
      '15:82:996',
      '16:65:78600000888',
      '17:66:8988558888',
      '18:67:4999999993',
      '19:70:5888888800000000634',
      '20:75:38888800000078886',
      '21:76:89999950008999995',
      '22:75:388988885799999886',
      '23:76:999903578999998986',
      '24:71:369999887789999999897',
      '25:72:999989999999999999998',
      '26:63:68876898898898899999568887',
      '27:60:888898998888888889999400688',
      '28:55:999999999999999999999996',
      '29:56:788889998888888878898973',
      '30:55:68888899878888888888999',
      '31:56:99999999999999999999996',
      '32:55:78988999999889889889998',
      '33:56:9999998999999899999999',
      '34:53:7599999999999999899999895',
      '35:54:489999990689999999999999',
      '36:93:8',
    ],
    hind1: [
      '36:55:889',
      '37:50:388885',
      '38:51:9984',
      '39:50:88',
      '40:49:88',
      '41:48:88',
      '42:47:88',
      '43:44:588',
      '44:43:697',
      '45:42:899',
    ],
    hind2: [
      '36:63:899',
      '37:62:889',
      '38:61:699',
      '39:60:688',
      '40:61:885',
      '41:62:597',
      '42:65:894',
      '43:66:598',
      '44:67:3897',
      '45:70:99',
    ],
    fore1: [
      '36:95:99',
      '37:96:998',
      '38:97:499',
      '39:100:894',
      '40:101:383',
      '41:104:97',
      '42:105:88',
      '43:106:884',
      '44:107:498',
      '45:108:899',
    ],
    fore2: [
      '35:102:97',
      '36:103:883',
      '37:104:48',
      '38:107:95',
      '39:108:87',
      '40:109:88',
      '41:110:89',
      '42:111:88',
    ],
  };
  const ROW = Math.sqrt(3) / 2;
  const HOOF = 45;
  const dots = Object.fromEntries(
    Object.entries(PARTS).map(([name, rows]) => [
      name,
      rows.flatMap((row) => {
        const [j, x, sizes] = row.split(':');
        return [...sizes]
          .map((r, i) => [(+x + 2 * i) / 2, (+j + 0.5) * ROW, +r / 18])
          .filter((d) => d[2]);
      }),
    ]),
  );
  // How far a leg swings from where it is drawn, and when in the stride.
  const LEGS = { hind1: [1.15, 0], hind2: [-1.1, 0.7], fore1: [-1.5, 0.35], fore2: [-1.35, 1.1] };
  const HIP = 36 * ROW;

  const HEAD = `#version 300 es
  precision highp float;
  uniform vec2 size;      // the canvas, device pixels
  uniform vec3 spot;      // the middle of the planet (shares of the screen), focal length
  uniform float most;
  // The lens is shifted, so that the planet is a circle wherever it stands.
  vec4 project(vec3 p, float bias) {
    float w = max(${AWAY} - p.z, 0.02);
    float d = w - bias;
    return vec4(p.x * spot.z * 2.0 / size.x + (2.0 * spot.x - 1.0) * w,
      p.y * spot.z * 2.0 / size.y + (1.0 - 2.0 * spot.y) * w,
      ((d * 12.2 - 4.8) / 11.8) * w / max(d, 0.01), w);
  }
  `;
  const LAND = `
  uniform mat3 turn;
  uniform vec3 home;      // where the yurt stands: no hills there
  uniform float grown;    // the hills stand up when the ribbon is off
  float hash(ivec3 p) {
    uint h = uint(p.x + 512) * 374761393u + uint(p.y + 512) * 668265263u + uint(p.z + 512) * 2147483647u;
    h = (h ^ (h >> 13)) * 1274126177u;
    return float((h ^ (h >> 16)) & 65535u) / 65535.0;
  }
  float noise(vec3 p) {
    ivec3 i = ivec3(floor(p));
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec4 a = vec4(hash(i), hash(i + ivec3(1, 0, 0)), hash(i + ivec3(0, 1, 0)), hash(i + ivec3(1, 1, 0)));
    vec4 b = vec4(hash(i + ivec3(0, 0, 1)), hash(i + ivec3(1, 0, 1)), hash(i + ivec3(0, 1, 1)), hash(i + ivec3(1, 1, 1)));
    a = mix(a, b, f.z);
    a.xy = mix(a.xy, a.zw, f.y);
    return mix(a.x, a.y, f.x);
  }
  float land(vec3 p) {
    float where = smoothstep(0.46, 0.7, noise(p * 1.9 + 3.0));
    float ridge = 1.0 - abs(noise(p * 4.6 + 9.0) * 2.0 - 1.0);
    ridge = ridge * 0.72 + (1.0 - abs(noise(p * 10.0) * 2.0 - 1.0)) * 0.28;
    float open_ = smoothstep(0.965, 0.86, dot(p, home));
    return where * ridge * ridge * 0.16 * open_ * grown;
  }
  `;
  const ROUND = `
  float round_() {
    float d = length(gl_PointCoord - 0.5);
    float edge = max(fwidth(d), 0.001);
    return 1.0 - smoothstep(0.5 - edge, 0.5, d);
  }
  `;

  function program(vertex, fragment) {
    const p = gl.createProgram();
    for (const [type, text] of [
      [gl.VERTEX_SHADER, vertex],
      [
        gl.FRAGMENT_SHADER,
        `#version 300 es\nprecision highp float;\nout vec4 color;${ROUND}${fragment}`,
      ],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'a');
    gl.bindAttribLocation(p, 1, 'b');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const at = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const { name } = gl.getActiveUniform(p, i);
      at[name] = gl.getUniformLocation(p, name);
    }
    return { p, at };
  }

  const programs = {
    stars: program(
      `#version 300 es
      in vec3 a;
      uniform vec2 size, drift;
      uniform vec4 words;   // where the text is; no star may look like an accent
      out float free;
      void main() {
        vec2 at = fract(a.xy + drift * a.z) * 1.1 - 0.05;
        free = all(greaterThan(at, words.xy)) && all(lessThan(at, words.zw)) ? 0.0 : 1.0;
        gl_Position = vec4(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0);
        gl_PointSize = a.z * size.y / 900.0;
      }`,
      `in float free;
      uniform float night; void main() { color = vec4(vec3(1), round_() * night * free); }`,
    ),
    // The solid planet: green by day, black by night. It hides what is behind.
    ball: program(
      `${HEAD}${LAND}
      in vec3 a;
      uniform vec3 sun;
      out float day;
      void main() {
        vec3 n = turn * a;
        day = dot(n, sun);
        gl_Position = project(n * (0.992 + land(a) * 0.93), 0.0);
      }`,
      `in float day;
      void main() { color = vec4(vec3(47, 107, 94) / 255.0 * smoothstep(-0.03, 0.05, day), 1); }`,
    ),
    dots: program(
      `${HEAD}${LAND}
      in vec3 a;
      uniform vec3 sun;
      uniform float gap, fine;
      out float light;
      void main() {
        vec3 n = turn * a;
        float y = land(a);
        vec3 side = normalize(cross(a, vec3(0.31, 0.9, 0.2)));
        vec3 fore = cross(side, a);
        float e = 0.02;
        vec3 slope = normalize(a * e - side * (land(normalize(a + side * e)) - y) - fore * (land(normalize(a + fore * e)) - y));
        float lit = clamp(dot(turn * slope, sun), 0.0, 1.0);
        float day = smoothstep(-0.1, 0.25, dot(n, sun));
        float grass = noise(a * vec3(9, 14, 9));
        float r = mix(0.07 + 0.17 * grass * grass, 0.1 + 0.42 * lit, smoothstep(0.004, 0.03, y));
        r *= mix(0.55, 1.0, day) * gap * fine;
        gl_Position = project(n * (1.0 + y), 0.03);
        float px = 2.0 * r * spot.z / gl_Position.w;
        light = clamp(px / 1.5, 0.0, 1.0) * mix(0.55, 1.0, day);
        gl_PointSize = min(max(px, 1.5), most);
        if (n.z < -0.15 || r <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
      `in float light;
      void main() { float a = round_(); if (a < 0.02) discard; color = vec4(vec3(1), a * light); }`,
    ),
    // The ribbon: wound around the planet up to the place where it is pulled off, straight and
    // waving after it. The planet turns like a spool, so that place stays in front of us.
    ribbon: program(
      `${HEAD}
      in vec2 a;             // how far along, in turns; which edge
      uniform mat3 lean;
      uniform float left, gone, run, time, half_;
      out vec2 at;
      out float edge;
      const float TAU = 6.2831853;
      float lat(float s) { return mix(-0.98, 0.98, clamp(s / ${TURNS}.0, 0.0, 1.0)); }
      void main() {
        float s = a.x;
        float l0 = lat(s);
        float rad = 1.14 + 0.008 * s;
        float turn = min(s - left, 0.0) * TAU;
        float l = lat(min(s, left));
        vec3 p = rad * vec3(cos(l) * sin(turn), sin(l), cos(l) * cos(turn));
        vec3 north = vec3(-sin(l) * sin(turn), cos(l), -sin(l) * cos(turn));
        vec3 along = vec3(1, 0, 0);
        float off = max(s - left, 0.0) * TAU * cos(l) * rad + gone;
        float soft = smoothstep(0.0, 1.6, off);
        p += along * off + vec3(0, 1, 0) * soft * sin(off * 1.25 - time * 1.3) * 0.2 + vec3(0, 0, 1) * soft * (cos(off * 0.9 - time) * 0.24 + 0.1);
        float twist = soft * sin(off * 0.62 - time * 0.7) * 0.95;
        north = north * cos(twist) + vec3(0, 0, 1) * sin(twist) * soft;
        gl_Position = project(lean * (p + north * a.y * half_), 0.0);
        at = vec2((s * TAU * 0.92 - run) / 3.0, 0.5 - a.y * 0.5);
        edge = a.y;
      }`,
      `in vec2 at;
      in float edge;
      uniform sampler2D words;
      void main() {
        float ink = texture(words, at).r;
        // White with black words outside, black with a white edge inside.
        float rim = smoothstep(0.9 - fwidth(edge), 0.9, abs(edge));
        color = vec4(vec3(gl_FrontFacing ? 1.0 - ink : rim), 1);
      }`,
    ),
    // Dots that are given one by one: the rider, the yurt, the minutes, the messages.
    thing: program(
      `${HEAD}
      in vec3 a;
      in vec2 b;              // size of the dot, how bright
      uniform vec4 place;     // where, and how large
      uniform float lean, shade;
      out float light;
      void main() {
        float c = cos(lean), s = sin(lean);
        vec3 p = vec3(a.x * c - a.y * s, a.x * s + a.y * c, a.z) * place.w + place.xyz;
        gl_Position = project(p, 0.05);
        gl_PointSize = min(2.0 * b.x * (1.0 + shade * 1.2) * place.w * spot.z / gl_Position.w, most);
        light = b.y * (1.0 - shade);
        if (b.x <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
      `in float light;
      uniform float solid;
      void main() {
        if (solid > 0.5) { color = vec4(0, 0, 0, 1); return; }
        float a = round_();
        if (a < 0.02) discard;
        color = vec4(vec3(light), a);
      }`,
    ),
  };
  if (Object.values(programs).some((p) => !p)) return;
  root.classList.add('go');

  function mesh(list, parts, index) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW);
    const stride = parts.reduce((x, y) => x + y, 0);
    let from = 0;
    parts.forEach((n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, from * 4);
      from += n;
    });
    if (index) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW);
    }
    return { vao, buffer, count: index ? index.length : list.length / stride };
  }
  // A net of points, `across` by `down`, joined into triangles.
  function net(across, down, point, parts) {
    const list = [];
    const index = [];
    for (let j = 0; j <= down; j++) {
      for (let i = 0; i <= across; i++) {
        list.push(...point(i / across, j / down));
        if (i < across && j < down) {
          const q = j * (across + 1) + i;
          index.push(q, q + 1, q + across + 1, q + 1, q + across + 2, q + across + 1);
        }
      }
    }
    return mesh(list, parts, index);
  }

  // Dots at equal distances all over the ball.
  function skin(n) {
    const list = [];
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * i + 1) / n;
      const r = Math.sqrt(1 - y * y);
      const t = i * Math.PI * (3 - Math.sqrt(5));
      list.push(Math.cos(t) * r, y, Math.sin(t) * r);
    }
    return { ...mesh(list, [3]), gap: Math.sqrt((4 * Math.PI) / n) };
  }

  // A yurt: a drum, a dome and a ring on top. The solid part hides what stands behind.
  function yurt() {
    const outline = (v) => {
      if (v < 0.4) return [3.4, (v / 0.4) * 2.1];
      const q = (v - 0.4) / 0.6;
      return [3.62 - 3.02 * q ** 1.35, 2.1 + 2.35 * Math.sin(q * 1.45) ** 0.92];
    };
    const list = [];
    const rows = 46;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      const [r, y] = outline(v);
      const n = Math.max(6, Math.round((r * Math.PI * 2) / 0.155));
      for (let i = 0; i < n; i++) {
        const turn = ((i + (j & 1) / 2) / n) * Math.PI * 2;
        const x = Math.sin(turn);
        const z = Math.cos(turn);
        if (z < -0.35) continue; // the far side is never seen
        const aside = Math.abs(x * r + 0.9);
        if (aside < 0.55 && y < 1.6) continue; // the door stands open
        const jamb = aside < 0.8 && y < 1.85;
        // A woven band under the roof, a zigzag on the wall, ropes over the felt.
        const wave = Math.abs((((turn * 18) / Math.PI) % 2) - 1);
        const band = (y > 1.86 && y < 2.12) || Math.abs(y - 0.75 - wave * 0.55) < 0.1;
        const rope = v > 0.44 && ((turn * 9) / Math.PI) % 1 < 0.14;
        const light = Math.max(0, -x * 0.75 + z * 0.65);
        const size = jamb ? 0.09 : band || rope ? 0.022 : 0.034 + 0.05 * light;
        list.push(x * r, y, z * r, size, 1);
      }
    }
    const wall = (i, j) => {
      const [r, y] = outline(j);
      return [Math.sin(i * Math.PI * 2) * r * 0.97, y, Math.cos(i * Math.PI * 2) * r * 0.97, 1, 0];
    };
    return [mesh(list, [3, 2]), net(32, 16, wall, [3, 2])];
  }

  const ball = net(
    160,
    100,
    (i, j) => {
      const t = i * Math.PI * 2;
      const l = j * Math.PI;
      return [Math.sin(l) * Math.sin(t), Math.cos(l), Math.sin(l) * Math.cos(t)];
    },
    [3],
  );
  const coarse = skin(15000);
  const dense = skin(90000);
  const band = net(720, 6, (i, j) => [i * TURNS, j * 2 - 1], [2]);
  const [tent, tentSolid] = yurt();
  const free = mesh([], [3, 2]); // written anew for every frame
  const moon = net(
    96,
    1,
    (i, j) => {
      const t = i * Math.PI * 2;
      return [Math.sin(t) * j, Math.cos(t) * j, 0, 1, 0];
    },
    [3, 2],
  );
  const starList = [];
  let seed = 4127;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 420; i++) starList.push(random(), random(), 1.3 + random() ** 6 * 4);
  const stars = mesh(starList, [3]);

  let w = 0;
  let h = 0;
  let scale = 1;
  let sharp = 1; // lowered when the device cannot keep up
  let wide = true;
  let table = WIDE;
  let texts = [];
  const most = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1];
  const paper = gl.createTexture();

  function write() {
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.textBaseline = 'alphabetic';
    x.font = '500 218px Geologica, sans-serif';
    ['Reels', 'Shorts'].forEach((word, i) => {
      x.save();
      x.translate(i ? 940 : 70, 204);
      x.scale((i ? 960 : 720) / x.measureText(word).width, 1);
      x.fillText(word, 0, 0);
      x.restore();
    });
    gl.bindTexture(gl.TEXTURE_2D, paper);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    const sharper = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharper) gl.texParameterf(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }

  // How far the block that holds the element is moved from the corner of the screen.
  const inside = ({ offsetParent: box }) =>
    box && !box.classList.contains('stop') ? [box.offsetLeft, box.offsetTop] : [0, 0];
  function resize() {
    const box = canvas.getBoundingClientRect();
    w = box.width;
    h = box.height;
    const flat = h <= 540 && w > h;
    wide = w >= 900 || flat;
    table = flat ? FLAT : wide ? WIDE : TALL;
    scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.6e6 / (w * h))) * sharp;
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    texts = stops.map((stop) => {
      const all = [...stop.querySelectorAll('h1, h2, .words p, .lead, .along')];
      const left = Math.min(...all.map((e) => e.offsetLeft + inside(e)[0]));
      const top = Math.min(...all.map((e) => e.offsetTop + inside(e)[1]));
      const right = Math.max(...all.map((e) => e.offsetLeft + inside(e)[0] + e.offsetWidth));
      const low = Math.max(...all.map((e) => e.offsetTop + inside(e)[1] + e.offsetHeight));
      return [(left - 12) / w, (top - 12) / h, (right + 12) / w, (low + 12) / h];
    });
    if (!wide) {
      // Under the title the planet takes the room that is left.
      const low = texts[0][3] * h;
      const r = Math.min(0.37 * w, (h - low) / 2.7);
      table = [[0.5, (low + r * 1.32) / h, r / w], ...TALL.slice(1)];
    } else if (!flat) {
      // Beside the title: never so large that the ribbon reaches the words.
      const [x, y, r] = WIDE[0];
      table = [[x, y, Math.min(r, (0.245 * w) / h)], ...WIDE.slice(1)];
    }
  }

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const smooth = (a, b, x) => {
    const q = clamp((x - a) / (b - a));
    return q * q * (3 - 2 * q);
  };
  const mix = (a, b, q) => a + (b - a) * q;
  // Matrices are written column by column, as WebGL reads them.
  const times = (a, b) => {
    const out = [];
    for (let c = 0; c < 3; c++)
      for (let r = 0; r < 3; r++)
        out.push(a[r] * b[c * 3] + a[r + 3] * b[c * 3 + 1] + a[r + 6] * b[c * 3 + 2]);
    return out;
  };
  const about = ([x, y, z], t) => {
    const c = Math.cos(t);
    const s = Math.sin(t);
    const k = 1 - c;
    return [
      x * x * k + c,
      y * x * k + z * s,
      z * x * k - y * s,
      x * y * k - z * s,
      y * y * k + c,
      z * y * k + x * s,
      x * z * k + y * s,
      y * z * k - x * s,
      z * z * k + c,
    ];
  };
  const X = [1, 0, 0];
  const Y = [0, 1, 0];
  const Z = [0, 0, 1];
  // The rider gallops over the top, so the planet rolls towards us and to the left.
  const ROLL = [0, 0.5, Math.sqrt(0.75)];
  const lean = times(about(Z, TILT), about(X, 0.2));
  const rolled = (t) => Math.max(0, t - FREE) * 1.15;
  const HOME = [0, Math.cos(0.36), Math.sin(0.36)];
  // Where that is on the planet itself.
  const end = times(about(ROLL, rolled(LAST)), lean);
  const home = [0, 1, 2].map((c) =>
    [0, 1, 2].reduce((sum, r) => sum + end[c * 3 + r] * HOME[r], 0),
  );

  let where = 0; // where we are, in stops
  let rise = 0; // the arrival, 0 to 1
  let energy = 1;
  let time = 0;
  let last = 0;
  let speed = 0;
  let look = [0, 0];
  let gaze = [0, 0];
  let spin = 0; // what the visitor's own hand adds
  let push = 0;
  let held = null;
  let phase = 0;
  let running = 0;
  let onScreen = true;
  let slow = 0;
  const view = { x: 0.5, y: 0.5, r: 1 };

  function goal() {
    const box = flight.getBoundingClientRect();
    const t = clamp(-box.top / Math.max(1, box.height - h)) * LAST;
    // Linger at every stop, hurry in between.
    return t - (Math.sin(t * Math.PI * 2) / (Math.PI * 2)) * 0.86;
  }
  function at(t) {
    const i = Math.min(LAST - 1, Math.floor(t));
    const q = smooth(0, 1, t - i);
    return table[i].map((x, k) => mix(x, table[i + 1][k], q));
  }

  function begin(name) {
    const { p, at: u } = programs[name];
    gl.useProgram(p);
    gl.uniform2f(u.size, canvas.width, canvas.height);
    if (u.spot) gl.uniform3f(u.spot, view.x, view.y, view.r * EDGE * scale);
    if (u.most) gl.uniform1f(u.most, most);
    if (u.turn) {
      gl.uniformMatrix3fv(u.turn, false, view.turn);
      gl.uniform3fv(u.home, home);
      gl.uniform1f(u.grown, view.grown);
    }
    if (u.sun) gl.uniform3fv(u.sun, view.sun);
    return u;
  }
  function put(what, place, tilt = 0, shade = 0) {
    const u = begin('thing');
    gl.uniform4fv(u.place, place);
    gl.uniform1f(u.lean, tilt);
    gl.uniform1f(u.shade, shade);
    gl.uniform1f(u.solid, what.solid ? 1 : 0);
    gl.bindVertexArray(what.vao);
    if (what.solid) gl.drawElements(gl.TRIANGLES, what.count, gl.UNSIGNED_INT, 0);
    else gl.drawArrays(gl.POINTS, 0, what.count);
  }
  function scatter(list, place, tilt, dark) {
    if (!list.length) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, free.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STREAM_DRAW);
    free.count = list.length / 5;
    if (dark) put(free, place, tilt, 1);
    put(free, place, tilt);
  }
  tentSolid.solid = true;
  moon.solid = true;

  // The rider, 84 dots across; the hooves stand at y = 0.
  function rider(e) {
    const list = [];
    const rock = e * 0.035 * Math.sin(phase);
    const lift = -e * (0.5 - 0.5 * Math.cos(phase + 0.6)) * 1.3;
    const cos = Math.cos(rock);
    const sin = Math.sin(rock);
    const add = (dx, dy, r) => {
      const a = dx - 38;
      const b = dy - 28;
      list.push(
        a * cos - b * sin - 2,
        HOOF * ROW - (28 + a * sin + b * cos + lift),
        0,
        r * 1.22,
        1,
      );
    };
    for (const [a, b, r] of dots.body) add(a, b, r);
    for (const [a, b, r] of dots.tail) {
      const out = Math.max(0, 29 - a) / 10;
      add(a, b + e * Math.sin(phase * 1.1 + out * 2) * out * 1.5, r);
    }
    for (const name in LEGS) {
      const [swing, shift] = LEGS[name];
      const t = phase + shift;
      const reach = e * swing * (0.5 - 0.5 * Math.cos(t));
      const fold = e * 0.32 * Math.max(0, Math.sin(t));
      for (const [a, b, r] of dots[name]) {
        const d = b - HIP;
        add(a + reach * d, b - fold * d, r);
      }
    }
    // The wings beat, the body and the claws hold on to the glove.
    const beat = e * 0.8 * (0.5 - 0.5 * Math.cos(phase * 0.8));
    for (const [a, b, r] of dots.eagle) add(a, b < 11 ? 11 - (11 - b) * (1 - beat) : b, r);
    return list;
  }

  // One dot is one minute: thirty of them go around the planet. For the limit they lie like
  // the rings of a far planet, for the focus they stand up as the face of a clock.
  function minutes() {
    const there = smooth(1.45, 1.95, where) * (1 - smooth(3.3, 3.7, where));
    if (!there) return [];
    const up = smooth(2.1, 2.9, where);
    const tip = mix(1.23, 0, up);
    const roll = mix(-0.32, 0, up);
    const far = mix(1.62, 1.36, up);
    const list = [];
    for (let i = 0; i < 30; i++) {
      const t = (i / 30) * Math.PI * 2 + (1 - up) * time * 0.12;
      const x = Math.sin(t) * far;
      const y0 = Math.cos(t) * far;
      const y = y0 * Math.cos(tip);
      const z = -y0 * Math.sin(tip);
      list.push(
        x * Math.cos(roll) - y * Math.sin(roll),
        x * Math.sin(roll) + y * Math.cos(roll),
        z,
      );
      list.push(0.058 * smooth(i / 30, i / 30 + 0.2, there * 1.2), 1);
    }
    return list;
  }

  // Two messages come down to the planet, the rest is turned away before it gets there.
  function letters() {
    const q = smooth(3.45, 3.95, where) * (1 - smooth(4.15, 4.5, where));
    if (!q) return [];
    const list = [];
    [
      [2.45, 1, 0.5],
      [0.62, 1, -0.55],
      [2.02, 0, 0.7],
      [1.12, 0, -0.7],
      [2.95, 0, 0.5],
      [0.12, 0, -0.4],
    ].forEach(([t, comes, bend]) => {
      const n = comes ? 20 : 15;
      for (let i = 0; i < n * q; i++) {
        const k = i / (n - 1);
        let r = mix(table === FLAT ? 1.75 : 3, 1.05, k);
        let a = t + bend * (1 - k) ** 2;
        if (!comes) {
          // A bow that comes near and goes back.
          const m = k * 2 - 1;
          r = 1.42 + m * m * 0.42;
          a = t + m * 0.26;
        }
        const tip = comes && i === n - 1;
        list.push(
          Math.cos(a) * r,
          Math.sin(a) * r,
          0.1,
          tip ? 0.1 : comes ? 0.034 : 0.02,
          comes ? 1 : 0.5,
        );
      }
    });
    return list;
  }

  const DAY = [-0.52, 0.5, 0.69];
  function draw() {
    const [cx, cy, r] = at(where);
    const up = 1 - (1 - rise) ** 3;
    const unit = wide ? h : w;
    view.r = r * unit * mix(0.25, 1, up);
    view.x = cx - gaze[0] * 0.008;
    view.y = mix(cy + 0.25, cy, up) - gaze[1] * 0.008;

    const wound = TURNS - 0.32;
    // Half of the ribbon is off at the first stop, all of it a little later.
    const left =
      where < 1
        ? mix(wound, TURNS * 0.5, smooth(0, 1, where))
        : mix(TURNS * 0.5, 0, clamp((where - 1) / 0.45) ** 1.5);
    const gone = Math.max(0, where - 1.42) ** 1.3 * 60;
    const hand = about(Y, spin + (1 - up) * -3);
    const base = times(lean, hand);
    view.turn = times(about(ROLL, rolled(where)), times(base, about(Y, -left * Math.PI * 2)));
    if (where > FREE) view.turn = times(about(ROLL, rolled(where)), times(lean, hand));
    view.grown = smooth(0.9, 1.7, where);
    // Evening comes between the messages and the sleep.
    const dusk = smooth(4.2, 5, where) * (1 - smooth(5.2, 6, where) * 0.86);
    const s = [
      mix(DAY[0], wide ? 0.86 : -0.86, dusk),
      mix(DAY[1], 0.34, dusk),
      mix(DAY[2], -0.62, dusk),
    ];
    const long = Math.hypot(...s);
    view.sun = s.map((v) => v / long);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    let u = begin('stars');
    gl.uniform1f(u.night, 0.55 + 0.35 * dusk);
    gl.uniform2f(u.drift, where * 0.02 - gaze[0] * 0.002, where * 0.006);
    gl.uniform4fv(u.words, texts[Math.round(where)]);
    gl.bindVertexArray(stars.vao);
    gl.drawArrays(gl.POINTS, 0, Math.min(stars.count, Math.round((w * h) / 4200)));

    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    begin('ball');
    gl.bindVertexArray(ball.vao);
    gl.drawElements(gl.TRIANGLES, ball.count, gl.UNSIGNED_INT, 0);

    if (where < 2.2) {
      u = begin('ribbon');
      gl.uniformMatrix3fv(u.lean, false, base);
      gl.uniform1f(u.left, left);
      gl.uniform1f(u.gone, gone);
      gl.uniform1f(u.run, time * 0.35);
      gl.uniform1f(u.time, time);
      gl.uniform1f(u.half_, 0.165);
      gl.bindVertexArray(band.vao);
      gl.drawElements(gl.TRIANGLES, band.count, gl.UNSIGNED_INT, 0);
    }

    // The yurt waits where the ride ends.
    const turnHome = (LAST - where) * 1.15;
    const camp = turnHome < 1.5;
    const small = wide ? 0.04 : 0.031;
    const yurtAt = -turnHome - (wide ? 0.24 : 0.15);
    const stand = (t, sink = 0) => [
      Math.sin(t) * HOME[1] * (1 - sink),
      Math.cos(t) * HOME[1] * (1 - sink),
      HOME[2],
    ];
    if (camp) put(tentSolid, [...stand(-yurtAt, 0.004), small], yurtAt);

    gl.enable(gl.BLEND);
    gl.depthMask(false);
    const close = smooth(5.2, 5.75, where);
    for (const [cover, fine] of [
      [coarse, 1 - close],
      [dense, close],
    ]) {
      if (!fine) continue;
      u = begin('dots');
      gl.uniform1f(u.gap, cover.gap);
      gl.uniform1f(u.fine, fine);
      gl.bindVertexArray(cover.vao);
      gl.drawArrays(gl.POINTS, 0, cover.count);
    }
    if (camp) put(tent, [...stand(-yurtAt, 0.004), small], yurtAt);
    if (where > 3.4) scatter(letters(), [0, 0, 0, 1], 0);

    // Focus: something black slides over the planet and leaves only its edge.
    const cover = smooth(2.3, 3, where) - smooth(3, 3.7, where);
    if (cover > 0) {
      gl.disable(gl.DEPTH_TEST);
      const side = where < 3 ? 1 - cover : cover - 1;
      put(moon, [side * 2.6 + 0.07, -0.06 - Math.abs(side) * 0.5, 0, 0.955], 0);
      gl.enable(gl.DEPTH_TEST);
    }
    scatter(minutes(), [0, 0, 0, 1], 0);

    // The rider comes over the edge when the ribbon is gone and stays on top.
    const came = smooth(1.62, 2, where);
    if (came > 0) {
      const t = mix(-1.9, wide ? -0.02 : 0, came) - close * (wide ? 0.06 : 0.14);
      const large = mix(wide ? 0.019 : 0.0145, wide ? 0.0056 : 0.0056, smooth(5, 6, where));
      gl.disable(gl.DEPTH_TEST);
      scatter(rider(clamp(energy * 1.4)), [...stand(t, 0.002), large], -t, true);
    }
    gl.bindVertexArray(null);
    lay(up);
  }

  // The words stand on a wide orbit around the planet and go around with it.
  function lay(up) {
    stops.forEach((stop, i) => {
      const away = i - where;
      const seen = 1 - smooth(0.2, 0.46, Math.abs(away));
      stop.style.opacity = (i ? seen : seen * smooth(0.1, 0.7, up)).toFixed(3);
      stop.classList.toggle('near', seen > 0.5);
      if (!seen) {
        stop.style.transform = 'translateX(-200vw)';
        return;
      }
      const [cx, cy] = table[i];
      const turn = away * 62;
      stop.style.transformOrigin = `${(cx * 100).toFixed(1)}% ${(Math.min(cy, 1.2) * 100).toFixed(1)}%`;
      stop.style.transform = turn ? `rotate(${turn.toFixed(2)}deg)` : 'none';
      stop.style.setProperty('--turn', `${(clamp(-away, -1, 1) * 40 + gaze[0] * 6).toFixed(2)}deg`);
    });
  }

  function frame(now) {
    const passed = last ? (now - last) / 1000 : 0.016;
    const dt = Math.min(0.05, passed);
    if (last && now - last > 34 && document.visibilityState === 'visible') slow++;
    else slow = Math.max(0, slow - 0.25);
    last = now;
    if (slow > 24 && sharp > 0.5) {
      sharp *= 0.75;
      slow = 0;
      resize();
    }
    // The ribbon and the horse slow down together with everything else.
    time += dt * clamp(energy * 1.6);
    rise = Math.min(1, rise + Math.min(0.3, passed) / 1.9);
    const to = goal();
    const step = (to - where) * (1 - Math.exp(-dt * 8));
    where = Math.abs(to - where) < 0.0004 ? to : where + step;
    speed += (step / dt - speed) * 0.12;
    phase += dt * (5 + 8 * clamp(Math.abs(speed))) * clamp(energy * 1.4);
    for (const k of [0, 1]) gaze[k] += (look[k] - gaze[k]) * (1 - Math.exp(-dt * 3));
    if (held === null) {
      spin += push * dt;
      push *= Math.exp(-dt * 1.6);
      if (Math.abs(push) > 0.02) energy = Math.max(energy, 0.5);
      // On the way to the other stops the planet turns back to where the story needs it.
      const back = smooth(0.3, 1.4, where);
      if (back) {
        const near = Math.round(spin / (Math.PI * 2)) * Math.PI * 2;
        spin += (near - spin) * (1 - Math.exp(-dt * 9 * back));
        push *= 1 - back;
      }
    }
    if (where !== to) energy = 1;
    // A few seconds after the last sign of the visitor everything glides to a stop.
    energy = Math.max(0, energy - dt / 3.5);
    draw();
    const busy = energy > 0 || rise < 1 || where !== to || held !== null;
    running = busy && onScreen ? requestAnimationFrame(frame) : 0;
    if (!running) last = 0;
  }
  function wake(power = 1) {
    energy = Math.max(energy, power);
    if (!running && onScreen) running = requestAnimationFrame(frame);
  }

  resize();
  write();
  if (document.fonts)
    document.fonts
      .load('500 100px Geologica')
      .then(write)
      .then(() => wake());
  addEventListener('scroll', () => wake(), { passive: true });
  addEventListener('resize', () => {
    resize();
    wake();
  });
  if (matchMedia('(hover: hover)').matches) {
    flight.addEventListener('pointermove', (e) => {
      look = [(e.clientX / w) * 2 - 1, (e.clientY / h) * 2 - 1];
      wake(0.6);
    });
  }
  // The planet can be turned by hand: sideways, up and down stay with the page.
  stage.addEventListener('pointerdown', (e) => {
    if (e.button || where > 1.3 || e.target.closest('.words, .lead, h1, a')) return;
    held = e.clientX;
    push = 0;
    stage.setPointerCapture(e.pointerId);
    root.classList.add('held');
    wake();
  });
  stage.addEventListener('pointermove', (e) => {
    if (held === null) return;
    const by = (e.clientX - held) / view.r;
    held = e.clientX;
    spin += by;
    push = mix(push, by * 60, 0.3);
    wake();
  });
  for (const name of ['pointerup', 'pointercancel']) {
    stage.addEventListener(name, () => {
      held = null;
      push = clamp(push, -9, 9);
      root.classList.remove('held');
    });
  }
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) wake();
  }).observe(flight);
  document.querySelector('.pill').addEventListener('click', (e) => {
    e.preventDefault();
    const box = flight.getBoundingClientRect();
    scrollTo({ top: scrollY + box.top + (box.height - h) / LAST, behavior: 'smooth' });
  });
  document.querySelector('.pill').addEventListener('focus', () => {
    if (where > 0.3) scrollTo({ top: 0 });
  });
  canvas.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(running);
    onScreen = false;
    root.classList.remove('go');
    for (const stop of stops) stop.removeAttribute('style');
  });
  wake();
})();
