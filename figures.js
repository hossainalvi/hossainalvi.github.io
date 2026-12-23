/* hairline kernel sha256:346b48bdef2cdfafd5343eba01494255cf75f9c078e6fcd1aafc62bab62980a1 */
/*
 * HL: everything a figure may call. Read this index; the code under it is the
 * package's src/core, unchanged, and a figure should not need to read it.
 *
 * Every figure is drawn in a 400 × 320 viewBox. World space is x/y on the
 * ground and z up. Plates are filled with the ground colour and painted back
 * to front, so a nearer one covers a farther one: append in that order. At
 * the default camera, Cam(45, 0.5, S), +x runs down to the right and +y down
 * to the left, so the corner with the largest x and y is nearest the viewer:
 * append by ascending x + y, from the far corner (smallest x and y) to it.
 *
 * Camera
 *   Cam(azDeg, k, S)                       a camera: azimuth in degrees, k = sin(elevation) (0.5 is the 2:1 view), S = scale
 *   fit(C, points, cx, cy)                 centres the box of [x, y, z] points on (cx, cy); call it once, before proj
 *                                          it only centres, it never scales: choose S by trying values, with the most extreme pose in points.
 *                                          The six figures use S 1.42 to 2.12; the boxes they fit come out 230 to 310 wide and 180 to 245 tall
 *   proj(C)                                returns P(x, y, z), which gives [sx, sy]
 *   unproj(C, sx, sy, z)                   the world [x, y] under a screen point, on the plane at height z
 *   facing(C)                              returns front(sample): whether a ring sample faces the camera
 * Rounded solids
 *   rrect(u0, v0, u1, v1, r, n)            a rounded rectangle, as a ring of samples {u, v, nu, nv}
 *   circ(R, n)                             a circle, as a ring
 *   rings(x0, y0, x1, y1, r, b)            [ring, inner]: a rounded footprint and its crease ring, inset by b
 *                                          r, the corner radius, is cut to half the shorter side. b, the crease's inset in world units
 *                                          (0.6 to 2.2 in the figures), must stay under half the shorter side or the crease turns inside out
 *   prism(P, front, ring, inner, z0, z1)   {sil, crease}: a solid standing from z0 to z1, as two path strings
 *   ringAt(P, ring, z)                     the ring's points, projected at height z
 *   run(ring, keep)                        the one cyclic run of samples that pass keep
 *   hull(points)                           the convex hull of screen points
 *   extremes(P, ring)                      [left, right, nearest] samples: where dashed drops fall from
 *   fillet(points, radii, n)               rounds every vertex of a closed polygon; returns the new points
 *                                          radii is an array, one radius per vertex, each cut to half its shorter edge; a single number gives NaN.
 *                                          n is the steps round each corner, default 4: each vertex becomes n + 1 points
 *   ghost(P, front, ring, z0, depth)       a reflection's path {d, y0, y1}; reflect() draws it for you
 * Paths and numbers
 *   poly(points)                           a closed path string
 *   open(points)                           an open polyline string
 *   seg(a, b)                              one segment between two screen points [sx, sy], as its own subpath; project world points with P first
 *   clamp(v, a, b)
 *   lerp(a, b, t)
 *   rad(deg)
 *   r2(n)                                  two decimals
 * The continuous clock: one spring per moving number
 *   spring(x, opts)                        at rest on x; write .t to retarget; opts {k, c, m, eps}, default k 100, c 18, m 1
 *   stepS(sp, dt)                          advances by dt seconds; returns whether it is still moving
 * The discrete clock: a 700ms tween on (.32, .72, 0, 1)
 *   tween(v, dur)                          at rest on v; dur defaults to 700 (ms)
 *   tset(tw, to, now, delay)               retargets from where it is, after delay ms: the stagger
 *                                          the same target again does nothing, so calling it on every pointer move is safe
 *   tval(tw, now)                          its value at now
 *   tdone(tw, now)                         whether it has landed
 *   bezier(x1, y1, x2, y2)                 a CSS cubic-bezier, as a function of progress
 *   EASE_LIFT                              the lift curve itself
 *   reducedMotion()                        true when the reader asked for less motion; springs and tweens already land at once
 *   setReducedMotion(on)                   the loop's business, not a figure's
 * Drawing
 *   mk(tag, attrs, parent)                 one svg element: the only way a figure makes a node
 *   solid(parent)                          {g, sil, cr}: a group holding a silhouette path and a crease path
 *   put(solid, paths)                      writes prism()'s {sil, crease} into solid()'s {sil, cr}: sil into sil, crease into cr
 *   flatDot(parent, C, r, cls)             a dot lying on the ground plane; cls is "dot", "dot m" or "dot off"
 *   place(el, point)                       moves a dot or a circle to [sx, sy]
 *   reflect(svg, parent, P, front, ring, z0, depth)   a fading mirror under a solid
 *   fade(svg, y0, y1, a0)                  a vertical fade, as a mask; returns the value for a mask attribute
 * Life
 *   register(stage, tick)                  joins the one frame loop; tick(dt in seconds, now in ms) returns true to ask for another frame; gives {wake, unregister}
 *   pointer(stage, handlers)               {move(point), down(point), leave()}, points in viewBox units; returns its disposer
 *   disposer()                             {add, on, dispose}: collects tear-down, so destroy is bag.dispose
 * The bench's business, not a figure's
 *   css(lightDark)
 *   inject(root)
 *   tour(stage, stops, onStop)             an unseen pointer that walks the stops, [x, y] in viewBox units or null to leave, and gives way to a real one; onStop(i) on each arrival; returns {stop}
 *   LAP                                    the default stops: a diamond around the centre, then a leave
 *
 * Classes, on path, polygon, ellipse and line. They are the whole palette; a
 * figure sets no colour, width or fill of its own.
 *     (none)   filled with the ground colour, medium stroke
 *     sil      the silhouette's stroke        hi    the bright stroke: the only highlight
 *     lo       the dim stroke                 nf    no fill        fo   fill only, no stroke
 *     dash     a dashed guide
 *     dot      a bright dot                   dot m   a medium dot     dot off   a dim dot
 */
var HL = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // packages/hairline/src/core/kernel.ts
  var kernel_exports = {};
  __export(kernel_exports, {
    Cam: () => Cam,
    EASE_LIFT: () => EASE_LIFT,
    LAP: () => LAP,
    bezier: () => bezier,
    circ: () => circ,
    clamp: () => clamp,
    css: () => css,
    disposer: () => disposer,
    extremes: () => extremes,
    facing: () => facing,
    fade: () => fade,
    fillet: () => fillet,
    fit: () => fit,
    flatDot: () => flatDot,
    ghost: () => ghost,
    hull: () => hull,
    inject: () => inject,
    lerp: () => lerp,
    mk: () => mk,
    open: () => open,
    place: () => place,
    pointer: () => pointer,
    poly: () => poly,
    prism: () => prism,
    proj: () => proj,
    put: () => put,
    r2: () => r2,
    rad: () => rad,
    reducedMotion: () => reducedMotion,
    reflect: () => reflect,
    register: () => register,
    ringAt: () => ringAt,
    rings: () => rings,
    rrect: () => rrect,
    run: () => run,
    seg: () => seg,
    setReducedMotion: () => setReducedMotion,
    solid: () => solid,
    spring: () => spring,
    stepS: () => stepS,
    tdone: () => tdone,
    tour: () => tour,
    tset: () => tset,
    tval: () => tval,
    tween: () => tween,
    unproj: () => unproj
  });

  // packages/hairline/src/core/iso.ts
  var clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  var lerp = (a, b, t) => a + (b - a) * t;
  var rad = (d) => d * Math.PI / 180;
  var r2 = (n) => Math.round(n * 100) / 100;
  var poly = (pts) => "M" + pts.map((p) => r2(p[0]) + " " + r2(p[1])).join("L") + "Z";
  var seg = (a, b) => `M${r2(a[0])} ${r2(a[1])}L${r2(b[0])} ${r2(b[1])}`;
  var open = (pts) => pts.length < 2 ? "" : "M" + pts.map((p) => r2(p[0]) + " " + r2(p[1])).join("L");
  var Cam = (azDeg, k, S) => ({ az: rad(azDeg), k, S, ox: 0, oy: 0 });
  function proj(C) {
    const c = Math.cos(C.az), s = Math.sin(C.az), zf = Math.sqrt(1 - C.k * C.k);
    return (x, y, z) => {
      const X = x * c - y * s, Y = x * s + y * c;
      return [C.ox + C.S * X, C.oy + C.S * (Y * C.k - z * zf)];
    };
  }
  function unproj(C, sx, sy, z) {
    const c = Math.cos(C.az), s = Math.sin(C.az), zf = Math.sqrt(1 - C.k * C.k);
    const X = (sx - C.ox) / C.S, Y = ((sy - C.oy) / C.S + z * zf) / C.k;
    return [X * c + Y * s, -X * s + Y * c];
  }
  function fit(C, pts, cx, cy) {
    C.ox = 0;
    C.oy = 0;
    const P = proj(C);
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    for (const p of pts) {
      const q = P(p[0], p[1], p[2]);
      a = Math.min(a, q[0]);
      b = Math.max(b, q[0]);
      c = Math.min(c, q[1]);
      d = Math.max(d, q[1]);
    }
    C.ox = cx - (a + b) / 2;
    C.oy = cy - (c + d) / 2;
  }
  function rrect(u0, v0, u1, v1, r, n = 4) {
    r = Math.max(0, Math.min(r, (u1 - u0) / 2, (v1 - v0) / 2));
    const out = [];
    for (const [cu, cv, a0] of [[u1 - r, v1 - r, 0], [u0 + r, v1 - r, 90], [u0 + r, v0 + r, 180], [u1 - r, v0 + r, 270]])
      for (let k = 0; k <= n; k++) {
        const a = rad(a0 + 90 * k / n), ca = Math.cos(a), sa = Math.sin(a);
        out.push({ u: cu + r * ca, v: cv + r * sa, nu: ca, nv: sa });
      }
    return out;
  }
  function circ(R, n = 96) {
    const out = [];
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      out.push({ u: R * ca, v: R * sa, nu: ca, nv: sa });
    }
    return out;
  }
  function hull(input) {
    const pts = input.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) {
      while (lo.length > 1 && x(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
      lo.push(p);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      while (up.length > 1 && x(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop();
      up.push(p);
    }
    lo.pop();
    up.pop();
    return lo.concat(up);
  }
  var ringAt = (P, ring, z) => ring.map((q) => P(q.u, q.v, z));
  var facing = (C) => {
    const s = Math.sin(C.az), c = Math.cos(C.az);
    return (q) => q.nu * s + q.nv * c >= -1e-6;
  };
  function run(ring, keep) {
    const n = ring.length;
    let s = -1;
    for (let i = 0; i < n; i++) if (keep(ring[i]) && !keep(ring[(i + n - 1) % n])) {
      s = i;
      break;
    }
    if (s < 0) return keep(ring[0]) ? ring.slice() : [];
    const out = [];
    for (let k = 0; k < n && keep(ring[(s + k) % n]); k++) out.push(ring[(s + k) % n]);
    return out;
  }
  function prism(P, front, ring, inner, z0, z1) {
    return {
      sil: poly(hull(ringAt(P, ring, z1).concat(ringAt(P, ring, z0)))),
      crease: inner ? open(ringAt(P, run(inner, front), z1)) : ""
    };
  }
  var rings = (x0, y0, x1, y1, r, b) => [
    rrect(x0, y0, x1, y1, r),
    rrect(x0 + b, y0 + b, x1 - b, y1 - b, Math.max(0.3, r - b))
  ];
  function extremes(P, ring) {
    const pr = ring.map((q) => P(q.u, q.v, 0));
    let a = 0, b = 0, c = 0;
    pr.forEach((p, k) => {
      if (p[0] < pr[a][0]) a = k;
      if (p[0] > pr[b][0]) b = k;
      if (p[1] > pr[c][1]) c = k;
    });
    return [ring[a], ring[b], ring[c]];
  }
  function fillet(pts, rs, n = 4) {
    const m = pts.length, out = [];
    for (let i = 0; i < m; i++) {
      const a = pts[(i + m - 1) % m], p = pts[i], b = pts[(i + 1) % m];
      const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
      const t = Math.min(rs[i], la / 2, lb / 2);
      const p1 = [p[0] + (a[0] - p[0]) / la * t, p[1] + (a[1] - p[1]) / la * t];
      const p2 = [p[0] + (b[0] - p[0]) / lb * t, p[1] + (b[1] - p[1]) / lb * t];
      for (let k = 0; k <= n; k++) {
        const s = k / n, w = 1 - s;
        out.push([w * w * p1[0] + 2 * w * s * p[0] + s * s * p2[0], w * w * p1[1] + 2 * w * s * p[1] + s * s * p2[1]]);
      }
    }
    return out;
  }
  function ghost(P, front, ring, z0, depth) {
    const f = run(ring, front), lowP = ringAt(P, f, z0 - depth);
    return {
      d: open(lowP) + [f[0], f[f.length - 1]].map((q) => seg(P(q.u, q.v, z0), P(q.u, q.v, z0 - depth))).join(""),
      y0: Math.min(...ringAt(P, f, z0).map((p) => p[1])),
      y1: Math.max(...lowP.map((p) => p[1])) + 2
    };
  }

  // packages/hairline/src/core/motion.ts
  var reduced = false;
  var setReducedMotion = (on) => {
    reduced = on;
  };
  var reducedMotion = () => reduced;
  function spring(x, o = {}) {
    return { x, v: 0, t: x, k: o.k ?? 100, c: o.c ?? 18, m: o.m ?? 1, eps: o.eps ?? 0.01 };
  }
  function stepS(sp, dt) {
    if (reduced) {
      sp.x = sp.t;
      sp.v = 0;
      return false;
    }
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = (-sp.k * (sp.x - sp.t) - sp.c * sp.v) / sp.m;
      sp.v += a * h;
      sp.x += sp.v * h;
    }
    if (Math.abs(sp.x - sp.t) < sp.eps && Math.abs(sp.v) < sp.eps * 10) {
      sp.x = sp.t;
      sp.v = 0;
      return false;
    }
    return true;
  }
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = (u) => ((ax * u + bx) * u + cx) * u;
    const Y = (u) => ((ay * u + by) * u + cy) * u;
    const dX = (u) => (3 * ax * u + 2 * bx) * u + cx;
    return (t) => {
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      let u = t;
      for (let i = 0; i < 8; i++) {
        const e = X(u) - t;
        if (Math.abs(e) < 1e-5) break;
        const d = dX(u);
        if (Math.abs(d) < 1e-6) break;
        u -= e / d;
      }
      if (!(u >= 0 && u <= 1) || Math.abs(X(u) - t) > 1e-4) {
        let lo = 0, hi = 1;
        u = t;
        for (let i = 0; i < 24; i++) {
          if (X(u) < t) lo = u;
          else hi = u;
          u = (lo + hi) / 2;
        }
      }
      return Y(u);
    };
  }
  var EASE_LIFT = bezier(0.32, 0.72, 0, 1);
  var tween = (v, dur = 700) => ({ from: v, to: v, t0: -1e9, dur });
  var tval = (tw, now) => {
    const p = clamp((now - tw.t0) / tw.dur, 0, 1);
    return tw.from + (tw.to - tw.from) * (reduced ? 1 : EASE_LIFT(p));
  };
  var tset = (tw, to, now, delay) => {
    if (tw.to === to) return;
    tw.from = tval(tw, now);
    tw.to = to;
    tw.t0 = now + delay;
  };
  var tdone = (tw, now) => reduced || now >= tw.t0 + tw.dur;

  // packages/hairline/src/core/stage.ts
  var NS = "http://www.w3.org/2000/svg";
  function mk(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(e);
    return e;
  }
  function solid(parent) {
    const g = mk("g", {}, parent);
    return { g, sil: mk("path", { class: "sil" }, g), cr: mk("path", { class: "nf lo" }, g) };
  }
  var put = (el, s) => {
    el.sil.setAttribute("d", s.sil);
    el.cr.setAttribute("d", s.crease);
  };
  var flatDot = (parent, C, r, cls) => mk("ellipse", { rx: r2(r * C.S), ry: r2(r * C.S * C.k), class: cls }, parent);
  var place = (el, q) => {
    el.setAttribute("cx", String(r2(q[0])));
    el.setAttribute("cy", String(r2(q[1])));
  };
  var fid = 0;
  function fade(svg, y0, y1, a0 = 0.7) {
    const id = "hl-fd" + ++fid, defs = mk("defs", {}, svg);
    const lg = mk("linearGradient", { id: id + "g", gradientUnits: "userSpaceOnUse", x1: 0, y1: r2(y0), x2: 0, y2: r2(y1) }, defs);
    mk("stop", { offset: 0, "stop-color": "#fff", "stop-opacity": a0 }, lg);
    mk("stop", { offset: 1, "stop-color": "#fff", "stop-opacity": 0 }, lg);
    const m = mk("mask", { id, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: 400, height: 320 }, defs);
    mk("rect", { x: 0, y: 0, width: 400, height: 320, fill: `url(#${id}g)` }, m);
    return `url(#${id})`;
  }
  function reflect(svg, parent, P, front, ring, z0, depth) {
    const r = ghost(P, front, ring, z0, depth);
    const gh = mk("g", { class: "ghost", mask: fade(svg, r.y0, r.y1) }, parent);
    mk("path", { d: r.d }, gh);
  }
  var boards = [];
  var byStage = /* @__PURE__ */ new Map();
  var raf = 0;
  var last = 0;
  var io = null;
  var rm = null;
  function frame() {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1e3));
    last = now;
    let any = false;
    for (const b of boards.slice()) if (b.vis && b.awake) {
      try {
        b.awake = !!b.tick(dt, now);
      } catch (err) {
        b.awake = false;
        setTimeout(() => {
          throw err;
        });
      }
      any = any || b.awake;
    }
    raf = any ? requestAnimationFrame(frame) : 0;
  }
  function wake(b) {
    b.awake = true;
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }
  var onMotion = () => {
    setReducedMotion(!!rm?.matches);
    boards.forEach(wake);
  };
  function start() {
    if (io) return;
    io = new IntersectionObserver((es) => {
      for (const e of es) {
        const set = byStage.get(e.target);
        if (!set) continue;
        for (const b of set) {
          b.vis = e.isIntersecting;
          if (b.vis) wake(b);
        }
      }
    }, { rootMargin: "80px" });
    rm = matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(rm.matches);
    rm.addEventListener("change", onMotion);
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    io?.disconnect();
    io = null;
    rm?.removeEventListener("change", onMotion);
    rm = null;
  }
  function register(stage, tick) {
    start();
    const b = { stage, tick, vis: false, awake: true };
    boards.push(b);
    const peers = byStage.get(stage);
    if (peers) {
      for (const p of peers) b.vis = p.vis;
      peers.add(b);
      if (b.vis) wake(b);
    } else {
      byStage.set(stage, /* @__PURE__ */ new Set([b]));
      io.observe(stage);
    }
    tick(0, performance.now());
    let gone = false;
    return {
      wake: () => {
        if (!gone) wake(b);
      },
      unregister: () => {
        if (gone) return;
        gone = true;
        boards = boards.filter((x) => x !== b);
        const set = byStage.get(stage);
        if (set) {
          set.delete(b);
          if (!set.size) {
            byStage.delete(stage);
            io?.unobserve(stage);
          }
        }
        if (!boards.length) stop();
      }
    };
  }
  var handlers = /* @__PURE__ */ new WeakMap();
  var touring = /* @__PURE__ */ new WeakMap();
  function pointer(stage, on) {
    handlers.set(stage, on);
    let tm = 0;
    const pt = (e) => {
      const r = stage.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width * 400, (e.clientY - r.top) / r.height * 320];
    };
    const move = (e) => {
      clearTimeout(tm);
      touring.get(stage)?.hold();
      on.move(pt(e), e);
    };
    const down = (e) => {
      clearTimeout(tm);
      touring.get(stage)?.hold();
      if (e.pointerType !== "mouse") stage.releasePointerCapture?.(e.pointerId);
      if (on.down) on.down(pt(e), e);
      else on.move(pt(e), e);
    };
    const leave = (e) => {
      clearTimeout(tm);
      tm = window.setTimeout(() => {
        on.leave(e);
        touring.get(stage)?.release();
      }, e.pointerType === "mouse" ? 0 : 1400);
    };
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerdown", down);
    stage.addEventListener("pointerleave", leave);
    return () => {
      clearTimeout(tm);
      if (handlers.get(stage) === on) handlers.delete(stage);
      stage.removeEventListener("pointermove", move);
      stage.removeEventListener("pointerdown", down);
      stage.removeEventListener("pointerleave", leave);
    };
  }
  var LAP = [[128, 150], [200, 118], [272, 150], [200, 206], null];
  var TRAVEL = 900;
  var DWELL = 1200;
  var REST = 1800;
  var RESUME = 1200;
  var STAGGER = 450;
  var GHOST = { pointerType: "ghost" };
  var started = 0;
  function entry([x, y]) {
    const dx = x - 200, dy = y - 160;
    if (!dx && !dy) return [200, 320];
    const k = Math.min(dx ? (dx > 0 ? 200 : -200) / dx : Infinity, dy ? (dy > 0 ? 160 : -160) / dy : Infinity);
    return [200 + dx * k, 160 + dy * k];
  }
  function tour(stage, stops, onStop) {
    let i = 0;
    let wait = RESUME + STAGGER * (started++ % 4);
    let t = -1;
    let at = null;
    let origin = [200, 320];
    let hand = false, keys = stage.contains(stage.ownerDocument.activeElement);
    let gone = false;
    const leave = () => {
      at = null;
      t = -1;
      handlers.get(stage)?.leave(GHOST);
    };
    const tick = (dt) => {
      if (hand || keys || !stops.length) return false;
      if (reducedMotion()) {
        if (at) leave();
        return false;
      }
      if (wait > 0) {
        wait -= dt * 1e3;
        return true;
      }
      const stop2 = stops[i];
      if (stop2 === null) {
        if (at) leave();
        onStop?.(i);
        i = (i + 1) % stops.length;
        wait = REST;
        return true;
      }
      const h = handlers.get(stage);
      if (!h) return true;
      if (t < 0) {
        origin = at ?? entry(stop2);
        t = 0;
      }
      t = Math.min(TRAVEL, t + dt * 1e3);
      const k = EASE_LIFT(t / TRAVEL);
      at = [origin[0] + (stop2[0] - origin[0]) * k, origin[1] + (stop2[1] - origin[1]) * k];
      h.move(at, GHOST);
      if (t < TRAVEL) return true;
      onStop?.(i);
      i = (i + 1) % stops.length;
      t = -1;
      wait = DWELL;
      return true;
    };
    const take = () => {
      at = null;
      t = -1;
    };
    const give = () => {
      if (hand || keys) return;
      i = 0;
      t = -1;
      wait = RESUME;
      board.wake();
    };
    const me = {
      hold: () => {
        hand = true;
        take();
      },
      release: () => {
        if (!hand) return;
        hand = false;
        give();
      }
    };
    const focusIn = () => {
      keys = true;
      take();
    };
    const focusOut = (e) => {
      if (keys && !stage.contains(e.relatedTarget)) {
        keys = false;
        give();
      }
    };
    stage.addEventListener("focusin", focusIn);
    stage.addEventListener("focusout", focusOut);
    touring.set(stage, me);
    const board = register(stage, tick);
    return {
      stop: () => {
        if (gone) return;
        gone = true;
        board.unregister();
        stage.removeEventListener("focusin", focusIn);
        stage.removeEventListener("focusout", focusOut);
        if (touring.get(stage) === me) touring.delete(stage);
        if (at) leave();
      }
    };
  }
  function disposer() {
    let fns = [];
    return {
      add: (fn) => {
        fns.push(fn);
      },
      on: (target, type, fn, opts) => {
        const h = fn;
        target.addEventListener(type, h, opts);
        fns.push(() => target.removeEventListener(type, h, opts));
      },
      dispose: () => {
        const run2 = fns;
        fns = [];
        for (let i = run2.length - 1; i >= 0; i--) run2[i]();
      }
    };
  }

  // packages/hairline/src/core/styles.ts
  var LIGHT = { plate: "#ffffff", hi: "#232327", edge: "#a4a4ac", mid: "#c3c3c9", lo: "#e0e0e4" };
  var DARK = { plate: "#08090a", hi: "#d0d6e0", edge: "#5b5d64", mid: "#3e3e44", lo: "#29292d" };
  var KEYS = ["plate", "hi", "edge", "mid", "lo"];
  var vars = (p) => KEYS.map((k) => `--hl-${k}:var(--hairline-${k},${p[k]});`).join("");
  var EASE = "cubic-bezier(0.5,0,0.1,1)";
  var SVG = ":where([data-hairline]>svg)";
  function css(lightDark) {
    const both = Object.fromEntries(KEYS.map((k) => [k, `light-dark(${LIGHT[k]},${DARK[k]})`]));
    return [
      // the box, and the palette: light unless something below says otherwise
      `:where([data-hairline]){display:block;position:relative;aspect-ratio:5/4;touch-action:pan-y;user-select:none;-webkit-user-select:none;--hl-sw:var(--hairline-stroke,0.9);${vars(LIGHT)}}`,
      // the page's color-scheme
      lightDark ? `:where([data-hairline]){${vars(both)}}` : "",
      // an ancestor that says dark
      `:where(.dark,[data-theme="dark"]) :where([data-hairline]){${vars(DARK)}}`,
      // the figure's own theme option
      `:where([data-hairline][data-hairline-theme="light"]){${vars(LIGHT)}}`,
      `:where([data-hairline][data-hairline-theme="dark"]){${vars(DARK)}}`,
      `:where([data-hairline]:focus-visible){outline:1.5px solid var(--hl-hi);outline-offset:2px}`,
      `${SVG}{position:absolute;inset:0;width:100%;height:100%;display:block}`,
      // Riffle's live region: read, not seen
      `:where([data-hairline]>[data-hairline-live]){position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}`,
      // the drawing: plates are filled with the plate colour and painted back to front
      `${SVG} :where(path,polygon,ellipse,line){fill:var(--hl-plate);stroke:var(--hl-mid);stroke-width:var(--hl-sw);vector-effect:non-scaling-stroke;stroke-linejoin:round;stroke-linecap:round;transition:stroke 260ms ${EASE}}`,
      `${SVG} :where(.nf){fill:none}`,
      `${SVG} :where(.fo){stroke:none}`,
      `${SVG} :where(.sil){stroke:var(--hl-edge)}`,
      `${SVG} :where(.hi){stroke:var(--hl-hi)}`,
      `${SVG} :where(.lo){stroke:var(--hl-lo)}`,
      `${SVG} :where(.dash){stroke-dasharray:1 3}`,
      `${SVG} :where(.dot){stroke:none;fill:var(--hl-hi);transition:fill 260ms ${EASE}}`,
      `${SVG} :where(.dot.m){fill:var(--hl-edge)}`,
      `${SVG} :where(.dot.off){fill:var(--hl-lo)}`,
      `${SVG} :where(.ghost path){fill:none;stroke:var(--hl-mid)}`
    ].join("");
  }
  var done = /* @__PURE__ */ new WeakSet();
  function inject(root) {
    if (done.has(root)) return;
    done.add(root);
    const doc = root.nodeType === 9 ? root : root.ownerDocument;
    const win = doc.defaultView;
    const text = css(!!win?.CSS?.supports?.("color", "light-dark(#000,#fff)"));
    if (win && "adoptedStyleSheets" in root) {
      try {
        const sheet = new win.CSSStyleSheet();
        sheet.replaceSync(text);
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
        return;
      } catch {
      }
    }
    const style = doc.createElement("style");
    style.setAttribute("data-hairline-style", "");
    style.textContent = text;
    (root.nodeType === 9 ? doc.head ?? doc.documentElement : root).appendChild(style);
  }
  return __toCommonJS(kernel_exports);
})();
/* /hairline kernel */

/* The site figures: one for each section head. Each is drawn when it scrolls into view. */
(() => {
  const figures = {};
  const hairline = (f) => { figures[f.name] = f; };
  (() => {
/**
 * Months: a bar chart built as solids on one plate. Two rows, 2018 in front and
 * 2019 behind, January to August. The month under the pointer lifts both its
 * bars; its neighbours follow a little, staggered by distance. Bar heights are
 * the real monthly sessions of the Web Marketing project.
 */
const { Cam, facing, fit, prism, proj, rings, tween, tset, tval, tdone, spring, stepS, pointer, put, register, disposer, solid, mk } = HL;

const V = [
  [20031, 21927, 21834, 24534, 21885, 22839, 25638, 30141],   // 2019, the far row
  [11448, 11313, 15393, 13638, 12219, 12855, 16716, 17637],   // 2018, the near row
];
const NAME = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug"];
const N = 8, CX = 16, CY = 19, FOOT = 11.5, HMAX = 78, PB = 5, FAR = [1, 0.36, 0.1];
const fmt = (n) => n.toLocaleString("en-AU");

function mount({ stage, svg, read }, value) {
  const bag = disposer(), C = Cam(45, 0.5, 1.62), W = N * CX, D = 2 * CY;
  fit(C, [[-6, -6, -PB], [W + 6, D + 6, -PB], [W + 6, -6, -PB], [-6, D + 6, -PB], [0, 0, 78], [W, 0, HMAX + 24]], 200, 166);
  const P = proj(C), front = facing(C), g = mk("g", {}, svg);
  const [pr, pi] = rings(-6, -6, W + 6, D + 6, 8, 2);
  put(solid(g), prism(P, front, pr, pi, -PB, 0));

  const lift = NAME.map(() => tween(0)), bars = [];
  let L = value, over = -1;
  for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) {
    const x = i * CX + (CX - FOOT) / 2, y = j * CY + (CY - FOOT) / 2, h = (V[j][i] / 30141) * HMAX;
    const [ring, inner] = rings(x, y, x + FOOT, y + FOOT, 2.4, 1);
    const b = { i, j, h, ring, inner, sp: spring(0.6, { eps: 0.05 }), el: solid(g), drawn: "" };
    b.sp.t = h;   // the chart grows once, from the plate
    bars.push(b);
  }
  // each month is found by the screen x of its bars at rest, so a lifted bar cannot flip the choice
  const mid = NAME.map((_, i) => P((i + 0.5) * CX, D / 2, 20)[0]);

  const B = register(stage, (dt, now) => {
    let m = false;
    for (const t of lift) if (!tdone(t, now)) m = true;
    for (const b of bars) {
      if (stepS(b.sp, dt)) m = true;
      const z = tval(lift[b.i], now), key = z.toFixed(2) + "/" + b.sp.x.toFixed(2);
      if (key === b.drawn) continue;
      b.drawn = key;
      put(b.el, prism(P, front, b.ring, b.inner, z, z + Math.max(0.6, b.sp.x)));
    }
    return m;
  });
  bag.add(B.unregister);

  function aim(i) {
    over = i;
    const now = performance.now();
    lift.forEach((t, k) => {
      const d = Math.abs(k - i);
      tset(t, i < 0 ? 0 : L * (FAR[d] || 0), now, i < 0 ? 0 : d * 45);
    });
    // at rest the best month, August 2019, holds the bright edge
    for (const b of bars) b.el.sil.classList.toggle("hi", i < 0 ? b.i === 7 && b.j === 0 : b.i === i);
    read.textContent = i < 0 ? "rest" : `${NAME[i]} ${fmt(V[1][i])} → ${fmt(V[0][i])}`;
    B.wake();
  }
  aim(-1);

  bag.add(pointer(stage, {
    move: (p) => {
      let best = 0;
      mid.forEach((x, k) => { if (Math.abs(x - p[0]) < Math.abs(mid[best] - p[0])) best = k; });
      if (best !== over) aim(best);
    },
    leave: () => aim(-1),
  }));
  bag.add(() => svg.replaceChildren());
  return { set: (v) => { L = v; if (over >= 0) aim(over); }, destroy: bag.dispose };
}

hairline({
  name: "months",
  means: "Monthly website sessions, 2018 in front and 2019 behind. The month under the pointer lifts out.",
  rules: [1, 2, 5, 9],
  range: [8, 15, 24],
  tour: [[118, 150], [190, 170], [262, 190], null],
  mount,
});

  })();
  (() => {
/**
 * Store: the database drum, three platters on one axis. The platter under the
 * pointer opens the stack above it and below it, staggered from it, and its rim
 * goes bright. Three small dots on each side are its lamps.
 */
const { Cam, circ, clamp, facing, fit, prism, proj, tween, tset, tval, tdone, mk, place, pointer, put, register, disposer, solid } = HL;

const N = 3, R = 50, T = 20, REST = [0, 25, 52], NAME = ["SQL Server", "MySQL", "SQL"], LAMP = [28, 40, 52];

function mount({ stage, svg, read }, value) {
  const bag = disposer(), C = Cam(45, 0.5, 1.72);
  fit(C, [[-R, R, 0], [R, -R, 0], [R, R, -14], [-R * 0.7, -R * 0.7, REST[2] + T + 26]], 200, 166);
  const P = proj(C), front = facing(C), ring = circ(R, 72), inner = circ(R - 2.4, 72), g = mk("g", {}, svg);
  let GAP = value, over = -1;
  const platters = REST.map((z, i) => {
    const el = solid(g);
    return { z, el, tw: tween(z), drawn: NaN, lamps: LAMP.map((_, k) => mk("circle", { r: 1.7, class: k ? "dot off" : "dot m" }, el.g)) };
  });
  // bands of screen y along the rest pose, nearest rim: they never move
  const band = REST.map((z) => P(R * 0.7, R * 0.7, z + T / 2)[1]);

  const B = register(stage, (_dt, now) => {
    let m = false;
    for (const p of platters) {
      if (!tdone(p.tw, now)) m = true;
      const z = tval(p.tw, now);
      if (z === p.drawn) continue;
      p.drawn = z;
      put(p.el, prism(P, front, ring, inner, z, z + T));
      p.lamps.forEach((el, k) => { const a = (LAMP[k] * Math.PI) / 180; place(el, P(R * Math.cos(a), R * Math.sin(a), z + T / 2)); });
    }
    return m;
  });
  bag.add(B.unregister);

  function aim(i) {
    over = i;
    const now = performance.now();
    platters.forEach((p, k) => {
      tset(p.tw, i < 0 ? p.z : p.z + Math.sign(k - i) * GAP * (k < i ? 0.45 : 1), now, i < 0 ? 0 : Math.abs(k - i) * 45);
      const lit = i < 0 ? k === N - 1 : k === i;
      p.el.sil.classList.toggle("hi", lit);
      p.el.cr.classList.toggle("hi", lit);
    });
    read.textContent = i < 0 ? "rest" : NAME[i];
    B.wake();
  }
  aim(-1);

  bag.add(pointer(stage, {
    move: (pt) => {
      // the top face belongs to the top platter
      let best = N - 1;
      if (pt[1] > P(R * 0.7, R * 0.7, REST[2] + T)[1]) band.forEach((y, k) => { if (Math.abs(y - pt[1]) < Math.abs(band[best] - pt[1])) best = k; });
      if (best !== over) aim(best);
    },
    leave: () => aim(-1),
  }));
  bag.add(() => svg.replaceChildren());
  return { set: (v) => { GAP = v; if (over >= 0) aim(over); }, destroy: bag.dispose };
}

hairline({
  name: "store",
  means: "A database drum of three platters. The one under the pointer opens the stack around it.",
  rules: [1, 2, 4, 9],
  range: [8, 16, 26],
  tour: [[200, 90], [200, 185], [200, 255], null],
  mount,
});

  })();
  (() => {
/**
 * Clean: a belt carries mismatched, crooked blocks into a machine, and even
 * ones come out in line. The belt never stops; the pointer slows it, so the
 * block nearest to it can be followed, and that block takes the bright edge.
 */
const { Cam, clamp, facing, fit, prism, proj, rings, seg, poly, spring, stepS, reducedMotion, pointer, put, register, disposer, solid, mk } = HL;

const L = 208, W = 44, BZ = 9, GX0 = 82, GX1 = 122, GH = 50, N = 8, PITCH = L / N, SLAT = 13;
// each messy block: width, depth, height, offset across the belt, turn in radians
const RAW = [[15, 11, 21, 6, 0.5], [10, 17, 11, -7, -0.35], [18, 12, 15, 2, 0.8], [11, 11, 27, -5, 0.2], [16, 16, 9, 5, -0.6], [9, 14, 19, -2, 1.0], [17, 10, 13, 7, 0.3], [12, 15, 24, -6, -0.8]];

const turn = (ring, cx, cy, a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return ring.map((p) => ({ ...p, u: cx + (p.u - cx) * c - (p.v - cy) * s, v: cy + (p.u - cx) * s + (p.v - cy) * c, nu: p.nu * c - p.nv * s, nv: p.nu * s + p.nv * c }));
};

function mount({ stage, svg, read }, value) {
  const bag = disposer(), C = Cam(45, 0.5, 1.5);
  fit(C, [[0, 0, -BZ], [L, W, -BZ], [L, 0, -BZ], [0, W, -BZ], [GX0, -5, GH], [0, 0, 27]], 200, 166);
  const P = proj(C), front = facing(C), g = mk("g", {}, svg);
  const [br, bi] = rings(0, 0, L, W, 10, 2);
  put(solid(g), prism(P, front, br, bi, -BZ, 0));
  const slats = mk("path", { class: "nf lo" }, g), before = mk("g", {}, g);
  const [hr, hi] = rings(GX0, -5, GX1, W + 5, 7, 2);
  put(solid(g), prism(P, front, hr, hi, -BZ, GH));
  // the mouth the clean blocks leave by, and the window on the near side
  mk("path", { d: poly([[5, 0], [5, 24], [9, 28], [W - 9, 28], [W - 5, 24], [W - 5, 0]].map(([y, z]) => P(GX1, y, z))) }, g);
  mk("path", { class: "nf", d: [16, 24, 32].map((z) => seg(P(GX0 + 11, W + 5, z), P(GX1 - 11, W + 5, z))).join("") }, g);
  const after = mk("g", {}, g);

  const blocks = RAW.map((raw, i) => ({ raw, el: solid(before), x: (i + 0.5) * PITCH, side: null }));
  const rate = spring(1);
  let speed = value, run = 0, at = null, said = "";

  function drawBlock(b) {
    const out = b.x > (GX0 + GX1) / 2, side = out ? after : before;
    if (b.side !== side) { b.side = side; side.prepend(b.el.g); }   // the newest is always the farthest
    const [w, d, h, off, a] = out ? [15, 15, 17, 0, 0] : b.raw;
    let x0 = b.x - w / 2, x1 = b.x + w / 2;
    if (out) x0 = Math.max(x0, GX1);
    const z = h * clamp(Math.min(b.x - 6, L - 6 - b.x) / 10, 0, 1);   // rises onto the belt, sinks at its end
    b.shown = z > 0.4 && x1 - x0 > 3;
    b.el.g.setAttribute("visibility", b.shown ? "visible" : "hidden");
    if (!b.shown) return;
    const cy = W / 2 + off;
    let [ring, inner] = rings(x0, cy - d / 2, x1, cy + d / 2, 2.6, 1.1);
    if (a) { ring = turn(ring, b.x, cy, a); inner = turn(inner, b.x, cy, a); }
    put(b.el, prism(P, front, ring, inner, 0, z));
  }

  function draw() {
    const s = [];
    for (let x = 6 + (run % SLAT); x < L - 5; x += SLAT) s.push(seg(P(x, 3, 0), P(x, W - 3, 0)));
    slats.setAttribute("d", s.join(""));
    blocks.forEach(drawBlock);
    // bright: the block nearest the pointer, or, untouched, the last one to come out
    let pick = null, best = Infinity;
    for (const b of blocks) {
      if (!b.shown || (b.x > GX0 && b.x < GX1 + 4)) continue;
      const d = at ? Math.abs(P(b.x, W / 2, 8)[0] - at[0]) : b.x > GX1 ? b.x : Infinity;
      if (d < best) { best = d; pick = b; }
    }
    for (const b of blocks) b.el.sil.classList.toggle("hi", b === pick);
    const say = !at || !pick ? "rest" : pick.x > GX1 ? "clean data" : "raw data";
    if (say !== said) read.textContent = said = say;
  }

  const B = register(stage, (dt) => {
    stepS(rate, dt);
    if (!reducedMotion()) {
      const step = Math.min(dt, 0.05) * speed * rate.x;
      run += step;
      for (const b of blocks) { b.x += step; if (b.x > L) { b.x -= L; b.side = null; } }
    }
    draw();
    return !reducedMotion();
  });
  bag.add(B.unregister);
  draw();
  bag.add(pointer(stage, {
    move: (p) => { at = p; rate.t = 0.3; B.wake(); },
    leave: () => { at = null; rate.t = 1; B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());
  return { set: (v) => { speed = v; }, destroy: bag.dispose };
}

hairline({
  name: "clean",
  means: "Mismatched blocks ride a belt into a machine and come out even and in line. The pointer slows the belt.",
  rules: [4, 5, 7, 9],
  range: [12, 22, 36],
  tour: [[112, 130], [285, 205], null],
  mount,
});

  })();
  (() => {
/**
 * Degrees: a graduation cap resting on two books, one a degree. The book under
 * the pointer opens a gap above itself; the cap under the pointer is tossed.
 * What is nearer to the pick moves first.
 */
const { Cam, circ, facing, fit, open, prism, proj, rings, spring, stepS, tween, tset, tval, tdone, mk, place, pointer, put, register, disposer, solid } = HL;

const NAME = ["Bachelor of IT, CIHE", "MBA, IMC", "Bachelor of IT finished, Nov 2025"];
const Z = [0, 23, 46], TOP = 66, S = 34;

const turn = (ring, a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return ring.map((p) => ({ ...p, u: p.u * c - p.v * s, v: p.u * s + p.v * c, nu: p.nu * c - p.nv * s, nv: p.nu * s + p.nv * c }));
};

function mount({ stage, svg, read }, value) {
  const bag = disposer(), C = Cam(45, 0.5, 1.62);
  fit(C, [[-50, 40, 0], [50, -40, 0], [50, 40, 0], [-S, -S, TOP + 24]], 200, 170);
  const P = proj(C), front = facing(C), g = mk("g", {}, svg);
  let gap = value, over = -1;

  // a book: two boards, the pages set back between them, and the lines of the pages
  const book = (w, d, a) => {
    const grp = mk("g", {}, g), board = rings(-w, -d, w, d, 4, 1.6).map((r) => turn(r, a));
    const pages = rings(-w + 1, -d + 3, w - 4, d - 4, 2, 0.8).map((r) => turn(r, a));
    const low = solid(grp), mid = solid(grp), leaf = mk("path", { class: "nf lo" }, grp), high = solid(grp);
    const near = pages[0].filter((p) => front(p));
    return {
      hi: [low.sil, high.sil],
      draw(z) {
        put(low, prism(P, front, ...board, z, z + 3.5));
        put(mid, prism(P, front, ...pages, z + 3.5, z + 17));
        leaf.setAttribute("d", [7, 10.3, 13.6].map((h) => open(near.map((p) => P(p.u, p.v, z + h)))).join(""));
        put(high, prism(P, front, ...board, z + 17, z + 20.5));
      },
    };
  };
  const cap = () => {
    const grp = mk("g", {}, g), band = [circ(21, 56), circ(19.4, 56)], board = rings(-S, -S, S, S, 2.5, 1.6);
    const low = solid(grp), high = solid(grp), cord = mk("path", { class: "nf" }, grp), knot = mk("path", { class: "nf" }, grp), button = mk("circle", { r: 2.6, class: "dot" }, grp);
    return {
      hi: [high.sil],
      draw(z, swing) {
        put(low, prism(P, front, ...band, z, z + 15));
        put(high, prism(P, front, ...board, z + 15, z + 18.5));
        const t = z + 18.5, e = P(S, 6, t), k = [e[0] + swing, e[1] + 25];
        cord.setAttribute("d", open([P(0, 0, t), e, k]));
        knot.setAttribute("d", [-3, 0, 3].map((x) => open([k, [k[0] + x + swing * 0.4, k[1] + 11]])).join(""));
        place(button, P(0, 0, t));
      },
    };
  };
  const parts = [book(47, 36, 0), book(42, 32, 0.2), cap()];
  const lift = Z.map((z) => tween(z)), swing = spring(0, { k: 60, c: 5, eps: 0.05 });
  const band = [P(36, 36, Z[0] + 10)[1], P(32, 32, Z[1] + 10)[1]];
  const split = (band[0] + band[1]) / 2, capLow = P(32, 32, Z[1] + 20)[1] - 2;

  const B = register(stage, (dt, now) => {
    let m = stepS(swing, dt);
    lift.forEach((t) => { if (!tdone(t, now)) m = true; });
    parts.forEach((p, i) => p.draw(tval(lift[i], now), swing.x));
    return m;
  });
  bag.add(B.unregister);

  function aim(i) {
    if (i === 2 && over !== 2) swing.v = 60;
    over = i;
    const now = performance.now();
    lift.forEach((t, k) => tset(t, Z[k] + (i < 0 ? 0 : i === 2 ? (k === 2 ? gap * 1.3 : 0) : k > i ? gap : 0), now, i < 0 ? 0 : Math.abs(k - i) * 50));
    parts.forEach((p, k) => p.hi.forEach((el) => el.classList.toggle("hi", i < 0 ? k === 2 : k === i)));
    read.textContent = i < 0 ? "rest" : NAME[i];
    B.wake();
  }
  aim(-1);

  bag.add(pointer(stage, {
    move: (p) => { const i = p[1] < capLow ? 2 : p[1] < split ? 1 : 0; if (i !== over) aim(i); },
    leave: () => aim(-1),
  }));
  bag.add(() => svg.replaceChildren());
  return { set: (v) => { gap = v; if (over >= 0) aim(over); }, destroy: bag.dispose };
}

hairline({
  name: "degrees",
  means: "A graduation cap on two books. The one under the pointer lifts what lies on it, and the cap is tossed.",
  rules: [1, 2, 5, 9],
  range: [8, 15, 22],
  tour: [[200, 265], [200, 222], [200, 110], null],
  mount,
});

  })();
  (() => {
/**
 * Ripple: a square of pegs that behaves like the surface of water. The pointer
 * presses the peg under it, and the wave runs out, meets the edges and comes
 * back. At rest the pegs stand in a bell curve.
 */
const { Cam, clamp, facing, fit, prism, proj, rings, unproj, reducedMotion, mk, pointer, put, register, disposer, solid } = HL;

const N = 11, CELL = 13, FOOT = 9.6, EXT = N * CELL, PB = 5, STEP = 1 / 120, PULL = 130, TIE = 10, LOSS = 1.7;

function mount({ stage, svg, read }, value) {
  const bag = disposer(), C = Cam(45, 0.5, 1.5);
  fit(C, [[-6, -6, -PB], [EXT + 6, EXT + 6, -PB], [EXT + 6, -6, -PB], [-6, EXT + 6, -PB], [EXT / 2, EXT / 2, 60]], 200, 166);
  const P = proj(C), front = facing(C), g = mk("g", {}, svg);
  const [pr, pi] = rings(-6, -6, EXT + 6, EXT + 6, 9, 2.2);
  put(solid(g), prism(P, front, pr, pi, -PB, 0));

  const at = (i, j) => i * N + j, pegs = new Array(N * N), u = new Float64Array(N * N), v = new Float64Array(N * N);
  for (let s = 0; s <= 2 * (N - 1); s++) for (let i = 0; i < N; i++) {
    const j = s - i;
    if (j < 0 || j >= N) continue;
    const x = i * CELL + (CELL - FOOT) / 2, y = j * CELL + (CELL - FOOT) / 2, r2 = (i - 5) ** 2 + (j - 5) ** 2;
    const [ring, inner] = rings(x, y, x + FOOT, y + FOOT, 2.2, 0.8);
    pegs[at(i, j)] = { h: 15 + 30 * Math.exp(-r2 / 9), ring, inner, el: solid(g), drawn: NaN };
  }
  const peak = at(5, 5);
  let push = value, cell = -1, spare = 0;

  function draw() {
    pegs.forEach((p, k) => {
      const z = clamp(p.h + u[k], 1, 62);
      if (Math.abs(z - p.drawn) < 0.02) return;
      p.drawn = z;
      put(p.el, prism(P, front, p.ring, p.inner, 0, z));
    });
  }

  // each peg is pulled toward its neighbours and, softly, toward its own rest
  function step() {
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const k = at(i, j), c = u[k];
      const lap = (i ? u[k - N] : c) + (i < N - 1 ? u[k + N] : c) + (j ? u[k - 1] : c) + (j < N - 1 ? u[k + 1] : c) - 4 * c;
      v[k] += (PULL * lap - TIE * c - LOSS * v[k]) * STEP;
    }
    for (let k = 0; k < u.length; k++) u[k] += v[k] * STEP;
  }

  const B = register(stage, (dt) => {
    spare = Math.min(spare + dt, 0.05);
    while (spare >= STEP) { step(); spare -= STEP; }
    let live = false;
    for (let k = 0; k < u.length; k++) if (Math.abs(u[k]) > 0.05 || Math.abs(v[k]) > 0.4) { live = true; break; }
    if (!live) { u.fill(0); v.fill(0); }
    draw();
    return live;
  });
  bag.add(B.unregister);

  function mark(k) { pegs.forEach((p, n) => p.el.sil.classList.toggle("hi", n === k)); }
  function hit(i, j, force) {
    if (reducedMotion()) return;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (i + a < 0 || j + b < 0 || i + a >= N || j + b >= N) continue;
      v[at(i + a, j + b)] -= force * (a && b ? 0.35 : a || b ? 0.6 : 1);
    }
  }
  function touch(p, force) {
    const [x, y] = unproj(C, p[0], p[1], 8), i = clamp(Math.floor(x / CELL), 0, N - 1), j = clamp(Math.floor(y / CELL), 0, N - 1);
    if (at(i, j) === cell && force === push) return;
    cell = at(i, j);
    hit(i, j, force);
    mark(cell);
    read.textContent = `row ${j + 1}, column ${i + 1}`;
    B.wake();
  }
  mark(peak);
  draw();

  bag.add(pointer(stage, {
    move: (p) => touch(p, push),
    down: (p) => touch(p, push * 2),
    leave: () => { cell = -1; mark(peak); read.textContent = "rest"; B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());
  return { set: (f) => { push = f; }, destroy: bag.dispose };
}

hairline({
  name: "ripple",
  means: "A bell curve of pegs that moves like water. The pointer presses a peg and the wave runs out to the edges.",
  rules: [1, 3, 5, 7],
  range: [150, 270, 380],
  tour: [[140, 165], [262, 190], [200, 125], null],
  mount,
});

  })();

  HL.inject(document);
  const start = (box) => {
    const f = figures[box.dataset.figure], stage = box.querySelector(".hl-stage"), label = box.querySelector(".hl-read");
    const rest = label.innerHTML;
    stage.setAttribute("data-hairline", f.name);
    stage.setAttribute("role", "img");
    stage.setAttribute("aria-label", f.means);
    const svg = HL.mk("svg", { viewBox: "0 0 400 320", "aria-hidden": "true" }, stage);
    let text = "rest";
    f.mount({ stage, svg, read: {
      get textContent() { return text; },
      set textContent(v) { text = v; if (v === "rest" || box.dataset.quiet !== undefined) label.innerHTML = rest; else label.textContent = v; },
    } }, f.range[1]);
    HL.tour(stage, f.tour);
  };
  const seen = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { seen.unobserve(e.target); start(e.target); }
  }), { threshold: 0.35 });
  document.querySelectorAll("[data-figure]").forEach((b) => seen.observe(b));
})();
