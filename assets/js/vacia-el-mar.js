// assets/js/vacia-el-mar.js — página pública «Vacía el mar» (2026-12-12,
// PROTOTIPO; primera zona: costa vasca). Bloque 3D del relieve real con el
// agua a la altura que marque el deslizador.
//
// Viene del reel «¿Qué hay bajo la costa...?» (scripts/marketing/reel-fondo/
// plantilla.html): misma rampa de color por profundidad (ocre en lo que se
// pesca, crema en el borde de la plataforma, azulejo y cobalto en lo más profundo),
// veril de 50 m en crema y filo ocre donde el agua corta el fondo. Para el
// móvil y para acercarse mucho:
//   - Vista general de 300 m (536×398, Uint16) y teselas de detalle que se
//     cargan solo al acercarse (LOD de vacia-el-mar-calculo.js): 100 m en
//     costa, plataforma y talud, y 25 m donde hay un levantamiento de alta
//     resolución (hoy, la cabecera del cañón de Capbreton, SHOM). La malla
//     más gruesa se descarta (discard) bajo una tesela más fina ya cargada;
//     cada tesela lleva un faldón para que no se vean rendijas.
//   - Alturas en texturas R16F (filtrables en WebGL 2 sin extensiones,
//     también en iOS) leídas con interpolación bicúbica (B-spline) para el
//     color y el sombreado: de cerca no se ven escalones de la rejilla.
//   - Zoom hacia el dedo o el ratón (zoomToCursor) y doble toque para ir a
//     un punto; se dibuja solo cuando algo cambia, con un tope de densidad
//     de píxeles que baja si va lento.
//   - three.js alojado aquí (assets/vendor/three-0.170.0, MIT): se importa
//     solo si el navegador tiene WebGL 2.
// Zonas = datos (decisión de Mikel, 2026-12-12: después del País Vasco, el
// golfo de Hauraki en inglés): esta lógica no sabe nada de ninguna zona,
// todo sale de assets/vacia-el-mar/zonas/<id>.json y sus .bin.
// Sin on*= en el HTML (CSP con nonce): eventos con addEventListener.
// Sin contador propio ni cookies.
import { zonaDePagina, fmtNivel, nivelDeDeslizador, deslizadorDeNivel, rectTesela, teselasNecesarias, finasNecesarias, resolucionFoto, distanciaMinimaFoto, sinSolapes } from "./vacia-el-mar-calculo.js";

const DIR_ZONAS = "/assets/vacia-el-mar/zonas";
const VENDOR = "/assets/vendor/three-0.170.0";
const RAMPA = [
  [0, "#FFD75E"], [45, "#F2AE00"], [75, "#EFD49A"], [140, "#E9E4D2"], [220, "#C9DCEE"],
  [500, "#94B8E6"], [1000, "#6890DC"], [2000, "#3A63CC"], [3000, "#2142AE"], [4200, "#0F2A8F"],
];
// Paradas del botón con «reducir movimiento» (sin animación): saltos.
const MAX_TAPAS = 24;
// Fotos finas (~1,6 m/px, franja de costa) que puede usar a la vez cada malla:
// una textura por hueco (H + foto + 6 = 8 de las 16 de un iPhone).
const MAX_FINAS = 6;
const DIST_MIN = 0.8;   // km: de cerca se ve 1-3 km de ancho

const $ = (id) => document.getElementById(id);
const reducir = matchMedia("(prefers-reduced-motion: reduce)").matches;
// Textos de la página en su idioma (<script type="application/json" id="textos">,
// functions/_lib/vacia-el-mar.js).
const T = (() => { try { return JSON.parse($("textos").textContent); } catch { return {}; } })();
const IDIOMA = document.documentElement.lang || "es";
const fmt = (m) => fmtNivel(m, IDIOMA);
// Versión de los datos de la zona (huella de sus ficheros, la pone
// generar-paginas.mjs en <main data-version>): va en cada URL de datos, así
// un navegador con la versión vieja en caché (un día) no la reutiliza. Pasó
// el 2026-12-12: el iPhone de Mikel siguió con el JSON sin fotos.
const VERSION_DATOS = document.querySelector("main")?.dataset.version || "";
const datos = (r) => `${DIR_ZONAS}/${r}${VERSION_DATOS ? `?v=${VERSION_DATOS}` : ""}`;
// ?debug=1: recuadro con lo que dice el navegador de WebGL y qué fotos y
// teselas han cargado (para depurar en un móvil sin consola).
const DEBUG = new URLSearchParams(location.search).get("debug") === "1";
const GRABAR = new URLSearchParams(location.search).get("grabar") === "1";
const estado = { fotoGeneral: "sin foto", fotosOk: 0, fotosError: [], teselasOk: 0, teselasError: 0 };

function webgl2() {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
}
function sinWebgl() {
  $("cargando").hidden = true;
  $("sin-webgl").hidden = false;
  $("ayuda").hidden = true;
  $("ver-todo").hidden = true;
}
const bajar = (url, tipo) => fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return tipo === "json" ? r.json() : r.arrayBuffer(); });
function decodificar(buf, min, max) {
  const q = new Uint16Array(buf), h = new Float32Array(q.length), esc = (max - min) / 65535;
  for (let k = 0; k < q.length; k++) h[k] = min + q[k] * esc;
  return h;
}

async function arrancar() {
  if (!webgl2()) return sinWebgl();
  const zona = zonaDePagina(document.querySelector("main")?.dataset.zona);
  let THREE, MapControls, meta, buf;
  try {
    const pedirMeta = bajar(datos(`${zona}.json`), "json");
    [THREE, { MapControls }, meta, buf] = await Promise.all([
      import(`${VENDOR}/three.module.min.js`),
      import(`${VENDOR}/MapControls.js`),
      pedirMeta,
      pedirMeta.then((m) => bajar(datos(m.alturas))),
    ]);
  } catch (e) {
    $("cargando").textContent = T.error || "Error";
    throw e;
  }
  montar(THREE, MapControls, meta, decodificar(buf, meta.min_m, meta.max_m));
}

function montar(THREE, MapControls, D, H) {
  const { nx, ny } = D, EX = D.exageracion;
  const kmz = (m) => m / 1000 * EX;
  const base = kmz(D.min_m - 400);
  const ancho = D.ancho_km, alto = D.alto_km;

  const lienzo = $("gl");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (e) { sinWebgl(); return; }
  renderer.setClearColor(0x000000, 0);
  let cajaDebug = null;
  if (DEBUG) {
    // Encima de la escena (no sobre ella: no tapa ni se come los toques) y
    // plegable tocando «Depuración».
    const plegable = document.createElement("details");
    plegable.open = true;
    plegable.style.cssText = "margin:0 0 8px;font:10px/1.3 ui-monospace,monospace;color:var(--tinta-2)";
    const titulo = document.createElement("summary");
    titulo.textContent = "Depuración (?debug=1)";
    cajaDebug = document.createElement("pre");
    cajaDebug.id = "debug";
    cajaDebug.style.cssText = "margin:4px 0 0;padding:5px 7px;white-space:pre-wrap;background:var(--superficie);color:var(--tinta);border:1px solid var(--linea);border-radius:8px;pointer-events:none";
    plegable.append(titulo, cajaDebug);
    lienzo.closest(".escena").before(plegable);
  }
  const gl = renderer.getContext();
  const infoGl = (() => {
    try {
      const alta = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      const media = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.MEDIUM_FLOAT);
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      return [
        `${gl.getParameter(gl.VERSION)} · ${gl.getParameter(gl.SHADING_LANGUAGE_VERSION)}`,
        `GPU: ${ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}`,
        `highp frag: precisión ${alta.precision} bits (rango ${alta.rangeMin}/${alta.rangeMax}) · mediump ${media.precision}`,
        `unidades de textura (frag): ${gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)} · textura máx. ${gl.getParameter(gl.MAX_TEXTURE_SIZE)}`,
        `float linear: ${!!gl.getExtension("OES_texture_float_linear")} · anisótropo: ${renderer.capabilities.getMaxAnisotropy()} · three precision: ${renderer.capabilities.precision}`,
        `UA: ${navigator.userAgent}`,
      ].join("\n");
    } catch (e) { return `info GL: ${e}`; }
  })();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 4000);

  const textura = (h, w, hh) => {
    const medio = new Uint16Array(h.length);
    for (let k = 0; k < h.length; k++) medio[k] = THREE.DataUtils.toHalfFloat(h[k]);
    const t = new THREE.DataTexture(medio, w, hh, THREE.RedFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = false; t.needsUpdate = true;
    return t;
  };

  // Malla de una rejilla (vértice en el centro de cada muestra) más un
  // anillo: paredes del bloque hasta la base (vista general) o faldón corto
  // hacia abajo (teselas, para tapar rendijas con la malla de al lado).
  function malla(h, w, hh, x0, y0, paso, pared) {
    const W = w + 2, Hh = hh + 2, falda = kmz(60) + 0.05;
    const pos = new Float32Array(W * Hh * 3), uv = new Float32Array(W * Hh * 2), esPared = new Float32Array(W * Hh);
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
      const c = Math.min(Math.max(i - 1, 0), w - 1), f = Math.min(Math.max(j - 1, 0), hh - 1);
      const k = j * W + i, borde = i === 0 || j === 0 || i === W - 1 || j === Hh - 1;
      const y = kmz(h[f * w + c]);
      pos[3 * k] = x0 + c * paso; pos[3 * k + 2] = -(y0 - f * paso);   // z positivo = sur
      pos[3 * k + 1] = borde ? (pared ? base : y - falda) : y;
      uv[2 * k] = (c + .5) / w; uv[2 * k + 1] = (f + .5) / hh;
      esPared[k] = borde && pared ? 1 : 0;
    }
    const idx = new Uint32Array((W - 1) * (Hh - 1) * 6); let n = 0;
    for (let j = 0; j < Hh - 1; j++) for (let i = 0; i < W - 1; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setAttribute("pared", new THREE.BufferAttribute(esPared, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    return geo;
  }

  const v3 = (h) => { const k = new THREE.Color(h); return `vec3(${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)})`; };
  const rampaGLSL = RAMPA.map(([d, c], i) => `if (d >= ${d.toFixed(1)}) { c0 = ${v3(c)}; d0 = ${d.toFixed(1)}; ` +
    (i + 1 < RAMPA.length ? `c1 = ${v3(RAMPA[i + 1][1])}; d1 = ${RAMPA[i + 1][0].toFixed(1)}; }` : "c1 = c0; d1 = d0 + 1.0; }")).join("\n");
  const comun = `
    uniform sampler2D H; uniform vec2 tam; uniform float EX, celdaM, nivel, base, escalaColor, cerca;
    float altL(vec2 p) { return texture(H, p).r; }
    // Bicúbica B-spline con 4 lecturas bilineales: suaviza la rejilla de cerca.
    float alt(vec2 uv) {
      vec2 st = uv * tam - 0.5, i = floor(st), f = st - i;
      vec2 f2 = f * f, f3 = f2 * f;
      vec2 w0 = (-f3 + 3.0 * f2 - 3.0 * f + 1.0) / 6.0, w1 = (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0;
      vec2 w2 = (-3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0) / 6.0, w3 = f3 / 6.0;
      vec2 g0 = w0 + w1, g1 = w2 + w3;
      vec2 h0 = (i - 0.5 + w1 / g0) / tam, h1 = (i + 1.5 + w3 / g1) / tam;
      return g0.y * (g0.x * altL(h0) + g1.x * altL(vec2(h1.x, h0.y))) + g1.y * (g0.x * altL(vec2(h0.x, h1.y)) + g1.x * altL(h1));
    }
    vec3 rampa(float d) {
      d *= escalaColor;   // zonas someras (Hauraki): la rampa entera en menos metros
      vec3 c0 = vec3(1.0), c1 = vec3(1.0); float d0 = 0.0, d1 = 1.0;
      ${rampaGLSL}
      return mix(c0, c1, smoothstep(0.0, 1.0, clamp((d - d0) / (d1 - d0), 0.0, 1.0)));
    }
    vec3 normalEn(vec2 p, float realce) {
      vec2 t = 1.0 / tam;
      float hx = alt(p + vec2(t.x, 0.0)) - alt(p - vec2(t.x, 0.0));
      float hy = alt(p + vec2(0.0, t.y)) - alt(p - vec2(0.0, t.y));
      float e = EX * realce;
      return normalize(vec3(-hx * e / (2.0 * celdaM), 1.0, -hy * e / (2.0 * celdaM)));
    }`;
  // Uniformes compartidos por todas las mallas (mismo objeto: se cambia una vez).
  const U = {
    EX: { value: EX }, nivel: { value: 0 }, base: { value: base }, veril: { value: D.veril_m ?? -50 }, cerca: { value: 0 }, escalaColor: { value: D.escala_color ?? 1 },
    luz: { value: new THREE.Vector3(-1.0, 1.25, -0.85).normalize() },
  };

  // Foto de la tierra (scripts/vacia-el-mar/fotos.py): webp propio, misma
  // caja que la textura de alturas, fila 0 = norte. Sin foto, esmalte crema.
  const sinFoto = new THREE.DataTexture(new Uint8Array([200, 190, 170, 255]), 1, 1);
  sinFoto.needsUpdate = true;
  // Mipmaps (los pone three por defecto) y filtro anisótropo al máximo que
  // dé la GPU (hasta 16): sin él la foto se emborrona en rasante.
  const anisotropia = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const cargarFoto = (url) => new THREE.TextureLoader().loadAsync(url).then((t) => {
    t.flipY = false; t.anisotropy = anisotropia; t.needsUpdate = true;
    return t;
  });
  function materialTerreno(tex, w, hh, pasoKm) {
    return new THREE.ShaderMaterial({
      uniforms: {
        ...U, H: { value: tex }, tam: { value: new THREE.Vector2(w, hh) }, celdaM: { value: pasoKm * 1000 },
        foto: { value: sinFoto }, hayFoto: { value: 0 },
        ...Object.fromEntries(Array.from({ length: MAX_FINAS }, (_, k) => [`fina${k}`, { value: sinFoto }])),
        rectFinas: { value: Array.from({ length: MAX_FINAS }, () => new THREE.Vector4()) }, nFinas: { value: 0 },
        tapas: { value: Array.from({ length: MAX_TAPAS }, () => new THREE.Vector4()) }, nTapas: { value: 0 },
      },
      glslVersion: THREE.GLSL3,
      vertexShader: `
        in float pared; out vec2 vUv; out vec3 vPos; out float vPared;
        void main() { vUv = uv; vPos = position; vPared = pared; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        precision highp float; precision highp int; precision highp sampler2D;
        ${comun}
        uniform vec3 luz; uniform float veril; uniform vec4 tapas[${MAX_TAPAS}]; uniform int nTapas;
        uniform sampler2D foto; uniform float hayFoto;
        uniform vec4 rectFinas[${MAX_FINAS}]; uniform int nFinas;
        ${Array.from({ length: MAX_FINAS }, (_, k) => `uniform sampler2D fina${k};`).join(" ")}
        // Foto fina en este punto si la hay (rect: x0, yS, x1, yN en km). Los
        // samplers no se pueden indexar con variables en GLSL ES 3.00: un if por hueco.
        vec4 fotoFina(vec2 q) {
          ${Array.from({ length: MAX_FINAS }, (_, k) => `if (${k} < nFinas) { vec4 r = rectFinas[${k}];
            if (q.x >= r.x && q.x <= r.z && q.y >= r.y && q.y <= r.w) { vec4 m = texture(fina${k}, vec2((q.x - r.x) / (r.z - r.x), (r.w - q.y) / (r.w - r.y))); if (m.a > 0.5) return vec4(m.rgb, 1.0); } }`).join("\n          ")}
          return vec4(0.0);
        }
        in vec2 vUv; in vec3 vPos; in float vPared; out vec4 color;
        void main() {
          // Bajo una tesela más fina ya cargada, esta malla no se pinta.
          for (int k = 0; k < ${MAX_TAPAS}; k++) {
            if (k >= nTapas) break;
            vec4 r = tapas[k];
            if (vPos.x > r.x && vPos.x < r.z && -vPos.z > r.y && -vPos.z < r.w) discard;
          }
          // Pared: cualquier fragmento de un triángulo que toque el anillo de
          // borde (con > 0.5 la mitad de la pared salía con la foto estirada).
          if (vPared > 0.001) {
            // Pared del bloque: estratos por altura, más oscura hacia abajo.
            vec3 ng = normalize(cross(dFdx(vPos), dFdy(vPos)));
            float y = vPos.y / EX * 1000.0;
            vec3 c = y > 0.0 ? vec3(0.80, 0.74, 0.62) : rampa(-y) * 0.62;
            float banda = 0.92 + 0.08 * step(0.5, fract(y / 250.0));
            float lado = 0.75 + 0.25 * abs(dot(normalize(vec3(ng.x, 0.0, ng.z) + 1e-5), normalize(vec3(-1.0, 0.0, -0.4))));
            c *= banda * lado * mix(0.55, 1.0, clamp((vPos.y - base) / (-base * 0.9), 0.0, 1.0));
            color = vec4(c, 1.0); return;
          }
          float h = alt(vUv);
          // De cerca, el fondo se sombrea con el relieve ×4 más marcado (solo
          // la luz, no la forma): si no, en la plataforma casi llana no se ve nada.
          vec3 n = normalEn(vUv, h < 0.0 ? 1.0 + 3.0 * cerca : 1.0);
          float dif = max(dot(n, luz), 0.0);
          float rel = max(dot(n, normalize(vec3(0.8, 0.9, 0.5))), 0.0);
          float pend = 1.0 - n.y;
          vec3 c;
          float fw = max(fwidth(h), 0.001);
          if (h >= 0.0) {
            if (hayFoto > 0.5) {
              // Foto con un retoque para que case con la marca: algo menos de
              // saturación, un punto cálido (ocre) y más clara en las sombras.
              vec3 f = texture(foto, vUv).rgb;
              vec4 ff = fotoFina(vec2(vPos.x, -vPos.z));
              if (ff.a > 0.5) f = ff.rgb;
              float l = dot(f, vec3(0.299, 0.587, 0.114));
              f = mix(vec3(l), f, 0.82) * vec3(1.05, 1.0, 0.9);
              c = pow(clamp(f, 0.0, 1.0), vec3(0.85));
              c *= 0.55 + 0.62 * dif + 0.10 * rel;
              // Orilla: un hilo de arena hacia el agua.
              c = mix(vec3(0.93, 0.85, 0.62), c, smoothstep(0.0, 1.5, h));
            } else {
              c = mix(vec3(0.96, 0.93, 0.86), vec3(0.88, 0.82, 0.70), clamp(h / 900.0, 0.0, 1.0));
              c *= 0.30 + 0.85 * dif + 0.12 * rel;
            }
          } else {
            float d = -h;
            c = rampa(d);
            // Más luz ambiente que en el reel: de cerca, con ×5, las paredes
            // de los cañones quedan casi verticales y se iban a negro.
            c *= 0.52 + 0.62 * dif + 0.14 * rel - 0.12 * pend;
            // Isóbatas finas: cada 50 m en la plataforma, cada 250 m más abajo.
            float paso = d < 200.0 ? 50.0 : 250.0;
            float li = abs(fract(h / paso + 0.5) - 0.5) * paso / fw;
            c *= 1.0 - 0.16 * (1.0 - smoothstep(0.0, 1.1, li));
            // De cerca (fwidth pequeño) aparecen isóbatas cada 10 m hasta −200.
            float li10 = abs(fract(h / 10.0 + 0.5) - 0.5) * 10.0 / fw;
            c *= 1.0 - 0.18 * (1.0 - smoothstep(0.0, 1.1, li10)) * (1.0 - smoothstep(0.4, 1.6, fw)) * step(d, 200.0);
            float lv = abs(h - veril) / fw;
            float alAire = step(nivel, veril - 1.0);
            c = mix(c, vec3(1.0, 0.97, 0.88), alAire * (1.0 - smoothstep(0.6, 1.8, lv)) * 0.95);
            if (h < nivel) c = mix(c, c * vec3(0.55, 0.62, 0.85), 0.5);
          }
          // Filo ocre donde el agua corta el fondo.
          float filo = 1.0 - smoothstep(0.0, 2.2, (h - nivel) / max(fw, 0.5));
          filo *= step(nivel, h) * step(nivel, -1.0) * step(h, 0.0);
          c = mix(c, vec3(1.0, 0.80, 0.25), filo * 0.9);
          color = vec4(c, 1.0);
        }`,
    });
  }

  // Vista general.
  const texGeneral = textura(H, nx, ny);
  const pasoG = D.paso_km;
  const general = new THREE.Mesh(malla(H, nx, ny, -ancho / 2 + pasoG / 2, alto / 2 - pasoG / 2, pasoG, true), materialTerreno(texGeneral, nx, ny, pasoG));
  scene.add(general);
  // Nueva Zelanda: foto de LINZ Basemaps en vivo (CC BY 4.0). La clave va
  // ligada al dominio costaviva.org y la pone el middleware en <meta
  // name="linz-basemaps-key"> (functions/_lib/linz-basemaps.js); nunca está en
  // el repo. Sin ella (local, previews) la tierra sigue en crema. Las teselas
  // WebMercator se pintan en un lienzo con la rejilla de la página (grados
  // lineales) y ese lienzo es la foto general.
  if (!D.foto && D.foto_linz) {
    import("./capa-satelite.js").then(async ({ claveLinzDePagina, urlTeselaLinz }) => {
      const clave = claveLinzDePagina();
      if (!clave) { estado.fotoGeneral = "sin clave de LINZ"; return; }
      estado.fotoGeneral = "pidiendo";
      const tex = await fotoDeTeselas(urlTeselaLinz(clave), 11);
      general.material.uniforms.foto.value = tex; general.material.uniforms.hayFoto.value = 1;
      estado.fotoGeneral = `ok LINZ ${tex.image.width}×${tex.image.height}`; pedir();
    }).catch((e) => { estado.fotoGeneral = `error LINZ: ${e?.message || e}`; pedir(); });
  }
  async function fotoDeTeselas(plantilla, z) {
    const c = D.caja, latc = (c.sur + c.norte) / 2, lonc = (c.oeste + c.este) / 2;
    const kx = 111.32 * Math.cos(latc * Math.PI / 180), ky = 110.57;
    const oeste = lonc - ancho / 2 / kx, este = lonc + ancho / 2 / kx, norte = latc + alto / 2 / ky, sur = latc - alto / 2 / ky;
    const n = 2 ** z, rad = Math.PI / 180;
    const tx = (lon) => (lon + 180) / 360 * n;
    const ty = (lat) => (1 - Math.log(Math.tan(lat * rad) + 1 / Math.cos(lat * rad)) / Math.PI) / 2 * n;
    const latDe = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) / rad;
    const lienzoFoto = document.createElement("canvas");
    lienzoFoto.width = 2048; lienzoFoto.height = Math.round(2048 * alto / ancho);
    const g = lienzoFoto.getContext("2d");
    g.fillStyle = "rgb(200,190,170)"; g.fillRect(0, 0, lienzoFoto.width, lienzoFoto.height);
    const trabajos = [];
    for (let y = Math.floor(ty(norte)); y <= Math.floor(ty(sur)); y++) for (let x = Math.floor(tx(oeste)); x <= Math.floor(tx(este)); x++) {
      trabajos.push(new Promise((ok) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          const lon0 = x / n * 360 - 180, lon1 = (x + 1) / n * 360 - 180, lat0 = latDe(y), lat1 = latDe(y + 1);
          const px0 = (lon0 - oeste) / (este - oeste) * lienzoFoto.width, px1 = (lon1 - oeste) / (este - oeste) * lienzoFoto.width;
          const py0 = (norte - lat0) / (norte - sur) * lienzoFoto.height, py1 = (norte - lat1) / (norte - sur) * lienzoFoto.height;
          g.drawImage(img, px0, py0, px1 - px0, py1 - py0);
          ok();
        };
        img.onerror = () => ok();   // tesela que falta (mar abierto): queda el relleno
        img.src = plantilla.replace("{z}", z).replace("{x}", x).replace("{y}", y);
      }));
    }
    await Promise.all(trabajos);
    const t = new THREE.CanvasTexture(lienzoFoto);
    t.flipY = false; t.anisotropy = anisotropia; t.needsUpdate = true;
    return t;
  }
  if (D.foto) {
    estado.fotoGeneral = "pidiendo";
    cargarFoto(datos(D.foto)).then((t) => { general.material.uniforms.foto.value = t; general.material.uniforms.hayFoto.value = 1; estado.fotoGeneral = `ok ${t.image?.width}×${t.image?.height}`; pedir(); })
      .catch((e) => { estado.fotoGeneral = `error: ${e?.message || e?.type || e}`; console.warn("vacia-el-mar: foto general", e); pedir(); });
  }

  // Agua: caja de la base al nivel. La tapa se tapa sola con la prueba de
  // profundidad donde el fondo asoma; las paredes de cristal, solo donde hay agua.
  const aguaMat = new THREE.ShaderMaterial({
    uniforms: { ...U, H: { value: texGeneral }, tam: { value: new THREE.Vector2(nx, ny) }, celdaM: { value: pasoG * 1000 }, caja: { value: new THREE.Vector2(ancho, alto) }, opaco: { value: 0 } },
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false,
    vertexShader: `
      out vec3 vPos;
      uniform float nivel, EX;
      void main() {
        vec3 p = position;
        if (p.y > -0.5) p.y = nivel / 1000.0 * EX;
        vPos = p;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      precision highp float; precision highp int; precision highp sampler2D;
      ${comun}
      uniform vec3 luz; uniform vec2 caja; uniform float opaco;
      in vec3 vPos; out vec4 color;
      void main() {
        vec2 p = clamp(vec2(vPos.x / caja.x + 0.5, vPos.z / caja.y + 0.5), 0.5 / tam, 1.0 - 0.5 / tam);
        float h = altL(p);
        vec3 ng = normalize(cross(dFdx(vPos), dFdy(vPos)));
        bool tapa = ng.y > 0.5;
        float y = vPos.y / EX * 1000.0;
        if (!tapa && y < h) discard;
        float prof = max(tapa ? (nivel - h) : (nivel - y), 0.0);
        vec3 c = mix(vec3(0.16, 0.50, 0.84), vec3(0.05, 0.22, 0.62), smoothstep(0.0, 1200.0, prof));
        float a = tapa ? mix(0.70, 0.94, smoothstep(0.0, 300.0, prof)) : 0.80;
        // Solo para grabar: mar opaco y de un color, que no deje adivinar el fondo.
        if (tapa) { c = mix(c, vec3(0.10, 0.36, 0.72), opaco); a = mix(a, 1.0, opaco); }
        if (tapa) {
          // Superficie lisa: el rizado con senos del reel salía en el iPhone
          // como una rejilla de manchas (2026-12-12). Solo un brillo ancho y
          // el reflejo del cielo en rasante.
          vec3 v = normalize(cameraPosition - vPos);
          vec3 n = vec3(0.0, 1.0, 0.0);
          float spec = pow(max(dot(reflect(-luz, n), v), 0.0), 8.0);
          float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
          c += vec3(1.0, 0.95, 0.85) * spec * 0.12 + vec3(0.6, 0.75, 1.0) * fres * 0.25;
        } else {
          c *= 0.85;
        }
        color = vec4(c, a);
      }`,
  });
  const caja = new THREE.BoxGeometry(ancho + 0.02, 1, alto + 0.02);
  const cp = caja.attributes.position;
  for (let i = 0; i < cp.count; i++) cp.setY(i, cp.getY(i) > 0 ? 0 : base - 0.01);
  const agua = new THREE.Mesh(caja, aguaMat);
  agua.renderOrder = 2;
  scene.add(agua);

  // ------------------------------------------------ teselas de detalle (LOD)
  const teselas = (D.teselas || []).map((t) => ({ ...t, rect: rectTesela(t), estado: "no", malla: null, h: null }));
  let pidiendo = 0;
  function tapasDe(nivel) {
    return teselas.filter((t) => t.estado === "lista" && t.nivel > nivel).map((t) => t.rect);
  }
  function ponerTapas() {
    const asignar = (mat, rects, propio) => {
      const r = propio ? rects.filter((q) => q.x1 > propio.x0 && q.x0 < propio.x1 && q.yN > propio.yS && q.yS < propio.yN) : rects;
      const n = Math.min(r.length, MAX_TAPAS);
      for (let k = 0; k < n; k++) mat.uniforms.tapas.value[k].set(r[k].x0, r[k].yS, r[k].x1, r[k].yN);
      mat.uniforms.nTapas.value = n;
    };
    asignar(general.material, tapasDe(0));
    for (const t of teselas) if (t.estado === "lista") asignar(t.malla.material, tapasDe(t.nivel), t.rect);
  }
  async function cargar(t) {
    t.estado = "pidiendo"; pidiendo++;
    try {
      const [bin, fotoT] = await Promise.all([bajar(datos(t.archivo)), t.foto ? cargarFoto(datos(t.foto)).then((f) => { estado.fotosOk++; return f; })
        .catch((e) => { estado.fotosError.push(`${t.foto}: ${e?.message || e?.type || e}`); return null; }) : null]);
      const h = decodificar(bin, t.min_m, t.max_m);
      if (t.estado !== "pidiendo") { fotoT?.dispose(); return; }   // ya no hace falta
      t.h = h;
      t.malla = new THREE.Mesh(malla(h, t.nx, t.ny, t.x0, t.y0, t.paso_km, false), materialTerreno(textura(h, t.nx, t.ny), t.nx, t.ny, t.paso_km));
      if (fotoT) { t.malla.material.uniforms.foto.value = fotoT; t.malla.material.uniforms.hayFoto.value = 1; }
      scene.add(t.malla);
      t.estado = "lista"; estado.teselasOk++;
      ponerTapas(); ponerFinas(); pedir();
    } catch (e) {
      estado.teselasError++;
      t.estado = "error"; console.warn("vacia-el-mar: tesela", t.archivo, e);
    } finally { pidiendo--; revisarLod(); }
  }
  function soltar(t) {
    if (t.malla) {
      scene.remove(t.malla);
      t.malla.geometry.dispose(); t.malla.material.uniforms.H.value.dispose(); t.malla.material.dispose();
      const f = t.malla.material.uniforms.foto.value;
      if (f !== sinFoto) f.dispose();
    }
    t.malla = null; t.h = null; t.estado = "no";
  }
  // ---------------------------------------------- fotos finas de la costa
  // Solo muy cerca (LOD_FINAS) y solo las que tocan la vista; mientras
  // cargan se ve la foto de la tesela (nunca un hueco en blanco).
  const finas = (D.fotos_finas || []).map((f) => ({ ...f, estado: "no", tex: null }));
  function ponerFinas() {
    const listas = finas.filter((f) => f.estado === "lista").sort((a, b) => distF(a) - distF(b));
    const asignar = (mat, r) => {
      const toca = r ? listas.filter((f) => f.x1 > r.x0 && f.x0 < r.x1 && f.yN > r.yS && f.yS < r.yN) : listas;
      const n = Math.min(toca.length, MAX_FINAS);
      for (let k = 0; k < MAX_FINAS; k++) {
        mat.uniforms[`fina${k}`].value = k < n ? toca[k].tex : sinFoto;
        if (k < n) mat.uniforms.rectFinas.value[k].set(toca[k].x0, toca[k].yS, toca[k].x1, toca[k].yN);
      }
      mat.uniforms.nFinas.value = n;
    };
    asignar(general.material, null);
    for (const t of teselas) if (t.estado === "lista") asignar(t.malla.material, t.rect);
  }
  const distF = (f) => { const cx = (f.x0 + f.x1) / 2 - controls.target.x, cy = (f.yS + f.yN) / 2 + controls.target.z; return cx * cx + cy * cy; };
  function revisarFinas(d) {
    const necesarias = new Set(finasNecesarias(finas, controls.target.x, -controls.target.z, d));
    let cambio = false;
    for (const f of finas) {
      if (!necesarias.has(f) && f.estado !== "no") {
        if (f.tex) f.tex.dispose();
        f.tex = null; f.estado = "no"; cambio = true;
      }
    }
    for (const f of [...necesarias].filter((q) => q.estado === "no").sort((a, b) => distF(a) - distF(b)).slice(0, MAX_FINAS)) {
      f.estado = "pidiendo";
      cargarFoto(datos(f.archivo)).then((tex) => {
        if (f.estado !== "pidiendo") { tex.dispose(); return; }
        f.tex = tex; f.estado = "lista"; estado.finasOk = (estado.finasOk || 0) + 1;
        ponerFinas(); pedir();
      }).catch((e) => { f.estado = "error"; estado.fotosError.push(`${f.archivo}: ${e?.message || e?.type || e}`); });
    }
    if (cambio) { ponerFinas(); pedir(); }
  }

  // Sin acercarse más de lo que da la foto (en tierra): fuera de la franja de
  // costa con fotos finas, la foto es de 12-25 m por píxel y de muy cerca solo
  // se ve borrosa. En el mar manda DIST_MIN (el fondo no lleva foto).
  let pistaHasta = 0;
  function limitarAcercamiento(d) {
    const x = controls.target.x, y = -controls.target.z;
    let minD = DIST_MIN, porFoto = false;
    if (D.foto && alturaEn(x, y) > 0) {
      const res = resolucionFoto(D, x, y);
      const m = distanciaMinimaFoto(res, altoPx || 400, camera.fov);
      if (m > minD) { minD = m; porFoto = res > 3; }
    }
    controls.minDistance = minD;
    if (porFoto && d < minD * 1.15 && performance.now() > pistaHasta) {
      const pista = $("pista");
      pista.textContent = T.masCerca; pista.hidden = false;
      pistaHasta = performance.now() + 6000;
      setTimeout(() => { pista.hidden = true; }, 3000);
    }
  }

  let lodPendiente = null;
  function revisarLod() {
    if (lodPendiente) return;
    lodPendiente = setTimeout(() => {
      lodPendiente = null;
      const d = camera.position.distanceTo(controls.target);
      const hacen = new Set(teselasNecesarias(teselas, controls.target.x, -controls.target.z, d));
      let cambio = false;
      for (const t of teselas) {
        if (!hacen.has(t) && (t.estado === "lista" || t.estado === "pidiendo")) { soltar(t); cambio = true; }
      }
      // Primero lo más cerca del punto mirado; como mucho 4 a la vez.
      const faltan = [...hacen].filter((t) => t.estado === "no")
        .sort((a, b) => b.nivel - a.nivel || dist2(a) - dist2(b));
      for (const t of faltan) { if (pidiendo >= 4) break; cargar(t); }
      if (cambio) { ponerTapas(); pedir(); }
      revisarFinas(d);
      limitarAcercamiento(d);
    }, 200);
  }
  const dist2 = (t) => { const cx = (t.rect.x0 + t.rect.x1) / 2 - controls.target.x, cy = (t.rect.yS + t.rect.yN) / 2 + controls.target.z; return cx * cx + cy * cy; };

  // Altura (m) en un punto, de la malla más fina cargada (para el doble toque).
  function alturaEn(x, y) {
    let mejor = null;
    for (const t of teselas) {
      if (t.estado !== "lista") continue;
      const r = t.rect;
      if (x >= r.x0 && x <= r.x1 && y >= r.yS && y <= r.yN && (!mejor || t.nivel > mejor.nivel)) mejor = t;
    }
    const [h, w, hh, x0, y0, p] = mejor ? [mejor.h, mejor.nx, mejor.ny, mejor.x0, mejor.y0, mejor.paso_km] : [H, nx, ny, -ancho / 2 + pasoG / 2, alto / 2 - pasoG / 2, pasoG];
    const fi = Math.min(Math.max((x - x0) / p, 0), w - 1.001), fj = Math.min(Math.max((y0 - y) / p, 0), hh - 1.001);
    const i = Math.floor(fi), j = Math.floor(fj), a = fi - i, b = fj - j;
    return (h[j * w + i] * (1 - a) + h[j * w + i + 1] * a) * (1 - b) + (h[(j + 1) * w + i] * (1 - a) + h[(j + 1) * w + i + 1] * a) * b;
  }
  // Punto del relieve bajo un píxel: se avanza por el rayo hasta cruzar el fondo.
  const ray = new THREE.Raycaster();
  function puntoBajo(px, py) {
    const r = lienzo.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((px - r.left) / r.width * 2 - 1, -((py - r.top) / r.height) * 2 + 1), camera);
    const o = ray.ray.origin, v = ray.ray.direction;
    const d = camera.position.distanceTo(controls.target), paso = Math.max(0.005, d / 600);
    let t0 = 0;
    for (let t = 0; t < d * 8 + 400; t += paso) {
      const x = o.x + v.x * t, z = o.z + v.z * t, y = o.y + v.y * t;
      if (Math.abs(x) > ancho / 2 || Math.abs(z) > alto / 2) { t0 = t; continue; }
      if (y <= kmz(alturaEn(x, -z))) {
        let a = t0, b = t;
        for (let k = 0; k < 20; k++) { const m = (a + b) / 2; if (o.y + v.y * m <= kmz(alturaEn(o.x + v.x * m, -(o.z + v.z * m)))) b = m; else a = m; }
        return new THREE.Vector3(o.x + v.x * b, o.y + v.y * b, o.z + v.z * b);
      }
      t0 = t;
    }
    return null;
  }

  // ------------------------------------------------------------- cámara
  // Mandos de mapa (2026-12-12, Mikel: «se gira cuando quiero ir en alguna
  // dirección»): como Google Maps. Un dedo arrastra el mapa (el punto bajo el
  // dedo se queda debajo: pan sobre el suelo, screenSpacePanning false); dos
  // dedos pellizcan para acercar, se giran para rotar y, arrastrados los dos
  // en vertical, inclinan (eso lo añade gestosDosDedos, abajo). Ratón:
  // izquierdo mueve, derecho o Ctrl+izquierdo gira e inclina, rueda acerca
  // hacia el cursor.
  // Gestos de dos dedos propios: van en captura, ANTES que los de MapControls,
  // para poder apagar su pan mientras se inclina.
  const dedos = new Map();
  let anterior = null;
  const leerDos = () => {
    const [a, b] = [...dedos.values()];
    return { ang: Math.atan2(b.y - a.y, b.x - a.x), dist: Math.hypot(b.x - a.x, b.y - a.y), my: (a.y + b.y) / 2, mx: (a.x + b.x) / 2, dyA: a.dy, dyB: b.dy };
  };
  lienzo.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") { dedos.set(e.pointerId, { x: e.clientX, y: e.clientY, dy: 0 }); anterior = dedos.size === 2 ? leerDos() : null; } }, true);
  lienzo.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "touch" || !dedos.has(e.pointerId)) return;
    const d = dedos.get(e.pointerId);
    d.dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
    if (dedos.size !== 2 || !anterior) return;
    const ahora = leerDos();
    let giro = ahora.ang - anterior.ang;
    if (giro > Math.PI) giro -= 2 * Math.PI; else if (giro < -Math.PI) giro += 2 * Math.PI;
    const dMy = ahora.my - anterior.my, dMx = ahora.mx - anterior.mx, dDist = Math.abs(ahora.dist - anterior.dist);
    // Inclinar: los dos dedos hacia arriba o hacia abajo a la vez, sin pellizcar.
    const inclinar = Math.abs(dMy) > 1.5 * Math.abs(dMx) && Math.abs(dMy) > dDist && ahora.dyA * ahora.dyB > 0;
    controls.enablePan = !inclinar;
    if (inclinar) controls._rotateUp(2 * Math.PI * dMy / lienzo.clientHeight * 0.5);
    else if (Math.abs(giro) > 0.002) controls._rotateLeft(-giro);
    anterior = ahora;
    pedir();
  }, true);
  const quitar = (e) => { dedos.delete(e.pointerId); anterior = dedos.size === 2 ? leerDos() : null; if (dedos.size < 2) controls.enablePan = true; };
  lienzo.addEventListener("pointerup", quitar, true);
  lienzo.addEventListener("pointercancel", quitar, true);
  const controls = new MapControls(camera, lienzo);
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.enableDamping = !reducir;
  controls.dampingFactor = 0.08;
  controls.screenSpacePanning = false;
  controls.zoomToCursor = true;
  controls.maxPolarAngle = THREE.MathUtils.degToRad(82);
  controls.minDistance = DIST_MIN;
  controls.maxDistance = 700;
  controls.rotateSpeed = 0.7;
  // Vista inicial (y «Ver todo»): oblicua, norte arriba, 55° en vertical y
  // 48° en horizontal, y la distancia y el punto mirado que hacen que las 8
  // esquinas del bloque quepan en el lienzo con su proporción real (en
  // vertical se deja recortar un poco los lados para que el bloque llene el
  // alto). Se recalcula al girar el móvil o cambiar de tamaño mientras nadie
  // haya movido la cámara. Nada de la cámara se guarda entre visitas. Las
  // paredes cuentan solo hasta un décimo de su altura: abajo son casi del
  // color del fondo y, si cuentan enteras, el bloque queda arriba y pequeño.
  const prueba = new THREE.PerspectiveCamera();
  const esquinas = [];
  for (const x of [-ancho / 2, ancho / 2]) for (const z of [-alto / 2, alto / 2]) for (const y of [base * 0.1, kmz(Math.max(D.max_m, 0)) * 0.5]) esquinas.push(new THREE.Vector3(x, y, z));
  const pv = new THREE.Vector3();
  function vistaInicial() {
    const asp = camera.aspect;
    const vertical = asp < 1;
    const elev = THREE.MathUtils.degToRad(vertical ? 55 : 48);
    // Cuanto más alto y estrecho el lienzo (pantalla completa en vertical),
    // más se deja recortar de los lados para que el bloque llene el alto.
    const limX = vertical ? Math.min(2.1, Math.max(1.5, 1.5 * 0.68 / asp)) : 0.96, limY = 0.9;
    prueba.fov = camera.fov; prueba.aspect = asp; prueba.near = 0.5; prueba.far = 5000; prueba.updateProjectionMatrix();
    const dir = new THREE.Vector3(0, Math.sin(elev), Math.cos(elev));
    const encaja = (d, oz) => {
      prueba.position.set(0, 0, oz).addScaledVector(dir, d);
      prueba.lookAt(0, 0, oz); prueba.updateMatrixWorld();
      let x = 0, yMin = Infinity, yMax = -Infinity;
      for (const e of esquinas) { pv.copy(e).project(prueba); x = Math.max(x, Math.abs(pv.x)); yMin = Math.min(yMin, pv.y); yMax = Math.max(yMax, pv.y); }
      return { cabe: x <= limX && yMax <= limY && yMin >= -limY, centro: (yMin + yMax) / 2 };
    };
    // La distancia más corta a la que cabe, y entre las que casi la igualan,
    // la que deja el bloque centrado en alto.
    const opciones = [];
    for (let oz = -alto * 0.3; oz <= alto * 0.3; oz += alto / 60) {
      let a = 5, b = 3000;
      if (!encaja(b, oz).cabe) continue;
      for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (encaja(m, oz).cabe) b = m; else a = m; }
      opciones.push({ d: b, oz, centro: Math.abs(encaja(b, oz).centro) });
    }
    const dMin = Math.min(...opciones.map((o) => o.d));
    const mejor = opciones.filter((o) => o.d <= dMin * 1.02).sort((p, q) => p.centro - q.centro)[0] || { d: 400, oz: 0 };
    const objetivo = new THREE.Vector3(0, 0, mejor.oz);
    return { objetivo, pos: (o) => o.clone().addScaledVector(dir, mejor.d) };
  }
  function encuadrar() {
    const v = vistaInicial();
    controls.target.copy(v.objetivo);
    camera.position.copy(v.pos(v.objetivo));
    controls.update();
  }
  // Vuelo suave de la cámara (o salto, con «reducir movimiento»).
  let vuelo = null;
  function volar(objetivo, pos) {
    if (reducir) { controls.target.copy(objetivo); camera.position.copy(pos); controls.update(); pedir(); revisarLod(); return; }
    const t0 = controls.target.clone(), p0 = camera.position.clone();
    let inicio = null;
    vuelo = (t) => {
      if (inicio === null) inicio = t;
      const k = Math.min(1, (t - inicio) / 700), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      controls.target.lerpVectors(t0, objetivo, e);
      camera.position.lerpVectors(p0, pos, e);
      if (k >= 1) { vuelo = null; revisarLod(); return false; }
      return true;
    };
    pedir();
  }
  function enfocar(px, py) {
    const p = puntoBajo(px, py);
    if (!p) return;
    const dir = camera.position.clone().sub(controls.target);
    const d = Math.max(DIST_MIN * 2.5, dir.length() * 0.3);
    volar(p, p.clone().add(dir.setLength(d)));
  }
  lienzo.addEventListener("dblclick", (e) => enfocar(e.clientX, e.clientY));
  let ultimoToque = { t: 0, x: 0, y: 0 }, toqueDown = null;
  lienzo.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") toqueDown = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  lienzo.addEventListener("pointerup", (e) => {
    if (e.pointerType === "mouse" || !toqueDown) return;
    const ahora = performance.now();
    const quieto = Math.hypot(e.clientX - toqueDown.x, e.clientY - toqueDown.y) < 12 && ahora - toqueDown.t < 300;
    toqueDown = null;
    if (!quieto) return;
    if (ahora - ultimoToque.t < 350 && Math.hypot(e.clientX - ultimoToque.x, e.clientY - ultimoToque.y) < 40) {
      ultimoToque.t = 0; enfocar(e.clientX, e.clientY);
    } else ultimoToque = { t: ahora, x: e.clientX, y: e.clientY };
  });
  // Brújula: vuelve a norte arriba sin cambiar inclinación ni distancia.
  const flechaNorte = $("norte").querySelector("span");
  $("norte").addEventListener("click", () => {
    const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    s.theta = 0;
    volar(controls.target.clone(), controls.target.clone().add(new THREE.Vector3().setFromSpherical(s)));
  });
  $("ver-todo").addEventListener("click", () => { usuarioMovio = false; const v = vistaInicial(); volar(v.objetivo, v.pos(v.objetivo)); });

  // ------------------------------------------------------------- etiquetas
  const capa = $("etiquetas");
  const etiquetas = D.etiquetas.map((et) => {
    const el = document.createElement("div");
    el.className = `et ${et.tipo}`;
    const palo = document.createElement("div"); palo.className = "palo";
    const punto = document.createElement("div"); punto.className = "punto";
    const txt = document.createElement("div"); txt.className = "txt";
    txt.textContent = et.texto;
    if (et.sub) { const s = document.createElement("small"); s.textContent = et.sub; txt.appendChild(s); }
    el.append(palo, punto, txt);
    capa.appendChild(el);
    const y = et.alt_m >= 0 ? kmz(Math.max(et.alt_m, 0)) + 0.2 : kmz(et.alt_m);
    return { et, el, txt, p: new THREE.Vector3(et.x, y, -et.y), w: 0, h: 0 };
  });
  // Lo del fondo (que es la historia) va antes que los pueblos.
  etiquetas.sort((a, b) => (a.et.tipo === "pueblo") - (b.et.tipo === "pueblo"));
  const medirEtiquetas = () => { for (const e of etiquetas) { e.w = e.txt.offsetWidth; e.h = e.txt.offsetHeight; } };
  medirEtiquetas();
  document.fonts?.ready.then(() => { medirEtiquetas(); pedir(); });
  const tmp = new THREE.Vector3();
  function colocarEtiquetas(w, h) {
    const nivel = U.nivel.value;
    const cajas = etiquetas.map((e) => {
      // Pueblos siempre; lo del fondo cuando el agua ya ha bajado de su cota.
      const ver = e.et.alt_m >= 0 || nivel < e.et.alt_m - 15;
      tmp.copy(e.p).project(camera);
      if (!ver || tmp.z > 1 || Math.abs(tmp.x) > 1.05 || Math.abs(tmp.y) > 1.05) return null;
      const sx = (tmp.x + 1) / 2 * w, sy = (1 - tmp.y) / 2 * h;
      e.sx = sx; e.sy = sy;
      return { x0: sx - e.w / 2 - 4, x1: sx + e.w / 2 + 4, y0: sy - 28 - e.h - 4, y1: sy - 24 };
    });
    sinSolapes(cajas).forEach((v, k) => {
      const e = etiquetas[k];
      e.el.classList.toggle("ver", v);
      if (!v) return;
      e.el.style.transform = `translate(${e.sx.toFixed(1)}px, ${e.sy.toFixed(1)}px)`;
      // El texto no se sale por los lados: se corre, el punto se queda.
      const izq = e.sx - e.w / 2 - 6, der = e.sx + e.w / 2 + 6 - w;
      const corre = izq < 0 ? -izq : der > 0 ? -der : 0;
      e.txt.style.marginLeft = `${corre.toFixed(1)}px`;
    });
  }

  // ------------------------------------------------ tamaño, dibujo y cuadros
  // Tope de densidad 2 (un iPhone a 3x serían 3 millones de píxeles por
  // cuadro) y baja de medio en medio si va a menos de 28 cuadros/s.
  let dprMax = Math.min(window.devicePixelRatio || 1, 2);
  let anchoPx = 0, altoPx = 0, dprPuesto = 0;
  let usuarioMovio = false;
  controls.addEventListener("start", () => { usuarioMovio = true; });
  function medir() {
    const r = lienzo.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (w === anchoPx && h === altoPx && dprPuesto === dprMax) return;
    const nuevo = anchoPx === 0;
    anchoPx = w; altoPx = h; dprPuesto = dprMax;
    renderer.setPixelRatio(dprMax);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (nuevo || !usuarioMovio) encuadrar();
  }
  let distAntes = 0;
  function ajustarPlanos() {
    const d = camera.position.distanceTo(controls.target);
    if (Math.abs(d - distAntes) / Math.max(d, 1e-3) < 0.1) return;
    distAntes = d;
    U.cerca.value = 1 - THREE.MathUtils.smoothstep(d, 3, 25);
    camera.near = Math.min(Math.max(d * 0.02, 0.01), 2);
    camera.far = d * 30 + 500;
    camera.updateProjectionMatrix();
  }
  function limitarObjetivo() {
    const t = controls.target;
    t.x = Math.min(Math.max(t.x, -ancho / 2), ancho / 2);
    t.z = Math.min(Math.max(t.z, -alto / 2), alto / 2);
    t.y = Math.min(Math.max(t.y, kmz(D.min_m)), kmz(D.max_m));
  }

  let pedido = false, animando = null;
  const fps = { cuadros: 0, desde: 0, ultimo: 0, lentos: 0, muestras: [] };
  window.__vaciaElMar = {
    fps: () => fps.ultimo, muestras: () => fps.muestras.slice(), dpr: () => renderer.getPixelRatio(), nivel: () => U.nivel.value,
    teselas: () => teselas.filter((t) => t.estado === "lista").map((t) => t.archivo),
    finas: () => finas.filter((f) => f.estado === "lista").map((f) => f.archivo),
    camara: () => ({ d: camera.position.distanceTo(controls.target), objetivo: controls.target.toArray() }),
    // Para las capturas y las pruebas: mirar un punto (km) desde una distancia.
    mirar: (x, y, d, elevGrados = 55) => {
      const o = new THREE.Vector3(x, kmz(Math.max(alturaEn(x, y), D.min_m)), -y), e = THREE.MathUtils.degToRad(elevGrados);
      controls.target.copy(o); camera.position.set(o.x, o.y + Math.sin(e) * d, o.z + Math.cos(e) * d); controls.update(); revisarLod(); pedir();
    },
  };
  // Solo con ?grabar=1 (scripts/vacia-el-mar/grabar-reel.mjs, vídeos fotograma
  // a fotograma; no se enlaza en ningún sitio y no cambia nada de la página):
  // punto mirado (km, a nivel 0), distancia, elevación y rumbo (0 = norte arriba).
  if (GRABAR) Object.assign(window.__vaciaElMar, {
    vista: (x, y, d, elevGrados = 55, rumboGrados = 0) => {
      const o = new THREE.Vector3(x, 0, -y);
      const s = new THREE.Spherical(d, THREE.MathUtils.degToRad(90 - elevGrados), THREE.MathUtils.degToRad(rumboGrados));
      controls.target.copy(o); camera.position.copy(o).add(new THREE.Vector3().setFromSpherical(s));
      usuarioMovio = true; controls.update(); revisarLod(); pedir();
    },
    nivel: (m) => { animando = null; ponerNivel(m); },
    opaco: (k) => { aguaMat.uniforms.opaco.value = k; pedir(); },
    // Cuántas cosas faltan por cargar (teselas, fotos, revisión de LOD pendiente).
    pendientes: () => (lodPendiente ? 1 : 0) + pidiendo + finas.filter((f) => f.estado === "pidiendo").length + (estado.fotoGeneral === "pidiendo" ? 1 : 0),
    cuadro: () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))),
  });
  function pedir() { if (!pedido) { pedido = true; requestAnimationFrame(pintar); } }
  function pintar(t) {
    pedido = false;
    medir();
    let sigue = false;
    if (vuelo) sigue = vuelo(t) || sigue;
    sigue = controls.update() || sigue;
    if (animando) sigue = animando(t) || sigue;
    limitarObjetivo();
    ajustarPlanos();
    renderer.render(scene, camera);
    colocarEtiquetas(anchoPx, altoPx);
    flechaNorte.style.transform = `rotate(${controls.getAzimuthalAngle().toFixed(3)}rad)`;
    if (cajaDebug) {
      cajaDebug.textContent = `${infoGl}\nzona ${D.zona} · datos v=${VERSION_DATOS || "(sin)"} · dpr ${renderer.getPixelRatio()} (dispositivo ${window.devicePixelRatio}) · ${fps.ultimo} fps\n` +
        `foto general: ${estado.fotoGeneral}\nteselas listas ${teselas.filter((q) => q.estado === "lista").length} (cargadas ${estado.teselasOk}, errores ${estado.teselasError}) · fotos de tesela ok ${estado.fotosOk}, errores ${estado.fotosError.length} · fotos finas listas ${finas.filter((f) => f.estado === "lista").length} de ${finas.length}` +
        (estado.fotosError.length ? `\n${estado.fotosError.slice(-3).join("\n")}` : "") +
        `\ncámara a ${camera.position.distanceTo(controls.target).toFixed(1)} km, ${(90 - THREE.MathUtils.radToDeg(controls.getPolarAngle())).toFixed(0)}° sobre el horizonte · lienzo ${anchoPx}×${altoPx} (aspecto ${camera.aspect.toFixed(2)}) · nivel ${Math.round(U.nivel.value)} m`;
    }
    if (sigue) {
      if (!fps.desde) fps.desde = t;
      fps.cuadros++;
      if (t - fps.desde > 1000) {
        fps.ultimo = Math.round(fps.cuadros * 1000 / (t - fps.desde));
        fps.muestras.push(fps.ultimo);
        fps.cuadros = 0; fps.desde = t;
        if (fps.ultimo < 28 && dprMax > 1) { if (++fps.lentos >= 2) { dprMax = Math.max(1, dprMax - 0.5); fps.lentos = 0; } } else fps.lentos = 0;
      }
      pedir();
    } else { fps.desde = 0; fps.cuadros = 0; }
  }
  controls.addEventListener("change", () => { pedir(); revisarLod(); });
  new ResizeObserver(pedir).observe(lienzo);
  window.addEventListener("orientationchange", () => setTimeout(pedir, 300));

  // ------------------------------------------------ deslizador y botones
  const desl = $("nivel"), cifra = $("cifra"), aviso = $("aviso");
  $("marca-fondo").textContent = fmt(D.min_m);
  function ponerNivel(m, { mover = true } = {}) {
    m = Math.min(0, Math.max(D.min_m, m));
    U.nivel.value = m;
    agua.visible = m > D.min_m + 1;
    cifra.textContent = fmt(m);
    desl.setAttribute("aria-valuetext", `${fmt(m).replace(" m", "")} ${T.metros || "m"}`);
    if (mover) desl.value = String(deslizadorDeNivel(m, D.min_m));
    pedir();
  }
  const vaciar = $("vaciar");
  const pararAnimacion = () => { animando = null; vaciar.textContent = T.vaciar; };
  desl.addEventListener("input", () => { pararAnimacion(); ponerNivel(nivelDeDeslizador(Number(desl.value), D.min_m), { mover: false }); });
  function vaciarAnimado() {
    const s0 = Number(desl.value) >= 995 ? 0 : Number(desl.value);
    const dur = 11000 * (1 - s0 / 1000);
    let t0 = null;
    vaciar.textContent = T.pausa;
    animando = (t) => {
      if (t0 === null) t0 = t;
      const s = Math.min(1000, s0 + (t - t0) / dur * (1000 - s0));
      desl.value = String(Math.round(s));
      ponerNivel(nivelDeDeslizador(s, D.min_m), { mover: false });
      if (s >= 1000) { pararAnimacion(); return false; }
      return true;
    };
    pedir();
  }
  vaciar.addEventListener("click", () => {
    if (reducir) {
      // Sin animación: cada toque baja a la siguiente parada.
      const m = U.nivel.value;
      const sig = (D.paradas || []).find((p) => p < m - 1) ?? (m <= D.min_m + 1 ? 0 : D.min_m);
      ponerNivel(sig);
      return;
    }
    if (animando) { pararAnimacion(); return; }
    vaciarAnimado();
  });
  $("llenar").addEventListener("click", () => { pararAnimacion(); ponerNivel(0); });

  $("compartir").addEventListener("click", async () => {
    const url = new URL(location.pathname, location.origin);
    const m = Math.round(U.nivel.value);
    if (m < 0) url.searchParams.set("m", String(-m));
    const datos = { title: document.title, text: D.texto_compartir, url: url.toString() };
    try {
      if (navigator.share) { await navigator.share(datos); return; }
    } catch (e) { if (e?.name === "AbortError") return; }
    try {
      await navigator.clipboard.writeText(datos.url);
      aviso.textContent = T.copiado;
    } catch {
      aviso.textContent = `${T.copia} ${datos.url}`;
    }
  });

  // ------------------------------------------------ pantalla completa
  // API de pantalla completa donde la hay; en el iPhone (solo la tiene para
  // vídeos) y si falla, «pseudo»: la clase .pantalla-completa en <html> fija
  // la escena a toda la pantalla (assets/css/vacia-el-mar.css). En los dos
  // casos los mandos se mudan dentro de la escena y flotan abajo. Se sale con
  // el botón, Esc o el gesto de atrás (una entrada en el historial).
  const escena = lienzo.closest(".escena"), mandos = document.querySelector(".mandos"), botonCompleta = $("completa");
  const sitioMandos = { padre: mandos.parentNode, despues: mandos.nextSibling };
  let completa = false, conApi = false, conHistorial = false;
  function ponerCompleta(si) {
    if (si === completa) return;
    completa = si;
    document.documentElement.classList.toggle("pantalla-completa", si);
    if (si) escena.appendChild(mandos);
    else sitioMandos.padre.insertBefore(mandos, sitioMandos.despues);
    botonCompleta.textContent = si ? T.salir : T.completa;
    botonCompleta.setAttribute("aria-pressed", String(si));
    usuarioMovio = false;   // se reencuadra al nuevo tamaño
    pedir();
  }
  async function entrar() {
    ponerCompleta(true);
    conApi = false;
    const pedirApi = escena.requestFullscreen || escena.webkitRequestFullscreen;
    if (pedirApi && (document.fullscreenEnabled || document.webkitFullscreenEnabled)) {
      try { await pedirApi.call(escena); conApi = true; } catch { conApi = false; }
    }
    if (!conApi) { try { history.pushState({ vaciaCompleta: 1 }, ""); conHistorial = true; } catch { conHistorial = false; } }
  }
  function salir({ desdeHistorial = false } = {}) {
    if (!completa) return;
    if (conApi && (document.fullscreenElement || document.webkitFullscreenElement)) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document).catch?.(() => {});
    }
    ponerCompleta(false);
    if (conHistorial && !desdeHistorial) { conHistorial = false; history.back(); }
    conHistorial = false;
  }
  botonCompleta.addEventListener("click", () => (completa ? salir() : entrar()));
  const alCambiarApi = () => { if (conApi && !(document.fullscreenElement || document.webkitFullscreenElement)) { conApi = false; ponerCompleta(false); } };
  document.addEventListener("fullscreenchange", alCambiarApi);
  document.addEventListener("webkitfullscreenchange", alCambiarApi);
  window.addEventListener("popstate", () => { if (completa && conHistorial) salir({ desdeHistorial: true }); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && completa && !conApi) salir(); });

  // ?m=200 abre con el mar ya bajado 200 m (lo que se comparte).
  const pedidoM = Number(new URLSearchParams(location.search).get("m"));
  ponerNivel(Number.isFinite(pedidoM) && pedidoM > 0 ? -pedidoM : 0);
  $("cargando").hidden = true;
  pedir();
}

arrancar().catch((e) => { console.error("vacia-el-mar:", e); });
