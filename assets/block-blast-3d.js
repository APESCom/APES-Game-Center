(function (global) {
  "use strict";

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("Unable to allocate WebGL shader.");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader) || "Unknown shader compile error.";
      gl.deleteShader(shader);
      throw new Error(message);
    }
    return shader;
  }

  function createProgram(gl) {
    const vertexSource = [
      "#version 300 es",
      "precision highp float;",
      "layout(location=0) in vec3 aPosition;",
      "layout(location=1) in vec3 aNormal;",
      "layout(location=2) in vec4 iRect;",
      "layout(location=3) in vec4 iColor;",
      "layout(location=4) in float iLift;",
      "uniform vec2 uViewport;",
      "uniform float uShadow;",
      "out vec3 vNormal;",
      "out vec4 vColor;",
      "void main() {",
      "  float tileSize = max(1.0, min(iRect.z, iRect.w));",
      "  float extrusion = -aPosition.z;",
      "  vec2 center = iRect.xy + iRect.zw * 0.5;",
      "  vec2 screen = center + vec2(aPosition.x * iRect.z, -aPosition.y * iRect.w);",
      "  screen += vec2(extrusion * tileSize * 0.28, extrusion * tileSize * 0.43);",
      "  screen.y -= iLift;",
      "  if (uShadow > 0.5) {",
      "    float shadowLayer = clamp(uShadow - 1.0, 0.0, 2.0);",
      "    screen += vec2(1.0 + shadowLayer * 0.9, tileSize * (0.16 + shadowLayer * 0.075) + 1.5 + shadowLayer * 1.4);",
      "  }",
      "  vec2 clip = vec2((screen.x / uViewport.x) * 2.0 - 1.0, 1.0 - (screen.y / uViewport.y) * 2.0);",
      "  float z = uShadow > 0.5 ? 0.22 : clamp(extrusion * 0.035, 0.0, 0.18);",
      "  gl_Position = vec4(clip, z, 1.0);",
      "  vNormal = normalize(aNormal);",
      "  vColor = iColor;",
      "}"
    ].join("\n");

    const fragmentSource = [
      "#version 300 es",
      "precision highp float;",
      "in vec3 vNormal;",
      "in vec4 vColor;",
      "uniform float uShadow;",
      "out vec4 outColor;",
      "void main() {",
      "  if (uShadow > 0.5) {",
      "    float shadowAlpha = uShadow > 2.5 ? 0.065 : (uShadow > 1.5 ? 0.13 : 0.24);",
      "    outColor = vec4(0.004, 0.014, 0.009, vColor.a * shadowAlpha);",
      "    return;",
      "  }",
      "  vec3 n = normalize(vNormal);",
      "  vec3 lightDir = normalize(vec3(-0.58, 0.78, 1.10));",
      "  vec3 viewDir = vec3(0.0, 0.0, 1.0);",
      "  vec3 halfDir = normalize(lightDir + viewDir);",
      "  float ndl = max(dot(n, lightDir), 0.0);",
      "  float ambient = 0.17 + 0.09 * max(n.z, 0.0);",
      "  float specular = pow(max(dot(n, halfDir), 0.0), 56.0) * 0.62;",
      "  float broadGlint = pow(max(dot(n, halfDir), 0.0), 9.0) * 0.13;",
      "  vec3 base = pow(max(vColor.rgb, vec3(0.0)), vec3(2.2));",
      "  float fill = max(dot(n, normalize(vec3(0.72, -0.28, 0.65))), 0.0) * 0.15;",
      "  float diffuse = 0.18 + ndl * 0.98 + fill;",
      "  vec3 lit = base * (ambient + diffuse);",
      "  lit += vec3(1.0, 0.96, 0.88) * specular;",
      "  lit += vec3(0.62, 0.84, 1.0) * broadGlint;",
      "  float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.8);",
      "  lit += base * rim * 0.19;",
      "  vec3 srgb = pow(clamp(lit, 0.0, 1.0), vec3(1.0 / 2.2));",
      "  outColor = vec4(srgb, vColor.a);",
      "}"
    ].join("\n");

    const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
    const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    if (!program) throw new Error("Unable to allocate WebGL program.");
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(program) || "Unknown shader link error.";
      gl.deleteProgram(program);
      throw new Error(message);
    }
    return program;
  }

  function roundedContour(half, radius, z, segments) {
    const points = [];
    const corners = [
      [half - radius, -half + radius, -90],
      [half - radius, half - radius, 0],
      [-half + radius, half - radius, 90],
      [-half + radius, -half + radius, 180]
    ];
    for (let corner = 0; corner < corners.length; corner += 1) {
      const [cx, cy, start] = corners[corner];
      for (let i = 0; i <= segments; i += 1) {
        const angle = (start + (90 * i) / segments) * Math.PI / 180;
        points.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, z]);
      }
    }
    return points;
  }

  function createRoundedBlockGeometry() {
    const segments = 7;
    const rings = [
      roundedContour(0.395, 0.112, -0.235, segments),
      roundedContour(0.475, 0.145, -0.185, segments),
      roundedContour(0.495, 0.155, -0.062, segments),
      roundedContour(0.435, 0.125, 0.0, segments)
    ];
    const values = [];

    function pushTriangle(a, b, c, smoothNormals) {
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const normal = [
        ab[1] * ac[2] - ab[2] * ac[1],
        ab[2] * ac[0] - ab[0] * ac[2],
        ab[0] * ac[1] - ab[1] * ac[0]
      ];
      const length = Math.hypot(normal[0], normal[1], normal[2]) || 1;
      const nx = normal[0] / length;
      const ny = normal[1] / length;
      const nz = normal[2] / length;
      const points = [a, b, c];
      for (let index = 0; index < points.length; index += 1) {
        const point = points[index];
        const normal = smoothNormals && smoothNormals[index] ? smoothNormals[index] : [nx, ny, nz];
        values.push(point[0], point[1], point[2], normal[0], normal[1], normal[2]);
      }
    }

    function bevelNormal(point, ring) {
      const radial = ring === 1 ? 1.0 : 0.82;
      const vertical = ring === 0 ? -0.58 : (ring === 1 ? 0.06 : 0.68);
      const length = Math.hypot(point[0] * radial, point[1] * radial, vertical) || 1;
      return [point[0] * radial / length, point[1] * radial / length, vertical / length];
    }

    for (let ring = 0; ring < rings.length - 1; ring += 1) {
      const lower = rings[ring];
      const upper = rings[ring + 1];
      for (let i = 0; i < lower.length; i += 1) {
        const next = (i + 1) % lower.length;
        const lowerNormal = bevelNormal(lower[i], ring);
        const lowerNextNormal = bevelNormal(lower[next], ring);
        const upperNextNormal = bevelNormal(upper[next], ring + 1);
        const upperNormal = bevelNormal(upper[i], ring + 1);
        pushTriangle(lower[i], lower[next], upper[next], [lowerNormal, lowerNextNormal, upperNextNormal]);
        pushTriangle(lower[i], upper[next], upper[i], [lowerNormal, upperNextNormal, upperNormal]);
      }
    }

    const top = rings[rings.length - 1];
    const topCenter = [0, 0, 0];
    const bottom = rings[0];
    const bottomCenter = [0, 0, bottom[0][2]];
    for (let i = 0; i < top.length; i += 1) {
      const next = (i + 1) % top.length;
      pushTriangle(topCenter, top[i], top[next]);
      pushTriangle(bottomCenter, bottom[next], bottom[i]);
    }
    return new Float32Array(values);
  }

  function parseColor(value) {
    const hex = String(value || "#00E676").replace("#", "");
    if (!/^[0-9a-f]{6}$/i.test(hex)) return [0, 0.9, 0.45];
    return [
      parseInt(hex.slice(0, 2), 16) / 255,
      parseInt(hex.slice(2, 4), 16) / 255,
      parseInt(hex.slice(4, 6), 16) / 255
    ];
  }

  function createRenderer(options) {
    const shell = options && options.shell;
    const board = options && options.board;
    const pieces = options && options.pieces;
    const getState = options && options.getState;
    if (!shell || !board || !pieces || typeof getState !== "function") return null;

    const canvas = document.createElement("canvas");
    canvas.className = "block-webgl-layer";
    canvas.setAttribute("aria-hidden", "true");
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      depth: true,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false
    });
    if (!gl) return null;

    let program;
    let vao;
    let geometryBuffer;
    let instanceBuffer;
    let vertexCount = 0;
    let resizeObserver = null;
    let pixelWidth = 0;
    let pixelHeight = 0;
    let cssWidth = 0;
    let cssHeight = 0;
    let disposed = false;

    try {
      program = createProgram(gl);
      const geometry = createRoundedBlockGeometry();
      vertexCount = geometry.length / 6;
      vao = gl.createVertexArray();
      geometryBuffer = gl.createBuffer();
      instanceBuffer = gl.createBuffer();
      if (!vao || !geometryBuffer || !instanceBuffer) throw new Error("Unable to allocate WebGL buffers.");

      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, geometryBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, geometry, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);

      gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
      const stride = 9 * 4;
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 0);
      gl.vertexAttribDivisor(2, 1);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 16);
      gl.vertexAttribDivisor(3, 1);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 32);
      gl.vertexAttribDivisor(4, 1);
      gl.bindVertexArray(null);
    } catch (error) {
      if (program) gl.deleteProgram(program);
      if (vao) gl.deleteVertexArray(vao);
      if (geometryBuffer) gl.deleteBuffer(geometryBuffer);
      if (instanceBuffer) gl.deleteBuffer(instanceBuffer);
      if (global.console && typeof global.console.warn === "function") global.console.warn("APES BLOCK BLAST WebGL2 initialization failed; using Canvas fallback.", error);
      return null;
    }

    shell.append(canvas);
    shell.classList.add("webgl-ready");

    const viewportLocation = gl.getUniformLocation(program, "uViewport");
    const shadowLocation = gl.getUniformLocation(program, "uShadow");

    function resize() {
      if (disposed) return;
      const rect = shell.getBoundingClientRect();
      cssWidth = Math.max(1, shell.clientWidth || rect.width);
      cssHeight = Math.max(1, shell.clientHeight || rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const nextWidth = Math.max(1, Math.round(cssWidth * dpr));
      const nextHeight = Math.max(1, Math.round(cssHeight * dpr));
      if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
        canvas.width = nextWidth;
        canvas.height = nextHeight;
      }
      pixelWidth = nextWidth;
      pixelHeight = nextHeight;
      gl.viewport(0, 0, pixelWidth, pixelHeight);
    }

    function drawInstances(instances) {
      if (!instances.length) return;
      const data = new Float32Array(instances.length * 9);
      for (let i = 0; i < instances.length; i += 1) {
        data.set(instances[i], i * 9);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.depthMask(true);
      for (const shadowLayer of [1, 2, 3]) {
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(shadowLocation, shadowLayer);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, vertexCount, instances.length);
      }

      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(shadowLocation, 0);
      gl.depthFunc(gl.LEQUAL);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, vertexCount, instances.length);
    }

    function handleContextLost(event) {
      if (event && typeof event.preventDefault === "function") event.preventDefault();
      if (disposed) return;
      disposed = true;
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener("resize", resize);
      shell.classList.remove("webgl-ready");
      if (canvas.isConnected) canvas.remove();
      if (typeof options.onFallback === "function") options.onFallback();
    }

    canvas.addEventListener("webglcontextlost", handleContextLost, false);

    function render(now) {
      if (disposed) return;
      if (gl.isContextLost()) {
        handleContextLost(null);
        return;
      }
      if (!pixelWidth || !pixelHeight) resize();
      const state = getState();
      if (!state || !state.grid) return;

      gl.viewport(0, 0, pixelWidth, pixelHeight);
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(viewportLocation, cssWidth, cssHeight);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);

      const layerRect = canvas.getBoundingClientRect();
      const instances = [];
      const nowMs = typeof now === "number" ? now : performance.now();
      const fx = state.clearFx;
      const elapsed = fx ? Math.max(0, nowMs - fx.started) : 0;
      const shaking = !!fx && elapsed < fx.shakeMs;
      const bursting = !!fx && elapsed >= fx.shakeMs;
      const burstProgress = bursting ? Math.min(1, (elapsed - fx.shakeMs) / fx.burstMs) : 0;
      const burstEase = 1 - Math.pow(1 - burstProgress, 3);
      const boardCanvas = board.querySelector(".board-canvas");

      if (boardCanvas) {
        const boardRect = boardCanvas.getBoundingClientRect();
        const gap = Number(state.boardGap) || 3;
        const cellW = (boardRect.width - gap * (state.N - 1)) / state.N;
        const cellH = (boardRect.height - gap * (state.N - 1)) / state.N;
        const stepX = cellW + gap;
        const stepY = cellH + gap;
        for (let row = 0; row < state.N; row += 1) {
          for (let col = 0; col < state.N; col += 1) {
            const color = state.grid[row][col];
            if (!color) continue;
            const isClearing = !!fx && fx.cellKeys.has(row * state.N + col);
            let offsetX = 0;
            let offsetY = 0;
            let scale = 1;
            let alpha = 1;
            if (isClearing && shaking) {
              const envelope = Math.sin(Math.min(1, elapsed / fx.shakeMs) * Math.PI);
              offsetX = Math.sin(elapsed * 0.095 + row * 7 + col * 3) * 3.1 * envelope;
              offsetY = Math.cos(elapsed * 0.105 + row * 2 + col * 5) * 2.4 * envelope;
            } else if (isClearing && bursting) {
              scale = Math.max(0.025, 1 - burstEase * 0.96);
              alpha = 1 - burstEase;
            }
            const x = boardRect.left - layerRect.left + col * stepX + offsetX + (cellW * (1 - scale)) / 2;
            const y = boardRect.top - layerRect.top + row * stepY + offsetY + (cellH * (1 - scale)) / 2;
            const rgb = parseColor(color);
            instances.push([x, y, cellW * scale, cellH * scale, rgb[0], rgb[1], rgb[2], alpha, 0]);
          }
        }

        if (state.preview && state.selected >= 0 && state.hand && state.hand[state.selected]) {
          const piece = state.hand[state.selected];
          const previewColor = state.preview.valid ? "#00F58A" : "#FF315D";
          const rgb = parseColor(previewColor);
          for (const [dr, dc] of piece.cells) {
            const row = state.preview.r + dr;
            const col = state.preview.c + dc;
            if (row < 0 || row >= state.N || col < 0 || col >= state.N) continue;
            const x = boardRect.left - layerRect.left + col * stepX;
            const y = boardRect.top - layerRect.top + row * stepY;
            instances.push([x, y, cellW, cellH, rgb[0], rgb[1], rgb[2], 0.86, 2.2]);
          }
        }
      }

      const buttons = pieces.querySelectorAll(".piece");
      buttons.forEach((button, index) => {
        const piece = state.hand && state.hand[index];
        if (!piece) return;
        const grid = button.querySelector(".piece-grid");
        const firstCell = grid && (grid.querySelector(".piece-cell:not(.empty)") || grid.firstElementChild);
        if (!grid || !firstCell) return;
        const cellRect = firstCell.getBoundingClientRect();
        const gap = parseFloat(getComputedStyle(grid).columnGap) || 2;
        const step = cellRect.width + gap;
        const x0 = cellRect.left - layerRect.left;
        const y0 = cellRect.top - layerRect.top;
        const rgb = parseColor(piece.color);
        const alpha = button.classList.contains("dragging") ? 0.16 : (button.disabled ? 0.22 : 1);
        const lift = state.selected === index ? 1.7 : 0;
        for (const [row, col] of piece.cells) {
          instances.push([x0 + col * step, y0 + row * step, cellRect.width, cellRect.height, rgb[0], rgb[1], rgb[2], alpha, lift]);
        }
      });

      if (state.drag && state.drag.visual && state.drag.piece) {
        const visual = state.drag.visual;
        const rgb = parseColor(state.drag.piece.color);
        const x0 = visual.left - layerRect.left;
        const y0 = visual.top - layerRect.top;
        for (const [row, col] of state.drag.piece.cells) {
          instances.push([x0 + col * visual.step, y0 + row * visual.step, visual.cellSize, visual.cellSize, rgb[0], rgb[1], rgb[2], 0.97, 4.5]);
        }
      }

      drawInstances(instances);
      gl.bindVertexArray(null);
    }

    function requestRender() {
      render(performance.now());
    }

    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(() => {
        resize();
        requestRender();
      });
      resizeObserver.observe(shell);
      resizeObserver.observe(board);
      resizeObserver.observe(pieces);
    }
    window.addEventListener("resize", resize, { passive: true });
    resize();
    requestRender();

    return {
      render: render,
      resize: resize,
      destroy: function () {
        if (disposed) return;
        disposed = true;
        if (resizeObserver) resizeObserver.disconnect();
        window.removeEventListener("resize", resize);
        shell.classList.remove("webgl-ready");
        if (canvas.isConnected) canvas.remove();
        gl.deleteProgram(program);
        gl.deleteVertexArray(vao);
        gl.deleteBuffer(geometryBuffer);
        gl.deleteBuffer(instanceBuffer);
      }
    };
  }

  global.APESBlockBlast3D = {
    createRenderer: createRenderer
  };
})(window);
