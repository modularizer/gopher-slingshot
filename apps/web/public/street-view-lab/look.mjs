/** Draw one projected view of an equirectangular image; no external code or storage. */
const vertexSource = `
attribute vec2 position;
varying vec2 screen;
void main(){screen=position;gl_Position=vec4(position,0.0,1.0);}
`;
const fragmentSource = `
precision mediump float;
uniform sampler2D pano;
uniform vec2 lens;
uniform vec2 angles;
varying vec2 screen;
void main(){
  vec3 view=normalize(vec3(screen*lens,1.0));
  float c=cos(angles.y),s=sin(angles.y);
  vec3 p=vec3(view.x,c*view.y+s*view.z,-s*view.y+c*view.z);
  vec2 uv=vec2(fract(0.5+(atan(p.x,p.z)+angles.x)/6.2831853),
               0.5-asin(clamp(p.y,-1.0,1.0))/3.14159265);
  gl_FragColor=texture2D(pano,uv);
}
`;
export function mountLook(canvas) {
  const gl = canvas.getContext("webgl", { alpha: false });
  if (!gl) throw new Error("WebGL is unavailable in this browser.");
  function shader(type, code) {
    const obj = gl.createShader(type);
    gl.shaderSource(obj, code);
    gl.compileShader(obj);
    if (!gl.getShaderParameter(obj, gl.COMPILE_STATUS))
      throw new Error("Could not initialize panorama rendering.");
    return obj;
  }
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error("Could not initialize panorama rendering.");
  gl.useProgram(program);
  const buffer = gl.createBuffer(),
    position = gl.getAttribLocation(program, "position");
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const lens = gl.getUniformLocation(program, "lens"),
    angles = gl.getUniformLocation(program, "angles");
  let yaw = 0,
    pitch = 0,
    imageReady = false,
    pointer = null;
  function render() {
    const scale = Math.min(window.devicePixelRatio, 1.5);
    const w = Math.max(1, Math.round(canvas.clientWidth * scale));
    const h = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.058, 0.13, 0.1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!imageReady) return;
    const focal = Math.min(0.63, (0.9 * h) / w);
    gl.uniform2f(lens, (focal * w) / h, focal);
    gl.uniform2f(angles, yaw, pitch);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function rotate(dx, dy) {
    yaw = (yaw + dx) % (Math.PI * 2);
    pitch = Math.max(-1.4, Math.min(1.4, pitch + dy));
    render();
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (!imageReady || !e.isPrimary || e.button !== 0) return;
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("lostpointercapture", () => {
    pointer = null;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!pointer || pointer.id !== e.pointerId) return;
    rotate((pointer.x - e.clientX) * 0.004, (e.clientY - pointer.y) * 0.004);
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener("keydown", (e) => {
    const delta = {
      ArrowLeft: [-0.17, 0],
      ArrowRight: [0.17, 0],
      ArrowDown: [0, -0.15],
      ArrowUp: [0, 0.15],
    }[e.key];
    if (!delta || !imageReady) return;
    e.preventDefault();
    rotate(...delta);
  });
  new ResizeObserver(render).observe(canvas);
  return {
    show(image) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      imageReady = true;
      yaw = 0;
      pitch = 0;
      render();
    },
    clear() {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array(4),
      );
      imageReady = false;
      render();
    },
  };
}
