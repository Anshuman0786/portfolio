import { useEffect, useRef } from "react";
import { media } from "../../lib/media.js";
import { useStore } from "../../lib/store.js";
import { motionStore } from "../../motion/preferences.js";

// The wanderer's scarf in the wind. The figure is one illustration; here it is drawn on a fine
// mesh (72 × 108 cells) whose points move only where the cloth is loose:
//
//   the two scarf tails   everything right of the shoulder (x > 385 of the 720-wide drawing) is
//                         scarf and nothing else. Each tail has its own wave (they are told apart
//                         by which side of the line between them a point lies on, blended across
//                         it), growing from nothing at the neck, where the scarf is tied and does
//                         not move, to about ten pixels at the frayed ends. The wind is irregular:
//                         a slow gust swells and slackens both, and each tail answers a little late
//   the hair              its top few locks lean a pixel or so with the same gusts
//
// The face, the body and the bag are on mesh points that never move. Plain WebGL (a few dozen
// lines, no library): it runs whether or not the 3D world does, only while the hero is on screen
// and the tab is visible, and where it cannot run (or with reduced motion) the still image shows.
const W = 720;
const H = 1080;
const VS = `
attribute vec2 p;            // the drawing's pixels
uniform float t;
varying vec2 uv;
void main(){
  uv = p / vec2(${W}.0, ${H}.0);
  vec2 q = p;
  // wind: a slow swell with a quicker flutter on it, never the same twice in a row
  float gust = 0.62 + 0.3 * sin(t * 0.43) + 0.16 * sin(t * 1.13 + 1.7) + 0.1 * sin(t * 2.71 + 0.4);
  // the scarf tails: loose from the shoulder outward
  float along = clamp((p.x - 385.0) / 300.0, 0.0, 1.0);
  float loose = along * along * (3.0 - 2.0 * along) * step(120.0, p.y) * (1.0 - smoothstep(300.0, 330.0, p.y));
  float between = 214.0 + (p.x - 420.0) * 0.1;                 // the line between the two tails
  float upper = 1.0 - smoothstep(between - 14.0, between + 14.0, p.y);
  float wa = sin(along * 7.5 - t * 3.1) * 0.62 + sin(along * 13.0 - t * 5.3 + 1.0) * 0.38;
  float wb = sin(along * 6.3 - t * 2.6 + 2.1) * 0.6 + sin(along * 11.5 - t * 4.7 + 0.3) * 0.4;
  float ga = gust, gb = 0.62 + 0.3 * sin((t - 0.35) * 0.43) + 0.16 * sin((t - 0.35) * 1.13 + 1.7) + 0.1 * sin(t * 2.3 + 2.0);
  float wave = mix(wb * gb, wa * ga, upper);
  q.y += wave * loose * (5.0 + 7.0 * along);
  q.x += (mix(cos(along * 6.3 - t * 2.6), cos(along * 7.5 - t * 3.1), upper)) * loose * 2.2 * gust;
  // the hair: its upper locks only
  // (above the brow and behind it only: no point of the face is on a moving part of the mesh)
  float lock = (1.0 - smoothstep(28.0, 70.0, p.y)) * step(p.x, 345.0) * (1.0 - smoothstep(244.0, 262.0, p.x) * smoothstep(44.0, 56.0, p.y));
  q.x += sin(t * 1.7 + p.y * 0.07) * lock * 1.5 * gust;
  q.y += sin(t * 1.3 + p.x * 0.05) * lock * 0.6 * gust;
  gl_Position = vec4(q.x / ${W / 2}.0 - 1.0, 1.0 - q.y / ${H / 2}.0, 0.0, 1.0);
}`;
const FS = `precision mediump float; uniform sampler2D img; varying vec2 uv; void main(){ gl_FragColor = texture2D(img, uv); }`;

export default function FigureCanvas() {
  const ref = useRef(null);
  const cine = useStore(motionStore, (m) => m.cine);
  useEffect(() => {
    const canvas = ref.current;
    const wrap = canvas?.parentElement;
    if (!cine || !canvas || !wrap) return undefined;
    const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: true });
    if (!gl) return undefined;
    let live = true;
    let raf = 0;
    let seen = true;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return undefined;
    gl.useProgram(prog);
    // the mesh: a point every 10 px of the drawing
    const nx = 72;
    const ny = 108;
    const pts = new Float32Array((nx + 1) * (ny + 1) * 2);
    for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) ((pts[k++] = (i / nx) * W), (pts[k++] = (j / ny) * H));
    const idx = new Uint16Array(nx * ny * 6);
    for (let j = 0, k = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        idx.set([a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1], k);
        k += 6;
      }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, pts, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uT = gl.getUniformLocation(prog, "t");
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (w && h && (canvas.width !== w || canvas.height !== h)) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    const t0 = performance.now();
    const draw = (now) => {
      raf = requestAnimationFrame(draw);
      if (document.hidden || !seen) return;
      gl.uniform1f(uT, (now - t0) / 1000);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    };
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (!live) return;
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      size();
      draw(performance.now());
      wrap.classList.add("is-live"); // the still image steps back; the mesh is the figure now
    };
    img.src = media.character("wanderer-figure.webp");
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    const io = new IntersectionObserver((e) => (seen = e.some((x) => x.isIntersecting)));
    io.observe(canvas);
    const lost = (e) => {
      e.preventDefault();
      wrap.classList.remove("is-live");
      cancelAnimationFrame(raf);
    };
    canvas.addEventListener("webglcontextlost", lost);
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      wrap.classList.remove("is-live");
    };
  }, [cine]);
  return <canvas ref={ref} className="figure-canvas" aria-hidden="true" />;
}
