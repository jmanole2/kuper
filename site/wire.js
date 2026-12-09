/* Draws a <video> into a WebGL canvas and, as you scroll, wipes it from the real footage into a
   glowing wireframe (edge detection done live on the GPU, so no second video is downloaded).
   Usage: TradiusWire(canvas, video) -> { set(progress 0..1, zoom) } or null if WebGL is missing. */
window.TradiusWire = (canvas, video) => {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: false, antialias: false });
  if (!gl) return null;
  const vs = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}';
  const fs = `precision mediump float;
varying vec2 v;
uniform sampler2D t; uniform vec2 res, vid; uniform float wipe, zoom, time;
float L(vec2 u){return dot(texture2D(t,u).rgb,vec3(.299,.587,.114));}
void main(){
  // object-fit: cover + zoom
  float ca=res.x/res.y, va=vid.x/vid.y; vec2 uv=v-.5;
  if(ca>va) uv.y*=va/ca; else uv.x*=ca/va;
  uv=uv/zoom+.5; uv.y=1.-uv.y;
  vec3 col=texture2D(t,uv).rgb;
  // Sobel on a slightly wide kernel = cleaner "CAD" lines on the hull and containers
  vec2 d=1./vid;   // one video pixel: thin "x-ray" lines
  float tl=L(uv+d*vec2(-1,-1)),tc=L(uv+d*vec2(0,-1)),tr=L(uv+d*vec2(1,-1));
  float ml=L(uv+d*vec2(-1,0)),mr=L(uv+d*vec2(1,0));
  float bl=L(uv+d*vec2(-1,1)),bc=L(uv+d*vec2(0,1)),br=L(uv+d*vec2(1,1));
  float gx=tr+2.*mr+br-tl-2.*ml-bl, gy=bl+2.*bc+br-tl-2.*tc-tr;
  float e=smoothstep(.22,.6,length(vec2(gx,gy)));
  // the sea is busy: keep strong lines (hull, containers), fade the wave texture
  float sat=length(col-vec3(L(uv)));
  e*=mix(.35,1.,smoothstep(.12,.32,abs(L(uv)-.35)+sat*.6));
  // blueprint grid
  vec2 g=abs(fract(gl_FragCoord.xy/vec2(64.))-.5);
  float grid=(1.-smoothstep(.0,.012,min(g.x,g.y)))*.07;
  vec3 wire=vec3(.05,.055,.06)*L(uv)+vec3(.95,.97,1.)*e*1.15+vec3(.96,.77,.09)*grid;
  // wipe from the top; a yellow scan line rides the edge
  float y=1.-v.y, edge=wipe*1.15-.075;
  float k=smoothstep(edge+.01,edge-.01,y);
  float scan=exp(-pow((y-edge)*90.,2.))*step(.001,wipe)*step(wipe,.999);
  gl_FragColor=vec4(mix(col,wire,k)+vec3(.96,.77,.09)*scan*.9,1.);
}`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
  const U = n => gl.getUniformLocation(pr, n);
  const uRes = U('res'), uVid = U('vid'), uWipe = U('wipe'), uZoom = U('zoom');
  let wipe = 0, zoom = 1, ok = false, visible = true;

  const fit = () => {
    const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  };
  const draw = () => {
    if (visible && video.readyState >= 2) {
      fit();
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video); } catch (_) { return; }
      gl.uniform2f(uRes, canvas.width, canvas.height); gl.uniform2f(uVid, video.videoWidth, video.videoHeight);
      gl.uniform1f(uWipe, wipe); gl.uniform1f(uZoom, zoom);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!ok) { ok = true; canvas.classList.add('is-live'); }
    }
    requestAnimationFrame(draw);
  };
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(canvas);
  requestAnimationFrame(draw);
  return { set(p, z = 1) { wipe = Math.min(1, Math.max(0, p)); zoom = z; }, video(v) { video = v; } };
};
