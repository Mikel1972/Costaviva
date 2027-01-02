# CLAUDE.md — Costaviva

Este fichero se lee al empezar cada sesión y se reescribe libremente cuando
cambian las convenciones — no es un historial (para eso está `ROBOT.md`).
Si algo de aquí queda desactualizado, corrígelo en el momento en que lo
detectes, no lo dejes para luego.


## Ciclo de vida tras el alta (2027-01-02, hueco del comité: «después del alta no pasa nada»; APAGADO hasta que lo encienda Mikel)

Sin IA, sin APIs de pago, **sin SQL nuevo** (marcas en `app_metadata`, como
las novedades). Lógica y textos es/en/pt en `functions/_lib/ciclo-vida.js`;
red en `functions/_lib/ciclo-vida-envio.js` (`ejecutarCicloVida`); endpoint
`/avisar-ciclo-vida` (X-Cron-Secret), que llama `notificar-altas.yml` cada
30 min en lotes de 4 (máx. 10 por pasada). Test: `test/ciclo-vida.test.js`.

| Email | Cuándo | A quién | utm_campaign |
|---|---|---|---|
| «Tus primeros pasos» | 20-72 h tras el alta, 9-21 h local | solo los pasos que le faltan: guardar spot (`/tabla`), aviso de mar bueno (solo con `AVISO_MAR_BUENO_ACTIVO`, por `/mar-bueno-si`: se activa con «Sí, avisadme»), primera salida (`/diario`); con los tres hechos no sale | `vida-d1-primeros-pasos` |
| «Lo que Premium te da en <spot>» | días 7-10, 9-21 h local | usó la app después del primer día (`eventos_uso` o último login), sin suscripción, acceso permanente ni invitación del 100 %, `fin_prueba_fuera_de_ciclo()` false y `COBRO_ACTIVO`. Spot: primer favorito o el más cercano a su base (≤ 40 km); precios regionales de su zona (`preciosPremium`: mensual, anual con el ahorro calculado, fundador solo si `plazas_fundador_restantes()` > 0). En inglés sin spot ni base, no sale | `vida-d7-premium` |
| «¿Saliste con la buena mar?» | 30-60 h tras un aviso de mar bueno, 17-22 h local | aviso activado y ninguna salida desde ese aviso; uno por aviso, uno cada 14 días y se para tras 3 seguidos sin ninguna salida | `vida-diario-mar-bueno` |

- No duplica la bienvenida del alta (`avisar-fin-prueba.js`) ni la de la app
  (`assets/js/bienvenida.js`): el del día 1 es lo que quedó sin hacer.
- **Nunca**: sin confirmar, admin y alias, bloqueadas, pausadas, cualquier
  `*_baja_en`, `app_metadata.baja_novedades` o `baja_ciclo_vida`. Como mucho
  uno de este ciclo cada 48 h. Cada email dice por qué lo recibe y lleva baja
  en un clic firmada (`/baja-ciclo-vida?u=&f=`, HMAC con `CRON_SECRET`,
  List-Unsubscribe RFC 8058). Marca `app_metadata.ciclo_vida` (`d1`, `d7`,
  `diario` [≤ 5 fechas], `diario_aviso`) SOLO tras Resend (E8), releída
  antes de enviar. Guarda: más de 40 pendientes = ninguno y rojo. Respuesta
  y log: solo recuentos. `/privacidad` (es/en/pt) lo cuenta.
- Zona horaria: la de su base; sin base, inglés = Auckland y el resto la de
  por defecto.
- **Palabras**: el test prohíbe «cuadrilla», «ahora es gratis / pasa a ser
  gratis / antes de pago», urgencia y descuentos, nombres de competidores,
  números de usuarios y «Próximamente». Sin descuentos ni pruebas extra
  inventados: cambiar precios u ofertas es decisión de Mikel.
- **Encenderlo** (Mikel): `CICLO_VIDA_ACTIVO=true` en Cloudflare Pages
  Production y redeploy (trampa 1). El del día 7 es comercial (LSSI 21.2:
  cliente propio, producto similar, baja en cada email): sale solo con el sí
  de Mikel a eso.

## Vigías de seguridad y de «nada roto» (2027-01-01, Mikel: «refuerza o crea los robots/agentes necesarios para revisar que no haya nada roto, que sea seguro, sin fuga de datos ni interacciones que no se deban dar»)

Todo sin IA, gratis (minutos de Actions del repo público) y solo lectura.
Cada uno abre **un** Issue (que le llega por email a Mikel) solo cuando algo
falla, lo comenta mientras siga fallando y **lo cierra solo** al volver a
estar bien (el patrón de `vigia-alta.yml`).

**1. `vigia-esquema.yml` ampliado (D15 de comun `estandares/supabase.md`)**,
03:41 UTC, ~1 min. Además de RLS, nombres de políticas y migraciones, ahora
compara con `supabase/baseline-seguridad.json`:
- el `using` y el `with check` de cada política (una política que conserva
  nombre y alcance pero pasa de `auth.uid() = user_id` a `true` salta);
- las funciones SECURITY DEFINER de `public`: `search_path` y si `anon` /
  `authenticated` pueden ejecutarlas (sección `funciones`);
- Storage: buckets (público/privado) y políticas de `storage.objects`
  (sección `storage`);
- los requisitos D5/D7/D9/D10/D19/D20 de comun con la lógica de
  `comun/consultas/supabase-seguridad.sql`; lo aceptado a propósito va en
  `supabase/excepciones-seguridad.json` (requisito, objeto y detalle
  exactos + motivo). Hoy: los buckets públicos `fuentes-gratuitas` y
  `oleaje-camaras` y los grants por columna de `sugerencias`.
- **Invariantes de datos** (`.github/scripts/invariantes-query.sql`, solo
  recuentos; lógica `scripts/vigia/invariantes-logica.mjs`): ningún aviso
  enviado después de su baja (mar bueno, temporal, consejos de la prueba,
  recordatorio del spot gratis, finde con los dos canales apagados,
  novedades por `app_metadata`) y ninguna suscripción «activa» con el
  periodo acabado hace más de 3 días (webhook de Stripe que no se entera).
  Una clave que no llega es rojo, no verde.
- Las dos consultas corren con `default_transaction_read_only=on`.
- El baseline **no se escribe solo**: cada pasada sube el artefacto
  `baseline-propuesto` (estado vivo normalizado). En la PR de una migración
  se copia de ahí lo que cambia (tablas/políticas con su using/check,
  funciones, storage). Si el baseline aún no tiene una sección o el
  using/check de una política (políticas añadidas antes del 2027-01-01),
  sale `::warning::`, no rojo; una vez guardado, cualquier cambio es rojo.
- Issue: «🔐 Vigía de esquema: cambios sin revisar o datos que no cuadran».
- Tests: `test/vigia-esquema.test.js`, `test/vigia-invariantes.test.js`.

**2. `vigia-robots.yml` (nuevo)**, 08:47 UTC, ~2-4 min/día. Un job:
- `scripts/vigia/robots.mjs` (API REST de GitHub): cada workflow con
  `schedule` ha corrido desde su última hora programada (con 12 h de
  holgura por los retrasos de GitHub; cuentan también los
  `workflow_dispatch` que lanza pg_cron) y no lleva 3 ejecuciones seguidas
  en rojo; `tests.yml` y `secretos.yml` en verde en el último push a main;
  el último despliegue de **Cloudflare Pages** de main bien; cada
  publicación de `scripts/marketing/posts-*.jsonl` de los últimos 14 días
  tiene su Issue de PIEZA con «marketing», sin «veto», y no se publicó dos
  veces. Un workflow desactivado a mano es una nota; por inactividad, rojo.
- `scripts/vigia/fugas.mjs` (desde fuera, sin sesión, clave publicable):
  ninguna tabla del baseline devuelve filas a `anon` salvo las de
  `TABLAS_PUBLICAS` de `fugas-logica.mjs` (cada una con su motivo; una
  tabla pública nueva se añade ahí en la PR de su migración), y esas sin
  columnas personales (`user_id`, `email`, `creado_por`…); cada Function
  con GET, sin sesión, no devuelve emails ajenos, JWT, claves, ni ids de
  usuario ni da 5xx; las de admin (`SOLO_CON_SESION`) dicen que no sin
  sesión y con un token falso. Nunca imprime valores, solo el tipo y dónde.
- **Puertas de Supabase Auth** (`scripts/vigia/auth-logica.mjs`, tras el
  aviso de Supabase de ataques de credenciales, 2027-01-01): `GET
  /auth/v1/settings` con confirmación de email obligatoria, sin anónimos y
  solo email + Google; y `/otp` (`create_user: false`),
  `/token?grant_type=password` y `/recover` **sin** `captcha_token` tienen
  que dar `captcha_failed` (CAPTCHA exigido en el servidor, no solo en
  `login.html`). Email inventado `@costaviva.invalid`: aunque faltara el
  CAPTCHA no se crea nadie ni sale ningún email. `/signup` no se prueba
  (sin CAPTCHA crearía una cuenta). Test: `test/vigia-auth.test.js`.
- Issue: «🛠️ Vigía de robots y fugas: algo está roto o se ve lo que no debe».
- Tests: `test/vigia-robots.test.js`, `test/vigia-fugas.test.js`.

**Ubicaciones propias sin anon y las públicas sin dueño (2027-01-01,
Mikel: «1 sí» y «Sí. Si son públicos»)**:
- `20270101190000_spots_usuario_sin_anon.sql` (aplicada): `anon` sin
  ningún permiso en `spots_usuario`; ya no está en `TABLAS_PUBLICAS`.
- `20270101210000_spots_publicos_aproximados.sql` (PENDIENTE de aplicar):
  la tabla solo da a cada uno **sus** filas (policy «ver solo mis
  ubicaciones»); las públicas de los demás salen de
  `ubicaciones_publicas_otros()` (SECURITY DEFINER, `search_path` vacío,
  solo `authenticated`): `id, nombre, tipo, pais, ccaa` y `lat/lon`
  redondeadas a 2 decimales (~1 km), **nunca `user_id`** ni el GPS exacto.
  `index.html`, `diario.html` y `assets/js/tabla-vista.js` leen la tabla con
  `.eq("user_id", …)` y suman las de la RPC como «públicas de otros» (ni
  📌 ni borrar). Los grupos (`obtener_ubicaciones_grupo`) siguen igual, a
  propósito. Tests: `test/spots-publicos.test.js` y el de
  `test/navegador/tabla.test.mjs`.
- Si algún día una página pública necesita ubicaciones de usuarios: una
  Function con la service role, sin `user_id` y redondeadas; nunca un
  grant a `anon`.

**3. `consultar-bd.yml` (nuevo)**: consultas de solo lectura a producción
sin el conector de Supabase (que pide el visto bueno de Mikel en cada
llamada). Lanzado a mano con el nombre de un fichero de
`supabase/consultas/` (p. ej. `resumen-seguridad.sql`). Barreras
(`scripts/vigia/consulta-segura.mjs`, `test/consulta-segura.test.js`): un
solo SELECT/WITH sin escrituras, `set_config` ni meta-comandos; sesión en
solo lectura y 60 s; y como los registros son públicos, de la salida solo
pasan números (hasta 8 cifras), booleanos, fechas y textos cortos de
catálogo; emails, uuids, tokens, coordenadas exactas, teléfonos y textos
largos salen «(oculto)». Aun así: consultas de recuentos, nunca de filas de
personas, y ningún recuento de clientes o usuarios (D18).

**Lo que solo se cambia en el panel de Supabase (lista para Mikel,
2027-01-01)**. Costaviva → https://supabase.com/dashboard/project/imncbmizxkorotpeisic
1. Authentication → Attack Protection (o Providers → Email) → **Prevent use
   of leaked passwords**: encender (necesita plan Pro; si no se ofrece,
   queda dicho aquí). La app entra sobre todo por enlace sin contraseña,
   pero `signInWithPassword` sigue existiendo.
2. Authentication → Providers → Email → **Minimum password length: 8** y
   *Password requirements* con letras y números (A13 de comun).
3. Authentication → Rate Limits: dejar el envío de emails en ~30/h (el SMTP
   es Resend), *token verifications* y *sign-ups/sign-ins* en 30 por 5 min
   por IP; subir solo si el vigía del alta o un usuario real chocan.
4. Authentication → Multi-Factor: dejar **TOTP** encendido (viene así) para
   poder exigirlo a los administradores (pendiente de código + SQL, ver la
   propuesta del 2027-01-01 en el informe de la sesión).
5. Authentication → Attack Protection → CAPTCHA: comprobar que sigue
   **Turnstile** encendido (el vigía lo comprueba cada día desde fuera).
6. Project Settings → Database → **Network Restrictions**: no encender sin
   más: los runners de GitHub (vigías, copia, migraciones) entran por el
   pooler desde IPs que cambian. Solo viable con una lista de rangos de
   GitHub muy larga o un runner propio.
7. Advisors → Security Advisor: mirarlo una vez al mes (la auditoría
   mensual de comun); lo que saque de RLS/definer ya lo vigila
   `vigia-esquema.yml` cada día.
8. Passkeys (`passkeys_enabled: false` en `/auth/v1/settings`): viable más
   adelante; no aporta mientras el alta sea por enlace + Google.

Lo que ya había y sigue igual: `pruebas-rls.yml` (copia local del esquema,
usuarios A/B/C, lunes), `secretos.yml` (gitleaks), `security-scan.yml` (ZAP
pasivo, lunes), `navegador.yml`, `auth-test.yml`, `smoke-test.yml`,
`vigia-alta.yml`, `vigia-paginas.yml`, `vigia-frescura.yml`, `copia-bd.yml`,
Dependabot y `test/sin-emails-personales.test.js`.

## Mapa de robots: dueños, familias y dependencias (2027-01-01, Mikel: «¿organizar jerárquicamente esos robots? ¿Y las interdependencias?»)

Sin IA, sin red, gratis. `node scripts/robots/mapa.mjs` (lógica en
`scripts/robots/mapa-logica.mjs`, test `test/mapa-robots.test.js`) lee cada
`.github/workflows/*.yml` y deja `datos-robots/robots/mapa.json` (nodos con
familia, dueño, cron, nivel y nº de dependientes; aristas; ciclos) y
`datos-robots/robots/MAPA.md` (por dueño → familia → robot, y un grafo
Mermaid). Lo regenera cada lunes el job `mapa` de `vigia-robots.yml` (solo
sube `datos-robots/robots/`, con `[skip ci]`); a mano, Run workflow.

- **Qué ve solo**: lo que sube cada workflow con `git add` (variables `F=`,
  `env:` y `for f in` resueltas) y lo que escriben/leen sus scripts
  (`node|python|bash scripts/…`, siguiendo sus imports propios); las
  Functions que llama por URL (un nivel); de un `functions/_lib/` importado,
  solo sus `*-datos.js`/`.json`; `subir-storage.mjs <dir> <prefijo>`; y
  `workflow_run`. La CI (sin cron, push/PR y sin subir nada: `tests.yml`,
  `navegador.yml`…) no es consumidora. Nivel 0 = no depende de nadie; si
  no, 1 + el camino más largo; los de un ciclo comparten nivel.
- **Lo que no se ve** (tablas de Supabase, subidas al Storage sin prefijo,
  un script que ejecuta el cálculo de `functions/prevision.js`) va a mano en
  `scripts/robots/dependencias-extra.json`, cada uno con su `motivo`.
- **Dueños** en `scripts/robots/duenos.json`: CAD (datos del mar, cámaras,
  algoritmo, previsiones), CTO (vigías, seguridad, copias, pruebas,
  mantenimiento), CBD (Instagram/reels, SEO, KPIs, lonjas) y
  Vicepresidente (avisos a usuarios, suscripciones y lo demás). **Un
  workflow nuevo con cron sin familia pone en rojo `tests.yml`**: se añade
  ahí en la misma PR.
- **Salud medida (momento 0, 2027-01-01)**: el job `mapa` corre
  `mapa.mjs --metricas`, que con el `GITHUB_TOKEN` (solo `actions: read`)
  baja de la API de Actions las ejecuciones de 30 días de cada workflow
  (rama main; como mucho 1000, así que los de cada 30 min cubren ~20 días)
  y añade a cada nodo de `mapa.json`: `ejecuciones_30d`, `exito_30d_pct`,
  `exito_7d_pct`, `fallos_30d`, `canceladas_30d`, `fallos_seguidos`,
  `duracion_mediana_min`, `duracion_p90_min`, `minutos_30d`,
  `ultimo_exito`, `limite_min` (mayor `timeout-minutes`) y
  `cerca_del_limite` (p90 ≥ 80 % del límite). `MAPA.md` gana la columna
  «Salud 30 d». Lógica pura en `scripts/robots/metricas-logica.mjs`
  (`alertasDe`: 3 fallos seguidos, <90 % de éxito en 7 días, p90 cerca del
  límite o >15 min). Duración = `run_started_at` → `updated_at` (reloj, no
  minutos facturados). Sin token, el mapa sale como antes.
- **Reparto del momento 0** (campo `_reparto` de `duenos.json`):
  `vigia-encuadre-camaras` al CAD, `probar-cambio-plan` y
  `probar-checkout-stripe` al CTO (Pruebas), `robot-patrones-uso` al
  Vicepresidente («Experiencia de usuario y uso»). `grabador-temporal.yml`
  sin `schedule:` (acabó el 21/12; solo a mano).
- **Causa raíz en el vigía**: si varios robots están en rojo o parados y
  uno deja lo que usan otros (directa o indirectamente), el Issue de
  `vigia-robots.yml` dice «causa raíz: X; afecta a: Y, Z» en una línea en
  vez de un aviso por robot (`lineasRobotsRotos` de
  `scripts/vigia/robots-logica.mjs`). El mapa se calcula en el momento, no
  se lee el de la semana.

## El panel de admin, solo para Mikel (2027-01-01, Mikel: «no MFA, solo soy yo. Asegúrate que no le aparece a nadie»)

- `admin.html` llama a `es_admin()` antes de cualquier otra RPC o Function:
  si da `false`, `location.replace("/")` y el módulo se detiene (espera
  infinita, sin error); si la RPC falla, el aviso «no es para ti» y nada
  más. `etiquetar-olas.html` igual. Las dos llevan además `<meta
  name="robots" content="noindex, nofollow">` (ya tenían `X-Robots-Tag`
  y no están en el sitemap).
- El enlace ⚙️ (`#enlaceAdmin`) empieza oculto y solo se enseña con
  `es_admin() === true`. La seguridad de verdad sigue en el servidor: cada
  `admin_*` de Postgres comprueba `es_admin()`, y `functions/admin-*.js`
  usan `requireAdmin` (y están en `SOLO_CON_SESION` del vigía de fugas);
  `comunidad-moderar` y `escamas-conceder` van por token aleatorio del email.
- Tests: `test/admin-solo-mikel.test.js` y
  `test/navegador/admin-solo.test.mjs` (un usuario no admin vuelve a la
  portada sin pedir nada de admin). `/etiquetar-olas` pasa de `CON_LOGIN` a
  `SOLO_ADMIN` en `navegador.test.mjs`.

## Capturas por voz y «Hoy voy a por…» (2027-01-01, Mikel: «Haz todo»)

- **🎙 Dictar capturas por voz** (diario, bajo «➕ Añadir captura» de cada
  entrada): Web Speech API del navegador (`SpeechRecognition` /
  `webkitSpeechRecognition`, idioma `I18n.locale()`), **sin IA, sin API de
  pago, sin subir audio**. Sin reconocimiento en el navegador, el botón no
  sale. `assets/js/voz-capturas.js` (puro) convierte «dos sargos y una lubina
  de 45», «tres txitxarros», «25 cabrillas devueltas», «una lubina de 2
  kilos» en líneas con el catálogo del desplegable (`catalogoEspecies`: todos
  los nombres de especies.json, científico, comunidad; «tx» se lee «ch»;
  nombres sin «legítimo/vulgar/arrunta/European/Atlantic»; desempate por las
  especies del spot) y los sinónimos **verificados** de `sinonimos_especie`.
  Números en palabra es/pt/en (uno..veinte, «treinta y dos», «un par de»,
  «media docena»), plurales (-s, -es, -ces, -ak) y lo no entendido se dice.
  Tarjeta con +/- por especie; se guarda como a mano: una fila de `capturas`
  por pez (`talla_medida`/`peso_medido` = false si se dijo la medida) y las
  devueltas como su recuento (`Devueltas.filaDevuelta`). Hora = ahora solo si
  la jornada está en curso hoy. Tests: `test/voz-capturas.test.js`,
  `test/navegador/diario-voz.test.mjs` (`CAPTURAS_VOZ=<carpeta>`).
- **🎯 Hoy voy a por…** (botón en el mapa bajo la píldora de modalidad y en
  /tabla): rejilla con las ≤ 10 especies de temporada sin veda en la región
  del centro del mapa (o `cv-tabla-centro` en la tabla), en el orden de
  especies.json, y «Ver todas» del país. Al elegir una: **una llamada a
  `/hoy-especie?spot=&especie=` por cada uno de los 6 spots más cercanos**
  (≤ 60 km; la misma cuenta que la ficha, caché de 30 min en el edge; nada de
  modelo nuevo), ordenados por la nota de su mejor hora de hoy; cebos
  (`cebosParaRegion`), técnicas habituales (objetivo-tecnica.json, al revés),
  talla mínima de la zona y veda. Solo España y Portugal (el botón se oculta
  en NZ/Florida). `/hoy-especie` no recibe la modalidad: la nota es la de
  costa. Lógica pura `assets/js/voy-a-por.js`, hoja `voy-a-por-vista.js`.
  Tests: `test/voy-a-por.test.js`, `test/navegador/voy-a-por.test.mjs`
  (`CAPTURAS_VOY_A_POR=<carpeta>`). Cuenta gratis: solo el mejor spot (con
  su hora) y «Con Premium ves N más»; Premium, la lista entera
  (`recortarPorPlan`, `Plan.premiumEn` con `window.estadoPlan`).

## Muro del grupo con reacciones (2027-01-01, PENDIENTE del sí de Mikel para el SQL)

En grupos.html, cada captura compartida del grupo lleva un «👏» con su
contador: una reacción por persona, captura y grupo; a las propias solo se ve
el contador. Tabla `reacciones_captura_grupo`
(`supabase/migrations/20270101120000_reacciones_grupo.sql`): PK
(grupo_id, captura_id, user_id), FK a `miembros_grupo` (al salir del grupo se
borran tus reacciones) y a `capturas` (cascade). RLS: ver e insertar solo si
`captura_visible_en_grupo()` (security definer; es miembro y la captura sigue
compartida en ESE grupo, el mismo filtro que `obtener_capturas_grupo`);
insertar solo con `user_id = auth.uid()`; borrar solo la propia; sin UPDATE;
anon nada. Sin textos ni comentarios. Mientras la migración no esté aplicada
(PGRST205/42P01), el muro sale como antes, sin botones. Lógica pura
`assets/js/muro-grupo.js`; tests `test/muro-grupo.test.js` y
`test/navegador/muro-grupo.test.mjs` (`CAPTURAS_MURO=<carpeta>`).

## Vigía del alta: un alta de prueba cada día por cada entrada (2026-12-31, Mikel: «un agente que, todos los días, intente un alta por cada uno de los sitios posibles»)

El 19/12 el alta se rompió sin avisar: días con 0 altas mientras /empieza
recibía cientos de visitas de los reels. `vigia-alta.yml` (06:37 UTC y a
mano; sin IA ni API de pago; `AUTOMATION_PAUSED`; sin Dependabot) hace dos
comprobaciones contra producción:

- **`scripts/vigia/alta.mjs`** (Playwright 1.56.1, como `navegador.yml`): 10
  entradas (`/ig`, reel con zona, `/ig/lubina/costa-vasca`, Facebook, `/login`,
  `/login?alta=1`, `/nz` y `/login?alta=1&lang=en`, `/pt` y `…&lang=pt`) × 6
  navegadores (Instagram Android e iPhone, Facebook Android, Chrome Android,
  Safari iPhone, Chrome ordenador, con sus user agents reales). En cada una
  pulsa como una persona (en `/login`, «Crear cuenta» primero):
  «Continuar con Google» → tiene que salir a `/auth/v1/authorize` de nuestro
  Supabase con `provider=google` y vuelta a costaviva.org, y Supabase tiene que
  contestar 302 a accounts.google.com (un GET sin seguir la redirección, una
  vez por URL; Google nunca se abre); «Continuar con mi email» con
  `vigia@example.invalid` → el `POST /auth/v1/otp` (email, `create_user`,
  CAPTCHA, aceptación, `redirect_to`) **se contesta en el robot y nunca llega a
  Supabase** (ni cuenta ni email) y tiene que salir «Revisa tu email»; dentro
  de las apps, «Ábrelo en Safari/Chrome» → `x-safari-https://` o `intent://`
  bien formado, la pista y un Google que sigue funcionando. Un clic sin
  efecto en 8 s, un botón que no se ve o está desactivado = FALLO; errores
  de JS o ficheros propios que no cargan = AVISO. El CAPTCHA no da token a un
  robot: en esas pruebas se simula, y aparte (una por navegador, en
  `/login?alta=1`) se mira que el Turnstile de verdad carga y se pinta sin
  error de sitekey/dominio. Las visitas del robot no cuentan (cookie
  `cv_interno=1`, `CostavivaVigia` en el UA, `/contar-visita` y `/api/errores`
  contestados en el robot). Lo puro en `scripts/vigia/alta-logica.mjs`. En
  local: `npm i --no-save --no-package-lock playwright@1.56.1`, `npx playwright
  install chromium`, `node scripts/vigia/alta.mjs [--solo entrada,perfil]`.
- **Google sin desplazar** («pliegue», lo que de verdad se rompió: desde #1063
  el alta iba debajo de la tarjeta del dato y en `/ig/lubina/costa-vasca`
  Google acababa en y≈914 de un móvil de 844 px; desde #977 `/` mandaba a
  /empieza a quien no venía de campaña): en los 5 móviles (todos 390×844) y
  las 6 entradas tipo /empieza, con la tarjeta «Hoy en tu zona» ya cargada
  (`#hoyZona` sin `aria-busy` + red en calma + 2 s), el borde inferior de
  «Continuar con Google» tiene que quedar dentro de la pantalla; si la
  tarjeta se ocultó porque su dato no llegó, AVISO (la medida no vale). Y la
  portada, por GET sin cookies: `/` → 302 a /login; `/?utm_source=instagram`
  → /empieza (#1165).
- **`scripts/vigia/visitas-sin-altas.mjs`**: 40 visitas o más a /empieza y
  /login (`visitas_publicas`, días UTC desde hace 48 h) y 0 cuentas nuevas en
  `auth.users` = FALLO. Es lo que pilla un alta rota por dentro (Supabase,
  CAPTCHA de verdad, el email que no llega) que el navegador no puede ver sin
  dar de alta a alguien. Solo los dos números en el log.
- **Aviso**: Issue «Vigía del alta: el alta falla» (como
  `aviso-token-programador.yml`; le llega a Mikel por email), un comentario
  cada día que siga fallando, y se cierra solo el primer día que todo va bien.
  Solo textos limpios (`limpiar()`): el repo es público.
- Tests: `test/vigia-alta.test.js` (tests.yml).

## El dato de tu spot: email del día 12 de la prueba (2026-12-25, Mikel: «Monta el email con el dato de su spot»; APAGADO hasta que lo encienda)

De las 33 cuentas que acaban la prueba entre el 26/12 y el 5/1, 0 suscritas:
24 solo usaron la app el día del alta, 7 guardaron un favorito y ninguna
apuntó capturas. El email les lleva el valor: el índice de pesca de su spot.
Sin IA, sin APIs de pago, sin SQL nuevo (app_metadata), nunca Open-Meteo.

- **Lógica pura**: `functions/_lib/dato-spot.js` (es/en/pt). **Spot, en este
  orden**: 1) primer favorito (`spots_favoritos`, fijo o propio); 2) primer
  spot propio de costa (`spots_usuario`); 3) zona de la campaña del alta
  (`origen_altas.campana` o `user_metadata.origen.campana`:
  `reel-lubina-costa-vasca` → `spotDeZona` de /hoy-especie, con la especie
  del reel si está de temporada); 4) región de la base (spot fijo ≤ 150 km)
  o, sin base, la del idioma (pt → Portugal, es → Costa vasca; en inglés,
  ninguna: no se envía). Solo España y Portugal. En 3 y 4 dice «Spot con
  mejor mar en <zona>» y el botón «Ver el spot en la app»; **nunca «tu
  spot»** si lo elegimos nosotros.
- **Contenido**: mañana y los dos días siguientes (hora del spot), por día la
  mejor hora de luz (6-21 h) con el mar ≥ 50: pesca 0-100 con nivel
  (buena/normal/tranquila), especie, mar (perfecta/con ojo), ola, viento y
  mareas; sin ninguna hora así, «Mar movida todo el día: buen día para
  preparar la próxima salida». Los motivos ▲ (solo los que suben) de
  `respuestaHoyEspecie` a la mejor hora del mejor día. **Mismas cuentas que la
  app**: `serieHorariaSpot`, `indicesMarPorHora` (sacada de `resumenFinde`
  sin cambiarla), `puntuacionesPorHora`, `mareasDelDia` (desde hoy descarta
  el extremo de las 00:xx que el ajuste al minuto pasaba al día anterior;
  también en el finde) y `consultasFinde`. Asunto: «Este finde en Getxo: buen
  día para pescar lubina el sábado» (pesca ≥ 60) o «Getxo: el martes a las
  8:00, la mejor hora para pescar lubina». Botón grande a `/?spot=<slug>`
  (spot propio: `/tabla`), utm `dato-spot-prueba`. Línea suave: «Tu prueba
  termina el X. Después puedes seguir gratis con un spot para siempre, o con
  Premium…» (sin `SPOT_GRATIS_ACTIVO`: «…gratis con el mapa, las mareas y
  las condiciones básicas…») y «Ver los planes». **Solo en positivo**: el
  test prohíbe «pierdes», «se acaba», «caduca», cuentas atrás, «no salgas»…
- **Red**: `functions/dato-spot-envio-unico.js` (`ejecutarDatoSpot`). Lee la
  API de admin de Auth + `perfiles` (`select=*`), `suscripciones`,
  `accesos_permanentes`, `invitaciones` (100 % canjeadas), favoritos, spots
  propios y `origen_altas`. Nunca: email sin confirmar, suscriptor o
  ex-suscriptor, admin y alias, acceso permanente, invitación del 100 %,
  `desactivado_en`, bajas de cualquier email nuestro; y, justo antes de
  enviar, `fin_prueba_fuera_de_ciclo()` y relee la marca. Marca
  `app_metadata.dato_spot_prueba` SOLO tras Resend 2xx (E8). Log y respuesta:
  solo recuentos e ids.
- **Automático** (paso de `avisar-fin-prueba.js`, cron de siempre): desde el
  día 12 hasta el fin de la prueba (`desactivar_previsto_en` o día 14), de
  9:00 a 20:59 de Madrid, lotes de 2; **solo con `DATO_SPOT_ACTIVO=true`**
  (apagado: ni lee la lista). Más de 10 pendientes: no envía ninguno, rojo y
  email al admin.
- **Envío único** (`dato-spot-envio-unico.yml`, solo a mano): `contar` (cuántas
  y de dónde sale su spot: favorito/propio/campana/region/sin_spot) → `enviar`
  escribiendo «enviar»; pruebas que acaban en ≤ 10 días; lotes de 4 en bucle
  mientras queden; guarda de 80. Misma marca: no repite con el cron.
- **Encenderlo** (Mikel, tras ver la vista previa): envío único (contar →
  enviar) y/o `DATO_SPOT_ACTIVO=true` en Cloudflare Pages Production +
  redeploy (trampa 1).
- Tests: `test/dato-spot.test.js` (tests.yml) y
  `test/navegador/emails-dato-spot.test.mjs` (capturas con
  `CAPTURAS_DATO_SPOT=<carpeta>`); datos inventados en `test/datos-dato-spot.mjs`.

## Caudal de los ríos frente a su normal histórico (2026-12-25, riada del 21-23/12; Mikel: «no me valen los últimos 30 días»)

Los `umbralBajo`/`umbralAlto` del SAIH del Cantábrico son sus niveles de
**aviso** (amarillo) y **alarma** (rojo) de riada: el Pas avisa a 251 m³/s.
El caudal se clasifica frente al **caudal normal histórico de ese mes** en su
estación, con una sola regla para toda la app: `assets/js/caudal-nivel.js`
(`window.CaudalNivel`, como `indice-mar.js`; los módulos cargan
`import "./caudal-nivel.js"` y `import "../datos/caudal-normal.js"`).

- **Registro del caudal normal**: `assets/datos/caudal-normal.json` (y el
  mismo JSON como script clásico, `caudal-normal.js`, `window.CaudalNormal`),
  generado por `scripts/fuentes/caudal-normal.py` del **Anuario de Aforos del
  CEDEX** (ROEA, MITECO, edición 2021-2022, `afliq.csv` de cada demarcación):
  por estación y mes del calendario, mediana, p25, p75 y p90 del caudal
  diario de los últimos 30 años con ese mes medido (≥ 20 días); null con
  menos de 3 años. Código ROEA = `data-codigo` del SAIH. Hoy: Sella (1292,
  4-5 años), Besaya (1237, 26), Pas (1215, 30), Asón (1201, 4; jul-ago sin
  normal) y Eo (1426, 10). Pendientes, explicados en el script: Segura (la
  serie ROEA no casa con el SAIH), Júcar/Turia/Mijares (el SAIH no responde)
  y Lagares, Tordera y Muga (no están en el anuario). Atribución en la leyenda
  de la capa Ríos. Con un anuario nuevo del CEDEX, se cambia `ANUARIO` y se
  vuelve a lanzar (`--dir` con los `afliq-<DEM>.csv` bajados con curl).
- **Regla**: `veces = caudal / normal del mes`. ≥ 3 = «crecido», ≥ 7 o un
  nivel oficial alcanzado = «riada» (cortes FRE3 y FRE7, Clausen y Biggs
  2000), < 0,5 = «bajo». `nivel` sigue siendo bajo/normal/alto («alto» =
  crecido o riada), así que especies.json, la tabla y los textos no cambian;
  `grado` (normal/crecido/riada), `oficial` (aviso/alarma) y `base_fuente`
  (historico/oficial) van aparte.
- **Sin normal histórico** de ese río o mes: solo los niveles oficiales
  (`nivel` «alto» si se alcanza uno), `grado` null y nada relativo. Nunca se
  usa lo reciente como normal, tampoco en Nueva Zelanda: Waiwawa y Tairua
  salen con el número, sin color ni nivel (Waikato no da niveles de aviso por
  KiWIS). **Normal de NZ pendiente**: ninguna fuente histórica llega desde las
  sesiones (KiWIS en http :8080 y data.waikatoregion.govt.nz no responden;
  lawa.org.nz da 403). Lo que haría falta: un workflow a mano en Actions que
  pida a KiWIS (`getTimeseriesList` de los sitios 1257 y 940) la serie de
  medias diarias de varios años y la pase por el mismo cálculo que
  `caudal-normal.py`, con la cita CC BY 4.0 de Waikato; antes, confirmar con
  WRC (permiso `waikato-rc`, «pocas consultas») que una descarga histórica
  única entra en el permiso.
- **Nuestro registro diario** (`series/rios/<AAAA-MM>.json`) sigue creciendo,
  pero no es el normal. Con un año o más se podrá comparar con el del CEDEX.
- **Matriz** (`VERSION_MATRIZ` 5): `rio_crecido` = nivel «alto» con esta
  regla; nuevos `rio_grado`, `rio_aviso_oficial` y, en `momento.rio`,
  `grado`, `aviso_oficial`, `base_m3s`, `base_fuente` y `veces_base`.
- Usan la regla: capa Ríos, aviso «Agua dulce del río» y `caudalRio` del
  índice (`index.html`), la tabla (`rioDeLugar`), las páginas públicas
  (`categoriaCaudal` de `seo/datos.js`), los avisos del agua y el reel de
  peces.
- Conjunto dorado con los datos reales de la riada (Pas 132 m³/s el 23/12 y
  50 el 25/12 = riada; el 20/12, normal): `test/caudal-nivel.test.js`;
  el cálculo del registro, `test/caudal_normal_test.py`. Un caso real que
  salga mal, ahí.


## EE. UU., fase 1: Florida OCULTA (2026-12-24, Mikel: «Monta lo de usa sin abrirlo al público»)

A imagen de NZ, reutilizando sus piezas, y **todo oculto**: nada público,
solo un administrador y solo con el interruptor encendido.

- **Ocultación** (test `test/us-oculto.test.js`, falla si algo se escapa):
  - `us` NO está en `REGIONES_ACTIVAS`; está en `REGIONES_SOLO_ADMIN`
    (`functions/_lib/regiones-activas.js`) con su variable **`USA_ACTIVO`**
    de Cloudflare Pages (apagada salvo el texto `true`).
  - `autorizarRegion` (`vista-previa.js`): para `us`, sin `USA_ACTIVO` 404
    también al admin; con ella, solo admin (JWT + `es_admin()`), **sin** la
    vía de `VISTA_PREVIA_CLAVE`. Respuestas `private, no-store`, nunca en la
    caché pública.
  - Middleware (`functions/_lib/us/oculto-us.js`): rutas de EE. UU. = `/us/…`
    y cualquier `?region=us`. Siempre `X-Robots-Tag: noindex, nofollow`; sin
    `USA_ACTIVO`, `/us/…` da 404 y `/?region=us` y `/tabla?region=us` 302 a
    `/`. `_headers` repite la cabecera en `/us/*`; `us/species.html` lleva la
    meta. Fuera del sitemap y de robots, sin hreflang, sin enlaces desde
    páginas, menús, selector de región ni etiquetas de región del mapa.
  - En la app, la caja de datos `us` solo existe con `/?region=us`
    (`REGIONES_DATOS.us` condicional en index.html): un usuario que mira
    Florida no pide nada. Si `/prevision?region=us` no responde 200, la página
    manda a la portada (index, tabla y `/us/species`).
  - Robots: `fuentes-gratuitas.yml` (mar GLOBAL) e `instantanea-met.mjs`
    (MET Norway) solo piden Florida con la **variable de repositorio**
    `USA_ACTIVO = true`. Sin redes sociales ni marketing de EE. UU.
- **Vistas** (para el admin con el interruptor): `/?region=us` (mapa y ficha),
  `/tabla?region=us`, `/us/species` y `/us/species?id=us-snook` (datos por
  `functions/us/datos.js`). Aviso amarillo «Private admin preview».
- **Spots** (`functions/_lib/us/spots-us.js`, 30, `us-fl-…`): muelles,
  espigones de bocana, puentes de pesca, playa y pasos del Atlántico (13),
  Cayos (4) y Golfo (13). Coordenadas de OSM comprobadas el 2026-12-24 con la
  API de OSM (`osm`, `costa` = vía `natural=coastline` y metros, < 500).
  `region` = área de gestión de la FWC (las 9 de robalo/corvina/corvinata +
  `us_fl_keys`, que va con Southwest para esas tres y con el Atlántico para
  meros y pargos); `areaPescaUS()` de `assets/js/regiones.js` da la misma.
  `tz`: America/New_York; America/Chicago en el Panhandle oeste
  (`FLORIDA_CENTRO`). Región `florida` en `REGIONES` (no en
  `IDIOMA_POR_REGION`: el idioma de EE. UU. lo decide la vista, nunca la
  región recordada; test en i18n.test.js).
- **Mareas NOAA CO-OPS** (dominio público, 17 U.S.C. § 105; se cita igual):
  `scripts/fuentes/noaa-mareas.mjs` (workflow manual `noaa-mareas.yml`, PR
  `robot/us-datos-*`) deja en `datos/us/` (no público) `noaa-estaciones.json`
  y `noaa-mareas-AAAA.json` (hilo, MLLW, UTC, formato compacto de LINZ bajo
  `puertos`). `functions/_lib/us/mareas-noaa.js` reutiliza `mareas-linz.js`
  y devuelve la forma de siempre (+ `datum: "MLLW"`, estación, cita y aviso
  «Not for navigation»). Coeficiente propio: rango / rango medio de vivas de
  la estación (media del 10 % mayor del año). Test con un fixture real de la
  API (`test/fixtures/noaa/`). Host: api.tidesandcurrents.noaa.gov (llega
  desde las sesiones y desde Actions).
- **Olas, viento y agua**: las fuentes de siempre, Copernicus GLOBAL
  (`descargar-ibi.py --region us`, `mar/us/spots.json`) y MET Norway
  (`atmosfera/us.json`); `regionInstantanea()` de `instantaneas.js` elige el
  fichero por coordenadas. Hasta que el robot corra con `USA_ACTIVO`, los
  spots salen sin índice (S/D) pero con marea y normas
  (`completarSpotUS`, `errorDatos`). Sin boyas NDBC en la fase 1.
- **Índices**: los mismos (`indice-mar.js`, `ventana-actividad.js`); en
  Florida solo puntúan las especies `pais: "us"`.
- **Unidades e idioma** (`assets/js/i18n.js`, único sitio): en las vistas de
  EE. UU. (`I18n.pais() === "us"`), por defecto imperial, mph y mes/día/año,
  locale en-US / es-US y ortografía de EE. UU. (`aEnUS`: color, center,
  harbor, gray…). **Bilingüe (Mikel, 2026-12-24)**: inglés de EE. UU. por
  defecto y castellano a elegir en el selector (solo esas dos); la elección
  se guarda aparte (`costaviva.idioma.us`) y no va al perfil, para no cambiar
  la app de España.
- **Especies y normas FWC**: `scripts/us/especies-us.py` → `datos/us/
  especies-us.json` (NO en el `especies.json` público; llegan a la app por
  `/prevision?region=us` → `especies`). 10 especies (snook, red drum,
  spotted seatrout, tarpon, gray snapper, sheepshead, Florida pompano,
  cobia, Spanish mackerel, gag) con `normas_fwc` copiadas a mano de
  myfwc.com el 2026-12-24 (temporadas, slot, mínimos TL/FL, cupos por persona
  y barco, captura y suelta, gag del Golfo cerrado hasta el 1/9/2027) y
  `url` de cada página. Hábitat, meses y rango de agua: heurística de
  Costaviva (`verificado: false`). Nunca FishBase/FAO/competidores. Lógica en
  `assets/js/normas-fwc.js` (estado del día, textos, tallas con
  `I18n.centimetros`). **Revisar las normas antes de abrir Florida** (cambian
  cada año: seatrout 2026, gag Atlántico 2026).
- **Para verlo (Mikel)**: Cloudflare Pages → Settings → Variables →
  `USA_ACTIVO = true` (Production o solo Preview) y redeploy; entrar como
  admin en `/?region=us`. Para datos de olas/viento, además la variable de
  repositorio `USA_ACTIVO = true` en GitHub (robots).
- **Fase 2 pequeña (2026-12-24, hecha; sigue oculta)**: lluvia en pulgadas
  (`I18n.lluvia`/`lluviaHora`/`unidadLluvia`, mismo sitio que el resto de
  unidades); el buscador de `/tabla?region=us` solo sugiere sitios de
  Florida (`enFlorida`) y la bienvenida (pueblos de España) no sale en EE. UU.;
  en `/?region=us` no se añaden los créditos que solo valen en España/Europa
  o NZ (`CREDITOS_SOLO_EUROPA` en index.html: EMODnet, PNOA/IGN, AEMET,
  Puertos del Estado, LINZ...). Test `test/us-fase2.test.js` y navegador.
- **Fase 2 (pendiente)**: más estados (Texas, Carolinas, California…),
  comunidad, Escamas, reels y cuenta de Instagram de EE. UU. (no creada),
  boyas NDBC como observación, revisión del inglés, precio en USD.

## Medición de los emails, bienvenida con «¿Te avisamos…?» y envíos únicos de novedades (2026-12-24, Mikel: «Lanza todo»)

Sin SQL nuevo (todo con service_role por REST o la API de admin de Auth).

- **utm en todos los emails a usuarios**: `enviarEmail(env, { …, campana })`
  (`functions/_lib/utm.js`) añade `utm_source=email&utm_medium=email&
  utm_campaign=<campana>` a cada enlace a costaviva.org del texto y del HTML;
  no toca `/baja-*`, enlaces ya etiquetados, otros dominios ni las cabeceras
  (List-Unsubscribe). Campañas: bienvenida, recordatorio-prueba, fin-prueba,
  spot-gratis-fin/-unico/-recordatorio, consejos-dia3/-dia10, mar-bueno,
  temporal, recordar-confirmacion, invitacion, pago, renovacion,
  renovacion-bizum, cambio-zona, cuenta-inactiva, cuenta-borrada,
  acceso-permanente, fin-invitacion, novedades-2026-12. **Envío nuevo a un
  usuario = con `campana`** (`test/medicion-emails.test.js` lo exige; los
  avisos al admin y el SOS, no). `/spot-gratis` y `/mar-bueno-si` pasan los
  utm a la app.
- **HTML de los emails de texto**: `functions/_lib/email-html.js`
  (`htmlDesdeLineas`: «👉 Etiqueta: URL» = botón, «Etiqueta: URL» = enlace,
  «# Título», «—» = pie; `textoDesdeLineas` quita las almohadillas). Lo usan
  la bienvenida, el spot gratis (día 14 y único) y las novedades.
- **Alta con Google conserva la fuente**: antes 28 de 29 altas con Google del
  último mes quedaban `desconocido` en `origen_altas` (la cuenta se crea en la
  vuelta de OAuth sin metadatos). `login.html` guarda el origen antes de ir a
  Google (`guardarOrigenAntesDeOAuth`, localStorage `costaviva.origenOAuth`,
  1 h, en la política de cookies), al volver lo escribe en `user_metadata`
  (origen y ref) y llama a `/origen-alta` (sesión; solo su fila, solo si sigue
  `desconocido` y la cuenta tiene < 1 h; valores de las listas de origen.js).
  Los referidos con Google siguen sin la fila de `referidos` (trigger al
  insertar el perfil): pendiente si hace falta.
- **Eventos**: `ver_suscripcion` lleva `{desde}` (`assets/js/desde-suscripcion.js`:
  `?desde=` de una lista cerrada que ponen todos los enlaces y muros de la app
  —menu, aviso-prueba, ficha, hoja, hoja-candado, hoja-7dias, hoja-pez,
  popup-bienvenida, muro-diario/alarma/grupos, amigo, cinta-bf—, si no
  `email:<campaña>`, `pagina:<x>` por el referrer o `directo`). `abrir_ficha`
  ({tipo: spot, slug} o {tipo: propio}) una vez por spot y minuto en
  `abrirPanel`; está en `EVENTOS_PASIVOS` (no cambia la activación).
- **Experimento 1, bienvenida con «¿Te avisamos cuando haya buena mar en tu
  spot?»** (con `AVISO_MAR_BUENO_ACTIVO=true` y si aún no lo tiene): botón a
  `/mar-bueno-si?t=<aviso_mar_bueno_token>` (`functions/mar-bueno-si.js`).
  El GET solo enseña la pregunta y el spot (primer favorito o el más cercano
  a su base ≤ 40 km); **se activa únicamente con el POST de «Sí, avisadme»**
  (consentimiento explícito; los antivirus que abren enlaces no activan nada):
  guarda el favorito si no tenía, `aviso_mar_bueno=true` con
  `aviso_mar_bueno_consentido_en`. Eventos `email_mar_bueno_vista` y
  `aviso_mar_bueno_si` / `marcar_favorito` con `origen: "email_bienvenida"`.
  Medir: % de bienvenidas (`bienvenida_email_en` desde el 24/12) con
  `aviso_mar_bueno_si` de ese origen, y % de ellas con algún evento entre el
  día 1 y el 7 tras el alta. Tests: `test/mar-bueno-si.test.js`.
- **Novedades, envío único y a mano** (`novedades-envio-unico.yml`: contar →
  enviar escribiendo «enviar»; nunca cron). «Seguimos evolucionando para que
  Costaviva te sea aún más útil» (es/en/pt): índice de mar 0-100 con «no
  salgas», la Comunidad, **las Escamas solo con `ESCAMAS_ACTIVO=true`** y, a
  quien está en la prueba con `SPOT_GRATIS_ACTIVO=true`, el spot gratis al
  acabarla. A quién (`elegirNovedades`): email confirmado, en la prueba (14
  días desde `perfiles.creado_en`) o con suscripción trialing/active (Bizum
  en vigor); nunca borradas, bloqueadas, pausadas, el admin y sus alias, ni
  quien tenga cualquier `*_baja_en` o `app_metadata.baja_novedades`. Apunta
  `app_metadata.novedades.<ID>` tras Resend (E8); guarda de 80. Baja en un
  clic firmada (HMAC con `CRON_SECRET`, `/baja-novedades`, List-Unsubscribe).
  Para otro envío, otro `ID_NOVEDADES` y textos nuevos. Test:
  `test/novedades.test.js`.
- **«¿No quieres seguir gratis, con funciones limitadas, para siempre?»**: el
  envío único del spot gratis (`spot-gratis-envio-unico.yml`) cambió asunto y
  primera línea (estilo de Mikel) y ahora lleva HTML y baja en un clic (la
  del recordatorio, `/baja-spot-gratis`).
- Navegador: `test/navegador/emails-novedades.test.mjs`
  (`CAPTURAS_EMAILS=<carpeta>`).
## El mar de tu finde y notificaciones push (2026-12-24, aprobado por Mikel; APAGADO hasta que lo encienda)

Sin IA ni APIs de pago. Opt-in en todo (apagado por defecto).

- **Email «El mar de tu finde»** (`functions/_lib/finde.js`, lógica pura y
  textos es/en/pt; `functions/avisar-finde.js`): los **jueves de 17:00 a
  20:59, hora local del spot** (cada país a su hora), a quien lo activó:
  su primer favorito o, sin favorito, el spot más cercano a su base (≤ 150
  km); en el **plan gratis**, su spot gratis (con pesca) o, si no tiene, el
  favorito/base solo con el índice de mar (🔒 en la pesca). Sábado y domingo
  por bloques de 3 h de luz (6-21 h) con el índice de mar
  (`IndiceMar.calcular`, la misma fórmula) y el de pesca desde costa
  (`puntuacionesPorHora` de seo/mejor-hora.js = `VA.indiceSpotHoras`),
  el **mejor momento** (el de más pesca con el mar ≥ 50; sin pesca, el mejor
  mar; ninguno ≥ 50 → «mar complicado todo el finde»), las **mareas** al
  minuto (`vertice`; con < 0,3 m de rango no se cuentan) y, a quien no es
  Premium, «Con Premium ves los 7 días y todos tus spots». HTML en tablas con
  estilos en línea + texto plano, Resend con `avisos@costaviva.org`, baja en
  un clic `/baja-finde?t=` + `List-Unsubscribe` (RFC 8058). Datos: `/meteo/*`
  con `forecast_days=4` (MET Norway + Copernicus, nunca Open-Meteo) y
  `/prevision` (abrigo, turbidez, caudales).
- **Reloj: el robot que ya manda los avisos.** `notificar-altas.yml` (pg_cron
  cada 30 min) llama a `/avisar-finde` en bucle mientras queden
  (`restantes`, lotes de `LOTE` = 6 por los 50 subrequests de Pages, máx. 40
  lotes). Fuera del jueves por la tarde responde `fuera_de_hora` sin leer
  nada. Uno por finde y persona (`reservar_finde` ANTES de enviar con el
  sábado como id; si no sale ni email ni notificación, `anular_reserva_finde`).
  Más de `LIMITE` (500) pendientes: no envía ninguno y sale en rojo.
- **Prueba**: `email-finde-prueba.yml` (solo a mano): UN email a la dirección
  del input con el spot del input y el próximo finde; no toca usuarios ni la
  base de datos; vale con el interruptor apagado.
- **Notificaciones push** (`functions/_lib/web-push.js`): Web Push con VAPID
  (RFC 8292) y cifrado aes128gcm (RFC 8291) con WebCrypto, sin librerías
  (comprobado contra `http_ece`; test con descifrado propio en node:crypto).
  Solo a servicios conocidos (FCM, Mozilla, Apple, Windows); 404/410 borra
  el dispositivo, 5 fallos seguidos también. Las usan el aviso de mar bueno
  (`pushMarBueno`, canal `aviso_mar_bueno_push`) y el finde (`pushFinde`).
  `sw.js` (el service worker de la PWA) pinta la notificación y al tocarla
  abre la ruta propia que trae (nunca otra web).
- **Cliente** (`assets/js/avisos-movil.js`, en `/suscripcion`): bloque
  «📅 El mar de tu finde» (`#finde`, casillas email / notificación) y, en el
  del aviso de mar bueno, «Avísame también con una notificación en el móvil»
  y el enlace al finde. El permiso del navegador se pide **solo al pulsar
  «🔔 Avisarme en el móvil»** (o al marcar la casilla de notificación), nunca
  al cargar. **iPhone/iPad en Safari sin instalar** (`estadoPush` →
  `ios_instalar`): en vez del botón, el aviso «En iPhone, las notificaciones
  solo llegan si instalas Costaviva en la pantalla de inicio» con los 3
  pasos (Compartir → Añadir a pantalla de inicio → abrir desde el icono).
  Sin `PUSH_ACTIVO` o sin claves (`/push-clave` → `{activo:false}`) no se ve
  nada de notificaciones. El email del aviso de mar bueno ofrece el finde.
- **Migración `20261224180000_finde_y_push.sql`** (sin aplicar; solo
  `probar`): columnas `finde_*` y `aviso_mar_bueno_push` en `perfiles` (sin
  UPDATE del usuario: RPC `fijar_finde`, `fijar_aviso_mar_bueno_push`),
  tabla `push_suscripciones` con **RLS estricta** (cada uno ve y borra lo
  suyo; se escribe solo con `guardar_push_suscripcion`, máx. 10 por
  persona), funciones del robot solo service_role, y
  `usuarios_aviso_mar_bueno_pendientes()` rehecha con `por_email` /
  `por_push` (sin la migración, el aviso de mar bueno sigue solo por email).
  El spot gratis se lee con `to_jsonb(p)->>'spot_gratis_slug'` (funciona
  aunque su migración no esté aplicada). En `baseline-seguridad.json` y en
  `pruebas-rls/config.sql` (estricta).
- **Encenderlo** (Mikel): (1) sí + `sql-aprobado` + aplicar la migración;
  (2) el email: `FINDE_ACTIVO=true` en Cloudflare Pages Production y
  redeploy (trampa 1); (3) las notificaciones: generar las claves EN LOCAL
  con `node scripts/push/generar-claves-vapid.mjs` y crear los secrets
  `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY` (nunca en el repo ni en el chat;
  generarlas UNA vez: si cambian, los dispositivos tienen que volver a
  pulsar el botón) + `PUSH_ACTIVO=true` y redeploy. `/privacidad` (es/en/pt)
  lo cuenta.
- Pruebas: `test/finde.test.js` (tests.yml) y
  `test/navegador/finde-push.test.mjs` (capturas con CAPTURAS_FINDE=<carpeta>).

## Página de aterrizaje de los reels: el dato primero y el alta debajo (2026-12-24, Mikel lo aprobó)

Del 19-21/12 al 22-23/12 las visitas a la pantalla del alta bajaron de 29 a
8 (con Google, 2/29 y 2/8): el problema es que llega poca gente al alta. La
landing es **/empieza** (la de la bio, `/ig`, sin cambiar de enlace) y se
parametriza por reel: `/empieza?especie=lubina&zona=costa-vasca` o el enlace
corto **`/ig/<especie>[/<zona>]`** (`functions/ig/`, `_lib/enlace-reel.js`:
302 a /empieza con `utm_source=instagram&utm_medium=social&utm_campaign=reel-<especie>[-<zona>]`;
lo que no sea un slug va a la de la bio). **`/ig/<zona>`** (24/12, Mikel: «por
qué índice del sargo si hablamos de varios peces en Creus»): si el tramo es
una zona de `/hoy-especie` (región, alias de `ALIAS_ZONA` o `ZONAS_PROPIAS`
como costa-brava), va a `/empieza?zona=<z>&…&utm_campaign=reel-<z>`, sin
especie: «Índice de pesca hoy» con la mejor especie de la zona; para los
reels con varias especies. Se queda en /empieza a propósito:
la visita, el clic y los pasos ya se cuentan con la campaña sin SQL nuevo.

- **Arriba, el dato sin cuenta** (`#hoyZona`, `assets/js/hoy-zona.js`): con
  especie, el título «Lubina hoy · Costa vasca» y, lo primero de la tarjeta,
  «Índice de lubina hoy» (0-100, nivel, mejor hora y dos motivos ▲▼); sin
  especie, «Índice de pesca hoy» de la mejor especie del spot (como la ficha).
  Con zona, el spot lo elige `/hoy-especie`: el ya guardado en
  `cv-tabla-centro` si es de la zona (`cerca`), si no el de **mejor mar
  ahora** y la tarjeta lo dice («Spot con mejor mar ahora · Costa vasca»;
  nunca «tu spot»), con los «¿Salgo?» de la zona en botones (`#hoyLista`,
  estado del mar de cada spot, del mejor al peor). Fuera de temporada lo
  dice sin número.
- **`/hoy-especie`** (`functions/hoy-especie.js`, puro en
  `_lib/seo/hoy-especie.js`): `?spot=` o `?zona=` (slugs de /mareas/region y
  alias `ALIAS_ZONA`: costa-vasca, euskadi, rias-baixas, costa-brava…),
  `especie`, `cerca`, `lang`. Misma cuenta que /spots/<slug> con una sola
  especie (`cargarSerieSpot` de `seo/carga.js`, compartida con
  `datosPaginaSpot`; `indiceDeHoy` + `mejorHoraDelDia`): /prevision y /meteo/*
  en caché, nunca Open-Meteo, sin IA. Cache API por parámetros normalizados
  (sin utm): 30 min, 5 min si falta un dato, 60 s los errores. Solo España y
  Portugal (en NZ la tarjeta sigue sin índice).
- **Debajo, el alta en un paso** (`#alta`, como /login?alta=1 tras #1024;
  Mikel comparó con Fizk): «Guárdalo y avísame» / «14 días gratis. Sin
  tarjeta.», «Continuar con Google» grande, «o con tu email» con el campo y
  «Continuar con mi email», `login.aviso_alta` en una línea, precios y
  «¿Ya tienes cuenta? Entra». **Sin copiar la lógica del alta**: Google va a
  `/login?alta=1&continuar=google`, que sale directo a Google («Entrando…»,
  `irAGoogle` con la aceptación); el email pasa en `sessionStorage`
  (`costaviva.emailAlta`, en las tres páginas de cookies; **nunca en la
  URL**) a `/login?alta=1&continuar=email`, que lo envía con su CAPTCHA.
  /login quita `continuar` de la URL antes de seguir («atrás» desde Google no
  vuelve a salir) y, con `pageshow` de la caché, enseña el formulario.
- **Embudo**: en /empieza, `alta_vista` (el bloque se ve, IntersectionObserver),
  `alta` (escribe), `paso_cta` (clic en Google o envío del email) y
  `alta_google`; con `continuar`, /login no repite la vista ni Google (solo
  `alta_ok`/`alta_error` y, a la vuelta, `alta_enlace`).
- **Instagram**: bajo Google, la misma línea de /login «¿Problemas con
  Google? Ábrelo en Safari/Chrome» (`[data-abrir-navegador]` de
  navegador-app.js, abre ESTA página). Ningún otro aviso que compita.
- Tests: `test/hoy-especie.test.js` (tests.yml), `test/navegador/empieza.test.mjs`
  (`CAPTURA_EMPIEZA_REEL`, `CAPTURA_EMPIEZA_REEL_ENTERA`, `CAPTURA_EMPIEZA_ALTA`,
  `CAPTURA_EMPIEZA_ALTA_APP`, `CAPTURA_EMPIEZA_BIO`, `CAPTURA_DSF`) y
  `test/navegador/embudo-alta.test.mjs` (Google y email desde /empieza).
## Reel «Costaviva 2027» v2 (2027-01-02, Mikel: «es muy largo»)

`assets/marketing/reels/datos/2027-01-03-costaviva-2027.mp4`: 27 s (antes 74,5 s), montado con las
pantallas del reel largo. «¿Eres de los que pescan de verdad?» → «Costaviva 2027» → «Queremos que sea
tu mejor año de pesca · Y te ayudamos con: más herramientas gratis · una Premium más potente» → cuatro
conceptos con GRATIS a la izquierda y PREMIUM a la derecha (índice en tu spot / en todos; condiciones
de hoy / 7 días hora a hora; escamas y ranking / identifica el pez con una foto; alarma de mar bueno /
cámaras en vivo) → «¿Aceptas el reto? Crea tu cuenta gratis». Fuera a propósito: «agua turbia o
clara» (la fila «Agua (cámara)» va tapada: la lectura no es fiable, auditoría del 2/1) y «Vacía el
mar» como Premium (sus páginas públicas son gratis).

## Email «Costaviva 2027» (2027-01, envío único a mano; Mikel 1/1/2027)

`functions/_lib/novedades-2027.js` + `functions/novedades-2027-envio.js` +
`.github/workflows/novedades-2027-envio.yml` (contar → enviar escribiendo
«enviar»; por lotes de 150 y repite hasta que no queda nadie; nunca cron).
Desde `REMITENTE_PERSONAL`, es/en/pt, baja en un clic (la misma de las
novedades, `/baja-novedades`, List-Unsubscribe). A quién: TODAS las cuentas
con el email confirmado (gratis, prueba y Premium), con las exclusiones de
las novedades y además `app_metadata.email_fundador_2027`; se apunta
`app_metadata.novedades["2027-01"]`. Dos versiones: **gratis** (asunto «¿Eres de los que pescan de verdad? 🎣 Costaviva 2027 ya
está aquí», entrada «Este año queremos que sea tu mejor año de pesca. Y queremos ayudarte.», competir con
tus amigos con las escamas y cierre «Reta a tus amigos: crea tu grupo…» con
botón a /grupos), «Con tu cuenta gratis tienes: …» y la lista
Premium) y **premium** (solo Premium, gracias; nunca «gratis»). Solo salen
los bloques que están en producción al enviar (`queHay`: ficheros
`voz-capturas.js` y `voy-a-por-vista.js` en la web, tabla
`reacciones_captura_grupo`, `ESCAMAS_ACTIVO`, spot gratis). `contar` dice
qué bloques saldrían. Palabras prohibidas en `PROHIBIDAS` (test).
Test: `test/novedades-2027.test.js`.


## Nuevo plan gratis (2027-01-03, Mikel: «sí»; lanzamiento el domingo 3/1)

**Cuenta gratuita, para siempre (sin prueba):** mapa, mareas, condiciones
básicas, índice de mar, radar y rayos; **diario de pesca, grupos, escamas y
ranking, y el índice de pesca con su ventana de actividad en UN spot** (el
spot gratis de abajo). **Premium** («más potente y especializado, para quien
pesca de verdad»): índice y ventana en todos los spots, 7 días, webcams, capas
del mar, alarma SOS e identificación por foto. Precios sin cambios.

- **Regla de palabras de Mikel (hay quien pagó):** nunca decir ni insinuar
  que algo «pasa a ser gratis», «ahora es gratis», «antes de pago», «ya no
  hace falta pagar». Sí: «muchas más funcionalidades gratis», «Con tu cuenta
  gratuita tienes: …» (presente), novedades y mejoras, sin comparar con lo de
  antes. Vale para costa, barco y pesca submarina.
- `diario.html` y `grupos.html` ya no mandan a /suscripcion (la RLS nunca
  miró el plan). `alarma.html` (SOS) sigue siendo Premium.
- **Spot gratis encendido por defecto**: `spotGratisActivo(env)` es true
  salvo `SPOT_GRATIS_ACTIVO="false"` (freno, con redeploy). Con ello salen
  solos el email del día 14 y el recordatorio de los 30 días.
- **Oferta en la app a toda cuenta del plan gratis** (`ofertaSpotGratis` ya
  no mira `spot_gratis_ofrecido`). La función SQL solo deja elegir a quien
  «se le ofreció» (`spot_gratis_email_en`), así que, sin SQL nuevo, antes de
  elegir la app llama a **`POST /spot-gratis-ofrecer`**
  (`functions/spot-gratis-ofrecer.js`): con la sesión, comprueba
  `spot_gratis_en_plan_gratis()` y marca `marcar_spot_gratis_email()` solo
  para esa cuenta. Quien elija en la app antes de su email del día 14 ya no
  lo recibe.
- La **alarma de mar bueno** sigue abierta a quien la active (no se ha
  pasado a Premium: haría falta filtrar en `avisar-mar-bueno.js` o SQL).
- Textos (es/en/pt): `prec.gratis_incluye`, `prec.premium_incluye`,
  `empieza.letra(_nz)`, `mapa.bienvenida.texto`, términos (es/en/pt), email
  del día 10 (`consejos-prueba.js`), día 14 y envío único
  (`spot-gratis.js`) y la línea de fin de prueba de `dato-spot.js`.
  Tests: `test/plan-gratis.test.js`, `test/navegador/spot-gratis.test.mjs`.

## Plan gratis: tu spot gratis para siempre (2026-12-24, Mikel: «sí» a las 4 decisiones; APAGADO hasta que lo encienda)

Al acabar la prueba sin pagar, el plan gratuito incluye además UN spot con su
**índice de pesca y ventana de actividad (hoy y mañana)**, para siempre. Se
cambia 1 vez cada 30 días. Webcams, capas del mar, 7 días, diario, grupos,
alarma y foto siguen siendo Premium. Precios sin cambios.

- **Migración `20261224120000_spot_gratis.sql`** (sin aplicar; basada en
  `pg_get_functiondef` de producción del 24/12): 7 columnas `spot_gratis_*`
  en `perfiles` (sin grant de UPDATE: solo las escriben las funciones),
  `elegir_mi_spot_gratis()` (authenticated), `elegir_spot_gratis_por_token()`
  y las listas/marcas de los emails (solo service_role),
  `mi_estado_suscripcion()` = la de producción + `spot_gratis`,
  `spot_gratis_ofrecido`, `spot_gratis_cambio_desde`. Sin tablas ni policies.
- **Cliente** (`assets/js/plan.js`: `esSpotGratis`, `pescaEn`,
  `ofertaSpotGratis`): en la ficha, `#panel.sin-premium` (webcams) y
  `#panel.sin-pesca` (índice, ventana, «¿Salgo?», nota de la hoja). La oferta
  «Hacer de este mi spot gratis» sale solo a quien se le ofreció por email.
  **`/tabla` ya no redirige en gratis**: índice de mar en todos, pesca solo en
  su spot (🔒 en el resto), cámaras de la ficha solo con Premium.
- **Emails** (`functions/_lib/spot-gratis.js`, es/en/pt, Resend con
  `avisos@costaviva.org`, sin IA): el del día 14 de `avisar-fin-prueba.js`
  lleva la oferta y marca `spot_gratis_email_en`; **envío único** a las ya
  caducadas por `spot-gratis-envio-unico.yml` (solo a mano: `contar` y luego
  `enviar` escribiendo «enviar»); **recordatorio a los 30 días** de elegirlo,
  uno solo, con baja en un clic (`/baja-spot-gratis`, List-Unsubscribe).
  Enlace de un clic `/spot-gratis?t=<spot_gratis_token>&s=<slug>` (GET, a
  propósito: elegir no tiene consecuencias; el slug se valida contra
  `SPOTS`).
- **Encenderlo**: (1) sí de Mikel + `sql-aprobado` + aplicar la migración;
  (2) `SPOT_GRATIS_ACTIVO=true` en Cloudflare Pages Production y redeploy
  (trampa 1); (3) lanzar el envío único (contar → enviar). Pruebas:
  `test/spot-gratis.test.js` y `test/navegador/spot-gratis.test.mjs`.
- **Email del día 14, versión personal de Mikel (2026-12-26, Mikel: «sí»)**:
  «Te regalamos tu spot, gratis y para siempre 🎣», desde `REMITENTE_PERSONAL`
  («Mikel — Costaviva <datos@costaviva.org>», respuesta a datos@), en positivo
  (nunca «ha terminado» en el asunto), le pide su opinión y lleva baja en un
  clic + List-Unsubscribe. Siempre el enlace del mapa (`/spot-gratis?t=…`, sin
  `s`), con el token de siempre. El envío único («unico») no cambia.
  Reenvío a quien recibió el anterior y no ha elegido:
  `spot-gratis-reenvio-mikel.yml` (a mano, contar → enviar + «enviar»;
  `scripts/avisos/spot-gratis-reenvio-mikel.mjs`; una vez por cuenta con
  `app_metadata.spot_gratis_mikel`; por defecto los del 26/12). Prueba:
  `test/spot-gratis-reenvio-mikel.test.js`.

## Reel «Donde tú pescas» (2027-01-01, Mikel lo aprobó; v2 de 24 s publicada el 2/1)

**v2 (2027-01-02, pedida por Mikel):** 24 s. Gancho «¡POR ESTO ACERTAMOS MÁS!» (cinta animada),
«La mayoría de apps usan un modelo global: 31 puntos para toda la cornisa cantábrica · un dato cada
20-28 km de mar» (puntos pequeños en su posición real, para que se vea el mar vacío entre ellos),
«calculamos la ola en la orilla, metro a metro», «¿Aciertan la ola en la orilla?» con «Acertar =
fallar menos de 30 cm, comparado con fotos reales de la orilla», «Nuestro modelo aprende cada día ·
más de 3.500 validaciones al mes con cámaras de la costa» (3.541 lecturas `ok` de
`datos-robots/oleaje-camaras/espuma.jsonl` en diciembre de 2026; sin número de cámaras, por decisión
de Mikel) y «Una comunidad que crece cada día» (sin cifras). Fuera: las tres tarjetas y el mapa
«Donde tú vayas» (Mikel: sin explicación, inducen a error). Lo de abajo describe la v1.

`assets/marketing/reels/datos/2027-01-05-donde-tu-pescas.mp4` (34,5 s, 30 fps,
1080x1920, música Mixkit «Sports Rock») y su hoja. Campaña
`20270105-reel-donde-tu-pescas`. Guion: «Las apps te dicen el mar… a
kilómetros de donde pescas» (campo de olas y celda del modelo dibujados aquí),
«Toda la cornisa cantábrica: 31 puntos» frente a «un punto por cada metro de costa · más de
1.500.000» y «31 puntos frente a 1.500.000. ¿Cuál acierta más?» (cálculo en
`donde-tu-pescas.licencia.json`: rejilla de 0,25° y costa de OSM, 1.585.248 m),
costa / barco / buceando (Coverr, Coverr y Pexels: el barco es un vídeo real desde el 1/1, a petición de Mikel), tres tarjetas, «Donde tú vayas. No donde te digan»
(puntos fijos → toda la costa encendida y un pin en cualquier punto), barras
«Los modelos de siempre: 1 de cada 10» frente a «Costaviva: 8 de cada 10»
(nota «±0,3 m · medido con fotos de la orilla») y «Aprende cada día».
- El acierto (2027-01-01, Mikel lo aprobó): ±0,3 m sobre las fotos de la
  orilla etiquetadas por Mikel, fuera de muestra: Costaviva 82 %, el modelo
  global de oleaje que usa casi todo el mundo 8 %. Las barras miden
  exactamente 82 % y 8 % de la pista. Si se reutiliza, se vuelve a medir.
- Sin nombres ni colores de otras apps (escala monocroma de la marca). Fuentes
  y licencias: `scripts/marketing/clips/stock/donde-tu-pescas.licencia.json`.

## Reel perenne «Después de un temporal: dónde buscar los peces» (2026-12-24)

`scripts/marketing/reel-temporal-es/despues-temporal.py` (sin IA, perenne: sin
fechas ni días) → `assets/marketing/reels/despues-temporal.mp4` + hoja. Para
publicar a mano tras cualquier temporal (`soloManual`, sin fecha fijada: la
elige Mikel). Fórmula de la lubina (#1005): gancho entero en el fotograma 0
sobre vídeo propio, pastilla «Mándaselo a quien pesca contigo» de 2 a 5 s,
tres puntos que entran de uno en uno (cada carta y cada ficha entra a 1,6x y
se encoge con rebote suave en 0,4 s; la pastilla, bajo el gancho en la banda,
sin tapar el vídeo ni los carteles; Mikel, 2026-12-24), cierre de 1,8 s «Guárdalo para el
próximo temporal · Enlace en la bio» con velo sobre el clip, que sigue.
15,5 s, portada a 12,5 s (gancho y los tres puntos dentro del recorte 3:4).
- Clips propios de Mikel, rotulados solo con el lugar: Plentzia 0-3,9 s,
  Bakio (foto hecha clip de 3,2 s) 3,9-7,1 s, Armintza 7,1-15,5 s; un
  fotograma del original por fotograma del reel (nunca estirados ni a cámara
  lenta) con acercamiento lento encima: ningún fotograma igual al anterior.
- Puntos, SOLO reglas del índice (test en `test/reels-datos.test.js`):
  desembocaduras con agua turbia → lubina (hábitat y
  `rio_crecido_lubina_desembocadura`); cuando el mar baja, roca con espuma →
  sargo, mejor con 1 a 2,5 m (`orilla_roca_espuma`,
  `mar_movida_depredadores_costa`); con agua algo turbia («turbia» del
  índice) lubina y sargo suben, caballa baja, dorada igual (sin regla). Sin
  sello (es una cuenta de Costaviva), sin clorofila ni satélite.

## Comunidad: capturas, preguntas y cebos por especie (2026-12-23, diseño de Mikel; PR #1052, migración SIN aplicar)

No es lo de «Lo de Fishbrain» (mapa de capturas anónimas por zona, en
espera): esto es un muro moderado por especie. **Encima del diario**, sin
otro formulario de captura (Mikel odia campos y botones duplicados): especie,
talla, cebo y fecha se leen de `public.capturas`.

- **Pestaña «Comunidad»** en el menú inferior de index, diario, tabla, alarma,
  grupos y comunidad, con el globo «+N» (`assets/js/comunidad-globo.js`, RPC
  `comunidad_contadores()`: aprobadas en 30 días, sin respuestas; 10 min en
  sessionStorage `cv-comunidad-contadores`, en la política de cookies). En el
  móvil (≤ 520 px) el menú va con el icono encima del nombre (cinco pestañas).
- **/comunidad** (`comunidad.html` + `assets/js/comunidad.js`): un recuadro de
  color por especie de `especies.json` del país de la región (8 tonos fijos,
  `tonoEspecie`), con «+N en el último mes»; dentro, tres pestañas: 📸 Capturas,
  ❓ Preguntas (con respuestas) y 🪱 Cebos y consejos (`?especie=&tab=`).
  **Global, pero las capturas por zonas** (Mikel, 2026-12-23): la rejilla y
  los «+N» cuentan todo; en Capturas hay chips «Todas» + las zonas amplias con
  capturas de esa especie y su número (`comunidad_zonas(p_especie)`,
  `chipsZonas`, `comunidad_listar(..., p_zona)`), por defecto la zona del
  usuario (la de `cv-tabla-centro`, `hoy-zona.js`) si tiene capturas; si no,
  «Todas». Preguntas y cebos, globales. Cada tarjeta lleva su zona.
  Cualquier usuario con sesión (prueba, gratis o pago): sin comprobación de
  suscripción. Sin sesión, al login; anon no ve nada (RLS `to authenticated`).
- **Publicar** (`assets/js/comunidad-publicar.js`): desde «🌍 Publicar en la
  Comunidad» de cada captura del diario o desde «📸 Publicar una captura»
  (elige una del diario). Primera vez: casilla obligatoria «Acepto las
  condiciones de la comunidad» (enlace al documento) y aparte, opcional,
  «Guardar la ubicación de mis capturas para mejorar las previsiones (nunca se
  muestra)» → `comunidad_guardar_consentimiento(version, ubicacion)` (fecha y
  versión; al retirar la ubicación borra la ya guardada). `VERSION_CONDICIONES`
  en `comunidad-logica.js`: si cambia el texto, se sube y se vuelve a pedir.
- **Sin IA**: talla < mínima de la zona o especie en veda (las mismas reglas
  que el aviso de talla del diario: `tallasParaRegion`, `vedaActiva`) → «Devuélvelo
  al agua 🐟» y no se sube nada; lo repite el servidor. Todo entra
  **pendiente**; email a `ADMIN_EMAIL` (Resend, `_lib/email.js`) con
  Publicar/Rechazar → `/comunidad-moderar?id&t&a` (token aleatorio de
  `comunidad_privado`; el GET solo enseña y un botón hace POST, por los
  antivirus del correo). «Denunciar» → `/comunidad-denunciar` (email con
  Mantener/Retirar; con 3 denuncias se oculta sola). Editar en el diario la
  especie o la talla de una captura publicada la devuelve a pendiente y pide
  otra revisión (`revisar: true`).
- **GPS**: la foto se recodifica en un canvas (sin EXIF) antes de subirla a
  `comunidad-fotos/<uid>/`. Ubicación: EXIF de una foto nueva > punto de la
  captura > spot de la salida > GPS del móvil. Los demás ven solo la zona
  (`assets/js/zonas-costa.js`, las de la bienvenida). La exacta, solo con
  permiso, en `comunidad_privado` (sin policies ni permisos: solo
  service_role), para calibrar «¿Salgo?» y especies por zona y mes.
- Lógica pura compartida cliente/servidor: `assets/js/comunidad-logica.js`;
  servidor: `functions/_lib/comunidad.js` + `comunidad-publicar.js`,
  `comunidad-moderar.js`, `comunidad-denunciar.js`. Condiciones:
  `/comunidad-condiciones`, `/en/community-terms`, `/pt/condicoes-comunidade`
  (+ sección `#comunidad` y fila de plazos en la privacidad). Al borrar la
  cuenta también se borran sus fotos de `comunidad-fotos`.
- Decisiones de Mikel (2026-12-23): muro moderado ya (no esperar a 100
  capturas); crédito en redes con el apodo y baja por email; editar en el
  diario especie o talla la devuelve a revisión; rechazar sin motivo.
- SQL: `supabase/migrations/20261223120000_comunidad.sql` (probado con
  ROLLBACK el 2026-12-23: 4 tablas, 7 policies, 1 bucket). Baseline y
  `pruebas-rls/config.sql` en la misma PR. Tests: `test/comunidad.test.js`,
  `test/navegador/comunidad.test.mjs` (`CAPTURAS_COMUNIDAD=<carpeta>` guarda
  las capturas de pantalla).

## Escamas: concurso por méritos de la Comunidad (2026-12-24, Mikel: «Si»; PR sin fusionar, migración SIN aplicar, APAGADO)

Nombre: «Escamas» (en «Scales», pt «Escamas»). Concurso **por méritos, sin
sorteo**, para mayores de 18 con el email confirmado. Interruptor
`ESCAMAS_ACTIVO` (Cloudflare Pages, solo el texto `true`; apagado por
defecto): apagado, la app no enseña nada (`/escamas` → `{activo:false}`), no
se guarda la verificación y `/escamas-calcular` responde «apagado».

- **Puntos, SOLO en el servidor** (`functions/escamas-calcular.js`, llamado
  por `notificar-altas.yml` cada 30 min con `X-Cron-Secret`; reglas puras en
  `assets/js/escamas-logica.js`, las mismas del cliente y los tests). Captura
  aprobada +10; «Verificada ✓» +10; primera de esa especie en su zona ese mes
  +10; respuesta marcada «Útil» por otro +3; cada «¡Buena!» recibido +1 (máx.
  10 por captura, solo de otros concursantes); amigo de «Invita a un amigo»
  (tabla `referidos`) que confirma el email +20; denuncia confirmada (captura
  denunciada y rechazada) −50 y ese mes no puntúa. **Devolver al agua NO da
  escamas** (Mikel, 24/12: no se puede verificar): solo la insignia
  «🌊 Devuelta» (`capturas.devuelta`). Solo puntúa lo aprobado por Mikel y lo
  publicado tras aceptar las bases. Se consolida a los 7 días de aprobada sin
  denuncias pendientes («Mantener» vuelve a fijar `moderado_en`).
- **Verificación sin IA**: el cliente lee el EXIF de la foto ORIGINAL antes
  de recodificarla (`indicadoresFoto` en `assets/js/escamas.js`) y manda a
  `/comunidad-publicar` solo `escamas: {fecha_ok, lat, lon, dhash}`; el
  servidor calcula la distancia a la costa con la tierra de OSM
  (`assets/datos/tierra/*.geojson`, `distanciaCostaKm`) y guarda solo la
  distancia, nunca el punto. dHash de 64 bits de la foto recodificada;
  Hamming ≤ 6 con otra (`escamas_foto_parecida`, `bit_count`) = repetida: no
  puntúa y sale «⚠️ Foto repetida» en el email de moderación.
- **Premios**: Marinero 100 (1 mes) y Patrón 300 (3) se conceden solos;
  Capitán 1.000 (1 año), ranking mensual (3 primeros por país es/pt/nz, 1
  mes, desde el día 8 del mes siguiente), anual (el primero, 1 año, desde el
  8 de enero) y récord anual por especie y país (1 año) mandan un email a
  `ADMIN_EMAIL` con «Revisar y conceder» → `/escamas-conceder?id&t&a` (token
  de `escamas_premios`; GET enseña sus capturas, POST concede). Guarda: >30
  premios nuevos de golpe = ninguno; ≤10 concesiones/emails por pasada
  (subpeticiones).
- **Premium regalado = invitación del 100 %** (`escamas_conceder()` crea una
  fila en `public.invitaciones` con `acceso_hasta` = max(ahora, fin de prueba,
  invitación en vigor) + meses): `mi_estado_suscripcion()` NO cambia (por eso
  no choca con la PR del spot gratis). Admin, acceso permanente o invitación
  para siempre → `no_aplica`. **Si paga (Stripe o Bizum en vigor) → `credito`**:
  no se toca Stripe ni se cobra; el cálculo lo reintenta y se concede cuando
  deje de pagar. Las invitaciones que acaban antes quedan con
  `aviso_fin_enviado_en` para que no avisen «tu acceso termina». Email al
  ganador en es/en/pt (`emailPremioUsuario`). Salen en la lista de
  invitaciones de admin con la nota «Escamas: …».
- **Récord por especie (kg), por país** (ampliación de Mikel): «🏆 Competir
  por el récord» al publicar: foto publicada con cinta/regla/tabla de medir +
  foto de la báscula (se sube a `comunidad-fotos/<uid>/bascula-…`, nunca se
  muestra) + largo y peso. `/identificar-captura` con `modo: "record"`
  (mismo Haiku 5.5 esfuerzo low, mismos topes y `uso_claude`; sin exigir
  suscripción: es del concurso) descarga las fotos del bucket con
  service_role y la IA solo LEE (especie, cinta, báscula, cara); el veredicto
  es `veredictoRecord()` sin IA: especie, largo ±2 cm, báscula ±0,05 kg, peso
  vs W=a·L^b ±25 %, foto «Verificada ✓», sin cara. Captura y suelta: sin
  báscula, peso calculado. `assets/datos/peso-longitud.json` (rellenado el
  24/12): solo parámetros leídos en el original, con cita, url, tabla y
  página (Dorel 1986 IFREMER para el golfo de Vizcaya; Soldo 2020 Acta
  Adriatica para espáridos y otros; Plenary de Fisheries New Zealand); nunca
  FishBase/FAO/competidores/IA, lo vigila el test, que también exige b entre
  2,5 y 3,5 y un factor de condición razonable. `longitud` "LT" o "LF": la app
  mide LT, así que las de NZ a la horquilla (snapper, kahawai, kingfish,
  gurnard, tarakihi, trevally) están guardadas pero `paramsEspecie` las
  ignora. Sin parámetros LT esa especie compite solo por largo (lo que falta,
  en `pendiente` del JSON). Récord del mes = sello sin premio.
  Conjunto dorado: `test/golden-records.test.js` (añade un caso por cada error real).
- **Pantallas** (`assets/js/comunidad.js` + `escamas.js`): contador
  «🐟 120 escamas · Marinero» con barra; «Participar» con la casilla «Acepto
  las bases de Escamas y soy mayor de 18» (`escamas_aceptar_bases`, exige email
  confirmado); vistas Ranking y Récords (país y mes/año, `?vista=`); en cada
  tarjeta sellos y «👏 ¡Buena!»/«👍 Útil» (`escamas_sellos`, una llamada).
  Bases: `/escamas-bases`, `/en/scales-rules`, `/pt/regras-escamas`
  (`VERSION_BASES`).
- **SQL** `supabase/migrations/20261224150000_escamas.sql` (requiere la de
  la Comunidad): 7 tablas `escamas_*` con RLS y SIN policies (baseline y
  `pruebas-rls/config.sql` en la misma PR); la app solo por funciones definer
  que exponen apodo, país, escamas y nivel. Probada en local (Postgres 16 con
  stubs) y con `probar` (rollback).
- **Encenderlo**: (1) sí de Mikel + `sql-aprobado` + aplicar ANTES la de la
  Comunidad y luego esta (`aplicar-migraciones.yml`, input `migracion` con las
  dos); (2) `ESCAMAS_ACTIVO=true` en Production y redeploy (trampa 1).
  Tests: `test/escamas.test.js`, `test/golden-records.test.js`,
  `test/navegador/escamas.test.mjs` (`CAPTURAS_ESCAMAS=<carpeta>`).

## «Vacía el mar» de las Rías Baixas con pesca (2026-12-24, semana del 28/12)

Segundo con pesca y primero de Galicia, con el motor del Cap de Creus
(`REELS_PESCA["rias-baixas"]` en `scripts/vacia-el-mar/pesca.mjs`; misma
grabación `--pesca` y `montar-reel-pesca.mjs`). Issue #1070, domingo 3/1
10:00 (≥ 7 días tras el Cap de Creus del 27/12; 10:00, la hora de Mikel para
España), `soloManual`, cuenta es,
`assets/marketing/reels/datos/2027-01-03-vacia-rias-baixas.mp4` (14,5 s,
portada 5,3 s).
- La cámara recorre la ría de Vigo (de Vigo a la boca, junto a las Cíes)
  mientras se vacía y sigue por fuera hasta Ons y la ría de Pontevedra;
  norte arriba siempre (con giros se perdía la orientación). Carteles al pasar
  (`desde`): Vigo, boca del río Lagares → lubina (rios.json); frente a las
  Cíes, a 100 m, veril → besugo (rejilla EMODnet); Illa de Ons, orilla de
  roca → maragota y sargo (orilla del spot `ons` en tipo-fondo.json + regla
  `orilla_roca_espuma`); Sanxenxo, fondo de arena → rodaballo (77 %/71 % de
  arena a 500 m/1 km en tipo-fondo.json). EMODnet Seabed Habitats y Overpass
  no contestaban: sin «roca» en las Cíes (el spot `cies` de tipo-fondo.json
  está en el puerto de Vigo: corregir si se rehace).
- Preferencias de Mikel (24/12): la entrada de los carteles a 1,6x con
  rebote la hace grabar-reel.mjs para todos los reels de pesca; por zona,
  `pastillaTop` (la pastilla dentro de la banda del gancho, sin tapar mapa ni
  carteles) y `ganchoBr`/`resumenBr` para partir las líneas.
- Aviso del Parque Nacional de las Islas Atlánticas en el texto.
- Música (24/12, Mikel aprobó el vídeo tal cual): estilo B de ACE-Step
  generada con `musica-reel.yml` (rama de la PR #1071, ánimo `vacia`) y
  puesta en el MP4 con ffmpeg sin tocar el vídeo (`-c:v copy`, mismo flujo
  de vídeo byte a byte; fundido de 0,9 s al final); aviso de IA en el texto.

## Reel «Con agua turbia, ¿qué especies entran?» (2026-12-24, semana del 28/12)

Evergreen de «dónde/cómo buscar» con lo que hace el índice con la turbidez,
desde costa. `scripts/marketing/reel-especie-es/agua_turbia.py` (sin IA) →
`assets/marketing/reels/2027-01-01-agua-turbia.mp4` + hoja. Issue #1074,
viernes 1/1 10:00, `soloManual`, cuenta es. 15 s a 30 fps, portada 1 s.
- Respuesta en el fotograma 0 (ALGO TURBIA: suben lubina y sargo, bajan
  sepia y calamar); el marcador de un medidor clara→muy turbia pasa a AGUA
  CLARA (4,6 s: suben los que cazan a vista) y MUY TURBIA (8,4 s: bajan
  todas); seis fichas con flecha; la que cambia entra a 1,6x con rebote
  (`entrada()`). **v2 (24/12, Mikel: «en verde no queda bien»)**: detrás, la marea
  entrando contra una roca en Aughacasla (Kerry), «Rocks-1350018», Maoileann,
  CC BY-SA 4.0, Commons (`commons-marea-dingle-orilla`), a pantalla completa;
  paleta de la marca (azul marino, ocre, blanco), el agua en tonos naturales
  (azul claro, arena, marrón) y flechas ocre (sube) / blancas; sin verde
  (lo comprueba el test). Música estilo B de ACE-Step (`musica-reel.yml`,
  rama de la PR #1071) montada con ffmpeg; aviso de IA en el texto.
- Flecha = signo de `reglas.turbidez.preferencia` de cada ficha (las seis de
  España que la tienen); `test/reel-agua-turbia.test.js` lo comprueba.
- Pastillas abajo en la banda navy, solo texto.

## «Vacía el mar» del Cap de Creus con pesca (2026-12-23, Mikel lo aprobó el 23/12)

Primer «Vacía el mar» del Mediterráneo (los reels mediterráneos se quedaban en
23-64 reproducciones; los «vacía», 14-40k) mezclado con pesca. Regla de Mikel:
**«el que lo ve debe saber desde el segundo 1 lo que viene; normalmente no
esperan hasta el final»**: la promesa entera en el fotograma 0 y las etiquetas
de pesca saliendo MIENTRAS se vacía, nada guardado para el final.

- **Zona y página** `cap-de-creus` (`/vacia-el-mar/cap-de-creus`): región
  `scripts/marketing/reel-fondo/regiones/cap-de-creus.json` (EMODnet DTM 2024 +
  Copernicus DEM; PNOA y, lo que pasa de la frontera hacia Cerbère, IGN
  Francia: el WMS del PNOA da 500 con una caja que cruza la frontera y
  `fotos.py` ahora la deja en blanco para que la rellene la siguiente
  fuente). Sin fotos finas (el reel no baja a ningún puerto). Cifras de los
  datos (test): −300 m a 4 km del faro del cabo, cañón a más de 1.300 m.
- **Reel con pesca**: `scripts/vacia-el-mar/pesca.mjs` (`REELS_PESCA`: gancho,
  etiquetas, cámara, tiempos), `grabar-reel.mjs <zona> mudo.mp4 --pesca` y
  `montar-reel-pesca.mjs <zona> mudo.mp4 reel.mp4 [--semilla n]`. Aparte de
  `ZONAS_REEL`/`montar-reel.mjs` a propósito: el robot no lo coge. 13,5 s, norte
  arriba, sin recorte (el fotograma 0 ya tiene el mar a −20 m y la primera
  etiqueta): gancho «Vaciamos el mar en el Cap de Creus: dónde buscar los
  peces» (texto exacto; «dónde buscar», no «dónde se esconden») + «según
  nuestros datos» de 0 a 6,5 s, desde 280 px (dentro del recorte 3:4 de la
  cuadrícula del perfil); pastilla «Mándaselo a quien pesca contigo» de 2 a
  5 s; resumen «Lubina, dorada, sepia, cabracho y besugo» de 6,5 a 11,5 s;
  relieve vacío de 7 a 13,5 s siempre en movimiento (cámara Catmull-Rom, nunca
  se para); cierre de 2 s «Mira cuándo hay buena mar en tu spot · Enlace en la
  bio» con velo ENCIMA del relieve que sigue moviéndose. Portada a 6 s.
- **Etiquetas de pesca, solo de nuestros datos** (`fuente` en cada una; el
  test comprueba cota, cifra redondeada a la decena, orden y especie):
  boca del río Muga (`rios.json`) → lubina (hábitat «desembocaduras»);
  Cadaqués a 20 m, posidonia (EUSeaMap 2025 MB252) → dorada y sepia (regla
  `posidonia_cerca`); roca a 130 m en la cabecera del cañón (EUSeaMap,
  MD151) → cabracho (sustrato roca, «Cap de Creus» en su hábitat); pared del
  cañón a 480 m → besugo («veriles y cañones submarinos»). Descartado: el dentón (sin hábitat en su ficha); el sargo, en la v2. En el
  texto, aviso del Parc Natural (zonas con limitaciones a la pesca).
- Pieza: Issue #1050, domingo 27/12 19:00, `soloManual`, cuenta es,
  `assets/marketing/reels/datos/2026-12-27-vacia-cap-de-creus.mp4` (v2: 14,5 s,
  portada 5,3 s; música con `musica.py --reel` como montar-reel.mjs: ACE-Step
  se quedó sin memoria en la sesión (VAE, ~14,5 GB) y salió la sintetizada,
  semilla 11), en el registro del robot como
  `vacia` (cuenta para los 7 días entre «vacía»).
- **v2 (23/12, Mikel: «Iría por el cañón y, entonces, aparecerían los
  carteles de especies» y «sargo»)**: 14,5 s. Vaciado en 0-4 s de Roses a
  Cadaqués; luego la cámara baja a la cabecera y recorre el cañón mar adentro
  por su eje, mirando hacia donde va (rumbo al este, alto: plataforma a los
  lados), y cada cartel sale al pasar por su sitio (`desde`): lubina 0 s,
  dorada y sepia 1,2 s, **sargo** 2,8 s, cabracho 4 s, besugo 7,4 s. Cierre
  12,5-14,5 s; portada 5,3 s. Sargo: «Cap de Creus, a 20 m: roca», sobre la
  orilla de acantilado del faro en OpenStreetMap (natural=cliff, vías
  189139154 y 589514854; Overpass de maps.mail.ru, la de overpass-api.de no
  contestaba), regla `orilla_roca_espuma` y sustrato roca del sargo; cota
  EMODnet (−16 m) a 300 m del acantilado.
- **v4 (24/12, storyboard de Mikel: «una imagen más elevada, mostrando
  nombres de pueblos… se vacía el mar con una visión más aérea, después
  recorremos el cañón con los nombres de los peces, salimos, volvemos a un
  pueblo y, desde arriba, "vuelve el mar" al estilo del de Euskadi», y «puede
  durar algo más»)**: 33 s. 0-8 s alto (de Empuriabrava a Llançà), norte arriba,
  los pueblos entran uno a uno (`carteles` tipo `pueblo`, de
  `pueblos-costa.json`, GeoNames CC BY 4.0 + © OpenStreetMap; Roses con
  «Costa Brava · Girona») y el mar se vacía; 8-22,4 s baja a Roses y recorre
  costa y cañón con los carteles de peces y el del cañón; 22,4-26,6 s sube y
  vuelve a Cadaqués; 26,6-31 s desde arriba «…y vuelve el mar» (`llenar`,
  `vuelve`; el texto del reel vasco); cierre 31-33 s. Portada 6,6 s (alto,
  pueblos, mar casi vacío y gancho). Música B1 (estilo suave por defecto) de
  35 s. Las etiquetas escondidas a mano en la grabación (`visibility`) ya no
  ocupan sitio en el reparto de la página (`vacia-el-mar.js`).
- **Lanzamiento (24/12, Mikel: «sí… incluye todas las mejoras»)**: v4 con la
  música B1 en producción; domingo 27/12 a las 10:00 (todos los reels de
  España a las 10:00). Texto: «Mándaselo…» justo tras el gancho; en
  Instagram «📊 Mira hoy el índice del sargo en la Costa Brava: enlace en la
  bio · costaviva.org/ig/sargo/costa-brava»; en Facebook el enlace largo a
  /empieza con utm_source=facebook. `zona=costa-brava` es ahora una zona
  propia (`ZONAS_PROPIAS` de functions/_lib/seo/hoy-especie.js: Roses y
  Blanes, «Sargo hoy · Costa Brava»); antes era alias de todo el
  Mediterráneo y la página caía en Valencia. Historia con enlace para el
  domingo: imagen del alto con los pueblos, hueco abajo para la pegatina.
- **Cartel del cañón (24/12, Mikel: «otro cartel en otro color con el nombre
  del cañón»)**: `carteles` de `pesca.mjs` (etiquetas del reel que no son de
  pesca; `tipo` = clase CSS): «Cañón de Cap de Creus · baja a más de 1.300 m»
  en arena/ámbar (#F2C46D, letras oscuras) sobre el eje (−636 m), desde 3,4 s,
  antes de los carteles de lo hondo; entra igual (×1,6 y rebote) pero crece
  hacia abajo (arriba está el gancho). La etiqueta de la página con el mismo
  nombre se oculta en el reel.
- **v3 (23/12, Mikel: «los carteles deben hacer algo para que se vean» y la
  pastilla «no deja ver»)**: cada cartel entra a ×1,6 y se encoge con rebote
  a su tamaño en 0,45 s, con el punto latiendo (`grabar-reel.mjs --pesca`,
  propiedad CSS `scale`), letras de 21 px con borde ocre y ningún cartel en
  el 20 % de abajo; la pastilla, de 2 a 5 s, abajo justo encima del
  contador (top 1530 px, dentro del 3:4).
  Música de ACE-Step (Mikel, 23/12) generada en Actions con
  `.github/workflows/musica-reel.yml` (a mano: reel, segundos, ánimo,
  cierre; artefacto con el WAV, el informe y musica-usada.json; en la sesión
  ACE-Step se quedaba sin memoria) y remezclada sin regrabar el vídeo con
  `montar-reel-pesca.mjs … --musica pista.wav`; aviso «Música generada con
  IA (ACE-Step)» en el texto.
  Desde el 24/12 con la pista del estilo B (Mikel la eligió): intento 0
  (semilla 921266522), más grave y menos brillante que el intento 1
  (centroide 570 Hz frente a 1.740, planitud 2-8 kHz 0,36 frente a 0,62:
  menos «metálica»).

## Reel NZ del kingfish: «Where do kingfish hunt?» (2026-12-24, @costaviva.nz)

`scripts/marketing/reel-especie-nz/kingfish.py` (sin IA; importa el mapa
GEBCO, las letras y la pastilla de `kahawai.py`) →
`assets/marketing/reels/2027-01-02-kingfish-nz.mp4` + hoja. Formato del
snapper (10/12). Kingfish porque /en/species/nz-kingfish ya sale en Google en
posición ~9 («haku kingfish») y «kingfish fishing» tiene pico en enero
(palabras-nz.json). 15,2 s:
- 0-5,2 s: «Where do kingfish hunt?» / «Haku · shallow bays to 200 m deep»
  desde el fotograma 0 **dentro de la zona segura 3:4** (texto desde y=250;
  banda del gancho hasta y=560) y la franja 0-200 m de GEBCO rellenándose con
  contador; pastilla «Send this to your fishing mate» de 0,9 a 5 s, solo
  texto (el móvil dibujado de kahawai.py parecía un carácter roto «▯→»).
- 5,2-9,4 s: vuelo al Hauraki Gulf, «They hunt in schools» / «Open coast and
  shallow bays» con un banco de kingfish **dibujado** (decoración, no son
  posiciones) y, desde 6,6 s, la pregunta «Bay or open coast? Tell us in the
  comments» con una flecha que bota.
- 9,4-13,4 s: foto de la ficha, con Ken Burns marcado (1,5x→2,1x y paneo de
  la cola a la cabeza; la primera versión casi no se movía) (Nholtzha, CC BY-SA 3.0, recortada sin el
  logotipo de la chaqueta; sin caras): «Size & bag limits? Set per MPI
  fishing area, and they change. Check the NZ Fishing Rules app». Sin cifras,
  como la ficha.
- 13,4-15,2 s: cierre «Link in bio» con el botón latiendo (algo se mueve en
  todos los fotogramas).
- **Carteles con «pop»** (24/12, Mikel: «los carteles deben hacer algo para
  que se vean»): cada cartel o texto que aparece entra a 1,6x y se encoge con
  un rebote suave en 0,4 s (`pop`/`texto_pop`, también en `kahawai.py`); el
  título y el dato del fotograma 0 (portada) van quietos y legibles. La
  pastilla «Send this to your fishing mate» va abajo (y=1545, encima de los
  créditos), sin tapar costa ni peces. Puente y cierre llevan dos líneas de
  olas que avanzan: ningún fotograma igual al anterior (kingfish y kahawai,
  comprobado con diferencias entre fotogramas > 0).
Datos: solo la ficha `nz-kingfish` (MPI KIN 3 2024: Haku, semipelágico, hasta
~200 m y bahías someras, en bancos). Solo sale a mano (`soloManual`).

## Reel «¿Pleamar o bajamar para la lubina?» (2026-12-24, semana del 28/12)

Respuesta de NUESTRO índice: «Marea subiendo, según nuestro índice».
`scripts/marketing/reel-especie-es/lubina_marea.py` (sin IA, perenne) →
`assets/marketing/reels/2026-12-29-lubina-marea.mp4` + hoja. Issue #1058,
martes 29/12 10:00, `soloManual`, cuenta es. **13,8 s a 25 fps**.
- **v2 (24/12, Mikel: «no me gusta ni la música ni las imágenes… limpias,
  evocadoras»)**: a pantalla completa, la marea entrando y cubriendo una
  roca en Aughacasla (Kerry): «Rock-1013994, Dingle Peninsula», Maoileann,
  CC BY-SA 4.0, Commons (`clips/especies/commons-marea-dingle.*`; 50 fps del
  original → 25 tomando uno de cada dos: velocidad real). Pocas letras y
  grandes con sombra suave, banda oscura arriba (para `revision.mjs`) que se
  funde con el cielo; curva de marea fina abajo con el punto y, encima, la
  barra «Índice de lubina» de 0 a 100 con la fase y el número grande
  (SUBIENDO 62 / PLEAMAR 48 / BAJANDO 56 / BAJAMAR 48 /100 = 50 + el efecto
  de la marea; raya en 50; «Solo el efecto de la marea, según nuestro
  índice»; Mikel, 24/12: que se entienda qué era «+12»), que crece o baja con
  rebote y entra a 1,6x; pastillas abajo, solo texto; crédito pequeño abajo. Portada 3 s.
- Música estilo B de ACE-Step, generada con `musica-reel.yml` (en la rama
  `claude/musica-b`, PR #1071) y montada encima del vídeo con ffmpeg
  (fundido de 0,9 s al final); aviso de música con IA en el texto. Agudos
  por encima de 6 kHz: 0,1 % de la energía (la sintetizada, 0,9 %).
- Puntos: ficha `lubina` (`reglas.marea`: peso_lo 0,48; subiendo 1, bajando
  0,5, repunte −0,2) con P = 100·σ(Σ) y solo la marea; `test/reel-lubina-marea.test.js`.

## Reel del sargo en invierno: curiosidad de especie (2026-12-23, Mikel: «una de sargos en invierno al estilo de Fito»)

Formato de los Shorts de especie que más funcionan en la competencia (dato
sorprendente con el nombre en MAYÚSCULAS; los suyos de anuncio de la app se
quedan en 5-7k). `scripts/marketing/reel-especie-es/sargo.py` (sin IA,
perenne: sin fechas ni días) → `assets/marketing/reels/2026-12-28-sargo.mp4`
+ hoja. **13,4 s** (Mikel: «reduce seg si no hacen falta», cada tramo al
mínimo de la regla de lectura, 0,3 s por palabra; luego «3 segundos más el
mapa»):
- 0-4,4 s: «SARGO: algunos machos acaban siendo hembras» sobre **vídeo real**
  de sargos («Diplodus sargus.ogv», EsMynt / Cambrils Club Natació, CC BY-SA
  4.0, Wikimedia Commons; recorte en `scripts/marketing/clips/especies/` con su
  `.licencia.json`, fuera de `stock/` para que no entre en la rotación de los
  robots). Clip de 0,07 a 4,47 s del original a velocidad real, con
  acercamiento lento encima (Mikel: «que no se pare la imagen del sargo en
  ningún momento»): el tramo de 4,5 a 7,5 s del original va a cámara lenta y
  parecía en pausa, no se usa; nunca estirar el clip repitiendo fotogramas.
  «Es hermafrodita: parte de los machos se transforman en hembras al
  crecer» (0,4 s) / «Por eso, entre los sargos grandes dominan las hembras»
  (1,6 s). Pastilla «Mándaselo a quien pesca contigo» de 0,6 a 4,1 s.
- 4,4-11,6 s: **mapa de España con norte y Mediterráneo a la vez** (denso a
  propósito, «eso puede generar necesidad de verlo dos veces»), **siempre en
  movimiento** (Mikel: «parecía que se quedaba en pausa»): acercamiento
  continuo, mar con estelas, costas que laten (ocre la atlántica, turquesa la
  mediterránea), chispas de espuma y sargos dibujados nadando (decoración, no
  spots). Las cajas entran con rebote y sus líneas una a una en ~3 s y todo junto
  4,2 s más; antes, «Cebo: gusana · lapa · mejillón · cangrejo» (campo `cebos` de la ficha, sin
  separación por región) y, 0,5 s después, la pastilla «¿Qué cebo os va
  mejor?» con una flecha hacia los comentarios (Mikel). Costa de `assets/datos/tierra/es.geojson` (OSM, ODbL).
  Todo sale de las reglas del índice para el sargo; la ÚNICA diferencia por
  región que tiene es la marea (se ignora con menos del 25 % de 2,5 m de
  rango): no se afirma otra. «Bocanas y espigones» se descartó (no está en los
  datos), y los puntos de spots de roca también (17, solo 1 mediterráneo).
- 11,6-13,4 s: cierre «Guárdalo para tu próxima salida · Enlace en la bio».

Fuente de los datos científicos: Mouine et al. 2007, Scientia Marina 71(3)
(CSIC), doi 10.3989/scimar.2007.71n3461 — sargo del **Mediterráneo** (golfo
de Túnez). Nunca FishBase/FAO ni contenido de apps de la competencia como
fuente. Solo sale a mano (`soloManual`).

## Alta con Google primero, también dentro de Instagram (2026-12-22, Mikel: «hazlo hoy»)

Del 12 al 18/12, 33 de 39 altas (85 %) fueron con Google. Tras #989 (email
primero dentro de Instagram), #992 y #977, 3 altas en 4 días con 40-47
visitas de Instagram al día. Además, del 14 al 17/12 la mayoría de las altas
con Google eran «directo» (escribían costaviva.org y caían en el login, con
Google arriba); desde #977 esas visitas van a /empieza. Ahora
/login?alta=1 (la entrada de los nuevos) es: un solo título «Empieza
gratis 14 días», una línea (Premium gratis, sin tarjeta), **«Continuar con
Google» grande arriba**, debajo «o con tu email» con el botón de contorno
«Continuar con mi email» (CAPTCHA igual), las condiciones en **una** línea
(`login.aviso_alta`: términos, privacidad y «puedes oponerte» enlazado a
`/privacidad#estadisticas`, art. 21.4 RGPD; `VERSION_HOJA` 2026-12-22) y
«¿Ya tienes cuenta? Entrar». Sin el botón «Empezar gratis 14 días» de encima
(`#entradaNuevo` ya no existe), sin lista de ventajas y sin cursor en el
email. Igual dentro y fuera de Instagram: dentro, una línea pequeña bajo
Google, en iOS y Android, «¿Problemas con Google? Ábrelo en Safari/Chrome»
(`[data-abrir-navegador]`; nunca se redirige solo). Móvil (≤ 860 px): fondo
liso, el `<video>` se quita antes de bajar. /empieza: la pista bajo la
llamada dice «Entra con Google en un toque, o con tu email» y la ventana del
temporal solo sale con `utm_campaign` que contenga «temporal» (tapaba la
única llamada a quien llegaba de la bio). Google dentro de Instagram: en
iOS funciona pero pide email y contraseña (sin la sesión del móvil); en
Android Google puede contestar `403 disallowed_useragent` (WebView con
«; wv»): para eso está la línea de ayuda. Lo de abajo sobre «email primero»
y el aviso solo en Android queda sustituido.

## Recordatorio a las altas por email sin confirmar (2026-12-22, Mikel: «Si»)

Del 21 al 22/12, 2 de 3 altas fueron por email y ninguna confirmó (nunca
entraron). `/recordar-confirmacion` (`functions/recordar-confirmacion.js`,
lógica y textos en `_lib/recordar-confirmacion.js`), llamado por
`notificar-altas.yml` cada 30 min (pg_cron): a quien se dio de alta **solo
con email** (ni Google ni otra identidad), sin `email_confirmed_at`, sin
haber entrado nunca, ni borrado, anónimo o bloqueado, le manda un enlace
NUEVO (`admin/generate_link` tipo `magiclink`: al abrirlo Supabase confirma
el email y entra por el flujo implicit de /login) por Resend
(`avisos@costaviva.org`), en el idioma de la cuenta: «Te falta un paso para
entrar en Costaviva», con la línea del spam y «si no te registraste tú,
ignora este email».

- **Cuándo**: el primero a las 2 h del alta; el segundo (dice que es el
  último) 22 h o más después del primero; nunca pasados 7 días del alta.
  Como mucho 2.
- **Dónde se apunta**: `app_metadata.recordatorio_confirmacion` (lista de
  fechas) con la API de admin, solo tras confirmar Resend (E8). Sin cambio
  de esquema y nada en el repo público.
- **Apagado**: `RECORDATORIO_CONFIRMACION_ACTIVO=false` en Cloudflare Pages
  (y redeploy); encendido por defecto, al revés que los consejos de la
  prueba, porque Mikel lo pidió en marcha ya. `AUTOMATION_PAUSED=true` para
  el workflow entero. Más de 15 pendientes de golpe: no envía ninguno y sale
  en rojo. Respuesta y log: solo recuentos e ids.
- Test: `test/recordar-confirmacion.test.js`.

## Navegador de dentro de Instagram y llamada blanca (2026-12-19, iPhone de Mikel)

Quien llega de un reel abre costaviva.org en el navegador de Instagram, sin
la sesión de Google del móvil: «Continuar con Google» pide email y
contraseña a mano (30 visitas a /empieza, 4 clics, 0 altas el 19/12).
`assets/js/navegador-app.js` (script clásico en el `<head>` de /empieza y
/login) detecta por el UA Instagram, Facebook (FBAN/FBAV), Messenger,
TikTok, LinkedIn, Snapchat, Pinterest y X, solo en iPhone/iPad y Android, y
marca `<html class="navegador-app navegador-app-ios|android">` antes de
pintar. **Una sola llamada por pantalla** (19/12, Mikel: el aviso «ábrelo en
Safari» y «Prueba Premium» competían, «son complementarias, no vale»): en
/empieza no hay aviso aparte; las dos llamadas (`a[data-cta-app]`, dos
líneas: «Mira tu spot con un toque» / «Te regalamos 14 días de Premium · sin
tarjeta») van a /login?alta=1 y, dentro de una app, abren ESE destino en el
navegador del sistema (con la query de la página —utm, ref, lang— y la
fuente/campaña del primer contacto si faltan) con `x-safari-https://` (iOS
17+) o un intent de Chrome y, si no, uno genérico (Android); debajo,
«📲 Se abrirá en Safari para entrar en 1 toque» (`[data-nota-navegador]`) y
a los 1,5 s, si seguimos aquí, «pulsa ··· arriba → Abrir en el navegador»
junto a esa llamada (`[data-cta-bloque]`). En /login, solo una línea
discreta subrayada (`.aviso-app`, `[data-abrir-navegador]`), no otro botón
que compita con «Empezar gratis». En el alta, el email primero («Solo tu email…») y Google
después con «En Instagram, Google te pedirá la contraseña…».
**El enlace del email vale en otro navegador** (pedido en Instagram,
abierto desde Mail en Safari) porque login.html usa `flowType: "implicit"`
(token en el hash). Con PKCE (`?code=`) fallaría: el `code_verifier` se queda
en el navegador que lo pidió. Ahora va escrito (antes era el valor por
defecto de supabase-js@2 sin fijar); no cambiarlo a pkce.
Contar vistas/aperturas en el embudo necesitaría SQL (lista de `pagina`):
no se hace. La llamada principal de /empieza y «Empezar gratis 14 días» de
/login van en blanco con texto cobalto, destello, halo que respira (1,8 s) y
la línea grande `.cta-linea` que se aviva y se apaga (opacidad 1 → 0,78,
contraste > 5,5:1) de continuo (Mikel: «que se encienda y se apague»;
`.cta-destacada` en costaviva.css, tokens `--cta-destacada`/
`--sobre-cta-destacada`; sin animación con prefers-reduced-motion; nunca más
de 3 destellos por segundo). Tests: `test/navegador-app.test.js`,
`test/navegador/navegador-app.test.mjs` (`CAPTURAS_APP=<carpeta>`).
**Desde el 2026-12-24 /empieza ya no lleva la llamada `a[data-cta-app]`**: el
alta está en la propia página (sección «Página de aterrizaje de los reels»),
con la línea `[data-abrir-navegador]` bajo Google como en /login.

## /empieza: «Hoy en tu zona» antes de pedir la cuenta (2026-12-19)

Los reels dicen «para más datos reales de tu zona, entra en costaviva.org» y
los nuevos van a /empieza (#977): 24-25 visitas al día, 2-3 llegan al alta.
Ahora, bajo el título, una tarjeta gratis y sin cuenta (`#hoyZona`,
`assets/js/hoy-zona.js`, import dinámico tras pintar): ola en la orilla y en
mar abierto, viento, dos próximas mareas y estado del mar (índice de mar de
`assets/js/indice-mar.js`). Datos: `/prevision` precalculada (o
`?region=nz`, con el aviso de LINZ), sin llamadas nuevas; nunca datos de más
de 6 h. Spot (rehecho dos veces el 19/12; **nada por IP**: Mikel, en Bilbao
con el Wi-Fi de casa, vio «¿Estás cerca de Alboraia?» porque la IP de su
operadora sale en Valencia; en España la geolocalización por IP no vale ni
con Wi-Fi; **nunca fingir que un spot de por defecto es el suyo**):
`cv-tabla-centro` (zona de la página 3D o lo elegido aquí) → «Hoy en X»; si
no, «¿Dónde pescas?» con «Elige tu spot y te enseñamos la ola, el viento y
la marea de hoy», «📍 Usar mi ubicación» destacado y el desplegable («Elige
tu spot…»), sin ningún dato hasta que elige. La tarjeta no llama a
`/ubicacion-aproximada` (Nueva Zelanda: zona guardada o GPS, o campaña /
zona horaria con `deNz`). El GPS solo al pulsar (sin límite de km; si el
spot está a >150 km lo dice). Lo elegido (desplegable o GPS) se guarda en
`cv-tabla-centro` con las coordenadas del SPOT (nunca las del GPS),
`origen: "empieza"`: la app abre la tabla ahí tras el alta. Debajo, la
llamada única (ver la sección anterior); sin la frase «¿Quieres verlo hora a
hora…?», que repetía el botón. Contar la
tarjeta como paso del embudo necesitaría SQL (lista de `pagina`): no se
hace. Tests: `test/hoy-zona.test.js`, `test/navegador/empieza.test.mjs`
(`CAPTURA_EMPIEZA=<png>`, `CAPTURA_EMPIEZA_ELIGE=<png>`).

## Embudo de los reels de «Vacía el mar» y contador de altas (2026-12-18, Mikel: «haz todo»)

Datos: el reel de Cantabria hizo 8.190 reproducciones, 16 visitas a /empieza
y 2 altas (17/12); el de la costa vasca, 47 y 14. Las páginas 3D no salían en
`visitas_publicas` y `paso_alta_ok` marcaba 0 el 16 y el 17/12 con 5 y 2
altas.

- **Llamada al alta en cada página 3D** (`functions/_lib/vacia-el-mar.js`,
  textos `cta*` de `TEXTOS_ES/EN/PT`; `assets/js/vacia-el-mar-cta.js`): fija
  bajo los mandos (`#cta-alta`, también sin JS ni WebGL) y una tarjeta
  compacta abajo (`#cta-flota`) tras vaciar o llenar el mar (evento
  `vacia:nivel` de vacia-el-mar.js) o a los 15 s a la vista; ✕/Escape la
  cierran para la pestaña (`cv-vacia-cta-cerrada`), nunca en pantalla
  completa ni con `?grabar=1`. Enlace `hrefAlta(p)`: `/empieza[?lang=en|pt]
  &utm_source=vacia&utm_campaign=<campanaVacia>`: `vacia-<zona>`,
  `vacia-nz-<zona>` (inglés = NZ: /empieza pone NZD con cualquier campaña
  `…-nz-…`) o `vacia-pt-<zona>`. La página guarda el primer contacto (fuente
  real o «directo» + la campaña de la zona) y, al pulsar, el pueblo de la
  zona (`centro` de `PAGINAS_VACIA`) en `cv-tabla-centro` si no había: la
  bienvenida del alta y la tabla empiezan ahí (no hay forma de preseleccionar
  un spot a través del alta). Test: `test/vacia-el-mar.test.js` y
  `test/navegador/vacia-cta.test.mjs` (`CAPTURA_VACIA_CTA=<png>`).
- **Contador**: `paginaContada` devuelve `vacia` para las tres rutas (el
  middleware les pone visita.js). El clic en su llamada (`paso_cta`, campaña
  de la zona) y la visita a /empieza (fuente `otro` por utm_source=vacia,
  campaña de la zona) ya cuentan sin SQL. La visita a la página 3D (`vacia`,
  campaña del utm o la de la zona) necesita la migración
  `20261218120000_visitas_vacia.sql` (PR aparte, pendiente del sí de Mikel);
  hasta entonces la función la ignora.
- **Alta completada = `paso_alta_enlace`**, por email o con Google, desde un
  solo sitio (`contarAltaHecha` de login.html, una vez por cuenta y navegador:
  `costaviva.altaContada`). `paso_alta_ok` es solo «email del alta enviado»
  desde #898 (14/12): con altas solo de Google marca 0 y no está roto. El
  email del informe (`functions/_lib/embudo.js`) lee además de
  `visitas_publicas` (service_role, sin SQL) google, enlace y todo lo
  `vacia-…`; mide las altas sobre la completada, avisa con ⚠️ si hay altas y
  la completada está a 0, y saca la tabla «Vacía el mar».
- **Cierre de los reels**: «Mira cuándo hay buena mar en tu spot · 14 días
  gratis · costaviva.org» (es/en/pt) en `rotulos()` de guiones.mjs +
  montar-reel.mjs, y `cierre()`/`CIERRE_CTA` de reels-datos/formatos/textos.mjs
  (sst, corrientes, temporal sin aviso y los formatos nuevos). El cierre de
  aviso de temporal («quédate en casa») no cambia. Lo ya grabado no se toca.
  **Desde el 2026-12-23 (Mikel) la llamada grande es «Enlace en la bio»**
  («Link in bio», «Link na bio»), con costaviva.org y «14 días gratis, sin
  tarjeta» debajo: `CIERRE_CTA` (reels-datos, también lubina y fondo),
  `cierre` de guiones.mjs (vacía el mar), la pastilla de
  `plantillas/reel-peces.html` y `reel-lista.html` y la `cta` larga de
  reel-acierto.mjs. El reel de especies de NZ (`reel-especie-nz/kahawai.py`)
  ya decía «Link in bio». Test en `test/reels-datos.test.js`.
- Leer el embudo: `select dia, pagina, fuente, campana, visitas from
  visitas_publicas where pagina = 'vacia' or campana like 'vacia-%' order by
  dia desc` (visita 3D → paso_cta → empieza → pasos del alta con su campaña).

## Menos letra: lo secundario, plegado (2026-12-17, Mikel: «hay mucha letra», «utilizar muchas ⓘ»)

Regla: lo que no hace falta para decidir si se sale a pescar va plegado
(`<details>` nativo cerrado o ⓘ), nunca borrado. El texto legal sigue en el
DOM. **Siempre visibles**: el aviso «not official» de LINZ, los ⛔ de
reservas marinas y zonas sin pesca, y el sello de licencia obligatoria.

- **Paso 1, «ⓒ Fuentes»**: las atribuciones de la ficha del spot
  (`#panelFuentes`: boyas + `.atribucion-meteo`), la hoja hora a hora
  (`#hpFuentes`) y /tabla (lista `#listaFuentes`; detalle, dentro de
  `#detallePie`, que se repinta respetando si estaba abierto) van en
  `<details class="fuentes"><summary data-i18n="creditos.boton">ⓒ Fuentes`.
  Estilo común en `costaviva.css` (resumen de 44 px). meteo.js sigue
  reescribiendo `.atribucion-meteo` dentro. La línea «Boyas: Puertos del
  Estado» (`#panelAtribBoyas`) se esconde en spots de NZ. Tests:
  `test/creditos-mapa.test.js` y `test/navegador/tabla.test.mjs`.
- **Paso 2, normas y tallas en la ficha del mapa**: la normativa de la
  modalidad va en `<details id="modNormativaBox">` cerrado con resumen
  «⚖ Normas · <jurisdicción> (n)» (`mapa.norma.resumen`, nombres en
  `mapa.norma.j.<es_pv...>`; la más concreta de las normas que salen). En NZ
  sin normas verificadas, el enlace de MPI del área en vez de «Sin normativa
  verificada». Chips con ⓘ (`chipInfo()` de index.html, `<details
  class="chip-info">`, resumen de 44 px): talla «📏 20 cm ⓘ» (dentro ámbito,
  nota, norma con enlace, fecha, veda del año y «manda la norma publicada»),
  NZ «📏 Tallas y cupos (MPI) ⓘ» (enlace, app y rāhui), freza «🥚 En freza ·
  devuélvelo ⓘ». La veda activa sigue en rojo y a la vista. El rāhui de la
  caja NZ de arriba, en «Rāhui ⓘ». `#vaNotaReglas` ya no va al pie de la
  ventana: está dentro del ⓘ del índice de pesca y solo se rellena en
  embarcación y submarina (en costa repetía la explicación). Tests:
  `test/menos-texto.test.js` (en tests.yml) y `test/navegador/tabla.test.mjs`.
- **Paso 3, ⓘ común** (`assets/js/info-pop.js`, script clásico que cargan
  index.html y tabla.html justo detrás de i18n.js): `InfoPop.boton(clave,
  { titulo, etiqueta })` da `<button type="button" class="info"
  data-info="clave" aria-expanded aria-controls="infoPop" aria-label>`; un
  solo globo `#infoPop` (se crea al abrir), listeners delegados. Contenido:
  `<template data-info-para="clave">` (inerte; se clona y se traduce con
  `I18n.aplicar`, así que dentro vale `data-i18n`; el JS la rellena con
  `InfoPop.poner(clave, texto|nodos)`) o, si no hay, el texto de la clave de
  i18n. Cerrado por defecto; tocar abre/cierra, tocar fuera o Escape cierra
  (Escape no cierra la ficha ni la hoja); ratón y Tab también abren. Icono
  de 24 px con zona táctil de 44 px (`::after`). No guarda nada. Sustituye
  al globo de las filas de /tabla (antes `.info-var`/`#infoVariable`) y a
  los toggles `infoIndiceMarBtn`/`infoIndicePescaBtn` del mapa. Ficha del
  mapa, ahora en ⓘ: coordenadas (junto al nombre), descripción de la
  modalidad y «Se cambia con 🪨 🚤 🤿», nota de la ola (orilla / mar
  abierto / cámara: `#panelOlaNota` sigue en el DOM, oculto), el porqué de
  la presión (a la vista solo «→ estable»), fuente de los cebos y el porqué
  de las mejores ventanas (las horas y el ⚠ de ola, a la vista).
  «actualizado…» del índice de mar solo si caducó (la cabecera ya lo dice).
  Los motivos de la ventana de actividad no se repiten si son los del
  índice de pesca (misma hora, especie y spot: `vaEstado.indiceAhora`).
  Cámara caída o que no carga: «📷 No disponible ahora ⓘ»
  (`htmlCamaraNoDisponible`). Helpers en index.html: `infoConTexto`,
  `infoConHtml`, `botonInfoMapa`.
- **Paso 4, detalle de /tabla**: fuera `tabla.info_spot_estimado` («Hoy no
  hay boya, cámara ni radar…», chocaba con «📷 cámara en vivo»; la clave se
  queda en los diccionarios); `.hoja-info:empty` se esconde. NZ: el enlace
  de MPI del área una vez, al pie de «Qué se pesca» (antes bajo cada
  especie). La ayuda de las especies y «Tallas y vedas oficiales…», en la ⓘ
  `tabla.ficha.ayuda`. Licencia: sello «🪪 Licencia obligatoria» a la vista
  (y 🪪 en el resumen del bloque, para verlo plegado) con el texto y los
  enlaces (DGRM, «Dónde se saca») en la ⓘ `tabla.ficha.licencia_info`
  (`infoHtml` de tabla-vista.js). «Sin dato aquí: …» ya no se pinta (sigue en
  `data-sin-dato` de la tabla). `tabla.pie_pasado` pasa del pie a la ventana
  «Qué significan los colores»; la leyenda compacta se queda.
- **Paso 5, hoja hora a hora**: `hoja.pie` («Desliza a la derecha…,
  orientativo, «Medido»…») en la ⓘ `#hpInfoPie` junto a «Hora a hora»;
  `hoja.corr_boya` en la ⓘ de la insignia «⚓ ajustada con boya»
  (`hoja.corr_boya_corta`); ⓘ en cada fila con `htmlTabla(..., { botonInfo })`
  de hoja-prevision.js (`INFO_FILAS`: los textos `tabla.info.<id>` de /tabla;
  sin `botonInfo`, sin ⓘ, como en los tests de node).
- **Paso 6, «¿Salgo?» arriba de la ficha del mapa** (`<section id="panelSalgo">`,
  `pintarSalgo(s)` al final de `abrirPanel`): fila con el índice de mar
  (`#panelIndice` + palabra de la leyenda, `data-nivel` colorea; ⓘ
  `#infoIndiceMarBtn`) y el de pesca (`#salgoPescaNum` + especie, lo rellena
  `pinta()` de `pintarIndicePesca`; oculto sin Premium); 4 baldosas 🌊 ola
  (rango · periodo · rumbo, «🏖 orilla» si `olaEnOrillaSpot`), 💨 viento
  (+ rachas de la hora, `wind_gusts_10m` en `datosHorariosSpot`, solo con
  dato), 〰 marea (altura ↑/↓ · próxima pleamar/bajamar), 🌡 agua; línea ☁ 🌧
  ⏲ 🧭 (`datoLineaSalgo`, nombre para lector de pantalla). Debajo, el aviso
  de LINZ / cita de PdE (`#panelMareaFuente`, a la vista), «📋 Hora a hora»
  y las webcams. ⛔ reservas, normativa NZ y avisos del agua van justo
  detrás, a la vista; las tarjetas de antes (ola real, marea medida, coef.,
  presión…) en `<details id="panelMasDatos">` cerrado. La caja grande del
  índice de mar ya no existe. Tests: `test/salgo.test.js` (tests.yml) y
  `test/navegador/tabla.test.mjs` (390 px sin desbordar).

## Aviso de temporal QUITADO (2026-12-24, Mikel: «Tienes que quitar el aviso de temporal!!!!!»)

La ventana al entrar ya no se carga en el mapa, /tabla ni /empieza (se quitó el
`<script>` y el `import()`; `test/navegador/aviso-temporal.test.mjs` falla si
vuelve). El robot `aviso-temporal.yml` está desactivado en Actions. El código
(`aviso-temporal.js`, `aviso-temporal-popup.js`, email) se queda por si algún
día se recupera, pero no volver a ponerlo sin que Mikel lo pida. Encaja con su
regla: la gente quiere pesca, no avisos.

## Aviso de temporal: ventana al entrar y email (2026-12-17, Mikel: «el sábado hay prevista una borrasca enorme… que saliera un cartel avisando del fuerte temporal»)

Sin IA ni APIs de pago. Se enciende solo cuando nuestra previsión pasa los
umbrales y se apaga cuando el temporal ha pasado.

- **Robot** `aviso-temporal.yml` (cada 3 h, `41 */3 * * *`):
  `scripts/temporal/calcular-aviso.mjs` pide a `costaviva.org/meteo/marine`
  (ola y periodo, punto de mar abierto) y `/meteo/forecast` (rachas, punto de
  costa) para las 19 zonas de `ZONAS` de `assets/js/aviso-temporal.js`
  (España atlántica, cantábrica, mediterránea, Baleares, Canarias y
  Portugal; sin NZ), las próximas 96 h. Temporal = ola ≥ 4 m (≥ 3 m en el
  Mediterráneo, los umbrales del reel «temporal») o racha ≥ 80 km/h.
  Colores: naranja ≥ 4 m / 80 km/h, rojo ≥ 6 m / 100 km/h, morado ≥ 8 m.
  Publica `fuentes-gratuitas/avisos/temporal.json` (unos KB; `activo:false`
  sin temporal) con `subir-storage.mjs`; la app lo lee en
  `/fg/avisos/temporal.json`. El `id` (`temporal-AAAA-MM-DD`) se mantiene
  mientras dura el mismo temporal (24 h de margen si desaparece una
  pasada). «Lo peor»: horas alrededor del pico con ≥ 85 % del máximo, en
  las zonas con ≥ 75 % del temporal más fuerte, donde coinciden al menos
  la mitad. Cada zona lleva sus spots (`SPOTS_ES`, el más cercano) y uno
  representativo. Rojo y sin publicar si fallan más de la mitad de las zonas.
- **Ventana** (`assets/js/aviso-temporal-popup.js` + `assets/css/aviso-temporal.css`,
  en index.html, tabla.html y empieza.html): tarjeta oscura con olas CSS
  (quietas con `prefers-reduced-motion`), `role=dialog`, foco en
  «Entendido», Escape cierra. Una vez por temporal (`localStorage`
  `cv-aviso-temporal`, en la política de cookies). Espera a que se vayan la
  pantalla de inicio y la bienvenida. Sus favoritos (`spots_favoritos`)
  primero con ★ y sus cifras. «Ver cómo llega, hora a hora» abre la ficha
  del spot de su zona (`/?spot=`; sin sesión, `/spots/<slug>`); WhatsApp con
  `costaviva.org/empieza?utm_…campaign=temporal`. Pie con AEMET / IPMA. JSON
  de más de 12 h: no sale.
- **Textos**: la copia en español es de Mikel; es/en/pt en `TEXTOS` de
  `aviso-temporal.js`, los mismos en la ventana y en el email (no en
  assets/i18n: el email no puede leerlos).
- **Email** «🌊 Temporal este fin de semana: mejor en tierra»
  (`functions/avisar-temporal.js`, `_lib/aviso-temporal-email.js`, HTML en
  tablas con estilos en línea + texto plano). **Apagado**: interruptor
  `AVISO_TEMPORAL_ACTIVO=true` (Cloudflare Pages Production + redeploy),
  migración **sin aplicar** `20261217190000_aviso_temporal.sql` (4 columnas
  en `perfiles` y 4 funciones solo service_role; sin tablas ni policies).
  A quién: cuentas con acceso (prueba de 14 días, suscripción activa,
  acceso permanente, invitación vigente, admin), email confirmado, sin baja.
  Solo con temporal fuerte (`AVISO_TEMPORAL_NIVEL_MIN`, «rojo» por
  defecto) y con lo peor aún por llegar. Uno por temporal y persona
  (reserva antes de enviar, se anula si Resend falla), guarda de volumen
  (`AVISO_TEMPORAL_LIMITE`, 300), lotes de 15 (subrequests de Pages). Baja
  en un clic `/baja-temporal?t=` + `List-Unsubscribe`.
- **Workflow `email-temporal.yml`, solo a mano**: modo `prueba` = UN email
  a la dirección del input (no toca usuarios ni la base de datos; vale con
  el interruptor apagado); modo `enviar` = a los usuarios, escribiendo
  «enviar». Mikel aprueba cada envío; no tiene cron.
- Pruebas: `test/aviso-temporal.test.js` (tests.yml) y
  `test/navegador/aviso-temporal.test.mjs`.

## Grabador del temporal (2026-12-17, TEMPORAL: borrar después del 21/12)

Para el reel del lunes 21/12 «previsión frente a realidad». Sin IA, sin APIs
de pago, sin secretos. `grabador-temporal.yml` (cron cada hora + a mano,
`concurrency` sin cancelar) corre `scripts/temporal/grabador/bucle.sh`: una
pasada por franja de 30 min durante ~5 h 20 min por job (los `schedule:`
de GitHub no son fiables y pg_cron pediría migración); desde el
2026-12-22 00:00 UTC no hace nada. Cada pasada, en
`datos-robots/temporal-2026-12/` (commit «Grabador del temporal [skip ci]»):
`boyas.jsonl` (Copernicus In Situ vía `grabador/boyas.py`, que reutiliza
`boyas-copernicus.py`: Hs, Hmax `VZMX`, Tp, Tm02, dirección, viento,
racha, presión, corriente; más Nazaré de /prevision), `estaciones.jsonl`
(AEMET de /prevision), `prevision-en-boyas.jsonl` (nuestra /meteo en cada
boya a esa hora), `previsiones/<AAAA-MM-DDTHH>Z.json` (previsión completa
hasta el 22/12 cada 6 h; la primera es «lo que predijimos»),
`fotogramas.jsonl` y `pasadas.jsonl`. Fotogramas (640 px) de 6 cámaras
(`CAMARAS_GRABADOR` en `grabador/lib.mjs`, con dueño y condiciones): SOLO
en el artefacto privado `fotogramas-temporal-<run>` (14 días), nunca en el
repo ni en redes sin permiso del dueño. Copernicus guarda ~30 días en
`latest/` y además `monthly/`: las boyas se pueden volver a bajar.
Test: `test/grabador-temporal.test.js`. Al terminar: borrar el workflow,
`scripts/temporal/grabador/`, el test y esta sección (los datos se quedan).

## Privacidad, términos y cookies en es/en/pt (2026-12-17, Mikel: «asegúrate que está la política de privacidad y las cookies»)

- **Rutas** (una sola tabla: `functions/_lib/enlaces-legales.js`, `RUTAS_LEGALES`):
  `/privacidad` `/terminos` `/cookies` (español, **versión de referencia**),
  `/en/privacy` `/en/terms` `/en/cookies`, `/pt/privacidade` `/pt/termos`
  `/pt/cookies`. Estáticas (cero CPU), con hreflang recíproco (x-default
  español), en el sitemap y en `indexnow.js`. Las traducidas dicen que el
  español es la referencia. `/en/privacidad` y `/pt/privacidad` (2026-11-20 →
  2026-12-17) dan 301 (`functions/en|pt/privacidad.js`). `/terminos` ya no
  lleva los tres idiomas: con `#en`/`#pt` o la app en inglés/portugués
  (`costaviva.idioma`) salta a su traducción.
- **Pies**: `enlacesLegales(idioma)` en `seo/base.js` (todas las páginas
  generadas, 404 incluida) y en «Vacía el mar» (regenera con
  `scripts/vacia-el-mar/generar-paginas.mjs`). A mano: `login.html`
  (`login.legal_pie`, en todas las pantallas; `login.aviso_alta` enlaza los
  términos y la privacidad de su idioma), `empieza.html` (cambia los href
  por idioma), `clubes.html` y las propias páginas legales.
- **Si cambias un texto legal**, cámbialo en los tres idiomas y la fecha de
  «Última actualización». Titular de la privacidad igual en los tres; el de
  los términos sigue «pendiente de completar» mientras `alta_fiscal.pendiente`
  (test/plan.test.js). Precios UE y NZ de los términos = `precios-zonas.json`.
- **Cookies** (`/cookies`): inventario honesto de lo que se guarda en el
  dispositivo. Propias solo `cv_sesion` y `cv_interno` (técnicas). El resto
  es localStorage/sessionStorage/IndexedDB/caché, técnico o de preferencias.
  Cloudflare Web Analytics sin cookies. **Clave nueva de almacenamiento o
  cookie nueva → añádela a las tres páginas de cookies**
  (`test/legales.test.js` lee las claves del código y falla si falta una).
  Sin aviso de cookies: todo es exento salvo **la webcam de Castlepoint
  (NZ)**, que incrusta el reproductor de YouTube (pone `VISITOR_INFO1_LIVE`,
  `YSC`… al cargar). Pendiente de decisión de Mikel (cargar al pulsar, solo
  enlace o aviso); mientras, la página de cookies lo dice.
- «Entrar con Google» en la privacidad (`#google`): Google es responsable
  independiente; recibimos nombre, email, foto e identificador.

## Cuadro de números arriba del panel de admin (2026-12-17, Mikel: «arriba, lo primero que vea»)

Cuatro números al abrir `admin.html`, antes de Invitaciones: **Clientes que
han pagado**, **Altas (en prueba)**, **No pasan a pago** (acumulado) y
**Bajas**. Los da `functions/admin-resumen.js` (GET, `requireAdmin` antes de
la service_role, solo recuentos, `no-store`); el cálculo puro y las
definiciones exactas están en `functions/_lib/admin-resumen.js` y se
explican en «Qué cuenta cada número» del propio panel. Cada cuenta cae en
uno solo (paga / en prueba / prueba acabada sin pagar nunca / pagó y ya no
paga); fuera admins, sus alias «+algo», accesos permanentes e invitaciones
del 100 %. Las cuentas borradas no dejan rastro: no salen en «Bajas»
(haría falta un contador nuevo con SQL). Sin SQL nuevo. Tests:
`test/admin-resumen.test.js` y `test/navegador/admin-resumen.test.mjs`
(`CAPTURA_ADMIN_KPI=<png>` guarda la captura del móvil).

## Fin de prueba: qué hacen (2026-12-26, Mikel: «De las que no pasan a pago, pon un contador de cuántas se quedan en la cuenta gratuita y cuántas también la rechazan»)

Bloque «Fin de prueba: qué hacen» en `admin.html`, debajo del cuadro de
números (de `/admin-resumen`, campo `fin_prueba`), y UNA línea en el email
del informe diario (`lineaFinPrueba` de `functions/_lib/embudo.js`, detrás
del embudo). Cálculo en `functions/_lib/fin-prueba-resultado.js`, con la
service_role y **sin SQL nuevo**; solo recuentos (ni emails ni ids). Prueba:
`test/fin-prueba-resultado.test.js` y `test/navegador/admin-resumen.test.mjs`.

- Base: cuentas con `perfiles.desactivado_en` (prueba acabada y avisada), con
  las exclusiones del cuadro de arriba. Cada cuenta en UNA categoría; gana la
  primera: **pagan** (estado active/trialing/past_due o `primer_pago_en`) →
  **gratis por spot** (`spot_gratis_elegido_en`) → **rechazan por baja**
  (cualquier `*_baja_en` de perfiles, la lista de `_lib/dato-spot.js`, o
  `app_metadata.baja_novedades`; aunque sigan entrando) → **gratis por uso**
  (`eventos_uso` o último login de Auth después del fin) → **rechazan por
  inactivas** (30 días o más sin nada) → **pendientes** (menos de 30 días).
- Total, % de las acabadas y las 8 últimas semanas por semana del fin
  (lunes, hora de Madrid).
- **Las cuentas borradas no se cuentan**: el borrado (`_lib/borrar-cuenta.js`)
  se lleva el perfil en cascada y no queda rastro (no hay `delete_requests`
  en Costaviva). Contarlas necesita un contador nuevo en SQL, con el sí de
  Mikel.
- `perfiles` se lee con `select=*`: una columna de una migración sin aplicar
  (p. ej. las de spot gratis) simplemente no viene y no cuenta.

## Bienvenida de tres pasos para las cuentas nuevas (2026-12-17)

Medido el 17/12 (solo lectura): 27 altas desde el 11/12, 22 usaron la app el
primer día, 11 fijaron base, pero 1 guardó un favorito, 0 activaron el aviso
de mar bueno y solo 1 volvió otro día. `assets/js/bienvenida.js` (+
`assets/css/bienvenida.css`), en /tabla (entrada del móvil) y en el mapa:

1. **¿Dónde pescas?** Los 6 spots públicos más cercanos a su base / GPS / último
   centro de la tabla, o el buscador de la tabla (`T.buscarLugares`, solo
   spots: el aviso solo mira `spot_slug`) → `spots_favoritos`.
2. **¿Te avisamos…?** Un toque: RPC `fijar_aviso_mar_bueno(true)` (deja
   `aviso_mar_bueno_consentido_en`), con el mismo texto que la casilla de
   «Mi suscripción» (24 h, mar tranquilo, máx. 1/semana, baja cuando quiera).
3. **Su previsión**: en /tabla, su tabla de horas (`abrirSitio` de
   tabla-vista.js); en el mapa, su ficha (`window.cvAbrirSpotMapa`); si no
   está cargado (otra región), `/?spot=<slug>&lat=&lon=`.

Sale a cuentas de ≤ 14 días (`created_at`) **sin ningún favorito y sin el
aviso**; ante cualquier dato desconocido o error, no sale. Hecha o saltada
(✕, «Ahora no», Escape) no vuelve: `user_metadata.bienvenida` («hecha» /
«saltada», `updateUser`) y `localStorage` `cv-bienvenida:<id>`. **Sin SQL.**
Espera a la pantalla de inicio y al pop-up de la prueba; la guía «Cómo
funciona» (guia.js) se aparta en esa visita (`window.cvBienvenida.estado`).
Eventos en `eventos_uso`: `bienvenida_vista` ({pagina}), `bienvenida_spot`
({slug, origen: cerca|busqueda, km}), `bienvenida_aviso` ({slug}),
`bienvenida_saltar` ({paso}); y además `marcar_favorito` / `aviso_mar_bueno_si`
con `origen: "bienvenida"` para que los recuentos de siempre sigan valiendo.
Textos `bienvenida.*` en es/en/pt. Tests: `test/bienvenida.test.js` y
`test/navegador/bienvenida.test.mjs` (capturas con CAPTURAS_BIENVENIDA=<carpeta>).

**Paso 1 rehecho (2026-12-22, iPhone de Mikel: «Usar mi ubicación» dio «No
hemos podido saber dónde estás», tardaba, y si no conocías un spot nuestro no
podías elegir).** No era la cabecera: `_headers` y el middleware no ponen
Permissions-Policy (la geolocalización está permitida; un test lo vigila).
Era el código: 10 s de `timeout` (el primer fijado del iPhone tarda más →
TIMEOUT) y los tres fallos (denegado, tiempo, no disponible) con el mismo
mensaje y sin salida. Ahora:
- GPS con `OPCIONES_GPS` (sin alta precisión, 20 s, posición de ≤ 30 min),
  «📍 Buscando dónde estás…» mientras tanto y el evento `bienvenida_gps`
  ({resultado: ok|denegado|tiempo|no_disponible|sin_api, ms}) para saber qué
  falla de verdad. Denegado (o `permissions.query` ya «denied»): cómo
  permitirlo según `tipoAyudaGps` (iPhone: Ajustes → Privacidad y seguridad
  → Localización → Sitios web de Safari, y «aA» → Ajustes del sitio web;
  navegador de Instagram/Facebook: abrir en Safari/Chrome; Android; otro).
  Tiempo o no disponible: la zona de la conexión (`/ubicacion-aproximada`)
  (también tierra adentro). Sin base ni centro, esa zona sale de entrada.
- Buscar (`interpretarBusqueda`): nuestros spots (también la parte entre
  paréntesis, «Ereaga»); si no, un pueblo de `assets/datos/pueblos-costa.json`
  (nombre o palabra que EMPIEZA por lo escrito, ≥ 3 letras) y sus spots más
  cercanos: «No tenemos «X» como spot; estos son los más cercanos:».
  Antes que los pueblos, `CIUDADES_INTERIOR` (Vitoria-Gasteiz, Burgos, Madrid,
  Braga, Évora, Hamilton, Rotorua…: centro redondeado a 0,01°, comprobable en
  el Nomenclátor del IGN, la CAOP y el Gazetteer de LINZ), sin red.
  Si tampoco, botón «🔍 Buscar «X» en el mapa», lo primero bajo la caja (o Intro; NUNCA mientras se
  escribe: Nominatim prohíbe el autocompletado) → `/geocodificar?q=`
  (Nominatim, solo `countrycodes=es,pt,nz`, `limit=1`, solo el texto escrito,
  User-Agent de la app, caché de Cloudflare 30 días por texto sin tildes ni
  mayúsculas, ≤ 1 petición/s por instancia). Evento `bienvenida_buscar_lugar`
  ({encontrado}).
- **Tierra adentro nunca es un callejón** (2026-12-23, Mikel: «si pongo una
  ubicación que no esté en costa, debe sugerirme la más cercana en costa»):
  si el spot más cercano al GPS, a la zona aproximada, a la zona o al lugar
  buscado está a > `KM_INTERIOR` (15 km), la lista se titula «La costa más
  cercana a <lugar>» / «La costa más cercana a ti», con los km de cada spot y
  sin avisos de «Ojo».
- Siempre «O elige tu zona» (`ZONAS`: País Vasco, Cantabria… Madeira y las de
  NZ): las que tienen algún spot a ≤ `KM_ZONA` (150 km) de su centro; la lista
  de una zona va sin km (salvo si cae tierra adentro).
- «➕ ¿No está tu spot? Crea tu propio punto» (`opc.crearPropio`: el ➕ del
  mapa o «+ Añadir punto» de la tabla); cierra la bienvenida como saltada con
  `bienvenida_saltar` {paso: 1, motivo: "propio"}.
- `bienvenida_spot.origen` vale ahora cerca | busqueda | lugar | gps | aprox
  | zona. Tests: `test/bienvenida.test.js`, `test/geocodificar-busqueda.test.js`
  y `test/navegador/bienvenida.test.mjs` (capturas `bienvenida-donde-*`).

## Emails de Supabase Auth en es/en/pt (2026-12-14)

Alta (Confirm signup), enlace para entrar (Magic link), «olvidé mi
contraseña» (Reset password) y cambio de email (Change email address) en
español, inglés y portugués europeo: `supabase/templates/<plantilla>.html` y
los asuntos en `supabase/templates/asuntos.json`. Cuerpo y asunto son
plantillas de Go que eligen con `user_metadata.idioma` (o, si falta,
`condiciones_alta_idioma`); sin ninguno, español. `printf "%v"` dentro de
`with .Data`: un metadato ausente no rompe el envío (probado con
text/template y html/template de Go). **Viven en el panel de Supabase**
(Authentication → Emails → Templates): no hay workflow con token de la API
de gestión, así que un cambio aquí no llega solo; se vuelve a pegar.
El asunto tiene un máximo de 255 caracteres en Supabase: los de
`asuntos.json` usan una cabecera corta que solo mira `.Data.idioma`
(pegados así por Mikel el 2026-12-14); el test lo comprueba.
El alta ya manda `idioma`; el «olvidé mi contraseña» no puede (no hay
sesión), así que `guardarIdiomaSiFalta()` de login.html lo apunta en cada
entrada de una cuenta sin él. Test: `test/plantillas-auth.test.js`.

## Serie horaria de las métricas de los reels (2026-12-19, Mikel: «pon ya la parte 1»)

Instagram solo da el acumulado de ahora: sin guardarlo cada hora se pierde la
curva. `reels-serie.yml` (cada hora a :17, sin IA, `[skip ci]`) corre
`scripts/marketing/reels-datos/serie.mjs`: para cada reel de < 7 días
(`posts-publicados.jsonl` + la lista de medios de cada cuenta, que manda en la
cuenta: el de Kaikōura no lleva «-nz»), con el token de SU cuenta
(`cuentas.mjs`), añade una línea a
`datos-robots/marketing/reels-serie/AAAA-MM.jsonl` (`t`, `cuenta`, `media_id`,
`campana`, `issue`, `publicado`, `horas_desde_publicacion` y las métricas de
`METRICAS_SERIE`; null = Meta no la dio). La métrica que Meta rechace se
apunta en `reels-serie-estado.json` y no se vuelve a pedir. Con
`SUPABASE_SERVICE_ROLE_KEY`, una línea por hora en
`datos-robots/marketing/embudo-horario/AAAA-MM.jsonl`: acumulados del día de
Madrid de empieza, paso_cta, paso_alta_enlace, paso_alta_google y vacia (total
y por fuente), solo visitas anónimas. Las altas del día y el total de usuarios
(`auth.users`) **no van al repo** (es público; Mikel, 2027-01-01): `serie.mjs`
los deja en `EMBUDO_PRIVADO` (`$RUNNER_TEMP`) y `reels-serie.yml` los añade a
`Mikel1972/comun` (privado) `kpis/costaviva/embudo-horario/AAAA-MM.jsonl` con
`APRENDIZAJE_TOKEN` (sin él, aviso y se sigue); nunca al log. Las líneas
antiguas del repo se limpiaron (el historial de git no se reescribe). Token caducado o límite de Meta:
aviso y se salta esa cuenta, nunca rojo por un reel. No toca `metricas.mjs`
(hitos h24/h72). Test: `test/reels-serie.test.js`. Los gráficos, después.

## Reel «temporal» en portugués (2026-12-19, temporal en Portugal, @costaviva.pt)

`pt-nazare` y `pt-setubal` admiten `temporal` además de `vacia`. Textos en
portugués europeo en `formatos/temporal.mjs` (`piePt`, «à Nazaré»/«frente a
Peniche» con `ARTIGO_PT`) y días/meses/coma decimal en `formato.mjs`. El pie
lleva ya la línea 📊 (`LINEA_MAS_DATOS.pt`) de 2.º párrafo porque la cuenta PT
aún no está conectada y se sube a mano; enlace `/empieza?lang=pt` (no existe
`/pt/empieza`). Glosario: «pesqueiro», nunca «spot». Test en
`test/reels-datos.test.js`.

## Reels de datos: sello «previsión» o «datos reales» (2026-12-19, Mikel)

Todo el reel del robot de reels de datos (menos el cierre) lleva arriba a la
derecha del mapa un sello de dos líneas con una antena dibujada (el emoji 📡
no está en las fuentes): «PREVISIÓN OFICIAL · Copernicus (UE)» en temporal
y corrientes, «PREVISIÓN OFICIAL · ECMWF» en viento, «DATOS REALES · medidos
por satélite» en sst, frentes, bonito, afloramiento y pluma (EN/PT
traducidos). Faros y vacia, sin sello (ni previsión ni medida del mar).
**Nunca «datos reales» junto a «previsión».** Qué sello lleva cada formato:
`sello()`/`SELLO_FORMATO` de `reels-datos/formatos/textos.mjs` (test en
`test/reels-formatos.test.js`); lo pone `robot.mjs` en el guion y lo dibuja
`dibujar_sello` de `video.py` (y `temporal/costa.py`). Formato nuevo: decide
su sello ahí. Los pies de Instagram/Facebook no cambian.

**Cada tipo en su esquina y por tramos (2026-12-19, Mikel: «si un reel tiene
datos reales y previsión, debiera cambiar de uno a otro»; «uno en cada
esquina para que se vea claramente el cambio»).** «PREVISIÓN OFICIAL» (ocre)
siempre arriba a la derecha del mapa; «DATOS REALES» (verde) arriba a la
izquierda, bajo la pastilla de la fecha. Un formato que mezcla pone en su
guion `selloTramos: [{ desde, hasta?, tipo: "medido"|"prevision", fuente:
"satelite"|"boyas"|"copernicus"|"ecmwf"|"met", panel? }]` (segundos del
vídeo; sin `hasta`, hasta el cierre); `robot.mjs` lo traduce con `sellos()`
de `textos.mjs` a `g.sellos` y `video.dibujar_sellos` (lógica en
`sellos.py`, sin PIL) funde el que sale (0,3 s) y hace latir el que entra en
su esquina. Solo satélite (L3/L4) y boyas son «datos reales»; un análisis de
modelo va como previsión (`sellos()` lo rechaza si no). Pantalla partida con
los dos a la vez: `panel` («arriba», «abajo», «izquierda», «derecha») en la
segunda línea; dos del mismo tipo se apilan en su esquina. Sin `selloTramos`
sigue el sello fijo de `SELLO_FORMATO`.

## Reels: nunca «mar vasco» (2026-12-14, Mikel, tras el comentario de un seguidor)

El mar es el **golfo de Bizkaia**; si se habla de la costa, el
**Cantábrico** («costa vasca» sí vale). `scripts/marketing/reels-datos/terminos.mjs`
lo corrige en los pies de la pieza del robot (`construirPieza`) y en los
rótulos de «Vacía el mar» (`rotulos()` de guiones.mjs), y
`test/sin-mar-vasco.test.js` falla si aparece en los generadores, zonas,
páginas o textos generados. Los Issues ya publicados no se tocan.

## Nunca Open-Meteo, en toda la app y los robots (2026-12-14, regla de Mikel)

Regla: **nunca Open-Meteo** (su API gratuita es solo no comercial y Costaviva
cobra); solo fuentes gratuitas con licencia comercial. Ya no existe
`functions/_lib/open-meteo.js` ni `OPEN_METEO_API_KEY` ni los interruptores
`FUENTE_*`: `fuentes.js` siempre usa MET Norway (atmósfera), ERA5 (pasado),
lo guardado de MET (8 días), ECMWF Open Data (rachas) y Copernicus Marine
(mar; IBI en España/Portugal, GLOBAL en NZ). La lista blanca del proxy
`/meteo/` está en `functions/_lib/proxy-meteo.js` (mismo formato de consulta
y respuesta de siempre). Sustituciones de esta PR:

- `/prevision`, `/viento-campo`, `/registrar-presion`, turbidez, espuma (NZ
  ya no fuerza Open-Meteo: Copernicus GLOBAL): sin respaldo a Open-Meteo.
  `fuenteViento` sale siempre `"metno"` (el vigía sigue igual).
- **Sin ×1,38 de Gipuzkoa** (calibrado contra el oleaje de Open-Meteo):
  `factorOleaje` quitado de `prevision.js`, `index.html`, `diario.html`,
  `planificador.js`, `seo/indice-hoy.js`, espuma y series. Los meses de series
  antiguos guardan su `factor_ola` y se sigue leyendo.
- Selector de admin «Previsión: la normal / Open-Meteo / Gratuitas» del panel
  de spot: **quitado** (y `fuente=` en el proxy, ahora 400). `libre=1` del
  diario se acepta y no cambia nada.
- Series por spot (`series-spots.yml`): `--al-dia` desde las fuentes libres
  (una coordenada por petición, como mucho `DIAS_LIBRES` = 8 días atrás);
  **el relleno hacia atrás desde 2022 se quitó** (solo existía con
  Open-Meteo; pendiente: ERA5 ARCO + reanálisis de Copernicus). La
  `atribucion` de un mes con horas de antes y después cita las dos.
- Aprendizaje (`datos.mjs`): `seriesDeCasos` y `seriesVigia` con las fuentes
  libres (solo salidas de los últimos ~8 días); matriz: momentos sin spot
  cercano, petición propia solo si son recientes (`max_llamadas_punto`).
- Observaciones: atmósfera de ERA5 (~30 días, `--max-era5`), mar de
  Copernicus; las condiciones antiguas con `fuente` «open-meteo» se borran
  de las filas en la siguiente pasada.
- `comparar-boyas.mjs`: solo MET Norway y Copernicus. `periodo-boyas.mjs`:
  cociente del periodo medio contra Copernicus (`VTM01_SW1`, 9 días; `pico`
  sale null: Copernicus no da periodo de pico).
- Guardia: `test/sin-open-meteo.test.js` lee todo `functions/`, `assets/`,
  `*.html`, `scripts/` y `.github/` y falla con un host de Open-Meteo,
  `OPEN_METEO_API_KEY`, `pedirOpenMeteo` y compañía, un import de
  `open-meteo.js` o `"openmeteo"` como fuente (excepción con motivo:
  `temp-agua-sonda.js`, que clasifica salidas antiguas etiquetadas así).
- Reel del acierto de Lemoiz **rehecho sin Open-Meteo** (2026-12-21, decisión
  de Mikel; ver «Reel del acierto sin Open-Meteo» más abajo). El secret
  `OPEN_METEO_API_KEY` de GitHub Actions / Cloudflare (si existe) ya no lo lee
  nadie y se puede borrar.

Lo de las secciones de más abajo que hable de Open-Meteo con key, de
`FUENTE_*` o del ×1,38 está superado por esta.

### Reel del acierto sin Open-Meteo (2026-12-21, Mikel: «rehazlo»)

- **Datos**: `aciertos/datos/<id>-tiempo.json` = ERA5 (bucket público, el
  adaptador de `functions/_lib/era5.js`; se rehace en local con
  `node scripts/marketing/aciertos/datos-acierto.mjs tiempo <acierto>`);
  `-marino.json` = análisis horario de Copernicus IBI, bajado por el workflow
  manual `acierto-datos.yml` (`descargar-ibi.py --sin-costa --desde --hasta`,
  cuenta de Copernicus; artefacto `acierto-datos`, se sube a mano). Llevan
  `fuente`; sin coordenadas. Ventana en `datos.ventana` del acierto.
- **Lo que cambió con esos datos** (3/12, 22 h): el txipirón sale **58
  (regular)** a la hora del pico (antes 63, bueno), 66 y 67 (bueno) a las 20
  y 21 h; ola 1,8 m (antes 1,16), agua 15,1 °C (antes 15,5), mar de fondo
  1,7 m del NO con periodo **medio** de 10 s (Copernicus no da el de pico).
  Por la regla de siempre (nota buena a la hora del pico), **no hay
  «¡Acertamos!»**: B pregunta «¿Lo marcaba nuestro índice?» y enseña la
  franja hora a hora, a favor / en contra y la nota. Se quitaron el índice
  guardado por la app esa noche y el acierto «anterior» del 8/11 (los calculó
  la app con Open-Meteo; no hay otra previsión guardada): no hay «otra vez».
  Mar de fondo y mar previo salen del cálculo (`mar_fondo`,
  `ola_max_5_dias_antes`), no a mano.
- **Plantilla corta de 17 s** (`plantillas/reel-acierto.html`): pregunta
  arriba sobre banda oscura desde el fotograma 0, resultado enorme 0-3 s,
  franja 3-7 s con «Mándaselo a quien pesca contigo», a favor/en contra 7-11
  s, nota 11-15 s, cierre de 2 s «¿Sales esta noche? / Luego dinos si hemos
  acertado 🎣». Música `pesca` (`montarVideo({ musica })`), portada a 1,5 s
  (`portadaMs`, llega al contenedor como `thumb_offset`). Pasa `revision.mjs`.
  Créditos de datos en vídeo y texto (ERA5 CC BY 4.0, Copernicus Marine).
- MP4 rehecho en `assets/marketing/reels/2026-12-06-acierto-calamar.mp4` (la
  ruta del Issue #771, ya publicado: el vídeo de Instagram no cambia). Los
  Issues publicados no se tocan. Guardia: `test/sin-open-meteo.test.js` lee
  también los JSON de `aciertos/`, sin excepción.

## Vigía de frescura en rojo: radar, caudales y radar HF (2026-12-14)

El vigía salía en rojo cada día desde el 11/12. Causas y arreglos:

- **Radar de lluvia, 0 tomas**: EUMETNET cambió de proveedor tras la caída
  del 11/11 y desde el 2026-12-08 el bucket es
  `s3.r1.cloud.eumetsat.int/openradar-24h` (respaldo
  `object-store.os-api.cci1.ecmwf.int/openradar-24h-backup`, mismas claves y
  mismo GeoTIFF); el de cloudferro ya no recibe tomas. `BUCKETS` de
  `functions/_lib/radar-opera.js`: `tomas.js` y `toma.js` prueban el
  principal y luego el respaldo. El listado empieza en la ventana
  (`start-after`, `urlListado`) y sigue páginas: el día trae ~940 claves
  (DBZH, RATE y ACRR) y el corte de 1000 perdería las últimas. Retraso visto
  el 14/12: ~15-20 min (antes 5-10).
- **Caudales**: el Sella salía null porque el SAIH Cantábrico renombró
  «Arriondas» a «Arriondas - Sella»; ahora se busca por código de estación
  (`CAUDAL_CANTABRICO_ESTACIONES`, 1292 el Sella). El Júcar: saih.chj.es
  contesta «Request Rejected» (cortafuegos) a toda petición automática desde
  el 2026-12-02; **no se salta**. Sus ríos salen null y el motivo en
  `caudales.errores.jucar` (`unirCaudales`, por cuenca; antes un `error`
  tapaba los demás). En el vigía va en `CAUDALES_SIN_SERVICIO` con fecha de
  revisión (15/01/2027): se ve en el detalle, no pone rojo hasta esa fecha.
  Un río null con su cuenca respondiendo SÍ es rojo.
- **Radar HF (16 h > 14 h)**: el `schedule` de `corrientes-radar.yml` salía
  1-2 veces al día (trampa 15). Sin migración: el último paso de
  `prevision-precalculada.yml` (pg_cron cada 30 min) lo lanza con
  workflow_dispatch y el `GITHUB_TOKEN` (`actions: write`) si
  `corrientes-radar/indice.json` tiene 5 h 45 min o más y no hay una
  ejecución suya de los últimos 90 min (`scripts/fuentes/lanzar-radar-hf.mjs`).
  El umbral de 14 h se queda: los datos ya llegan con 4-5 h de retraso y el
  planificador solo enseña los de ≤ 12 h.
- Claves de bloque nuevas clasificadas: `alturaModelo` (previsión),
  `fuenteAltura` y `factorCamara` (cámaras).

## Embudo del alta: contadores y entrada de los nuevos (2026-12-14, Mikel: «sí»)

Del 11 al 14/12: 10 altas (9 con Google, 1 por email) y el embudo contaba
paso_alta_vista 6, paso_alta_google 1, paso_alta_enlace 1 y paso_alta_ok 10.

- **vista**: solo se contaba con ?alta=1 o «Crear cuenta»; ahora en
  `mostrarPantalla(cajaRegistroDatos)` de login.html, venga de donde venga.
- **google**: solo contaba el botón del alta, y casi todos pulsaron el de
  «Entrar». Ese apunta `costaviva.googleDesdeEntrar` en localStorage y, si al
  volver la cuenta es nueva, cuenta alta_google (los que ya tenían cuenta no).
- **enlace**: la vuelta de Google con cuenta nueva no contaba (contaba como
  alta_ok, de ahí el 10). Ahora `contarVueltaGoogle` cuenta alta_enlace y
  **alta_ok es solo «email del alta enviado»**.
- **fuente**: el referrer `accounts.google.com` salía como «google»
  (buscador) en el paso y en el primer contacto (origen.js). Ahora la vuelta
  del acceso (accounts.google.com, *.supabase.co) no es fuente:
  `esVueltaDeAcceso` (visitas.js) y su copia en origen.js.
- **Entrada de los nuevos**: con utm_source, ?alta=1 o desde /empieza, un
  script clásico bajo las cajas (sin esperar a supabase-js) enseña el alta
  con «Empezar gratis 14 días» grande arriba y «Ya tengo cuenta · Entrar»
  pequeño (`#entradaNuevo`). Sin utm, el login de siempre. «Entra» de
  /empieza lleva `?entrar=1`. Tests: `test/embudo-alta.test.js` y
  `test/navegador/embudo-alta.test.mjs` (contador de verdad, balizas
  recogidas en la prueba; capturas con CAPTURAS_EMBUDO=<carpeta>).

## Diario: breca, picadas en total y «real» de toda la salida (2026-12-13, Mikel: «Sí, arregla los tres»)

Salida de Mikel del 13/12 (barco, Armintza, 10:05-15:38, 2 brecas a jigging
con txipi, «0 picadas», unas 25 cabrillas devueltas).

- **Breca y cabrilla en el Cantábrico**: no tenían `presencia.cantabrico` en
  `assets/datos/especies.json`, así que el índice nunca las ponía en el
  ranking. Añadida con el criterio A de `obis_cc_by` (OBIS, solo conjuntos
  CC BY/CC0; consulta 2026-12-13: breca 126 registros de 3 conjuntos,
  cabrilla 114 de 2) + `mikel_campo_bizkaia`; cabrilla también en Azores
  (78 de 4). Todo el año (residentes, heurística como besugo/aligote). Sin
  temperatura ni profundidad: FishBase y la ficha FAO no son de uso
  comercial; no puntúan. Test: `test/breca-cantabrico.test.js`.
- **Picadas en total**: `salidas_pesca.picadas` pasa a ser el TOTAL de
  picadas (cada captura, también las devueltas con su `cantidad`, es una
  picada): nunca menos que las capturas, sin pisar un número mayor.
  Antes eran «sin sacar el pez» (2026-11-08). Las filas nuevas llevan
  `indice_factores.picadas_total = true` (sin migración); una antigua se
  convierte al tocarla (total = sin sacar + capturas). `assets/js/concluir.js`
  (`picadasMostradas`, `picadasAGuardar`, `cuentaCapturas`); el diario ajusta
  al guardar una captura (`ajustarPicadas`), al concluir, en −/+ y en el
  formulario. El aprendizaje (`casos.mjs`, `picadasPorHora`) mira la marca
  para no sumar dos veces. Con capturas, «faltan las picadas» ya no bloquea
  el concluir. Test: `test/picadas.test.js`.
- **«Real» de toda la salida** (`assets/js/real-salida.js`, v 2 de
  `indice_factores.real`): arriba, con las claves de siempre, la hora de
  inicio (lo que compara `sesgo-condiciones.mjs` con la previsión: lo mismo
  con lo mismo); en `ventana`, el resumen de hora_inicio..hora_fin (viento
  medio/máximo y dirección por vectores, ola mín./máx., nubes, lluvia
  total, presión inicio/fin/tendencia, agua media/mín./máx.). Cada valor
  dice su fuente en `fuentes` («boya:<nombre>» o «modelo:<metno|era5|copernicus>»).
  Boya: solo en barco, la más cercana a ≤ 40 km con lecturas en al menos la
  mitad de las horas, de `boyas/serie-24h.json` (nuevo: `boyas-copernicus.py
  --salida-serie`, últimas 24 h, Puertos del Estado vía Copernicus In Situ;
  fichero aparte para no engordar `copernicus.json`, que lee /prevision) y
  leído en el navegador. Para Armintza/Bakio: Bilbao II (costera, ~19 km) y,
  si no tiene lecturas, Bilbao-Vizcaya (exterior, ~26 km). Solo ola y agua:
  el viento medido no está en esa fuente (modelo). Al concluir otro día
  (> 24 h), sin boya: modelo. La ficha enseña una línea «🧭 Durante la
  salida». `sesgo-condiciones.mjs` agrupa además por `fuente_real` (boya o
  modelo). Arreglado de paso: `viento_dir` se guardaba null (Number("N")).
  Test: `test/real-salida.test.js`.
- **🐟 Devueltas al mar** (PR con SQL, pendiente del sí de Mikel:
  `supabase/migrations/20261213120000_capturas_devueltas.sql`, columnas
  `capturas.devuelta` y `capturas.cantidad` 1-999; RLS igual, por fila; la
  estadística anónima suma la cantidad). Un recuento POR SALIDA, opcional
  («unas 25 cabrillas, en todas partes»): especie + cantidad (−/+ o
  escrita), hora y GPS opcionales (vacíos = toda la salida). Sin talla, peso
  ni foto; nunca bloquea el concluir (una línea opcional en el confirm).
  Cuenta en picadas y capturas por su cantidad. La tarjeta: «2 × Breca · 25
  × Cabrilla devueltas». `assets/js/devueltas.js`; el botón solo sale si
  existen las columnas (`columnasDevueltas`, se pregunta con un select).
  Aprendizaje: `matriz.mjs` les da `cantidad`, `devuelta` y `repartida` (sin
  hora ni punto: mitad y lugar de la salida, no un punto), sin talla;
  `datos.mjs` y `matriz.mjs` leen las columnas con respaldo si faltan. Test:
  `test/devueltas.test.js`.
- **Sonda**: la clave engañosa `open_meteo_c` ya no se escribe: `serie_c`
  (v 2 de `temp_agua_sonda`); las viejas se leen (`valorSerie`) y el sesgo
  separa «open_meteo» (lo que de verdad lo era, por `fuente_serie`) de
  «serie».

## Retención de datos (RGPD) (2026-12-02, comun `estandares/datos-personales.md`)

Lo del usuario (diario, fotos, spots, grupos, contactos de emergencia,
perfil, suscripción) se guarda mientras tenga la cuenta; todas las tablas con
`user_id` tienen FK a `auth.users` con `on delete cascade` o `set null`
(comprobado en producción el 2026-12-02), salvo `uso_claude`. Lo que caduca
antes son datos técnicos, y lo hace `public.limpiar_datos_caducados(p_aplicar)`
(`supabase/migrations/20261202113700_retencion_datos.sql`, **aplicada en producción**), que pg_cron lanza cada domingo a las 03:17 UTC (trabajo
`retencion-datos`). Como mucho 20.000 filas por regla y pasada. El repo es
público: ni la migración ni ningún workflow imprimen recuentos. La sección
`#plazos` de `/privacidad` (es, en, pt) dice lo mismo: si cambias un plazo,
cambia los cuatro sitios. Test: `test/retencion.test.js`.

| Dato | Dónde | Plazo | Cómo se cumple |
|---|---|---|---|
| Analítica de uso | `eventos_uso` | 24 meses, salvo `acepta_condiciones_pago` (prueba de la aceptación, mientras exista la cuenta) | la función |
| Consultas de rayos por usuario y día | `rayos_xweather_uso_usuario` | 90 días | la función |
| Ids de eventos del webhook | `stripe_eventos` | 90 días | la función |
| Códigos para unirse a un grupo | `invitaciones_grupo` | 30 días tras caducar | la función |
| Registro de pg_cron | `cron.job_run_details` | 30 días | la función |
| Gasto de IA por llamada | `uso_claude` | la fila se queda; `user_id` a NULL a los 13 meses o al borrarse la cuenta | la función |
| País de uso (pago con tarjeta) | `suscripciones.paises_uso` | 14 días | `apuntarPaisUso` (`functions/_lib/pais-tarjeta.js`) recorta al apuntar; si alguien deja de abrir la app, sus últimos días se quedan (mejora pendiente) |
| Copia de seguridad | artefacto de `copia-bd.yml` | 30 días | `retention-days` |

Segunda tanda (2026-12-02, plazos y cuentas inactivas decididos por Mikel),
migración **sin aplicar** `20261202170000_retencion_sos_invitaciones.sql`
(sustituye la función con `create or replace`: las 7 reglas de antes y 3
nuevas; el `test/retencion.test.js` lee siempre la última migración que la
define):

| Dato | Dónde | Plazo | Cómo se cumple |
|---|---|---|---|
| Ubicación de una alerta SOS | `alertas_sos` | 12 meses desde `creado_en` (no tiene "cerrada") | la función |
| Invitaciones con descuento sin canjear (email del invitado) | `invitaciones` | 30 días tras caducar o anularse | la función |
| Invitaciones canjeadas de cuentas ya borradas | `invitaciones` (`user_id` a NULL por el SET NULL) | 30 días tras el canje | la función; las de cuentas vivas se quedan (sostienen acceso/descuento) |
| Cuentas sin usar | toda la cuenta | aviso a 24 meses, 2.º aviso a 35, borrado a 36 | `cuentas-inactivas.yml` (abajo) |

### Borrar mi cuenta (2026-12-02, R5, aprobado por Mikel)

`suscripcion.html` («Tu cuenta») → «🗑 Borrar mi cuenta» (`#borrar-cuenta`),
siempre visible con sesión: ventana propia (nunca `confirm()`) en la que hay
que teclear BORRAR / DELETE / APAGAR según el idioma. `POST /borrar-cuenta`
(`functions/borrar-cuenta.js`): sesión validada antes de service_role, solo
la cuenta del token, y la palabra también en el servidor. La lógica es
`functions/_lib/borrar-cuenta.js` (la usa también el borrado por
inactividad), en este orden:

1. **Stripe**: cancela ya toda suscripción viva del cliente (si tiene un
   cambio de plan programado, cancela su schedule). Si no puede (Stripe
   caído, sin clave con suscripción viva), **no borra nada** y lo dice. El
   cliente de Stripe y sus facturas se quedan (ley fiscal). Sin devolución
   del tiempo pagado (lo dice la ventana). El año de Bizum no es
   recurrente: no hay nada que cancelar.
2. **Grupos**: el grupo es de sus miembros (se borra cuando sale el último).
   Como `grupos.creado_por` tiene ON DELETE CASCADE, antes se pasa la
   autoría al miembro más antiguo que queda; si no queda nadie, fila
   anónima en `grupos_historico` y se borra el grupo (como
   `eliminar_grupo()`).
3. **Fotos**: `capturas-fotos/<uid>/…` (único bucket con ficheros de
   usuarios), listando la carpeta y por lotes.
4. `auth/v1/admin/users/<id>`: el cascade se lleva el resto (en producción
   todas las FK a `auth.users` son CASCADE o SET NULL, comprobado el
   2026-12-02); `uso_claude` lo anonimiza la retención.
5. Email de confirmación (es/en/pt) por `_lib/email.js`.

Las cuentas de administrador no se borran por aquí. `stripe-webhook.js`
ignora (200) el evento de cancelación que llega cuando la cuenta ya no
existe (FK 23503), para que Stripe no lo reintente días. Pruebas:
`test/borrar-cuenta.test.js`; `test/endpoints-auth.test.js` (producción)
comprueba que sin sesión o sin secreto responden 401.

### Cuentas inactivas (2026-12-02, R9, decisión de Mikel)

Aviso por email a los **24 meses** sin entrar, segundo aviso a los **35** y
borrado (el mismo `borrarCuenta`) a los **36**, solo si se enviaron los dos
avisos (el segundo hace ≥ 30 días) y no ha vuelto. Nunca cuentas con pago
vivo (Stripe active/trialing/past_due/unpaid/incomplete/paused o año de
Bizum vigente), de administrador ni con acceso permanente. «Última
actividad» = la mayor de `last_sign_in_at`, alta, última renovación de
sesión (`auth.sessions`: con la sesión abierta no se vuelve a iniciar
sesión) y último `eventos_uso`; un aviso anterior a esa actividad no cuenta.

- Migración **sin aplicar** `20261202171000_cuentas_inactivas.sql`:
  `avisos_inactividad` (fechas de los avisos, cascade),
  `cuentas_inactivas_pasadas` (solo números por pasada) y
  `cuentas_inactivas_candidatas()` (definer, solo service_role). Ambas
  tablas en `baseline-seguridad.json`, RLS sin policies.
- `cuentas-inactivas.yml` (martes 09:47 UTC, `AUTOMATION_PAUSED`, solo main,
  `PRESION_CRON_SECRET`) → `POST /cuentas-inactivas`
  (`functions/_lib/cuentas-inactivas.js`). **Por defecto solo cuenta**; para
  escribir hacen falta las dos llaves: modo `aplicar` (a mano o variable
  `CUENTAS_INACTIVAS_MODO=aplicar`) **y** `CUENTAS_INACTIVAS_ACTIVO=true` en
  Cloudflare Pages (+ redeploy). Topes por semana: 50 avisos de cada tipo y
  10 borrados. El aviso se apunta tras el 2xx de Resend. Repo público: la
  respuesta y el registro no llevan recuentos; están en el log de
  Cloudflare y en `cuentas_inactivas_pasadas`.

## Migraciones: solo se aplica la que Mikel aprobó (2026-10-11, incidente)

Mikel aprobó UNA migración (`20261011230000_cobro_prueba_14_dias_plan_gratis.sql`)
y al lanzar `aplicar-migraciones.yml` se aplicaron también
`20261011200000_programador_publicar_veto.sql` y `20261011220000_visitas_en.sql`,
que otros agentes habían fusionado en main sin su sí: `supabase db push`
aplica todas las pendientes. Regla: **Claude pregunta, Claude ejecuta; nada de
SQL sin el sí de Mikel.** Dos cerrojos (trampa en `Mikel1972/comun`):

1. **Check `migraciones-aprobadas`** (`.github/workflows/migraciones-aprobadas.yml`):
   una PR que añade o modifica algo en `supabase/migrations/` falla salvo que
   lleve la etiqueta **`sql-aprobado`**. La pone **solo el Claude principal,
   después del sí explícito de Mikel** a esa migración (nunca un robot ni un
   subagente por su cuenta, nunca "por adelantado"). Al ponerla, el check se
   reevalúa solo (eventos `labeled`/`unlabeled`). No fusiones una PR con este
   check en rojo.
2. **`aplicar-migraciones.yml` exige el input `migracion`** con el nombre
   exacto del fichero aprobado. Antes de aplicar mira
   `supabase_migrations.schema_migrations`: si lo pendiente no es
   EXACTAMENTE esa migración, falla sin tocar nada y lista las demás. Esas
   otras se le enseñan a Mikel; no se aplican "de paso".
3. **Tabla nueva o RLS/políticas cambiadas = `supabase/baseline-seguridad.json`
   en la MISMA PR** que la migración. Si no, `vigia-esquema.yml` sale en rojo
   cada día al verla en producción (2026-10-21: `flota_faena` y
   `flota_barcos`, arreglado en #293).

Cómo se lanza ahora (desde main, con `actions_run_trigger`):
`workflow_id: aplicar-migraciones.yml`, `ref: main`, inputs
`{"confirmacion": "aplicar", "migracion": "20261011230000_cobro_prueba_14_dias_plan_gratis.sql"}`.
Lógica en `.github/scripts/migraciones.mjs`, test en `test/migraciones.test.js`.

## «🐟 ¿Falta tu especie? Envíanosla y la añadimos» (2026-12-24, Mikel: «Si es una especie que no está, botón para enviárnosla y la creamos»)

Sin SQL y sin IA: va por el buzón de «Ideas y mejoras» (abajo).

- **Dónde sale**: en el diario, la última opción del desplegable de especie
  (`__especie_nueva`: deja «Otra» y abre la ventana) y un botón bajo «Otra →
  ¿Cuál?» con la nota «Se guarda en tu diario con este nombre y sumará escamas
  en cuanto la añadamos» (la captura se guarda con el nombre escrito, como
  siempre; no puntúa en Escamas porque publicar exige especie de
  especies.json). En la Comunidad, al final de la rejilla y, si «Buscar
  especie» no encuentra ninguna, con «Añadamos «…» a la lista» y lo buscado.
  Publicar desde el diario una captura de especie escrita a mano abre la
  misma ventana.
- **Ventana** (`assets/js/especie-nueva.js`, módulo en diario y comunidad;
  `window.abrirEspecieNueva({ nombre, punto, foto })` o `[data-especie-nueva]`):
  nombre común (obligatorio, prellenado), científico (opcional), zona
  (la de la salida o `cv-tabla-centro`, `zonaCercana`) y foto opcional: la de
  la captura si ya la eligió (casilla marcada) o «📷 Añadir una foto». La
  foto se redibuja en un canvas a ≤ 1000 px (sin EXIF/GPS). Tras enviar:
  «¡Gracias! La revisamos y te avisamos cuando esté». Textos
  `especie_nueva.*` en es/en/pt, **siempre en positivo** (el test lo vigila).
- **Servidor** (`functions/especie-nueva.js` + `_lib/especie-nueva.js`,
  sesión del usuario): inserta en `public.sugerencias` con el token del
  usuario (RLS y el mismo límite de 10 en 24 h del buzón) una fila `otra` con
  el texto «🐟 Especie nueva: <nombre>» + científico y zona: esa es la
  categoría «especie» (`esEspecieNueva` de `assets/js/especie-nueva-logica.js`).
  Si entra, email a `ADMIN_EMAIL` con todo, la foto adjunta (`attachments` de
  `_lib/email.js`) y responder-a el email de quien la pide, para avisarle.
  Admin («💬 Ideas y mejoras») la marca «🐟 Especie para añadir» y el informe
  diario la cuenta aparte con los nombres.
- Pruebas: `test/especie-nueva.test.js` (tests.yml) y
  `test/navegador/especie-nueva.test.mjs` (`CAPTURAS_ESPECIE_NUEVA=<carpeta>`).

## «💬 Ideas y mejoras»: buzón de los usuarios (2026-12-06, Mikel: «igual deberíamos crear un textual para que nos sugieran ideas, propongan cosas o comenten fallos»)

Nombre y textos decididos por Mikel: el botón es **«💬 Ideas y mejoras»**
(en «Ideas & improvements», pt «Ideias e melhorias»; nunca «fallos») y hay
**solo dos opciones**: «🔧 Algo no va bien» (tipo `mejora`, ayuda «cuéntanos
qué pasó y en qué pantalla») y «💬 ¿Algo más que quieras contarnos?» (tipo
`otra`, «ideas, propuestas, lo que sea»). La tabla admite también `idea`
(primer diseño), pero la ventana no lo ofrece. Sin IA.

- **App** (`assets/js/buzon.js`, módulo cargado en index, diario, alarma y
  grupos junto a `guia.js`): `#btnBuzon` en el menú 👤 (tras «Cómo
  funciona») y un enlace pequeño `.enlace-buzon[data-buzon-abrir]` al pie de
  `.contenido` (en el mapa, al pie de la ficha del spot). Ventana propia
  (nunca `confirm()`), sin `on*=`: tipo, texto ≤ 2.000, «Podéis responderme
  por email» marcada, la frase RGPD, y se guardan solos la página (sin query),
  el idioma, dispositivo (movil/tableta/ordenador), navegador en corto
  («Safari 18 · iOS 18») y `version_app` si hay `<meta name="costaviva-version">`
  (hoy no hay: va null). Envía por REST a `/rest/v1/sugerencias` con el token
  de la sesión del localStorage (`return=minimal`). Sin red, a la cola de
  `cola-sin-conexion.js` (tipo `"sugerencia"`) y se sube sola al volver la
  red o al abrir otra pantalla; el diario no la cuenta como apunte. Sin la
  migración (404 PGRST205) dice «Todavía no disponible» y lo escrito queda de
  borrador (`localStorage` `cv-buzon-borrador`). Límite superado: lo dice.
  Textos `buzon.*` en es/en/pt. El CSS va dentro del módulo (no en
  costaviva.css, que se copia a las páginas públicas).
- **Base de datos**: `20261206120000_sugerencias.sql` (**sin aplicar**).
  Tabla privada `sugerencias`, FK a `auth.users` ON DELETE CASCADE (se va con
  la cuenta). RLS: insertar y ver solo lo suyo (`to authenticated`); sin
  UPDATE ni DELETE; anon nada. Permisos por columna: el usuario no ve
  `nota_admin`. Trigger `sugerencias_antes_insertar` (definer): fuerza
  `estado='nueva'`, sin nota, y como mucho **10 por usuario en 24 h**
  (`limite_diario_sugerencias`). Admin: `admin_sugerencias(p_estado, p_tipo,
  p_limite)` (email solo si `responder`) y `admin_marcar_sugerencia(p_id,
  p_estado, p_nota)` (null deja la nota, '' la borra); ambas definer,
  `search_path` fijo y `es_admin()`. En `baseline-seguridad.json` y en
  `pruebas-rls/config.sql` («estricta»).
- **Admin**: sección `#ideas` de `admin.html` (`assets/js/buzon-admin.js`):
  filtros por tipo y estado (por defecto, nuevas), texto, fecha, página,
  dispositivo, navegador, si se puede responder (con `mailto:`), botones
  Vista / Hecha / Descartar, nota interna y Guardar. Todo con `textContent`.
- **Aviso a Mikel**: una línea en el email del informe diario, **solo en el
  email** (nunca Issue ni repo: es público), `functions/_lib/sugerencias.js`:
  «Ideas y mejoras nuevas: N (X «algo no va bien», Y otras)» de las últimas
  24 h, con el texto recortado (160) de los «algo no va bien» (10 como mucho).
- **RGPD**: sección `#ideas-y-mejoras` y fila en `#plazos` («mientras tengas
  la cuenta») de `/privacidad` (es, en, pt).
- Pruebas: `test/buzon.test.js` (tests.yml) y
  `test/navegador/buzon.test.mjs` (navegador.yml: enviar, sin migración, sin
  cobertura y en inglés; `CAPTURA_BUZON=<png>` guarda la ventana en el móvil).

## Lonjas de Galicia: primera venta por día, lonja y especie (2026-10-22, aprobado por Mikel)

Para etiquetar después las zonas calientes de la flota (AIS) como
"probablemente <especie>" según lo que se vende en el puerto más cercano.
Sin IA. No toca los ficheros de la flota.

- `scripts/lonjas/galicia.mjs` (Node, sin dependencias): GET de
  https://www.pescadegalicia.gal/informe-notasventa/agregation (cookie +
  `_csrf`), POST JSON a la misma URL con `X-CSRF-TOKEN`, filtro `TYPE_FECHA`
  (dd/mm/aaaa) y agrupación fecha + lonja + grupo biológico + especie, 1000
  filas por página. Lee la tabla HTML, cuadra los kg con la fila "Totais" y
  hace upsert en `lonja_ventas` (clave fecha, region, lonja, especie) de
  D-1..D-3: Vigo a veces llega tarde. `--probar` solo baja y suma.
- `.github/workflows/lonjas-galicia.yml`: cada día a las 10:17 UTC y a mano
  (`modo: probar|guardar`, `dias`). Solo totales en el registro.
- Tabla `lonja_ventas` (migración `20261022213000_lonja_ventas.sql`):
  **uso interno** desde `20261022230000_lonja_ventas_interna.sql` (Mikel,
  2026-10-22: "los datos de la pesca solo nos interesan a nosotros para
  sugerir tipo de pesca"): sin lectura pública, la leen y escriben solo los
  robots con service_role. No se muestran en la app.
- Coordenadas de las 60 lonxas (puerto, ~1 km, puestas a mano) en
  `scripts/lonjas/lonjas-galicia.json`, por el nombre exacto de la fuente
  (`Cariño.` y `Ribeira.` llevan punto). Si aparece una lonja nueva, el
  workflow avisa: añadirla ahí.
- **Licencia:** el aviso legal de pescadegalicia.gal permite reutilizar
  (también con fines comerciales) citando la fuente y sin desnaturalizar los
  datos. Se guardan tal cual y, donde se muestre algo derivado, va
  **"Fonte: Xunta de Galicia – pescadegalicia.gal"** (fuente
  `xunta_pescadegalicia_lonxas` en `assets/datos/especies.json`; al pintarlo
  en el mapa, también en sus créditos).
- Test: `test/lonjas-galicia.test.js` (fixtures recortadas de respuestas
  reales en `test/fixtures/pescadegalicia-agregacion*.html`).
- **Cruce con la flota (2026-11-20, Mikel: «cruza lonjas con flota»):**
  `flota-ais.mjs` (`especieProbable`, `conEspecie`) rellena `especie_probable`
  de `flota_zonas` y `flota_zonas_dia` con un **id de especies.json**: suma
  los kg de peces y cefalópodos vendidos en las lonxas a ≤ 30 km del centro
  de la celda (solo lonjas de bajura: fuera Vigo, Lonja Coruña S.A., Burela,
  Celeiro y Marín, `LONJAS_ALTURA`) el día de la zona (o el anterior si la Xunta aún no lo ha
  subido); solo si una especie llega al 50 % con ≥ 300 kg en total y está en
  `ESPECIE_DE_LONJA` (equivalencias seguras por nombre científico). Si la que
  domina no está, null: nunca la segunda. El mapa enseña «Probablemente
  <nombre en el idioma>» y la cita de la Xunta en la atribución. Probado con
  3 semanas reales: 6 de 39 zonas tenían lonja cerca y 2 salieron (jurel).
- **Histórico para patrones (fase 1, 2026-11-20, sí de Mikel):**
  `scripts/lonjas/historico-galicia.mjs` (`lonjas-historico.yml`, cada noche
  a las 02:41 UTC, sin IA) baja día a día desde 2002 (julio de 2001 sale
  vacío) y guarda `datos/lonjas/galicia/<año>.csv.gz`: por día, **zona de
  bajura** (campo `zona` de `lonjas-galicia.json`: miño-vigo, pontevedra,
  arousa, muros-noia, costa-da-morte, artabro, rias-altas, marina) y especie,
  kg y € de peces y cefalópodos. Fuera altura (zona null) y el mercado de
  Pontevedra. Lonjas que solo salen en ventas antiguas: `antigua: true`, ids
  9xxx (Caión, San Cibrao). Una petición cada 1,2 s, 800 días por noche;
  `estado.json` dice qué años están completos y qué días reintentar.
  Fase 2: condiciones por zona y día (SST de Copernicus, horas de luz, luna,
  ola y viento ERA5); fase 3: patrones por especie y subir la puntuación
  cuando una especie se vende por encima de lo normal (enseñar a Mikel antes).
- **Otras regiones (búsqueda 2026-11-20):** ninguna publica como Galicia
  (diario, lonja × especie, abierto). Docapesca (PT): diario por lota y
  especie, solo precio, sin licencia de reutilización (pedir permiso).
  Asturias: mensual por lonja sin especie (CC BY 4.0). Canarias: mensual por
  isla. IDAPES (Andalucía, CC BY 4.0): sin comprobar a mano. Euskadi,
  Cataluña, MAPA: anuales. Cantabria y Baleares: nada encontrado.

## Dependabot (2026-12-01, seguridad.md de comun, ampliación 4)

`.github/dependabot.yml` (gratis, sin IA) mira las versiones los martes por
la tarde y abre como mucho una PR agrupada con las acciones de los workflows;
y otra con las menores de npm de `scripts/camaras`, `marketing`, `seo` y
`turbidez` (`playwright` se ignora: va fijado a mano). Sin etiquetas. No
se fusiona sola: se revisa como cualquier PR. Las PR de Dependabot **no
reciben los secrets de Actions**: todo job de `pull_request` que use uno debe
saltarse con `github.event.pull_request.user.login == 'dependabot[bot]'`
(ya lo hace `copia-bd.yml`), o la PR saldrá en rojo. Las librerías que
las páginas cargan de un CDN no las ve. Las alertas y PR de seguridad se
encienden en Settings → Advanced Security (pendiente 22 de Mikel en comun).

## Copia de seguridad y pruebas en el navegador (2026-10-12, pedido de Mikel)

- **Copia de la base de datos:** Supabase en plan gratuito no hace copias.
  `copia-bd.yml` (sin IA, cada noche) hace `pg_dump` de public, auth y
  storage, la restaura en `supabase/postgres` y compara las filas de cada
  tabla con producción; la guarda cifrada (AES-256, secret `COPIA_BD_CLAVE`)
  30 días como artefacto. El repo es público: nunca en claro, y los registros
  no muestran datos ni recuentos. Sin la clave queda en rojo. Las fotos (en
  Storage) no entran. Cómo restaurar: cabecera del workflow.
- **Pruebas en el navegador:** `navegador.yml` corre `test/navegador/` en
  Chromium en cada PR, en ordenador y en móvil: cada página sin errores de
  JavaScript, el mapa y el ☰, las preferencias y el zoom de la foto. Sesión
  falsa y Supabase contestado en vacío (`test/navegador/web.mjs`): nada llega
  a producción. Al cambiar algo visible, añade su prueba ahí.
  Accesibilidad básica (2026-12-02): axe-core (versión fija, `test/navegador/accesibilidad.mjs`; comun web-y-despliegue.md W17) pone en rojo imágenes sin alt, campos sin etiqueta, botones/enlaces sin nombre y `<html>` sin lang; el contraste solo avisa. Un `<div class="…-label">` no etiqueta su campo: `<label for>` o `aria-label`. En local, además de
  playwright: `npm i --no-save --no-package-lock axe-core@4.10.3`.
  Escenas 3D (2026-12-19): en CI no hay GPU (SwiftShader) y corren tres
  ficheros a la vez, así que montar el relieve bloquea la página varios
  segundos. Nunca esperas fijas ni eventos lanzados al acabar «load»: se
  espera a la señal de la página, `main[data-escena]` en «Vacía el mar»
  (`lista` o `sin-webgl`, vacia-el-mar.js) y `.vista-3d[data-relieve="listo"]`
  en la vista 3D (vista-3d.js).

## Arranque sin librerías grandes ni CDN de fuera (2027-01-01, PWA en blanco minutos con poca cobertura)

La PWA del iPhone con poca red se quedaba en blanco hasta que llegaba todo lo
que bloqueaba el primer pintado: en `index.html`, MapLibre GL (~270 KB
comprimido), hls.js (~160 KB) y Leaflet de cdnjs/jsDelivr; en TODAS las
páginas, los tres diccionarios de idioma (~50 KB cada uno).

- **Librerías en `/assets/vendor/<librería>-<versión>/`** (Leaflet 1.9.4,
  MapLibre GL 5.24.0, maplibre-gl-leaflet 0.1.4, hls.js 1.6.15, CSS de
  leaflet-velocity 2.1.4), con su licencia al lado y el SRI de siempre. Un año
  de caché (`_headers`): otra versión = otra carpeta, nunca se cambia un
  fichero dentro. Ninguna página pide librerías a cdnjs, jsDelivr ni unpkg
  (`test/librerias.test.js`).
- **`assets/js/librerias.js`** (`Librerias.cargar("maplibre" | "hls" |
  "leaflet")`, promesa; 90 s de plazo, reintenta al volver a pedir). MapLibre lo
  pide `MapaBase.montar` a la vez que el estilo (si no llega, el relieve de
  EMODnet, como sin estilo) y el botón 3D; hls.js, `pintarWebcamHls` al abrir
  una cámara en vídeo (sin él, el vídeo nativo). `tabla-vista.js` ya cargaba
  así y ahora lo hace desde `/assets/vendor/`.
- **Leaflet, al final del `<body>`** de `index.html`, justo antes del script del
  mapa (con `leaflet-velocity.js`): la pantalla de inicio se pinta mientras
  llega. Si no llega, la pantalla de inicio lo dice con «Reintentar»
  (`data-mapa-estado="sin-leaflet"`). Nada que use `L` al cargarse puede ir
  antes de ese punto.
- **Idiomas:** las páginas cargan solo `es.js` (el respaldo) y `i18n.js`; si
  el idioma no es el español, `i18n.js` pide ahí mismo su diccionario con
  `document.write` y el nonce de la CSP (bloqueando, como antes). Página
  nueva: `es.js` e `i18n.js` seguidos, nunca `en.js`/`pt.js`
  (`test/i18n.test.js`). `i18n-modulo.js` sigue importando los tres (lo usan
  Node y las Functions de SEO); en el navegador, un `<script type="importmap">`
  justo tras `i18n.js` (en index y tabla, tras `info-pop.js`) manda esos
  imports (es, en, pt e `i18n.js`) a `assets/js/ya-cargado.js`, un módulo
  vacío: los módulos no vuelven a bajarlos. Va antes de cualquier módulo o
  `modulepreload` de la página (`test/supabase-propio.test.js`).
- **`sw.js`:** lo que pide una página que no es el diario (Referer de nuestro
  origen) no pasa por el service worker (`deOtraPagina`).
- Prueba: `test/navegador/arranque-sin-cdn.test.mjs` (CDN cortados: portada y
  tabla sin errores y sin pedirles nada; sin MapLibre, relieve; sin Leaflet,
  aviso; en inglés, `en.js`).
- **supabase-js alojado aquí (2027-01-01):** `@supabase/supabase-js` 2.121.0
  en un solo fichero ESM, `/assets/vendor/supabase-js-2.121.0/supabase.esm.js`
  (esbuild; licencias de cada paquete en su `LICENSE`), en vez de esm.sh (un
  host de fuera y ~15 módulos en cascada antes de comprobar la sesión). Cada
  página que lo importa lleva antes `<link rel="modulepreload" … integrity>`.
  Otra versión: `bash scripts/vendor/supabase-js.sh <versión>` (carpeta
  nueva), cambiar las importaciones, los `modulepreload` y `VERSION`/
  `INTEGRIDAD` de `test/supabase-propio.test.js`. `sw.js` ya no guarda nada de
  fuera (el diario sin conexión lo guarda como cualquier `/assets/`).

## Alta más corta (2026-12-10, Mikel: «sí, hazlo todo»)

En un mes, ~130 visitas de Google y ~60 de Facebook/Instagram llegaron a
/empieza o /login y **ninguna** mandó el email (las 5 altas fueron
invitaciones). Cinco cambios:

1. **Embudo del alta, anónimo**: mismos recuentos de `visitas_publicas`
   (`contar_visita_publica`, sin IP ni nada de la persona) con cuatro pasos
   más: `paso_alta_vista` (se ve el formulario), `paso_alta_error` (falla el
   envío), `paso_alta_google` (pulsa Google en el alta) y `paso_alta_enlace`
   (vuelve del email con la cuenta recién creada); `paso_alta` (empieza a
   escribir) y `paso_alta_ok` (enlace enviado) siguen igual. Fuente y campaña
   = primer contacto (`origen.js`, o el metadato `origen` de la cuenta al
   volver del enlace), filtradas por las listas cerradas en el servidor
   (`PASOS` y `pasoDeBaliza` de `functions/_lib/visitas.js`; `pasoEmbudo()`
   en login.html). Los cuatro nuevos necesitan la migración
   `20261210120000_visitas_pasos_alta.sql` (PR aparte, **sin aplicar**,
   pendiente del sí de Mikel): sin ella la función los ignora sin error.
   Leerlo: `select dia, pagina, fuente, campana, visitas from
   visitas_publicas where pagina like 'paso_alta%' order by dia desc`.
2. **/empieza**: el botón va justo debajo de la entrada (se ve sin desplazar
   en un iPhone 13), con «✉️ Te enviamos un enlace al email, sin contraseña» y
   la letra pequeña de precios; otro botón al final.
3. **Condiciones en una línea** bajo el botón del alta (`login.aviso_alta`):
   «Al crear la cuenta aceptas los términos y la política de privacidad»,
   y debajo, aparte, el aviso del derecho de oposición a las estadísticas
   (`login.aviso_alta_estadisticas`, art. 21.4 RGPD). Sin casillas. La hoja a
   pantalla completa (claves `hoja.titulo`, `hoja.datos_*`…) ya no existe.
4. **Sin contraseña**: el enlace del email entra directo en la app
   (`trasEnlaceEmail`). Solo la recuperación pide la contraseña nueva
   (comun auth.md A11): `resetPasswordForEmail` vuelve con `?recuperar=1`,
   el hash `type=recovery` o, de respaldo, el claim `amr` = `recovery` del
   token. «Entrar con un enlace al email» en la caja de entrar
   (`signInWithOtp` con `shouldCreateUser: false`). Crear o cambiar la
   contraseña más tarde: «¿Sin contraseña o la olvidaste?» o «Tu cuenta» →
   🔑 Contraseña (`/login?contrasena=1`, `updateUser` con la sesión).
5. **Turnstile**: los dos widgets con `appearance: "interaction-only"` y
   `execution: "execute"` (el desafío corre al pulsar, `tokenTurnstile()`),
   creados cuando su caja se ve. Supabase sigue exigiendo el token (Captcha
   protection). Que no salga nunca la casilla depende del **modo del widget
   en Cloudflare** (Turnstile → widget «costa viva» → Widget Mode: Managed →
   Non-interactive o Invisible); eso lo cambia Mikel en el panel.

Tests: `test/captacion.test.js` (pasos, sin contraseña, CAPTCHA),
`test/hoja-condiciones.test.js` (aviso y metadato) y `test/navegador/`.

## Condiciones del alta y estadísticas por interés legítimo (2026-10-22, diseño de Mikel; aviso de una línea desde el 2026-12-10)

- **Alta** (`login.html`): desde el 2026-12-10 el aviso de una línea bajo el
  botón (arriba); antes, una hoja a pantalla completa con «He leído y
  acepto». Las cuentas de esa época llevan `condiciones_alta_version`
  2026-10-22 sin `condiciones_alta_forma`.
- **Aceptación**: en el metadato del alta (`assets/js/hoja-condiciones.js`,
  `metadatosAceptacion`): `condiciones_alta_version` (`VERSION_HOJA`,
  2026-12-10), `condiciones_alta_aceptadas_en`, `condiciones_alta_idioma` y
  `condiciones_alta_forma` (`aviso`) en `auth.users.raw_user_meta_data`, sin
  SQL. Si cambia el texto del aviso, sube `VERSION_HOJA`. Google: se guarda
  en este navegador al pulsar y se escribe al volver (`updateUser`); una
  cuenta nueva sin aceptación guardada ve el aviso en `cajaAceptarGoogle`.
- **Estadísticas anónimas = interés legítimo (art. 6.1.f) con oposición**: el
  alta manda `consiente_uso_datos_capturas: true` (lo copia el trigger de
  siempre). Oponerse: Mi suscripción → «Tus datos» (`suscripcion.html`), RPC
  `fijar_uso_capturas_estadisticas(p_usar)` (migración
  `20261022233000_estadisticas_interes_legitimo.sql`, ya aplicada en producción
  según schema_migrations el 2026-10-23). Pone la misma columna a false:
  los triggers dejan de contarle y el aprendizaje del índice le excluye
  (`usuariosExcluidos` de `scripts/aprendizaje/casos.mjs`, salvo el dueño).
  Los usuarios antiguos que no marcaron la casilla siguen a false.
- **Aviso a las cuentas antiguas (decisión de Mikel, 2026-10-22)**: las que
  siguen a false reciben un email (es/en/pt, `user_metadata.idioma`) y, 15
  días después, entran por interés legítimo salvo que se opongan.
  `scripts/avisos/condiciones-2026-10.mjs` + `aviso-condiciones.yml` (solo a
  mano, sin IA; `contar`, `probar`, `enviar` e `incluir`, los dos últimos
  escribiendo la misma palabra en `confirmacion`; 90 envíos/24 h; solo
  números en el registro). Migración `20261023120000_aviso_condiciones_oposicion.sql`
  (**pendiente del sí de Mikel**): `perfiles.aviso_condiciones_en` y
  `oposicion_estadisticas_en` (la pone la RPC con false, la borra con true).
  En «Tus datos», una cuenta avisada y no opuesta ve la casilla marcada:
  desmarcarla es oponerse. `enviar` necesita el secret `RESEND_API_KEY`
  también en GitHub. Test: `test/aviso-condiciones.test.js`.
- Precios: `test/hoja-condiciones.test.js` compara los de /empieza y
  /terminos con `precios-zonas.json`. Prueba en el navegador del alta y de
  «Tus datos» en `test/navegador/`.

## Idiomas: español, inglés y portugués (2026-10-09, base para Nueva Zelanda; portugués europeo desde el 2026-10-11)

**Validación del portugués (decisión de Mikel, 2026-10-12): no habrá revisión
por un nativo.** "Utiliza DeepL para comprobaciones cruzadas; no preguntaré a
nadie; valídalo tú." La valida Claude con `i18n-contraste.yml` (DeepL API
Free): se revisan una a una las claves que difieren y manda nuestro criterio
(portugués europeo, trato de "você/o seu", glosario `i18n/glosario-pt.json`).
DeepL no decide: mete brasileñismos ("link", "assinatura"), la grafía antigua
"bóia", tutea y falla términos de pesca ("Spots" → "Anúncios", "Aparejo" →
"Carpinteiro"). Primera pasada completa el 2026-10-12: 1070 claves, 223
distintas, 9 corregidas. Repetirla tras cada lote grande de textos nuevos.

Mikel abre Nueva Zelanda para pescadores en inglés. Base de idiomas sin
dependencias (PR "i18n"; los datos de NZ van aparte). El 2026-10-11 aprueba
el **portugués europeo (pt-PT)** para Portugal, Azores y Madeira: nunca
portugués de Brasil (ecrã, telemóvel, utilizador, palavra-passe; "estar a" +
infinitivo; tratamiento impersonal o "você" con moderación).

- **Núcleo**: `assets/js/i18n.js` (`window.I18n`), diccionarios
  `assets/i18n/es.js`, `en.js` y `pt.js` (envoltorio + un objeto JSON, una
  clave por línea). Los módulos ES importan `assets/js/i18n-modulo.js`. En el
  `<head>` de cada página traducida, **antes de cualquier otro script**:
  `es.js`, `en.js`, `pt.js`, `i18n.js`.
- **Qué idioma** (regla de Mikel, 2026-10-09): elegido a mano en este
  navegador (`localStorage` `costaviva.idioma`) > perfil
  (`user_metadata.idioma` de la sesión de Supabase, leído de su entrada de
  localStorage) > **región** > `navigator.languages` > español. Región:
  España y Canarias en español; Portugal, Azores y Madeira en portugués;
  Nueva Zelanda en inglés (el
  `idioma` de cada región de `assets/js/regiones.js`; las tablas de i18n.js
  se comprueban contra ella en test/i18n.test.js). La región es la última
  que conoció la app en ese navegador (`I18n.recordarPosicion(lat, lon)` al
  abrir un spot o con el GPS de la alarma, `costaviva.region`) o, si no, la
  zona horaria del dispositivo. Así un español con el móvil en inglés ve la
  app en español. En node (tests, Functions) siempre español. El selector
  (🌐 Español / English / Português) va en el menú de cuenta 👤 (`<div
  data-i18n-selector>`) y bajo el formulario de login; guarda, intenta
  `auth.updateUser({ data: { idioma } })` y recarga.
- **HTML fijo**: el texto español se queda en el HTML y se marca con
  `data-i18n="clave"` (texto), `data-i18n-html` (con marcado, solo textos
  nuestros) o `data-i18n-title|aria-label|placeholder|alt`. En español no se
  toca nada; en inglés se traduce al cargar (sin destello: el cuerpo se
  oculta hasta entonces, la pantalla de inicio se traduce antes con
  `I18n.aplicarInicio()`), y solo si el elemento sigue con el texto español
  original (lo que ya cambió el JS no se pisa).
- **Texto del JS**: `I18n.t("clave", { vars })` (plurales: valor
  `{ "one", "other" }` y `{ n }`). En los módulos se usa `I18n.t`, no un `t`
  suelto (muchos callbacks usan `t` como variable). Los scripts clásicos que
  también carga admin.html (errores.js, meteo.js...) usan
  `tr("clave", "texto español")`: el respaldo debe ser idéntico a es.js.
- **Números/unidades**: `I18n.num` (coma en es y pt, punto en en),
  `I18n.decimal`, `I18n.usaComa()`, `I18n.temp`, `I18n.metros`,
  `I18n.velocidad(kmh, "nudos")` (nudos / kn / nós), `I18n.locale()`
  (es-ES / en-NZ / pt-PT), `I18n.mesesCortos()`.
- **Motivos del índice** (`ventana-actividad.js`): cada motivo lleva `clave`,
  `vars`, `texto` (idioma de la app) y `textoEs`. Lo que se guarda en el
  diario (`resumenIndice`) va en español + clave; `paraUsuario` filtra lo
  interno por `textoEs`.
- **Datos por idioma** (fase de datos): `I18n.dato(obj, "texto")` usa
  `texto_en` en inglés; en portugués `texto_pt`, si no `texto_en`, si no el
  español. `I18n.nombre(especie)` igual con `nombres.pt` / `nombres.en`.
  Reglas expertas: `texto_en` / `texto_pt` en la regla. En especies.json todo
  `_en` tiene su `_pt` (lo exige test/i18n.test.js), y en portugués hay además
  cebos (`nombre_pt`), freza, tallas y normativa de PT/UE, vedas, reglas
  expertas y `aviso_legal_pt`. Nombres de especie en portugués: los de la
  tabla DGRM; los que puso Costaviva llevan `nombres_nota_pt`; sin nombre
  común seguro, el científico (nunca uno inventado). Urta, medregal, bicuda y
  palometa no tienen científico en los datos: siguen en español.
- **Portugal en el alta y el SOS** (`assets/js/region-pais.js`): prefijo
  +351 y las 4 primeras cifras del código postal (CP4; la restricción de la
  base de datos ya admite 4-5 cifras); emergencias, 112.
- **Glosario pt** (`i18n/glosario-pt.json`, con su fuente cada término):
  maré, preia-mar, baixa-mar, ondulação, isco, amostra, pesqueiro,
  enrocamento, defeso, tamanho mínimo... `test/i18n-glosario.test.js`
  comprueba que pt.js los usa siempre y que no hay brasileñismos.
- **Contraste con DeepL** (`scripts/i18n/contraste.mjs`, workflow manual
  `i18n-contraste.yml`, secreto `DEEPL_API_KEY`, plan gratuito, sin IA):
  traduce es.js con DeepL (PT-PT o EN-GB) y escribe `i18n/contraste-<idioma>.md`
  con las claves que difieren mucho (distancia > 0,35) o en términos del
  glosario. Es una lista para revisar a mano: DeepL no manda sobre el
  glosario.
- **SEO**: `functions/_lib/seo/idiomas.js`, **`PUBLICAR_EN = true`** desde el
  lanzamiento de NZ (2026-10-11): las páginas de Nueva Zelanda van SOLO en
  inglés bajo `/en/` con hreflang `en` + `x-default` (ver "Nueva Zelanda:
  lanzamiento"). Las de España, sin hreflang y con las canónicas de siempre.
  **Portugués (2026-10-11)**: `functions/_lib/seo/paginas-pt.js` y
  `functions/pt/**`, mismas rutas bajo `/pt/`: los 17 spots de la región
  Portugal (`/pt/spots/<slug>`, `/pt/mareas/<slug>`), sus índices
  (`/pt/spots/region/portugal`, `/pt/mareas/region/portugal`) y todas las
  especies (`/pt/especies`, `/pt/especies/<slug>`). Cada par lleva hreflang
  `es`, `pt-PT` y `x-default` (español) en las dos versiones; `/pt` a secas
  redirige a los pesqueros. Solo se publica en portugués lo que tiene `_pt`
  (lo demás no sale en /pt/). Están en el sitemap. Tests:
  `test/seo-pt.test.js`.
- **Tests**: `test/i18n.test.js` (cobertura de claves, nada sin traducir en
  las páginas de `PAGINAS_I18N` salvo `EXCEPCIONES`, es.js = texto del HTML,
  núcleo). Los tests antiguos que buscan textos en index.html leen la fuente
  con `fuenteEs()` (test/i18n-html.js): `I18n.t("clave"` vuelve a su texto.
- **Página nueva o texto nuevo**: marca el HTML, añade la clave a es.js, a
  en.js Y a pt.js. admin.html se queda en español a propósito.
- **Pendiente (inventario, sin tocar)**: emails (`avisar-fin-prueba.js`:
  bienvenida, aviso y fin de prueba, enchufe; `_lib/invitaciones.js`:
  invitación; `sos-alerta.js`: SOS a contactos; las plantillas de Supabase
  Auth ya van en tres idiomas, ver «Emails de Supabase Auth en es/en/pt»), Stripe (productos y precios en EUR en el panel de Stripe,
  Checkout sin `locale` → idioma del navegador; textos del portal), avisos al
  admin (informe diario, altas: se quedan en español), nombres de spots, ríos,
  boyas, especies, normativa, reglas expertas y zona horaria Europe/Madrid
  (fase de datos de NZ). Coordenadas °S/°E, SOS 111/+64 y código postal de
  4 cifras ya van por región (fase 2a de NZ, abajo). La identificación por
  foto devuelve nombres de especie en español.
## Zona horaria por región (2026-10-09, fase 0 de Nueva Zelanda)

- **`assets/js/regiones.js`** (módulo ES puro, test `test/zona-horaria.test.js`)
  es la única fuente: `REGIONES` (id, nombre, país, `zona`, `zonaOficial`,
  hemisferio, moneda, idioma, bbox), `regionPorCoordenadas` (ventana-actividad.js
  la reexporta), `zonaDeSpot`/`zonaPorCoordenadas`, `horaLocalISO`,
  `minutosLocales`, `agruparPorZona`, `paramZona`. El `<script>` clásico de
  index.html lo usa vía `window.Regiones` (`zonaSpot(s)`, `horaActualISO(zona)`).
- **Cada serie de Open-Meteo se pide y se lee en la zona del punto**, y su
  "ahora" también. /prevision manda `zona` por spot y pide una consulta por
  zona (`pedirPorZona`). Nada de `horaActualMadridISO()` nuevo.
- Canarias va en `Atlantic/Canary` (hasta el 2026-10-09 salía en hora de
  Madrid: mareas, bloques e índice una hora desplazados, y el diario buscaba
  la hora apuntada en la serie equivocada). Portugal (`Europe/Lisbon`, sus 17
  spots), Azores (`Atlantic/Azores`) y Madeira (`Atlantic/Madeira`) también
  en su hora desde el 2026-10-09, con el sí de Mikel (antes, hora de Madrid:
  pleamares una hora tarde, dos en Azores). Nueva Zelanda: `Pacific/Auckland`,
  hemisferio sur.
- Lo que es del negocio en España (crons, informes, emails de suscripción,
  invitaciones, cupos, marketing) va en Madrid (`ZONA_NEGOCIO`). Cada
  `"Europe/Madrid"` que quede en el código lleva "a propósito" en la línea o
  en las 4 anteriores: el test falla si no.
- Spots NZ de la fase 1 (`functions/_lib/nz/spots-nz.js`): su zona horaria va
  en `tz` (`zona` allí es la geográfica, "Northland"); `zonaDeSpot` mira los
  dos. Sus regiones MPI `nz_*` aún no están en `REGIONES` de regiones.js (por
  coordenadas sale `nueva_zelanda`): unificarlo al activar NZ.
- **Horas de boyas (2026-10-09):** `boyas[].actualizado` de /prevision es
  siempre ISO con zona. Las de Copernicus ya venían en UTC con Z; la de Nazaré
  (visor MONICAN) devuelve SDATA en la zona de `dtz` y SIN sufijo: se pide con
  `dtz=UTC` y se pasa a ISO con Z (`sdataAUtcISO`). El diario solo usa la boya
  si su lectura está a ±2 h de la hora de la salida (`boyaDeLaHora`); si no,
  el modelo de esa hora. Test `test/boya-hora.test.js`.
- Freza y vedas "general" de especies.json son de la Península: no valen en
  el hemisferio sur (`usaDatosGenerales`). NZ traerá sus propios meses; nunca
  se desplazan 6 meses.
- No regresión: `test/fixtures/zona-horaria-espana.json` se generó con
  `test/fixtures/escenarios-zona.mjs` (con Madrid fijo solo difería en
  Peniche, que ahora va en hora de Lisboa); si un cambio
  legítimo del índice lo rompe, regenerarlo con ese script y decirlo en la PR.

## Nueva Zelanda: lanzamiento (2026-10-11, "lanza ya" de Mikel)

**NZ está ACTIVA**: `REGIONES_ACTIVAS = ["es", "nz"]`. Lo de las fases de
abajo sigue valiendo salvo donde dice "oculto".

- **Spots**: 59 activos de 60 (`SPOTS_NZ`; `SPOTS_NZ_TODOS` con el que está
  fuera). Los 52 con `revisar_ubicacion` se movieron al punto de pesca real
  con la API de OSM (muelle/espigón en el agua, `leisure=fishing`, rampa para
  los de barco, playa o cabo pegados a la costa, o el punto de costa más
  cercano): `osm` = elemento elegido, `osm_antes` = punto de antes, `costa` =
  vía `natural=coastline` comprobada y distancia (< 300 m siempre). **Dusky
  Sound fuera** (`activo: false`): sin punto de acceso ni de pesca claro. El
  puerto LINZ de todos sigue siendo el mismo (más cercano; distancias al día
  en `datos/nz/linz-puertos.json`).
- **Licencia LINZ: CC BY 4.0, VERIFICADA el 2026-10-11** (respuesta escrita
  de LINZ; detalle y fórmula de atribución en "Nueva Zelanda, fase 1", más
  abajo).
- **/prevision?region=nz pública** (caché propia, `public, max-age=1800`); la
  vista previa (`vista-previa.js`) queda para regiones aún ocultas. Nunca
  vuelve a pedir todos los spots juntos: el mapa pide cada región SOLO cuando
  la enseña de cerca (`regionesEnVista`, zoom >= `ZOOM_MIN_SPOTS` = 5):
  `/prevision` (España) o `/prevision?region=nz`. Un usuario de NZ no pide
  España y al revés. El viento (`/viento-campo`) igual: rejilla de NZ solo
  si se mira NZ. `/prevision?region=nz` añade `reservas` (reservas marinas
  del DOC a < 3 km, `functions/_lib/nz/reservas-doc.js`, aviso "no fishing" +
  atribución DOC en la ficha y en /en/spots).
- **Mapa** (index.html): se aleja hasta el globo (`minZoom: 1`,
  `worldCopyJump`, `maxBounds` ±85° de latitud). Por debajo del zoom 5 no se
  pintan los spots (`#map.zoom-bajo .icono-spot`) ni se piden datos: una
  etiqueta por región ("España y Portugal", "New Zealand") lleva a ella. El
  relieve de EMODnet solo pide teselas de Europa. Selector 🌐 bajo el zoom
  ("España · Portugal · Canarias · New Zealand", `data-accion`, recuerda la
  elección en `costaviva.vistaRegion`). **Vista inicial = región del usuario
  con la regla del idioma**: elegida en el selector (o `?region=nz`) > región
  de `I18n.region()` (último spot/GPS o zona horaria) > España; NZ arranca en
  Auckland (zoom 9). El código postal solo recentra dentro de esa región.
  Las capas de mar piden `capas/nz/` cuando se mira NZ (`cambioRegionCapasMar`);
  las horas del viento salen en la hora del dispositivo (antes, UTC).
- **SEO en inglés** (`functions/en/**`, `functions/_lib/seo/paginas-en.js`,
  `carga-en.js`, zonas en `functions/_lib/nz/zonas-nz.js`): `/en/spots`,
  `/en/spots/region/<zona>`, `/en/spots/<slug>`, `/en/tides` (+ región y
  spot, horas de LINZ de hoy y mañana), `/en/species` (+ ficha, nombre inglés
  y māori, normativa = enlaces a MPI + rāhui, nunca cifras). `/en` → 301 a
  `/en/spots`. `/spots/nz-…`, `/mareas/nz-…` y `/especies/nz-…` → 301 a su
  `/en/`. Las páginas en español solo con España (`carga.js`: `SPOTS_ES`,
  especies `pais` "es"); el sitemap añade las `/en/` (hoy 450 URL: 284 de
  España, iguales, + 166 de NZ). IndexNow cubre /en/ (a diario, /en/spots y
  /en/tides de cada spot). Tests: `test/nz-region.test.js`.
- **Precio**: NZ paga en **NZD** con multiplicador manual ×1,40 (ver "Cobro:
  precios por zonas"). Revisar el texto de desistimiento de 14 días (es de la
  UE) para NZ sigue pendiente.
- **Pendiente tras el lanzamiento**: subir las capas de mar de NZ (workflow
  `fuentes-gratuitas.yml`, parte `capas_nz`; sin ellas las capas de mar en
  NZ dicen "no disponible"), revisión del inglés por un nativo y enviar el
  sitemap en Search Console. (La confirmación escrita de LINZ llegó el
  2026-10-11: licencia verificada.)

## Waikato Regional Council: ríos y mareógrafos por KiWIS (2026-11-09)

Permiso escrito (comun, `permisos/registro.json`, entidad `waikato-rc`,
ticket REQ235947): CC BY 4.0 + email de Debbie Eastwood. Condiciones
obligatorias: citar "Waikato Regional Council" con enlace a
https://www.waikatoregion.govt.nz y a la licencia CC BY 4.0, y avisar de que
el dato es provisional. Acceso KiWIS y `ts_path` de Ross Jones (WRC).

- Lógica y red en `functions/_lib/nz/kiwis-waikato.js`:
  `getTimeseriesValues` (`format=dajson`, `period=P1D`, unidad en los
  metadatos) de Waiwawa `1257/2/S/Cmd.P` y Tairua `940/2/S/Cmd.P` (caudal) y
  Raglan `857/23/TideLVL/Cmd.P`, Whitianga `1328/20/TideLVL/Cmd.P` y Kawhia
  `1869/17/TideLVL/Cmd.P` (nivel; Kawhia añadido el 2026-11-09, coordenadas
  del muelle aproximadas como las demás; solo `nz-kawhia` queda a ≤ 20 km). El parser lee dajson y csv; mm/cm → m, l/s →
  m³/s; sin unidad, un nivel > 30 se toma por mm.
- **Pocas consultas**: caché propia por estación en la Cache API (2 h el dato,
  1 h un fallo) → como mucho una petición por estación cada 2 h y centro de
  datos de Cloudflare. Sin tabla ni robot: no hace falta SQL.
- Llega con `/prevision?region=nz`: `caudales` (capa Ríos: Waiwawa y Tairua
  en `assets/datos/rios.json`, sin umbrales oficiales ni normal histórico →
  número sin color; desde el 2026-12-25 ya no hay umbrales de la mediana de
  30 días; el
  `spotCosta` lo manda el servidor porque la lista no lleva slugs de NZ),
  `nivelesMarea` y `mareaMedida` en los spots a ≤ 20 km de un mareógrafo
  (ficha: "Nivel medido…" bajo la marea de LINZ, sobre el cero de la estación,
  no comparable con la prevista). Ríos ya no está en `BOTONES_SOLO_IBERIA`.
- Cita: créditos del mapa (`mapa.atrib.waikato`, con los dos enlaces), ficha
  (`pintarMareaMedida`, enlaces + aviso) y tooltip del río
  (`mapa.waikato.cita_corta`). `test/waikato-kiwis.test.js` fija las frases.
- **Falta comprobar en vivo** (las sesiones no llegan al puerto 8080):
  forma real de dajson y unidades (ejemplos en `test/fixtures/kiwis/`), y
  afinar las coordenadas (hoy aproximadas) con `getStationList`.

## Cobro: precios por zonas y ámbitos (2026-10-11, precios confirmados por Mikel)

Todo sale de **`functions/_lib/precios-zonas.json`** (config) y
**`functions/_lib/precios.js`** (lógica pura, test `test/precios.test.js`).
`PRECIOS.md` es la tabla de todos los precios del mundo, generada sin IA.

- **Planes** (base España, IVA incluido): mensual 3,99 €, anual 34,99 € (ahorro
  calculado, 27 %; cambio de Mikel del 2026-10-11, antes 29,99) y **fundador**
  29,99 €/año para los primeros 200 suscriptores anuales (plazas compartidas
  entre regional y Mundial; se mantiene mientras siga suscrito). Eran 500
  hasta el 2026-10-11: el total vive en `plazas_fundador` de la config y en
  `plazas_fundador_restantes()` (migración `20261011235000`); el test exige
  que coincidan.
- **Ámbitos de contenido**: *regional* = Premium en la región de contenido de
  su zona (`region_contenido`: "es" = España + Portugal con Canarias, Azores y
  Madeira; "nz"); *Mundial* = todas las regiones activas (`REGIONES_ACTIVAS`
  de `functions/_lib/regiones-activas.js`: una región nueva entra sola).
  Mundial = regional de su zona × 1,5 (`factor_mundial`), hacia arriba a .99:
  5,99 / 52,99 / 44,99 €. Gratis: igual en todas las regiones.
- **Zonas**: países ISO, moneda, multiplicador y redondeo (.99 o "local":
  coronas acabadas en 9, CHF a .90). La zona del cliente es la de su país
  (`zonaDePais`); las zonas inactivas y los países sin zona van a "resto"
  (EUR ×1,0).
  - **UE/EEE: EUR ×1,0 FIJO por ley** (Reglamento UE 2018/302 de
    geobloqueo): mismas condiciones para todos sus clientes. Regional y
    Mundial son productos distintos por contenido, no por nacionalidad, y los
    dos se ofrecen igual a toda la UE. El test falla si un país de la UE/EEE
    sale de esa zona o paga distinto. **Noruega es EEE**: va en esta zona, no
    en la de renta alta.
  - **Fuera de la UE: multiplicador por renta** = RNB per cápita método Atlas
    en USD corrientes (Banco Mundial, NY.GNP.PCAP.CD, CC BY 4.0) del país ÷ la
    de España, entre 0,6 y 1,5, a 0,05. **No PPA**: con paridad de poder
    adquisitivo NZ y España quedan casi iguales; lo que importa es cuánto paga
    la gente en su moneda. Calculado para 207 países
    (`multiplicadores_pais`); solo cuenta en zonas activas.
  - **NZ: ×1,40 manual** de Mikel (2026-10-11, `multiplicador_manual`); la
    renta daría 1,25 (`multiplicador_calculado_info`, solo información). Con
    el BCE del 2026-10-09 (1 EUR = 1,9961 NZD): regional 11,99 / 97,99 /
    83,99 NZD; Mundial 17,99 / 146,99 / 125,99 NZD (versión `2026_10b`; los
    precios `2026_10` siguen en Stripe, sin archivar y sin clientes).
  - Preparadas e inactivas: AU, GB, US, CA (×1,5 o 1,45 por renta) y CH
    (redondeo local). Se activan cuando haya contenido de esa región.
- **Stripe**: un precio por ámbito y plan en EUR con `currency_options` por
  cada moneda de zona activa, `tax_behavior=inclusive`, metadatos
  `costaviva_ambito/plan/fundador` y `lookup_key`
  `cv_<ámbito>_<plan>_v<version_precios>`. Si dos zonas comparten moneda con
  importes distintos, la segunda lleva precio propio (`_z<zona>`). Los crea
  **`precios-stripe.yml`** (manual; test con `STRIPE_SECRET_KEY_TEST` desde
  cualquier rama, live con `STRIPE_SECRET_KEY` solo desde main):
  idempotente por `lookup_key`, nunca borra ni archiva, para con error si un
  precio existe con otros importes, añade monedas que falten y, con `portal`,
  configura el portal de cliente (tarjeta, facturas y cancelación al final
  del periodo; **sin cambio de plan**, que va por `/cambiar-plan`). Los ids
  quedan en `functions/_lib/stripe-ids.json` (PR del robot); sin ellos la app
  resuelve el precio por `lookup_key`.
- **Activar un país**: añadir su zona (o `activa: true`) en
  `precios-zonas.json`, `node scripts/precios/generar-md.mjs`, fusionar y
  lanzar "Precios de Stripe" (test y luego live). Nada más.
- **COBRO ACTIVO DESDE EL 2026-10-11, SIN ALTA FISCAL (decisión de Mikel,
  riesgo legal y fiscal asumido por él; rechazó lanzar sin cobrar).**
  `COBRO_ACTIVO=true` en Cloudflare Production. Stripe Tax está activo pero
  sin registros, así que **Stripe no cobra IVA aparte**: los precios llevan el
  IVA incluido y, al darse de alta, Mikel deberá ingresar a Hacienda ~17,4 %
  de lo cobrado (21/121). Mientras `alta_fiscal.pendiente` sea `true` en
  `precios-zonas.json`, el aviso sale cada lunes en el informe diario (paso
  "Cobro y precios", sin IA) y en `PRECIOS.md`; la sección 1 de
  `terminos.html` dice "pendiente de completar" (es/en/pt, `data-titular`)
  con el contacto datos@costaviva.org. Al constar el alta: datos del titular
  en los términos, registro de IVA en Stripe Tax (España/OSS),
  `STRIPE_TAX_AUTOMATICO=1` y `pendiente: false`.
- **Interruptor `COBRO_ACTIVO`**: variable de entorno de Cloudflare Pages
  (solo el texto `true` la enciende, `cobroActivo()` de `_lib/precios.js`).
  Apagada: la página de precios enseña los planes, la prueba de 14 días
  funciona, el botón de pago dice "Próximamente" (es/en/pt) y
  `/crear-checkout-stripe` responde 403 `cobro_no_activo` sin tocar Stripe.
  Cambiarla exige redeploy (trampa 1).
- **App (PR "Cobro 2/2", migración `20261011230000`)**:
  - **Prueba de 14 días de Premium sin tarjeta** desde `perfiles.creado_en`
    (`mi_estado_suscripcion()`; cuenta como Mundial). **Al acabar, plan
    gratuito, sin bloquear**: `con_acceso`/`premium` = "tiene Premium en
    alguna región"; añade `plan` (admin/permanente/invitacion/prueba/premium/
    gratis), `ambito`, `region_contenido`, `en_prueba`, `fundador`.
  - **Gratis** (todas las regiones): mapa, mareas, condiciones básicas
    (ola, viento, marea, temperatura del agua, nubes, lluvia, presión,
    índice de mar), radar de lluvia y rayos. **Premium**: índice de pesca y
    ventana de actividad, webcams, capas del mar, diario, grupos, alarma e
    identificación por foto. index.html ya no redirige: `assets/js/plan.js`
    (`premiumEn`, `avisoPremium`, `avisoFinPrueba`; test `test/plan.test.js`)
    decide por la región del spot (`paisDeRegion`) o de la vista
    (`regionDeCentro`); con plan regional fuera de su región, "Disponible con
    el plan Mundial". diario/grupos/alarma siguen mandando a la página de
    planes sin Premium. Sin estado (RPC caída) se deja ver todo.
  - **Avisos de fin de prueba**: en la app, banda arriba 3 días antes y el
    último día (`avisoFinPrueba`, cerrar = localStorage); por email (mismo
    cron de siempre, `avisar-fin-prueba.js`, emails de servicio, ES/EN por
    `user_metadata.idioma`): bienvenida, recordatorio el día 11 y fin el 14
    ("pasas al plan gratuito"; `desactivado_en` = cuándo pasó a gratis).
  - **Página de precios** (`suscripcion.html` + `GET /precios-zona`, tabla de
    la zona por `request.cf.country`): gratis, Premium regional con el anual
    destacado ("Ahorra un N %", calculado con `ahorroAnual()`, nunca escrito a mano: 27 % en EUR, 32 % en NZD), fundador con "Quedan N plazas"
    (`plazas_fundador_restantes()`, contador real: cuenta quien tiene o ha
    tenido precio de fundador salvo checkouts sin cobrar) y Mundial como
    opción secundaria. Al elegir plan sale la confirmación con la **casilla
    obligatoria, sin marcar** (texto de `assets/js/consentimiento.js`, es/en/pt,
    anual y mensual, con `VERSION`); sin ella el botón de pago no se activa y
    el servidor responde 400 `falta_aceptacion`. Recuerda "Prueba 14 días
    gratis antes de pagar".
  - **Checkout** (`crear-checkout-stripe.js`): `{ ambito, plan, idioma }`,
    zona por país de la conexión, `currency` si no es EUR, dirección de
    facturación obligatoria, `custom_text` con el desistimiento,
    `allow_promotion_codes` (salvo cupón de invitación), **sin
    `trial_period_days`** (Mikel, 2026-10-11, tras una factura de 0,00 €):
    suscribirse termina la prueba gratis, se cobra hoy y el periodo empieza
    hoy; los meses de "Invita a un amigo" pendientes se abonan como saldo en
    Stripe al pagar (`abonarMesesPendientes`, moneda e importe de su
    mensualidad). Fundador rechazado con 409 sin plazas.
  - **Cambio de plan** (`functions/cambiar-plan.js`, lógica en
    `_lib/cambio-plan.js`, test `test/cambio-plan.test.js`; decisión de
    Mikel, 2026-10-11: "No hay devoluciones sobre lo ya comprado. Solo se
    compensa la parte no disfrutada cuando se sube de plan"). **Subida**
    (mensual -> anual y/o regional -> Mundial): periodo nuevo desde ya
    (`billing_cycle_anchor=now`), abono de lo no disfrutado y cobro inmediato
    de la diferencia (`proration_behavior=always_invoice`,
    `payment_behavior=error_if_incomplete`); la página enseña antes "Pagarás
    hoy X (descontados Y no disfrutados)" (`invoices/create_preview`). El
    fundador que pasa a otro anual conserva el precio de fundador.
    **Bajada** (o mixto): se pide cuando se quiera y queda programada al final
    del periodo pagado con un subscription schedule (fase 2 sin prorrateo);
    la página dice "Tu plan cambiará a X el DD/MM/AAAA" y se puede anular
    (`{ anular: true }` -> release). Ambos exigen la casilla de condiciones.
    El portal de Stripe ya no cambia de plan (no admite el ancla "now" en
    cambios del mismo intervalo). Prueba real en modo test:
    `probar-cambio-plan.yml` (tarjeta de prueba de Stripe, borra lo que crea). Opcionales en Cloudflare: `STRIPE_TAX_AUTOMATICO=1`
    (automatic_tax) y `STRIPE_TOS_EN_CHECKOUT=1`.
  - **Webhook**: periodo/ámbito/fundador por los metadatos del precio
    (`datosDePrecio`), zona y región por los de la suscripción, moneda, país
    de facturación (avisa en el log si su zona no es la cobrada), código
    promocional usado (`codigo_promocional`), `fundador_desde`, e
    `invoice.upcoming` → email de aviso de renovación del plan anual.
  - **Legal (decisión de Mikel, 2026-10-11: "el anual no se reembolsa, se
    pierde todo el año")**: vía de contenido digital con ejecución inmediata
    (art. 103.m TRLGDCU, art. 16.m Directiva 2011/83/UE). Casilla en nuestra
    página; en el checkout, el mismo texto junto al pago (o junto a la casilla
    de términos de Stripe con `STRIPE_TOS_EN_CHECKOUT=1`); la aceptación se
    guarda en `eventos_uso` (`acepta_condiciones_pago`: versión, idioma,
    plan, fecha; sin SQL nuevo) y en los metadatos de Stripe
    (`aceptacion_version/idioma/fecha`); tras el pago, email de confirmación
    (soporte duradero) con el texto aceptado y el enlace a los términos.
    `terminos.html` (ES/EN): renuncia expresa al desistimiento, no reembolso
    del periodo pagado (tampoco el anual), cancelar solo detiene la
    renovación, y las devoluciones que imponga la ley (servicio no prestado o
    defectuoso) se mantienen. `privacidad.html` explica los datos de pago.
    Si cambia el texto de la casilla, sube `VERSION`.
- **Robots sin IA**: `precios-semanal.yml` (lunes) refresca `cambio_actual`
  del BCE y regenera `PRECIOS.md` y `datos/precios-resumen.md` (tabla "Precios
  vigentes" para el resumen de los lunes); si el equivalente en EUR de una
  zona activa se mueve > 10 % lo marca como propuesta, nunca cambia precios.
  `multiplicadores-anual.yml` (15 de julio) recalcula la renta y el cambio y
  **abre una PR**; si cambian importes sube `version_precios` (precios nuevos
  en Stripe tras fusionar; los clientes existentes conservan el suyo). Los
  manuales y los fijos no se tocan.

## Nueva Zelanda, fase 1: mareas LINZ, 60 spots y reservas DOC (2026-10-09; OCULTO hasta el lanzamiento del 2026-10-11)

Plan completo de NZ: investigación del 2026-10-09 (fuentes, especies,
normativa, precio y fases). Esta fase deja los datos y la lógica en el repo
**sin que nada se vea**: ni mapa, ni /prevision, ni SEO, ni sitemap, ni
marketing.

**Interruptor:** `REGIONES_ACTIVAS` en `functions/_lib/regiones-activas.js`
(desde el 2026-10-11 `["es", "nz"]`). Los spots NZ solo entran en `SPOTS` (prevision.js, y con
ellos /prevision, /spots, sitemap, /registrar-presion y los scripts que leen
SPOTS) cuando "nz" está en la lista. `test/nz-region.test.js` falla si con
el interruptor apagado aparece algo de NZ en SPOTS, el sitemap, los `.html`,
`tarjetas-mapa.js` o los scripts de marketing. **Activarlo es cosa de Mikel**
y antes falta: mover los spots con `revisar_ubicacion` (la licencia de LINZ
ya está verificada, 2026-10-11), la migración del código postal y mirar la cuota de
Open-Meteo (la zona horaria, /prevision por región, el mapa y el diario ya
están: fase 2a, más abajo). Al activar, quitar NZ de las aserciones de
"oculto" de test/nz-region.test.js.

**Spots** (`functions/_lib/nz/spots-nz.js`, 60, slug `nz-…`): `pais: "nz"`,
`tz: "Pacific/Auckland"`, `region` = área de pesca recreativa de MPI
(`nz_auckland_kermadec`, `nz_central`, `nz_challenger`, `nz_south_east`,
`nz_kaikoura`, `nz_southland`, `nz_fiordland`; asignada a mano por la costa,
hay que cotejarla con la regulación porque la capa de límites de MPI es "for
internal use only"), `zona` (las 14 del plan), `modalidades`, `osm` y
`puerto_linz`. **52 de 60 llevan `revisar_ubicacion: true`**: su punto es el
centro del pueblo, del fiordo o de un edificio (place=*, boundary, bay, peak,
amenity, tourism), no el pesquero. Chatham y Kermadec, fuera (antimeridiano).

**Mareas LINZ** (`functions/_lib/nz/mareas-linz.js`, lógica pura):
- Datos en `datos/nz/` (no públicos: `/datos/` no está en la lista blanca de
  rutas): `linz-puertos.json` (87 tablas con coordenadas, 320 secundarios con
  diferencias y MHWS/MLWS, y el puerto de cada spot) y `linz-mareas-AAAA.json`
  (pleamares y bajamares en UTC de las 36 tablas que usan los spots, formato
  compacto, ~390 KB por año; hoy 2026 y 2027).
- Puerto de cada spot: el más cercano (`asignarPuerto`), con 1 km de ventaja
  para los que tienen tabla propia. 36 spots usan tabla propia y 24 se
  calculan como secundarios (hora + diferencia media; altura =
  (h − NMM estándar) × razón + NMM secundario, el método de LINZ).
  Comprobado contra las tablas propias de LINZ en 2026: Leigh desde Auckland,
  mediana 4 min y 6 cm; Akaroa desde Lyttelton, 5 min y 10 cm; Oamaru desde
  Timaru, el peor, 25 min y 10 cm.
- `mareaSpotNZ(spot, catalogo, anios, ahora)` devuelve la misma forma que
  `calcularMarea()` de España (`altura`, `tendencia`, `proximas`,
  `coeficiente`) más `puerto`, `fuente`, `atribucion` y `aviso`. Alturas
  sobre el cero de la carta; interpolación coseno entre extremos; horas de
  LINZ ("Local Std or Daylight Time") pasadas a UTC con `Pacific/Auckland`.
- **Coeficiente NZ** (propio, escala 20-120 como el español): 100 × rango de
  la pleamar / (MHWS − MLWS) del puerto. 100 = marea viva media; las muertas
  medias quedan en ~65 (en NZ son menos muertas que en Brest). El del día es
  el mayor de sus pleamares. No es un dato oficial de LINZ.
- Regenerar: workflow manual `linz-mareas.yml` (sin IA; deja los datos en
  una rama `robot/nz-datos-<run>` con PR, no toca main ni el bucket) o
  `node scripts/fuentes/linz-mareas.mjs [--anios 2028,2029] [--cache DIR]`.
  `--comprobar` falla si el puerto de algún spot cambiaría; entonces hay que
  regenerar `spots-nz.js`. Tests: `test/nz-mareas.test.js`, con tablas reales
  de Auckland, Leigh y Lyttelton 2026 en `test/fixtures/linz/`.
- **Licencia LINZ: CC BY 4.0, VERIFICADA el 2026-10-11.** Respuesta escrita
  de atención al cliente de LINZ (customersupport@linz.govt.nz) a Mikel:
  "Copyright information is found on our website at the following link:
  https://www.linz.govt.nz/products-services/tides-and-tidal-streams/tide-predictions".
  Esa página dice "Crown copyright ©" y enlaza a
  https://www.linz.govt.nz/copyright, que dice que, salvo indicación en
  contra, el contenido de LINZ va con licencia Creative Commons Attribution
  4.0 International (https://creativecommons.org/licenses/by/4.0/, permite
  uso comercial); no hay excepción para las predicciones de mareas (solo
  para los datos del LINZ Data Service, que no usamos). Atribución por
  escrito, sin logos. Somos **obra adaptada** (calculamos las mareas de cada
  spot a partir de sus tablas y constantes), así que va la fórmula de obra
  adaptada, literal: "This work is based on Toitū Te Whenua Land Information
  New Zealand data which are licensed by Toitū Te Whenua Land Information
  New Zealand for re-use under the Creative Commons Attribution 4.0
  International licence." (`ATRIBUCION_LINZ`, en `/prevision` y en las
  páginas /en/ con enlace a la licencia). Donde hay poco sitio (panel y
  créditos del mapa, en/es/pt) va abreviada, `ATRIBUCION_LINZ_CORTA` y
  `mapa.atrib.linz`: siempre el nombre completo "Toitū Te Whenua Land
  Information New Zealand", "based on" y "CC BY 4.0" con enlace
  (`URL_LICENCIA_LINZ`). Además, el aviso "Not official tide tables as
  specified in Maritime Rules Part 25" (`AVISO_LINZ`). `test/nz-region.test.js`
  fija las frases.

**Reservas marinas DOC** (`datos/nz/reservas-marinas-doc.geojson`, 49
reservas, ~185 KB, simplificadas a 0,0005° en el servidor de ArcGIS):
licencia **CC BY 4.0 verificada** en la ficha del elemento
`0e74f9682502447c9a14d51340512361`. Atribución: "Marine reserves: Department
of Conservation (DOC), Crown copyright, CC BY 4.0". Solo para dibujar la capa
futura, no para decidir al metro si un punto está dentro. Script:
`scripts/fuentes/doc-reservas-marinas.mjs` (lo lanza el mismo workflow).

**Cuota de Open-Meteo con los 60 spots (estimación, no hay nada activo).**
Open-Meteo cuenta por ubicación (más de 10 variables o de 14 días
multiplican). Por spot y día, con la caché actual:
- /prevision: marine (7 variables, 2 días) + forecast (5 variables) = 2
  llamadas por spot en cada fallo de caché; la caché es de 30 min **por
  centro de datos de Cloudflare**: ≥ 48 fallos al día por centro con tráfico
  → 96 llamadas/spot/día por centro.
- /registrar-presion cada hora: presión 24/día; coeficiente de España (24
  días de `sea_level_height_msl`, cuenta 1,7) 41/día. En NZ el coeficiente
  sale de LINZ, así que esas 41 sobran si se excluyen los spots NZ del lote.
- Hoy (105 spots, un solo centro de datos): ~105 × 161 ≈ 16.900/día ≈ 507.000
  al mes. **NZ añadiría ~60 × 120 ≈ 7.200/día ≈ 216.000/mes (+43 %)**, si sus
  usuarios caen en el mismo centro.
- Pero los usuarios de NZ entran por Auckland/Sídney, otro centro con su
  propia caché. Si /prevision sigue pidiendo todos los spots juntos, cada
  centro pide los 165: ≈ 39.900/día ≈ 1,2 M/mes, por encima del plan Standard
  (1 M). **Separando /prevision por región** (NZ pide solo los 60): ≈
  24.100/día ≈ 723.000/mes. Cada centro de datos más de España suma ~10.000
  al día.
- Aparte, y según uso: el proxy `/meteo/` (por spot pulsado, caché 30-60 min
  por centro) y `/viento-campo` (256 puntos por recuadro del mapa cada 30 min).
- Mikel tiene que mirar en el panel de cliente de Open-Meteo el consumo real
  antes de activar NZ: estas cifras son el mínimo con tráfico continuo.

## Nueva Zelanda, fase 2a: /prevision por región, vista previa, ficha, SOS y alta (2026-10-09)

Era **todo oculto** hasta el lanzamiento (2026-10-11, arriba): la vista previa
solo aplica ya a regiones que no estén en `REGIONES_ACTIVAS`.

- **/prevision por región.** Sin parámetro (o `?region=es`): España exactamente
  como antes, con `SPOTS_ES` (los 105; `SPOTS` = `SPOTS_ES` + regiones
  activas, lo que leen /spots, sitemap y scripts) y la misma clave de caché.
  `?region=nz`: solo los 60 de NZ, una consulta por API a Open-Meteo en
  `Pacific/Auckland` **sin** `sea_level_height_msl` (la marea sale de LINZ),
  sin boyas/ríos/AEMET/cámaras, con `marea` = `mareaSpotNZ` (atribución y
  aviso de LINZ), `region`, `normativa`, `revisarUbicacion`. Caché propia
  (`?region=nz`, o `?region=nz&vista-previa=1` para la previa). `&lista=1`
  devuelve solo la lista (sin Open-Meteo; la usa el diario). Región
  desconocida → 404. Los datos de `datos/nz/` se leen con `env.ASSETS.fetch`
  (no pasan por el middleware; siguen sin ser públicos).
  `/registrar-presion` pide el coeficiente de Open-Meteo solo para `SPOTS_ES`.
- **Vista previa** (`functions/_lib/vista-previa.js`): con la región
  apagada, `/prevision?region=nz` responde solo a un admin (JWT →
  `requireAdmin`, `es_admin()`) o con `?clave=` igual al secret opcional
  `VISTA_PREVIA_CLAVE` de Cloudflare Pages (tiempo constante; sin secret, la
  vía de la clave rechaza). A los demás, 404. La autorización va **antes** de
  la caché. En la app: **`/?region=nz`** (mapa) y **`/diario.html?region=nz`**
  (desplegable), logueado como admin, o añadiendo `&clave=...`. Aviso amarillo
  arriba; el mapa se centra en NZ.
- **Ficha NZ** (index.html): coordenadas °S/°E (`formatoCoordenadas`, antes
  "°N, °W" fijo), puerto LINZ + atribución + aviso bajo la marea
  (`panelMareaFuente`), punto por revisar, y normativa **solo enlace**
  (`assets/js/normativa-nz.js`: página de MPI de cada área, app NZ Fishing
  Rules y aviso de rāhui; URLs comprobadas por título en el buscador porque
  mpi.govt.nz bloquea descargas). Ninguna cifra.
- **Diario**: le faltaban los 10 spots de Gipuzkoa (arreglado);
  `test/listas-spots.test.js` mantiene iguales las 3 copias (prevision.js,
  index.html, diario.html). No se unifican en un fichero: los HTML sin build
  necesitan la lista antes de la primera respuesta. En el diario la marea de
  una salida en NZ sale aún de Open-Meteo (aproximada); pasarla a LINZ es
  pendiente.
- **SOS** (`assets/js/region-pais.js`, `I18n.region()`): en NZ el botón
  marca 111 (texto y `tel:`), los teléfonos sin + se toman como +64 ("021…"
  → +6421…) y el email del SOS dice 111 según la posición. España sin cambios.
- **Alta**: en la región NZ el código postal es de 4 cifras (`login.cp_4`);
  `/geocodificar?cp=` busca 4 cifras en New Zealand. **Necesita la migración
  `20261009190000_codigo_postal_nz.sql`** (CHECK `^[0-9]{4,5}$`, PR aparte
  sin fusionar para que el vigía de esquema no avise de una migración sin
  aplicar): sin ella, un alta de NZ falla al crear el perfil. Fusionarla y
  aplicarla con `aplicar-migraciones.yml` antes de activar NZ.
- Tests: `test/nz-fase2.test.js` (región oculta → 404 sin Open-Meteo, admin
  y clave → 200 con solo NZ, caché separada, España igual, normativa sin
  cifras, SOS, alta) y `test/listas-spots.test.js`.

## Publicación automática con veto de 12 h y fusión sola de las PR del robot de SEO (2026-10-11)

**Regla nueva de Mikel (2026-10-11), respondiendo a cómo publicar en redes:
"Automático con veto"** ("no podemos estar improvisando ni aprobando uno a
uno"). **Sustituye a la regla anterior ("nada sin su publica")**: desde hoy
es "automático con veto de 12 h". El publicador manual sigue existiendo.

- **Flujo**: los robots (`robot-marketing-instagram.yml`,
  `robot-reel-instagram.yml`) preparan la pieza y abren el Issue de aviso
  (etiqueta `marketing`) la víspera, con la imagen o el vídeo, los textos,
  los hashtags y la hora a la que saldrá sola. `publicar-con-veto.yml` mira
  cada 30 min los Issues abiertos (pg_cron:
  `20261011200000_programador_publicar_veto.sql`, **SIN APLICAR**, a los 05 y
  35; el `schedule:` "17,47 * * * *" es el respaldo) y, si a la hora prevista
  no hay veto, publica en Instagram y Facebook con
  `scripts/marketing/publicar-pieza.mjs` (la misma lógica que el manual,
  mismo grupo de `concurrency`) y cierra el Issue con los enlaces.
- **Nueva Zelanda: también sola con veto desde el 2026-11-07** (Mikel:
  "Publica"; hasta entonces solo con su OK, y las que nadie aprobó se
  perdían). El máximo de 1 al día por red cuenta por mercado
  (`publicadaHoy(..., mercado)`, el de cada publicación sale de su campaña:
  `-nz-`): España a las 09:00 y NZ a las 19:00 de Madrid no se pisan. La
  hora de cada pieza se lee en la zona de su mercado (`momentoPublicacion`;
  hasta el 2026-11-07 era siempre Madrid y #420 se iba 12 h tarde). Sus
  reels siguen sin clip si su ficha no dice `persona_identificable: false`.
- **Cómo veta Mikel** (basta una): etiqueta `veto` en el Issue, o un
  comentario suyo (autor = dueño del repo) con la palabra "no" o "veto" (en
  caso de duda gana el veto; los comentarios de otros no vetan). Interruptor
  general: **variable de repositorio `PUBLICACION_AUTOMATICA`**; si no es
  `true`, no se publica nada solo (el job ni arranca y el Issue lo dice).
  **No existe todavía: la crea Mikel** (Settings → Secrets and variables →
  Actions → Variables → `PUBLICACION_AUTOMATICA` = `true`) cuando quiera
  empezar. `AUTOMATION_PAUSED=true` también lo para.
- **Barreras** (`scripts/marketing/veto.mjs`, test
  `test/publicacion-veto.test.js`): 12 h de aviso como mínimo (si el Issue
  llega tarde, sale 12 h después del aviso, nunca antes; el contenedor de
  Instagram caduca a las 24 h, pero desde el 2026-11-30 `publicar-pieza.mjs`
  lo rehace solo con la pieza del Issue; si pasan más de 6 h de su hora, no
  sale sola y se avisa);
  como mucho 1 publicación al día por red (`posts-publicados.jsonl`,
  `posts-facebook.jsonl`) y nunca repite una ya publicada; solo piezas
  propias servidas desde `costaviva.org/assets/marketing/` (nunca webcams de
  terceros) y reels solo sin clip o con un clip cuya `.licencia.json` diga
  `"persona_identificable": false` (el de `coverr-pescador-costa-rocosa`
  dice `true`: ese reel solo sale a mano; un clip propio necesita su
  `.licencia.json` con ese campo); textos sin huecos (`{ENLACE}`,
  `undefined`, `NaN`, `null`): solo datos reales. Token: antes de publicar
  se comprueba como en `comprobar-token-instagram.yml`
  (`scripts/marketing/estado-token.mjs`, mismos permisos): inválido o sin
  permisos de Instagram = no publica y avisa en el Issue; sin
  `pages_manage_posts` (el caso de hoy) publica solo en Instagram y lo anota.
  Si algo falla (pieza dudosa, caducada, error al publicar), el Issue queda
  con la etiqueta `revisar-publicacion` y no se reintenta: decide Mikel. Los
  avisos llevan una marca invisible para no repetirse cada 30 min.

**Fusión automática de las PR del robot de SEO (Mikel, 2026-10-11: que
trabaje de forma autónoma).** `fusion-robot-seo.yml` (hermano de
`robot-diseno-pr.yml`, `workflow_run` de "Tests"; corre el código de main y
de la PR solo lee los nombres de los ficheros) fusiona con squash las PR de
`robot/palabras-*` y `robot/etiquetas-olas-*` cuando todos los checks del
commit están en verde, SOLO si todos los ficheros están en la lista blanca de
`scripts/seo/fusion-automatica.mjs` (test `test/fusion-robot.test.js`):
- `robot/palabras-*`: páginas públicas generadas (`functions/mareas|spots|
  especies|en|tecnicas/**.js`), metadatos (`functions/_lib/seo/paginas.js`,
  `paginas-en.js`, `datos.js`, `sitemap.js`, `sitemap.xml`, `robots.txt`),
  `datos-robots/**` y `seo/**`. Como mucho **3 fusiones automáticas en 7
  días** (cuentan las PR con la etiqueta `fusion-automatica`).
- `robot/etiquetas-olas-*`: solo `datos-robots/oleaje-camaras/**`.
- Lista negra que gana siempre: `.github/`, `supabase/`,
  `functions/_middleware.js`, el resto de `functions/_lib/` (también
  `rutas-publicas.js`: una página nueva con ruta pública nueva la revisa
  Mikel) y cualquier ruta con cobro, login, suscripción, stripe, checkout,
  auth, pago, referidos, invitaciones o admin. `login.html` e `index.html`
  tampoco entran.
- **Solo ramas de este repo** (auditoría 2026-11-30): el job exige
  `workflow_run.head_repository.full_name == github.repository` y el script
  (`prDeConfianza`) rechaza las PR con `isCrossRepository` o cuyo
  `headRepositoryOwner` no es el dueño. Una PR desde un fork con rama
  `robot/palabras-*` no se fusiona nunca.
- Si algún fichero queda fuera, la PR se queda abierta con la etiqueta
  `revisar` y un comentario con la lista. Límite semanal o checks en rojo:
  abierta, con comentario. Las demás ramas `robot/*` (diseño, especies,
  aprendizaje) siguen esperando a Mikel. Reintento a mano: Actions →
  "Fusionar solas las PR del robot de SEO" → `rama`.
- Pendiente: el texto de la rutina en comun (`rutinas/robot-seo-redes.md`)
  aún dice "la fusiona Mikel" y "cada pieza sale solo con el OK de Mikel".

## Captación: redes, calendario, métricas e "Invita a un amigo" (2026-10-09)

Fase decidida por Mikel: todo a conseguir usuarios (arranque,
2026-10-09). Cuatro piezas, todas sin IA y a coste 0:

1. **Instagram + Facebook, mismo flujo** (desde el 2026-10-11, automático
   con veto de 12 h: ver la sección de arriba). Los robots
   (`robot-marketing-instagram.yml`, `robot-reel-instagram.yml`) crean el
   borrador de Instagram y abren UN Issue (etiqueta `marketing`) con los dos
   textos y la pieza entera en un bloque invisible
   (`scripts/marketing/pieza-issue.mjs`). En Facebook no se crea nada antes del
   OK (la API de Páginas no guarda borradores). Publicar: Actions →
   **Publicar post de Instagram** → `issue_number` y `redes` (las dos, solo
   Instagram o solo Facebook) → `scripts/marketing/publicar-pieza.mjs`.
   Instagram: `/media_publish`. Facebook: Page token sacado del token del
   Usuario del Sistema (`/{page}?fields=access_token`); foto con
   `/{page}/photos`, reel con `/{page}/video_reels` (start, subida por URL a
   `rupload.facebook.com`, finish). Lo publicado en Facebook se apunta en
   `posts-facebook.jsonl` (el de Instagram sigue en `posts-publicados.jsonl`).
   Códigos de salida: 3 token caducado, 4 falta permiso/`META_PAGE_ID`.
   **Facebook (pasos de Mikel, 2026-10-09):** el token actual (Usuario del
   Sistema "Costaviva", no caduca) NO tiene `pages_manage_posts`. Hay que
   generar uno nuevo con ese permiso además de los 5 de siempre (ver "Token de
   Instagram", paso 4) y guardarlo con `gh secret set META_PAGE_ACCESS_TOKEN`
   (nunca por chat). `comprobar-token-instagram.yml` ya exige
   `pages_manage_posts` y que la Página `META_PAGE_ID` devuelva su Page token.
2. **Calendario fiable** (`scripts/marketing/calendario.mjs`): martes 08:00
   especie, jueves 13:00 función de la app (diario → grupos → alarma),
   viernes 08:00 condiciones, sábado 09:00 reel. La pieza se prepara la
   VÍSPERA a las ~19:30 con los datos de la hora de publicación (índice,
   bloque de `/prevision`, pleamar/bajamar del día desde `nivelMar`) para
   que Mikel solo apruebe por la mañana (el contenedor de Instagram caduca a
   las 24 h). Reloj: pg_cron (`20261009130000_programador_marketing.sql`:
   L/X/J 17:30 UTC posts, V 17:10 UTC reel); el `schedule:` de GitHub es el
   respaldo una hora después y no repite (`calendario-estado.json`). A mano:
   inputs `fecha` y `tipo`. Cada texto lleva `{ENLACE}`, que
   `publicar-borrador-instagram.mjs` cambia por
   `costaviva.org/empieza?utm_source=instagram|facebook&utm_medium=social&utm_campaign=<AAAAMMDD-pieza>`.
   Enlace de la bio de Instagram (a mano, Mikel):
   `https://costaviva.org/empieza?utm_source=instagram&utm_medium=social&utm_campaign=bio`.
   **Nueva Zelanda (2026-10-11, pedido de Mikel):** el mismo calendario tiene
   huecos con `mercado: "nz"` en `Pacific/Auckland` (`MERCADOS`): martes
   07:00 especie, viernes 07:00 condiciones, sábado 07:00 reel (condiciones o
   especie, `rotacion-reels-nz.json`). Sin función de la app (sus pantallas
   están en español). Se preparan la víspera por la tarde de NZ: pg_cron
   (posts L/J 05:40 UTC, reel V 05:20 UTC; migración
   `20261012090000_programador_marketing_nz.sql`, aplicada en producción el 2026-10-12 con el sí de
   Mikel) con `lanzar_marketing_nz()`, que solo admite los dos
   robots de marketing y siempre manda `mercado=nz` (la función general lanza
   sin inputs = España); el segundo `schedule:` de GitHub (06:40 / 06:20
   UTC) es el respaldo; sin fecha, antes de las 12:00 locales no se
   prepara nada (un respaldo retrasado haría la de pasado mañana, #404).
   Mikel las ve por la mañana y se publican a
   las 20:00 (19:00 en invierno de NZ) de la víspera en España; el Issue dice
   las dos horas (`textoCuando`) y lleva "🇳🇿 NZ" en el título. Clave del
   estado `AAAA-MM-DD-post-nz` (no choca con la de España). Desde el
   2026-11-07 salen solas con el veto de 12 h, como las de España. Mismo `{ENLACE}` y UTM (campaña
   `AAAAMMDD-especies-nz-…` / `-condiciones-nz-…`; en Instagram "or tap the
   link in bio"). Tema: zonas de `ZONAS_NZ` en ciclos completos
   (`rotacion-zonas-nz.json`), dentro del ciclo primero la más buscada en NZ
   (`/en/spots/region/…`), y el spot y la especie por
   `datos-robots/seo/palabras-nz.json` (`mercado: "nz"` en
   `palabras-redes.mjs`; los términos de España no cuentan). A mano: input
   `mercado` (es/nz) de los dos robots.
3. **Métricas sin IA.** `/empieza` (`empieza.html`, noindex) es la entrada
   de campañas y amigos y lleva a `/login?alta=1`. Primer contacto:
   `assets/js/origen.js` (UTM o dominio del referrer, solo listas cerradas,
   localStorage 90 días) viaja en el metadato del alta (`origen`, `ref`) y el
   trigger `registrar_origen_alta()` lo copia a `origen_altas`. Visitas:
   `functions/_middleware.js` + `_lib/visitas.js` suman en segundo plano un
   recuento por día/página/fuente/campaña (`contar_visita_publica`, la única
   función con EXECUTE para anon, marcada anon-ok); sin IP, navegador ni
   cookies; los botones "Empieza gratis" de /mareas, /spots y /especies llevan
   la fuente de quien llega de fuera. `metricas_captacion()` (service_role) y
   `admin_metricas_captacion()` (es_admin): visitas por fuente, altas (y por
   fuente), invitaciones canjeadas, amigos, **prueba → pago** (estrella del
   norte: altas confirmadas sin admin/pruebas/permanentes/invitación 100 %,
   terminadas = 8 días; paga = `suscripciones.primer_pago_en`, que pone el
   webhook la primera vez que ve `active`) y retención semana 2/4 (eventos_uso
   en días 7-13 / 21-27). Se ven en admin.html ("📈 Captación") y en el
   informe diario de los lunes (paso "Captación", `scripts/captacion/`).
   `privacidad.html` lo explica.
4. **"Invita a un amigo"** (aprobado por Mikel, ACTIVADO por defecto;
   interruptor `ajustes_app.referidos_activo`). Enlace en suscripcion.html
   (y "🎁 Invita a un amigo" del menú de cuenta): `/empieza?ref=CODIGO`. Si
   el amigo paga de verdad (suscripción `active`), quien invita gana 1 mes:
   saldo a favor de 3,99 € en Stripe si ya está suscrito
   (`balance_transactions`, Idempotency-Key por amigo) o +30 días de prueba
   al suscribirse (`crear-checkout-stripe.js`, máx. 3, metadata
   `referidos_dias`). Protecciones: un amigo una vez en la vida (hash del
   email normalizado), nada de autoinvitarse (Gmail sin puntos ni +alias),
   misma tarjeta que quien invita o repetida entre sus amigos = sin premio
   (huella de Stripe, guardada como hash), máx. 12 meses/año, >10 altas en
   24 h con un código = no cuentan. Lógica en
   `20261009110000_invita_a_un_amigo.sql` y `functions/_lib/referidos.js`.

Migraciones `20261009100000`-`20261009130000` **sin aplicar** (esperan el sí
de Mikel); el baseline del vigía ya lleva las 5 tablas nuevas, así que el
vigía saldrá en rojo hasta aplicarlas. Tests: `test/captacion.test.js`,
`test/calendario-marketing.test.js`.

## Embudo de 7 días en el email del informe diario (2026-12-02, Mikel: «haz todo»)

Cada día, **solo en el email** (como «Errores en el navegador»; nunca en el
Issue ni en el log, el repo es público): los 7 últimos días cerrados (hora de
Madrid, hasta ayer) frente a los 7 anteriores, con el % de cada paso sobre el
anterior: visitas a páginas públicas (mareas, spots, especies, también /en;
sin /login ni /empieza) → clic en la llamada (`paso_cta`, sin los clics en
/empieza) → visitas a /empieza → alta empezada (`paso_alta`, % sobre
llamada + empieza) → alta enviada (`paso_alta_ok`) → altas (perfiles nuevos)
→ con el email confirmado → checkout iniciado (personas distintas con
`iniciar_checkout`) → primer pago (`suscripciones.primer_pago_en`). Debajo,
las visitas por fuente (buscadores, redes, directo, otros).

- Números: `public.embudo_semanal()` (migración
  `20261202200000_embudo_semanal.sql`, **sin aplicar**, solo service_role,
  sin tablas ni policies). Altas, checkouts y pagos excluyen como
  `metricas_captacion()`: administradores, `admin+`, accesos permanentes e
  invitaciones del 100 %. Solo recuentos.
- Texto: `functions/_lib/embudo.js`, lo añade
  `functions/informe-diario-email.js` tras los errores del navegador. Sin la
  migración, la línea dice «falta aplicar la migración…». Una subpetición más.
- Prueba: `test/embudo-informe.test.js` (la importa `test/efectividad.test.js`).

## Embudo por canal y página de entrada (2027-01-02, pedido del comité)

Cada lunes, dentro de `kpis.yml` (paso «Embudo por canal de los lunes»; a
mano, input `embudo`), sin IA y solo en lectura: `scripts/kpis/embudo.mjs`
mide la semana ISO cerrada (hora de Madrid) y escribe en **comun (privado)**
`kpis/costaviva/embudo/AAAA-Www.json` y `EMBUDO.md`. En este repo y en el log,
nada con recuentos de personas (`test/sin-recuentos-publicos.test.js`, con
`activados_7d`, `retenidos_*` y `premium_30d` en `CLAVES_RECUENTO`).

- **Visitas** (páginas vistas, `visitas_publicas`): por canal y por página
  (`visitas_paginas` sin /empieza ni /login ni pasos; `visitas_empieza` aparte).
- **Cohortes** de altas de las 10 últimas semanas (exclusiones de
  `idsExcluidos`): altas → `activados_7d` (regla `activado` de los KPIs) →
  `retenidos_7d` (uso entre el día 7 y el 13) → `retenidos_30d` (día 30-36) →
  `premium_30d` (`primer_pago_en` en 30 días). `null` = ventana sin cerrar.
- **Canal** = familia de la campaña (`FAMILIAS`: seo-nz-fish, seo-nz-alert,
  seo-nz-tides, seo-nz-spots, bio, reels, vacia-el-mar…) o, sin ella, la
  fuente (google-organico, instagram, directo…); `web-<página>` de
  `hrefConOrigen` cuenta por su fuente. Campaña nueva con familia propia: a
  `FAMILIAS`. **Entrada** de un alta: `origen_altas.pagina` afinada con la
  campaña (`entradaDeAlta`), porque `origen.js` guarda «otra» para /en/, /pt/ y
  «Vacía el mar».
- Personas entre 1 y 4: «<5»; tasas solo con denominador ≥ 5 y numerador 0
  o ≥ 5. Test: `test/embudo-canal.test.js`.

## KPIs de facturación (2026-10-11)

Objetivo de Mikel: facturación como estrella polar (MRR en €/mes, con los
anuales a 1/12). Todo sin IA y solo en lectura de producción.

**Los KPIs son PRIVADOS (decisión de Mikel, 2026-10-11).** Este repo es
público: aquí solo hay código (`scripts/kpis/`) y los objetivos
(`datos-robots/kpis/objetivos.json`). El histórico, `KPIS.md`, `mrr.svg`,
`resumen.json`, `cambios.jsonl` y el ranking de socios viven en
**`Mikel1972/comun`, carpeta `kpis/costaviva/`** (`scripts/kpis/rutas.mjs`;
`KPIS_DIR`, por defecto `../comun/kpis/costaviva`). Nunca escribas cifras de
facturación, MRR ni datos de clientes en este repo (commits, PR,
SEO_ROBOT.md, propuestas). Del 11-oct quedaron en el historial de git de este
repo un `KPIS.md` y un `historico.jsonl` con solo recuentos y MRR 0 € (sin
personas ni ids).

- **Objetivos** en `datos-robots/kpis/objetivos.json` (se cambian ahí, sin
  tocar código): 10 quincenas (Q1 cierra el 26-oct, Q10 el 11-mar-2027) y
  tres escenarios de MRR. **Objetivo oficial: ambicioso** (10 → 1.017 €);
  **suelo de alarma: base** (6 → 411 €); prudente solo como referencia; los
  4.000 € iniciales quedan como línea de referencia (exigirían publicidad de
  pago). Semáforo: verde ≥ ambicioso, ámbar entre base y ambicioso, rojo <
  base. Dos cierres seguidos bajo el base = aviso a Mikel (Issue de los
  lunes, vía la rutina). Sin ajustes estacionales (decisión de Mikel). Los
  supuestos del embudo (visita → alta 4 %, alta → pago 3 %, ARPU 3,25 €,
  +15 % por bajas) valen hasta que el real tiene casos suficientes.
- **`kpis.yml`** (diario 05:37 UTC) clona comun con `APRENDIZAJE_TOKEN`;
  `scripts/kpis/recoger.mjs` AÑADE a `kpis/costaviva/historico.jsonl` una
  línea por día cerrado (hora de Madrid): visitas, altas (sin admin, pruebas,
  permanentes ni invitaciones del 100 %), canales, cohortes de activación y
  retención, pagos nuevos, cancelaciones, facturado y, en la última, el stock
  (MRR, suscriptores, socios). Nunca se reescribe. Supabase con la
  service_role SOLO GET; Stripe con `STRIPE_SECRET_KEY` (la clave restringida
  única de Costaviva; `STRIPE_KPI_KEY` de respaldo) solo con GET; sin clave,
  MRR a precio de lista desde `suscripciones` y lo dice. Los lunes
  `scripts/kpis/informe.mjs` escribe allí `KPIS.md`, `mrr.svg` y
  `resumen.json` (este lo agrega `comun` en su `KPIS.md`).
- **Por país** (`objetivos.json`, "paises"): ES 550 €, PT 100 €, NZ 367 € en
  marzo de 2027 (= 1.017 €), cada uno con la forma del ambicioso escalada a
  su parte; ARPU NZ 4,80 € (precio ×1,40). País del usuario: país de
  facturación o moneda en Stripe > el de sus spots (salidas, favoritos,
  eventos) > ES. Visitas: ES y PT juntas (no se separan por spot); NZ por las
  páginas /en/ (`en_spots`, `en_tides`, `en_species` en `_lib/visitas.js`,
  necesitan la migración `20261011220000_visitas_en.sql`, **sin aplicar**).
  La rutina actúa sobre el país que va más por debajo de su objetivo.
- **Activación v1**: en sus 7 primeros días abre la app 2 días distintos y
  hace algo más que mirar el mapa o el pago (`EVENTOS_PASIVOS` en
  `scripts/kpis/lib.mjs`). Revisarla con 30 pruebas terminadas.
- **Canales**: Google (y buscadores), Instagram (y Facebook), socios,
  directo, otros. **Socios**: el enlace de cada entidad es
  `https://costaviva.org/empieza?utm_source=socio&utm_medium=referido&utm_campaign=<código en minúsculas>`
  (`origen.js` lo guarda como fuente "otro" con la campaña = código; sin SQL
  nuevo) y el pago se atribuye por el Promotion Code de la suscripción en
  Stripe (`metadata.tipo = "socio"`, lo crea `comun`,
  `scripts/socios/crear-codigos.mjs`). Si el webhook guarda
  `suscripciones.codigo_promocion`, también se usa (columna opcional).
- **Acción autónoma**: la parte D de la rutina "Robot de SEO y diseño" (`rutinas/robot-seo-redes.md` de comun)
  (martes; `scripts/kpis/rutina-kpis.txt`; lee y apunta en comun) evalúa los cambios anteriores
  (`scripts/kpis/evaluar-cambios.mjs`: 14 días antes contra 14 después; si
  empeora, revierte por PR) y hace como mucho 2 cambios de texto o llamada a
  la acción sobre el paso más en rojo, en rama `robot/diseno-…-kpi-…`
  (PR para Mikel), apuntados en `kpis/costaviva/cambios.jsonl` de comun. Nunca
  precios, cobro ni login. Lo que necesita a Mikel va a
  `aprendizaje/propuestas.json` (Issue de los lunes).
- Tests: `test/kpis.test.js`.

## Aspecto «Azulejo atlántico» (2026-12-09, elegido por Mikel)

Mikel: «No tiene que ser color salmón, que se ve muy fácil, que es todo
Claude… básate en unos azules, como la mar, que contrasten mucho… que no sea
una copia de Windy… una personalidad propia». De tres propuestas eligió
**Azulejo atlántico**: cobalto y blanco de los azulejos de la costa ibérica
con su ocre, letra **Fraunces** (títulos, logotipo) y **Atkinson Hyperlegible**
(texto y cifras, hecha para leerse con poca visión: al sol). Con un cambio
suyo: **nada de tramas ni rayados detrás o cerca de los datos** («parecen datos
inválidos»): ni baldosa de azulejo de fondo ni columnas del pasado rayadas. La
única decoración es la **cenefa de rombos ocre** bajo la cabecera
(`--cenefa`), lejos de los datos.

- **Todos los colores en `assets/css/tokens.css`** (sustituye a la parte de
  tokens de costaviva.css): claro por defecto, oscuro con el del sistema
  (`prefers-color-scheme`) o forzado con `<html data-theme="dark|light">`.
  Toda página carga `tokens.css` ANTES de `costaviva.css` (test
  `test/tokens.test.js`); las públicas lo llevan en línea
  (`scripts/seo/generar-estilos.mjs`, `HOJAS`). Un color nuevo = un token en
  los DOS modos; nada de colores sueltos en las páginas.
- Los nombres de «Amanecer» (`--mar`, `--degradado*`, `--nivel-*`, `--ok-*`,
  `--peligro-*`, `--aviso-*`, `--escala-*`, `--blanco`…) siguen como **alias**:
  no borrarlos. Los `--degradado*` ya son colores lisos (cobalto u ocre).
- **Doble papel:** `--peligro` y `--ok` son para TEXTO (en oscuro, claros);
  para un fondo relleno con texto blanco, `--peligro-solido` / `--ok-solido`.
  Texto sobre las notas del índice: `--sobre-nota` (no `--mar` ni `--tinta`).
- **Contraste:** texto sobre casillas (bueno/regular/malo, escala-1..3, notas)
  ≥ 7:1 en los dos modos; lo comprueba `test/tokens.test.js` sobre el propio
  tokens.css. El color nunca es la única pista (cifra o texto siempre).
- **/tabla (PR #800):** pasado en `--pasada` (liso), medido en negrita, modelo
  en gris y cursiva, «ahora» en ocre. costaviva.css lo fuerza con `html
  table.horas …` mientras tabla.html tenga sus reglas propias.
- El mapa base va siempre claro (`COLORES` de mapa-base.js); los marcadores
  usan `--sobre-nota`.
- Iconos de la app (`icon.svg`, `assets/iconos/*.png`, `favicon.ico`) con el
  logo nuevo. **Pendiente:** regenerar las imágenes de arranque de iOS
  (`scripts/inicio/generar-pantallas-inicio.mjs`, necesita ffmpeg) y las
  plantillas de Instagram (`scripts/marketing/plantillas/`, siguen en
  Amanecer).

## Aspecto "Amanecer de pesca" (2026-10-08 → sustituido el 2026-12-09 por «Azulejo atlántico»; lo de abajo vale salvo los colores y las letras)

Mikel pidió algo "visualmente atractivo, no frío" y eligió, entre tres
propuestas, **Amanecer**: degradado de amanecer (naranja → magenta → violeta)
sobre azul de mar profundo, con letra Unbounded (títulos) y Manrope (texto).
Regla suya: **el degradado solo donde da emoción** (cabecera y logo, botón y
pestaña activa, la nota del índice y su "sol", llamadas a la acción, posts de
Instagram) y **sobrio donde hay datos** (cifras, motivos ▲▼, textos
pequeños: tinta oscura sobre claro, contraste AA).

- **Todo vive en `assets/css/costaviva.css`**: los tokens (`--mar`, `--fondo`,
  `--tinta`, `--acento`, `--degradado`, `--degradado-fuerte`, `--nivel-*`,
  `--ok/--peligro/--aviso-*`, `--f-titulo`, `--f-texto`) y lo común a todas
  las páginas (cabecera, logo `.marca-logo` + `.logotipo`, menú de cuenta,
  menú inferior `.tabs-nav`, `.nota-nivel`). Cada página lo carga antes de su
  `<style>` propio, que ya solo usa `var(--...)`: **no metas colores sueltos
  en las páginas, añade un token**. El contraste de cada par está anotado en
  la cabecera del CSS.
- `--degradado` (claro) es solo decorativo; si lleva texto encima, usar
  `--degradado-fuerte` (blanco encima ≥ 5,2:1).
- **Índices por nivel** (`assets/js/nivel-indice.js`, test
  `test/nivel-indice.test.js`): verde bueno, amarillo sol regular, coral malo
  y, solo en el de mar, violeta «no salgas» (`--nota-nosalgas`). Desde el
  2026-12-23 los dos van en el mismo sentido: más alto = mejor (antes, en el de
  mar alto = mar movido = malo). Hasta el 2026-10-08 el de pesca se pintaba con la
  escala del de mar y un 77 salía en el color de "malo". El texto ⓘ del
  índice de mar decía "cuanto más alto, mejor pinta", al revés que la
  fórmula y la leyenda: corregido el texto (la fórmula no se tocó).
- La alarma SOS va en rojo sólido, no con el degradado: seguridad ≠ emoción.
- **Menú inferior y hojas fijas (2026-10-09, captura de Mikel en el iPhone):**
  `.tabs-nav` mide `72px + env(safe-area-inset-bottom)`. Todo lo `fixed` que
  se apoye abajo (p. ej. `.panel-dia` del diario) va a ese `bottom`, nunca a
  un número suelto; y su alto máximo se limita con `--cabecera-abajo` (lo
  mide el script) para no tapar la cabecera. Cabeceras con
  `padding-top: max(10px, env(safe-area-inset-top))`. Test
  `test/diario-movil.test.js`, que también vigila que la ficha de la salida
  y su índice usen el mismo dato (boya o modelo) y los decimales con coma.
- **Mapa base (2026-10-08, decidido por Mikel): OpenFreeMap en vez de Esri.**
  La ficha de Esri (`World_Ocean_Base`, item 1e126e7520f9466c9ca28b8f28b5e500)
  va con el Esri Master License Agreement y su resumen
  (https://www.esri.com/content/dam/arcgisonline/docs/tou_summary.pdf) exige
  suscripción de ArcGIS y prohíbe el uso comercial de Living Atlas sin
  licencia. Ahora: `assets/js/mapa-base.js` (test `test/mapa-base.test.js`)
  monta OpenFreeMap "Liberty" (https://openfreemap.org: "Is commercial usage
  allowed? Yes"; atribución obligatoria "OpenFreeMap © OpenMapTiles Data from
  OpenStreetMap") con MapLibre GL 5.24.0 (cdnjs, SRI) + el plugin oficial
  `@maplibre/maplibre-gl-leaflet@0.1.4` (jsdelivr, SRI). Los colores Amanecer
  van EN EL ESTILO (`retocarEstilo`), no con filtros. Encima, hasta zoom 11, el
  relieve `emodnet:mean_atlas_land` de EMODnet (CC BY 4.0) al 45 % con
  `mix-blend-mode: multiply`. Base y relieve van en paneles propios por debajo
  de `tilePane`, así que lluvia, rayos, batimetría, isóbatas, viento, cámaras y
  spots quedan siempre encima. Sin WebGL o sin OpenFreeMap, el relieve de
  EMODnet hace de mapa base opaco. MapLibre 6 no se usa: solo se publica como
  módulo ES con worker aparte (más frágil con la CSP); la 5.x trae el worker
  como blob: (`worker-src blob:` ya estaba por hls.js).
- **Créditos del mapa sin tapar el ⓘ (2026-10-08, aprobado por Mikel).** En el
  móvil la atribución (3 líneas) tapaba el botón ⓘ de la leyenda, y en
  escritorio también cuando ocupaba dos líneas. `assets/js/creditos-mapa.js`
  (test `test/creditos-mapa.test.js`) hace como la atribución "compacta" de
  MapLibre: en el móvil se ven enteros al cargar y al primer toque/arrastre
  del mapa (o a los 6 s) se pliegan en la píldora "ⓒ Fuentes", siempre
  visible; tocarla los abre (sin pasar del ⓘ) y cierra la leyenda. En
  escritorio siempre abiertos, con la esquina inferior derecha empezando a
  76 px (a la derecha del ⓘ) y la leyenda del ⓘ abriéndose por encima de
  ellos. Ningún crédito se quita: no usar `attributionControl.remove()`.
- **Tarjetas del mapa en un dock (2026-10-08, bug aprobado por Mikel).** En
  el móvil la tarjeta de rayos (antes control de Leaflet `bottomright`) tapaba
  la lluvia animada y la leyenda del ⓘ abierta. Ahora todas las tarjetas de
  abajo viven en `#tarjetasMapa` (index.html) y se apilan con `order`, de
  arriba a abajo: rayos, lluvia (lluvia-animada.js la mete ahí vía
  `contenedor`), clorofila / temperatura, viento y la leyenda del ⓘ. Nunca se
  pisan. `assets/js/tarjetas-mapa.js` (test `test/tarjetas-mapa.test.js`)
  pone el `bottom` del dock por encima de lo que tenga debajo en su columna
  (ⓘ, créditos abiertos, leyendas de Leaflet de abajo a la izquierda) y el
  `max-height` sin tapar el zoom ni las leyendas de arriba; si no cabe,
  scroll (en escritorio, segunda columna). Acaba a la izquierda de los
  botones de capas. Con la lluvia abierta, rayos se queda en su frase (sin la
  línea de leyenda). Una tarjeta nueva sobre el mapa: dentro del dock, con
  su `order`; nada de `position: absolute` suelto abajo.
- **Tarjetas de capa minimizables (2026-10-09, Mikel con captura del iPhone:
  "Debe poder minimizarse para tener más visión").** La tarjeta de 〰 Frentes
  ocupaba el 48 % del alto a 375 px y tapaba los spots. Ahora la tarjeta de
  las capas de mar (`#capaMarPanel`: clorofila, temperatura, frentes,
  corriente) y la del viento llevan cabecera con un chevron (`.tarjeta-plegar`,
  44x44 px, `aria-expanded`/`aria-controls`, `addEventListener`, sin on*=).
  Minimizada = una línea de 46 px (6,9 % del alto a 375x667, medido con
  Playwright): icono + nombre corto (`corto` en `CAPAS_MAR`) + la escala de
  colores sin texto. **Estado (decisión de Claude):** lo que elija el usuario
  se recuerda por tarjeta en localStorage (`cv_tarjeta_plegada_<id>`, con
  try/catch); si no eligió nada, en el móvil (< 600 px) la primera vez sale
  entera con la explicación plegada (para que entienda los colores) y desde
  la segunda vez minimizada (`cv_tarjeta_vista_<id>`); en escritorio, entera.
  Los créditos de Copernicus siguen en la vista expandida y siempre en los
  créditos del mapa (ⓒ Fuentes). Rayos ya es una línea y la lluvia trae sus
  botones de reproducir (lluvia-animada.js): no se tocan. Al cambiar de capa
  se cierra el valor tocado de la anterior. `assets/js/plegar-tarjeta.js`,
  test `test/plegar-tarjeta.test.js`.

## Pantalla de inicio con foto (2026-10-09, captura de Mikel en el iPhone)

Al abrir la app salía, mientras se comprueba la sesión, una pantalla crema
casi vacía con "Comprobando acceso…" y el texto para buscadores con enlaces
azules de navegador. Ahora `#comprobandoAcceso` (index, diario, alarma,
grupos, admin y suscripcion) es una pantalla a pantalla completa
(`assets/css/pantalla-inicio.css`, cargada tras `costaviva.css`): foto de
una rompiente con un pescador, velo de `--mar`, logo + COSTAVIVA en
`.logotipo`, frase y un indicador discreto ("Comprobando acceso…"). Respeta
safe-area y `prefers-reduced-motion`. El script de cada página la sigue
quitando con `.remove()`.

- **SEO:** en index.html el texto "Costaviva: pesca en tiempo real…" y los
  enlaces a /spots, /especies y /mareas siguen en el DOM, abajo y en claro
  sobre la foto (enlaces en píldora, sin el azul). No quitarlos. Canonical y
  metas sin tocar.
- **Foto (desde el 2026-11-19, elegida por Mikel):** pescador en la orilla
  con el agua por los tobillos y el mar en calma, de Pixabay
  (`scripts/inicio/pixabay-pescador-orilla.jpg`, no se sirve). Licencia de
  Pixabay (https://pixabay.com/service/license-summary/, comprobada el
  2026-11-19): gratis, se puede modificar, **sin atribución obligatoria**;
  prohíbe venderla tal cual y usarla de forma engañosa. Detalle (y la página
  candidata, sin confirmar) en `scripts/inicio/LICENCIA.json`. Antes era un
  fotograma de Coverr en la rompiente: Mikel la cambió porque el pescador
  metido en las olas chocaba con los avisos de ola peligrosa.
- **Ficheros** (`/assets/inicio/`, una semana de caché en `_headers`; si
  cambia la foto, cambia el nombre): `orilla-movil.{webp,jpg}` 720x1280
  para vertical y `orilla-ancha.{webp,jpg}` 1280x720 para horizontal
  (`<picture>` por `orientation`), cada una ≤ 80 kB, precargadas en el
  `<head>` con `fetchpriority="high"`.
- **iOS:** `apple-touch-startup-image` para 11 tamaños de iPhone en vertical
  (`assets/inicio/arranque/`), que son esta misma pantalla sin el indicador,
  declaradas en index.html y login.html entre `<!-- arranque-ios -->`. iOS las
  guarda al añadir a la pantalla de inicio: quien ya tenía la app instalada
  tiene que quitarla y volver a añadirla para verlas. El manifest ya tenía
  `background_color`/`theme_color` = `--mar`.
- **Regenerar** (sin IA): `node scripts/inicio/generar-pantallas-inicio.mjs`
  (ffmpeg con libwebp + Playwright de `scripts/marketing`, `npm ci` allí, o
  `CHROMIUM_PATH`). Rehace fotos, imágenes de arranque y el bloque de `<link>`.
  Test: `test/pantalla-inicio.test.js` (medidas, pesos, licencia, SEO,
  safe-area, bloque de arranque al día).

## Alarma: lista de WhatsApp (2026-10-08, pedido de Mikel)

"En las alarmas, también debiera haber una lista prefijada para los
WhatsApp." Coste cero: **nada de la API de WhatsApp Business** (de pago y con
aprobación de Meta). Cada contacto de emergencia puede tener email, WhatsApp
(columna `whatsapp`, E.164) o los dos. Tras el SOS, o tras la cuenta atrás de
la caída, `alarma.html` enseña un botón grande por contacto con WhatsApp que
abre `https://wa.me/<número>?text=<mensaje>` con la ubicación ya escrita; **la
persona tiene que pulsar Enviar** y la pantalla lo dice. El email sigue
saliendo solo (`sos-alerta.js`, ahora solo a contactos con email). Los grupos
no tienen número: "Compartir en un grupo" usa `navigator.share` y, sin él,
`wa.me/?text=`. El nombre del mensaje se guarda solo en el teléfono
(localStorage). Lógica en `assets/js/sos-whatsapp.js`, test
`test/sos-whatsapp.test.js`. Migración
`20261008200000_contactos_whatsapp.sql` **SIN APLICAR** (baseline ya
actualizado); sin ella la página dice que el WhatsApp aún no está activado y
el email funciona como antes. En textos de marketing: "te prepara el
WhatsApp", nunca "manda un WhatsApp automático".

**Contactos desde la agenda (2026-10-08, pedido de Mikel).** En "Añadir
contacto", el botón "📇 Elegir de la agenda" usa la Contact Picker API
(`navigator.contacts.select(['name','email','tel'], {multiple: true})`): solo
existe en Chrome/Chromium de Android, en https y tras un toque. Donde no está
(iPhone/Safari, escritorio) el botón no sale y la página dice "Tu navegador no
deja abrir la agenda: escribe el contacto a mano". La web no lee la agenda:
el sistema abre su selector y solo llegan los contactos marcados; después se
revisan (si hay varios emails o teléfonos se elige uno, los teléfonos no
válidos salen con el motivo, los repetidos van desmarcados) y nada se guarda
hasta pulsar "Guardar N contactos". Lógica en `assets/js/agenda-contactos.js`
(usa `normalizarTelefono` de `sos-whatsapp.js`), test
`test/agenda-contactos.test.js`.

## Instagram en estilo Amanecer: posts, stories y reels sin IA (2026-10-08)

Mikel: "imágenes/vídeos como los de Fizk son mil veces mejores que las
nuestras". Sustituidas las plantillas SVG+sharp (crema y dorado, letras del
sistema, emoji rotos y **fotogramas de webcams de terceros**, que Skyline,
YouTube o MEO no dejan republicar) por piezas en el estilo de la app.

- **Plantilla única**: `scripts/marketing/plantillas/pieza.html`, pintada con
  Playwright (Chromium). Letras dentro del repo (`assets/fonts/`, las mismas
  que sirve la web; Unbounded y Manrope con su OFL): no depende de la red ni de las fuentes del
  runner. `render.mjs` hace post (1080x1350), story (1080x1920) y reel.
- **Lógica pura** en `pieza-datos.mjs` (test `test/pieza-datos.test.js`):
  índice del día con la MISMA cuenta que la ficha (`indiceSpot` +
  `calcularVentana` sobre `serieHoraria`), motivos ▲▼, mejor tramo, tarjetas,
  guion del reel, rotación, ganchos y claims. Datos reales en
  `obtener-datos.mjs` (endpoints públicos `/prevision`, `/meteo/*`,
  `/viento-campo`; minimapa de batimetría de EMODnet).
- **Posts** (`robot-marketing-instagram.yml`; desde el 2026-10-09 la víspera
  de M/J/V, ver "Captación"): borrador + Issue + publicación manual, también
  en Facebook. Ahora también deja la story en
  `assets/marketing/*-story.png` (para subirla a mano).
- **Reels** (`robot-reel-instagram.yml`, para el sábado, preparado el viernes): 10,5 s =
  gancho (3,5 s, vídeo + pregunta) + datos animados (5,5 s: índice contando,
  ventana creciendo, viento real en partículas; o una pantalla real de la app
  en un marco de móvil) + cierre (1,5 s, claim y CTA). Rotación
  `ROTACION_REELS`: condiciones, diario, condiciones, grupos, especie,
  alarma (estado en `rotacion-reels.json`). MP4 H.264 + audio mudo, < 8 MB;
  en el árbol solo quedan los 4 últimos. ~10 min de Actions por reel
  (el de ejemplo: 10,5 s, 1,8 MB).
  `publicar-borrador-instagram.mjs reel-pendiente.json` crea el contenedor
  `REELS` y espera a `status_code=FINISHED`; se publica con el mismo
  workflow manual "Publicar post de Instagram".
- **Clips del gancho**: `scripts/marketing/clips/propios/` (los que grabe
  Mikel; tienen prioridad) y `clips/stock/` (solo con su `.licencia.json`
  al lado: URL, cita y fecha; el test lo comprueba). `scripts/` no se sirve
  en la web, así que los clips en bruto no quedan públicos. Hay 3 de Coverr
  y 2 de Mixkit (licencias comprobadas el 2026-10-08: uso comercial y
  modificación permitidos, sin atribución obligatoria; sin caras
  reconocibles ni marcas), recortados a 5 s, 1080x1920. **Mixkit: solo la
  "Mixkit Stock Video Free License"**; casi todos sus vídeos de pesca son
  "Restricted" (solo uso personal) y NO valen. Coverr: solo `isPremium:false`.
  Pexels, Pixabay y Videvo no se pudieron verificar (reto anti-bots de
  Cloudflare, 403): no usar nada suyo sin verificar su licencia. Nunca
  YouTube, webcams de terceros ni Instagram de otros.
- **Forzar spot y clip** (2026-10-08, para el primer reel que pidió Mikel:
  pescador en un sitio idílico + datos + CTA): el workflow del reel acepta
  `spot` (slug, p. ej. `bakio`) y `clip` (fichero de `clips/propios` o
  `clips/stock`, p. ej. `mixkit-cana-al-atardecer.mp4`) a mano; sin ellos,
  rotación normal. El spot forzado no toca `rotacion-zonas.json`. El gancho
  lleva un velo con banda oscura detrás de la pregunta (legible sobre un
  atardecer) y el cierre dice "Costaviva · Gratis 7 días · costaviva.org".
- **Pantallas de la app** en las piezas de funciones: `capturas-app.mjs`
  sirve el repo en local con un doble de Supabase y datos de demostración
  inventados (nunca datos de usuarios ni producción).
- **Textos**: nada indemostrable ("la primera app..." se quitó del texto de
  los posts: Ley General de Publicidad). La app NO tiene "tipo de fondo"
  (roca/arena), tiene batimetría: se dice "profundidad del fondo". Alarma:
  el SOS manda un email con la ubicación a tus contactos y la detección de
  caída es experimental y SOLO con la app abierta y la pantalla visible;
  nada de "te salva la vida" ni segundo plano. El test lo comprueba.

- **Reels de pregunta curiosa (2026-11-26, Mikel: «lo de las preguntas es lo
  que mejor funciona» → «sí, cámbialo»)**. Alcance real a 48 h: normas-lubina
  146, calamar 134, galicia 126; los 13 reels de peces de un spot, media 75.
  Semana de España: martes normas (`reel-normas.mjs`), **jueves «¿Qué se pesca
  en <región> en <mes>?»** (`reel-region.mjs`, antes peces; rota por las 8
  regiones de `/spots/region` en `rotacion-reels-region.json`, solo datos de
  `especies.json`, mismo cálculo que la página de la región), viernes finde y
  sábado peces. `SERIE` en `robot-marketing-instagram.yml`. Revisar con las
  métricas a las 3 semanas (hasta el 17/12): si no se mantiene, volver a peces.
- **Reel de peces (2026-10-18, pedido de Mikel)**: `scripts/marketing/reel-peces.mjs`
  + `plantillas/reel-peces.html`. Vídeo de peces de Pexels (`clips/stock/pexels-peces-arrecife`,
  lo eligió Mikel; licencia en su `.licencia.json`) de fondo los 13 s y encima datos
  reales de un spot con caudal de río (marea del día, corriente, río, ola, agua e
  índice de pesca **de la lubina** desde costa, la misma cuenta que la ventana de
  actividad; si la lubina no está de temporada, no se monta). Cierra con "Mareas,
  corrientes, ríos, oleaje, clorofila, cámaras en directo y muchos más datos",
  costa · barco · submarina y la llamada a la acción. Nunca "la primera app".
  **Es el reel de los sábados en España** (Mikel, 2026-10-18: "a partir de ahora
  prepararemos vídeos de este tipo"): el robot de reels lo monta sin `tipo` en
  España (con `tipo: peces`, `spot` y `fecha` se fuerza cualquier día; los otros
  tipos siguen a mano; NZ no cambia). Rota los spots con río y los vídeos con
  `"tema": "peces"` en su ficha (`rotacion-reels-peces.json`), salta los spots
  sin todos los datos o sin lubina de temporada y no se repite
  (`calendario-estado.json`). Más vídeos de peces = más variedad: basta con
  añadir el clip y su `.licencia.json` con `"tema": "peces"`. El resto del
  flujo (borrador + Issue + OK de Mikel) es el de siempre.
  **Desde el 2026-10-29, TODAS las piezas de España van en este vídeo**
  (Mikel: "con el formato vídeo [...] como el que publicamos al principio
  [...] hazlo así a partir de hoy"): cuando el robot de posts
  (`robot-marketing-instagram.yml`) ve que mañana toca post en España y no
  se ha forzado un `tipo`, lanza `robot-reel-instagram.yml` con `fecha` de
  mañana y `tipo: peces` y no genera el post (paso "España en vídeo").
  Martes, jueves, viernes y sábado salen en vídeo, a las 09:00. NZ y los
  tipos forzados a mano siguen como antes. Con solo 2 clips de peces se
  repiten mucho: cuantos más vídeos con `"tema": "peces"`, mejor.
- **Reel «Acertamos… otra vez!!» (2026-12-04, Mikel)**: `scripts/marketing/reel-acierto.mjs`
  + `plantillas/reel-acierto.html` (9 s desde el 2026-12-04; montado con `montarVideo` de `reel-comun.mjs`).
  Cada acierto es un JSON de `scripts/marketing/aciertos/` (hechos reales; los datos
  del día —ERA5 y Copernicus IBI desde el 2026-12-21— en `aciertos/datos/`, sin latitud ni longitud; la posición se
  lee de la entrada de `CALIBRACION.jsonl`). La nota NO se escribe a mano: el motor de
  la app (`calcularVentana`/clasificación de la ventana de actividad) la calcula y la
  deja en `<id>.resultado.json`; `test/reel-acierto.test.js` la recalcula. Gancho
  (lema + frase de Mikel del JSON: «10 txipirones en 3 horas… no está mal 😉»),
  clasificación de especies a la hora del pico con lo pescado resaltado (solo si sale
  en el top 10 y no en «malo»; nunca a la fuerza), franja con marea, pico y nota por
  hora, y cierre «¿Dónde? No te lo decimos». Reglas: «Acertamos» solo si la nota de
  la especie a la hora del pico es «bueno» (≥ 60); «otra vez» solo con `anterior`
  (índice guardado por la app ≥ 60); **nunca el nombre del sitio, coordenadas ni
  personas** en vídeo, texto o hashtags («un spot de la costa vasca»); nunca «gracias
  a la app se pescó». Tres idiomas con el mismo código (`--idioma`, o el input
  `idioma` del workflow): es (España), en (mercado nz, 07:00 NZ, «a spot on Spain's
  Basque coast») y pt (no hay cuenta portuguesa: MP4 + texto como artefacto
  `reel-portugues` para subir a mano). A mano: `tipo: acierto`, `acierto: <fichero>`,
  `variante`. Primer acierto: txipirón, 3/12/2026,
  nota 63 a las 22 h (bueno, 6.ª de 21 desde costa; la lubina, 76).
  **Plantilla corta (2026-12-04, Mikel: «cambia la plantilla ya, probemos cosas»)**: el
  reel en inglés de 15 s se veía 3 s de media y la retención caía a cero al salir la
  lista de 10 especies. Ahora 9 s: 0-2 s el gancho enorme con el clip en movimiento
  y zoom suave («ACERTAMOS… OTRA VEZ!!» pequeño arriba, con las mismas reglas);
  2-6 s tres tarjetas que entran una a una (nota del motor con la barra llenándose,
  «🌊 Marea subiendo · 🌑 Sin luna · 🌡 15,5 °C» solo si son verdad, y el pico) y una
  línea «6.º de 21 especies esa noche»; 6-9 s «¿Y en TU spot esta noche?» + «Míralo
  en la app» + costaviva.org. Nada de la lista de especies. Algo se mueve cada
  segundo y unas 6 palabras por pantalla (el test lo vigila). **Variantes de gancho
  para A/B** (`--variante`, input `variante` del workflow): **B, por defecto** (elegida
  por Mikel): «¿Cómo sabíamos que hoy salía el txipirón?» / «How did we know the squid
  would bite tonight?»; «hoy»/«tonight» solo si se publica el mismo día del acierto, si
  no «esa noche»/«that night» (el vídeo sale al día siguiente). **A**: «10 txipirones en
  3 h 🦑» (emoji en `emoji` del JSON del acierto). Sin nota buena, B no pregunta
  «¿cómo sabíamos?» y sale como A. **lista**, lista-2 y lista-3 = la de 15 s de antes
  (`plantillas/reel-acierto-lista.html`, ganchos 1-3; 1-3 se siguen aceptando). La
  variante va en la campaña (`20261205-reel-acierto-b-calamar`), en
  `reel-pendiente.json`, en la pieza del Issue, en `posts-publicados.jsonl` y en la
  entrada `instagram_metricas` de las 48 h, para comparar A y B. En local, solo el
  MP4 sin tocar el calendario: `--sin-apuntar` (ojo: escribe en
  `assets/marketing/reels/`, usa una `--fecha` que no pise uno publicado).
- **Reel «¿Mapa o tabla?» (2026-12-09)**: `scripts/marketing/reel-tabla.mjs` +
  `plantillas/reel-tabla.html`, 8 s, para presentar `/tabla`. Los reels morían
  antes de 3 s: sin logo al principio; desde el fotograma 1 la tabla de un spot
  ya se desplaza por las horas con «¿Mapa o tabla?» enorme (0-1,5 s), foco en
  índice, ola, viento y agua con «Todo, hora a hora, 7 días» (1,5-4), el
  interruptor «Mapa | Tabla» con «Elige cómo verlo» (4-6) y logo + «Enlace en
  la bio · 14 días gratis» (la llamada común) + costaviva.org (6-8). Diseño «Azulejo atlántico». La tabla es
  la DE VERDAD: `reel-tabla-captura.mjs` abre `tabla.html` en un Chromium de
  móvil con `test/navegador/web.mjs` (sesión falsa, nada hacia producción) y
  guarda una captura por fotograma; los datos son INVENTADOS
  (`reel-tabla-datos.mjs`), el vídeo lo dice («Datos de ejemplo») y el post no
  da ningún número suyo. El mapa es un dibujo con `assets/datos/tierra/` (©
  OpenStreetMap contributors en el propio mapa): el mapa real usa teselas de
  fuera. Spots públicos: Bakio (es), Raglan (en, NZ: sin marea, la tabla de NZ
  no la tiene), Peniche (pt). Sin clip (`clip: null`) ni música. A mano:
  `tipo: tabla` + `idioma` (es / en = NZ / pt = artefacto para subir a mano).
  En local: `node reel-tabla.mjs --idioma es --salida /tmp/x.mp4 --fotogramas
  /tmp/x.png` (con `NAVEGADOR_CDN_CACHE=<carpeta>` si no hay CDN directa).
  Esconde lo que la hoja pinta encima de la tabla (`#detalleFicha`…) y
  encuentra las filas por la ⓘ común (`data-info="tabla.info.<id>"`); si
  eso cambia en `tabla.html`/`tabla-vista.js`, el test lo avisa.
  Test: `test/reel-tabla.test.js`.
- **Piezas de Nueva Zelanda (2026-10-11)**, en inglés: lógica pura en
  `scripts/marketing/pieza-nz.mjs`, red y disco en `generar-nz.mjs` (se
  importa solo con `MERCADO=nz`: fija `I18n.fijarIdioma("en")` para que los
  motivos del índice y los números salgan en inglés). Solo datos de NZ:
  spots `SPOTS_NZ` de costa, índice con la misma cuenta que la app
  (`/meteo` en `Pacific/Auckland`), ola y viento de `/prevision?region=nz`,
  marea de LINZ a la hora de publicación (`mareaNZ`, ficheros `datos/nz/`),
  especies `pais: "nz"` del área de MPI de la última zona (nombre inglés y
  māori, temporada, hábitat `valor_en`, freza). Normativa: solo el enlace a
  la página de MPI del área, nunca tallas ni cupos. Los motivos sin clave de
  traducción (reglas expertas escritas en español) se quedan fuera. Sin
  minimapa (EMODnet solo cubre Europa) ni viento animado; sin cámaras de
  terceros ni personas. La plantilla `pieza.html` cambia sus textos con
  `idioma: "en"`. Enlaces a `/en/tides/<spot>` y `/en/species/<id>` solo si
  están en el sitemap. Tests: `test/calendario-marketing.test.js` (NZ).

## Cámaras de terceros: solo como su dueño lo permita (2026-10-08)

`assets/js/camaras-externas.js` lista cámaras de otros (SkylineWebcams,
canales de YouTube, MEO Beachcam) encontradas en agregadores. **Los permisos
los pone el dueño real del stream, no el agregador** (webcamera24 y
webcamtaxi solo reenvían YouTube, in2thebeach, feratel...). Dos modos:
`imagen_oficial` (el código "Insertar" del dueño tal cual; hoy solo el
fotograma de Skyline, cada 5 min) y `enlace` (botón que abre su web).
YouTube va siempre como enlace: sus políticas prohíben cobrar por ver un
reproductor insertado y Costaviva está tras paywall. Windy Webcams queda
fuera (exige su API). `analisis_permitido` es `false` en todas: nadie
permite descargar o analizar sus fotogramas, así que **ninguna entra en
turbidez, espuma ni posts de Instagram**, y el robot de salud solo hace un
HEAD/oEmbed (clave `ext-<id>` en `camara_estado`). Águilas salió del proxy
`/webcam/` y de turbidez por eso. `test/camaras-externas.test.js` exige
dueño, modo permitido, condiciones con fuente y spot existente.

**"No verificable" no es "caída" (2026-10-08).** Caso real (21:04 UTC):
las 30 de MEO Beachcam salían en `camara_estado` con `sin_senal=true` y
`http_403`; MEO bloquea las peticiones de los runners de GitHub (anti-bots),
no la cámara. A las 24 h la app habría escondido todos los enlaces de
Portugal. Ahora, en modo `enlace`, un 401/403/429 se guarda como
`no_verificable_<código>` con `sin_senal=false` y sin sumar fallos
(`resultadoComprobacionExterna` y `lecturaSaludExterna` en
`camaras-externas.js`, que usa el robot de salud), y la app solo esconde
una externa si `externaCuentaComoCaida` (también ignora filas viejas con
`http_403`). El robot de cámaras caídas no las ve (lee `sin_senal` o
`fallos_seguidos>=1`) y el informe diario las cuenta aparte. No se intenta
esquivar su protección. En `imagen_oficial` un 403 sí es fallo.

**Imagen parada e imagen rota (2026-12-17, auditoría de cámaras).** En
`imagen_oficial` el robot de salud ya no mira solo el código HTTP: con un
`Last-Modified` de hace más de `HORAS_IMAGEN_PARADA` (48 h) es
`imagen_parada` (fallo normal, dos pasadas). Caso real: el `latest.jpg` de
Tairua (Cam-Era) parado desde el 2026-12-02 salía en verde. Y en la ficha
(mapa y /tabla), una `<img>` de terceros que no carga esconde su figura
entera (`instalarOcultarCamarasRotas`, listener de `error` en captura, sin
`on*=`) en vez de dejar el icono roto las 24 h que tarda en ocultarse.
Cam-Era (Earth Sciences NZ) cambió su almacén el 2026-12-14: el de Azure
(`camerastorageoflalbwn.blob.core.windows.net`) ya no existe y su propia
web usa `niwa-cam-era.s3.ap-southeast-2.amazonaws.com/<Cámara>/latest.jpg`.
Test: `test/camaras-rotas.test.js`.

**Interruptor `SKYLINE_EMBED_AUTORIZADO` (en `camaras-externas.js`, hoy
`true`).** Mikel pidió a SkylineWebcams autorización escrita para el uso
comercial (2026-10-08) y decidió usar ya la imagen oficial que su FAQ
ofrece en "Incrustar" mientras contestaban. **Confirmado por escrito el
2026-10-12:** no dan autorizaciones aparte para insertar sus imágenes fijas
porque ese uso ya está permitido públicamente en su web; se usa su función
oficial de inserción según sus condiciones (marca y enlace, sin tocar la
imagen). No contestan sobre el análisis automático: sigue prohibido. Emails
completos (con SHA-256 y DKIM comprobado) en comun,
`permisos/evidencias/it/skylinewebcams/`. Si algún día lo retiran, se pone a
`false` y todas (Águilas incluida) pasan a `enlace` sin cargar nada de
`embed.skylinewebcams.com`; no hay que tocar nada más (el test se adapta al
valor). Analizar sus fotogramas sigue prohibido en cualquier caso.

## Fondo satélite (2026-11-08)

Opción «🛰 Satélite» del botón Fondo (`assets/js/capa-satelite.js`,
`selector-fondo.js`), ENCENDIDA POR DEFECTO (Mikel: «que salga así por
defecto»; excepción a «al entrar, solo los spots»); si el usuario la quita se
recuerda en su navegador (`costaviva.fondo_satelite` = "no"). Ortofoto PNOA
del IGN (WMTS `pnoa-ma`, CC BY 4.0, «PNOA cedido por © Instituto
Geográfico Nacional»), sin clave, solo dentro de `RECTANGULOS_ESPANA` (fuera
el servicio da teselas en blanco y taparía Portugal). Con el satélite el mapa
llega a zoom 19 (rocas); al quitarlo vuelve a 17. Esri no (licencia).
**Cómo se pinta (2026-11-08, tras "ese corte no queda bien" y "quedan estos
restos"):** con mapa vectorial, la foto va DENTRO de MapLibre
(`MapaBase.ponerSatelite`, protocolo `pnoa://` que pasa cada tesela por
`quitarSinFoto`) entre dos copias del agua: la de abajo azul `#2F4260`
rellena donde no hay foto; la de arriba (`satelite-mar`) tapa el mar de la
foto hasta zoom 13,5 y desaparece a 15, así de lejos no hay bloques de
Sentinel-2 y de cerca se ve el mar real. El «sin foto» del IGN (morado y la
raya oscura del borde) se vuelve transparente con 24 px de borde suave. Lo
que el estilo pinta encima del agua (arena, carreteras, nombres) se esconde.
Sin WebGL: capa de Leaflet con el mismo filtro.
**Nueva Zelanda (2026-11-09): LINZ Basemaps**, capa `aerial` (CC BY 4.0, uso
comercial con atribución; clave de desarrollador ligada a costaviva.org,
petición `costaviva-linz-basemaps-aerial` del registro de permisos de comun).
- **La clave no va en el repo (es público).** Es la variable
  `LINZ_BASEMAPS_KEY` de Cloudflare Pages (Production y Preview; cambiarla
  exige redeploy). `_middleware.js` → `functions/_lib/linz-basemaps.js` la
  mete en `<meta name="linz-basemaps-key">` del `<head>` de `/` e
  `/index.html` (solo si tiene forma de clave: letras, números, `_`, `-`).
- `capa-satelite.js` la lee (`claveLinzDePagina`) y, si está, añade
  `https://basemaps.linz.govt.nz/v1/tiles/aerial/WebMercatorQuad/{z}/{x}/{y}.webp?api=…`
  solo dentro de `RECTANGULOS_NZ` (islas Norte, Sur y Stewart; Chatham no):
  en el mapa vectorial como fuente raster directa (`cfg.directas` de
  `MapaBase.ponerSatelite`, sin el filtro del «sin foto», LINZ da teselas
  transparentes) y sin WebGL como `L.tileLayer`. Atribución del ejemplo de
  sus docs, «LINZ CC BY 4.0 © Imagery Basemap contributors» con enlace a su
  página de atribución, solo mientras la vista toca NZ con el satélite puesto.
- Sin la variable no se pide nada a LINZ y todo queda como antes. En España
  y Portugal nada cambia. La vista 3D (`vista-3d.js`) sigue solo con el PNOA.
  En las previews (`*.pages.dev`) la clave, ligada a costaviva.org, puede dar
  teselas rechazadas: el mapa sigue sin foto en NZ, sin romperse.
Portugal (DGT) y la vista lejana (Sentinel-2 de EOX: su licencia comercial no
está clara) quedan pendientes.
Tests: `test/capa-satelite.test.js`, `test/selector-fondo.test.js`,
`test/linz-basemaps.test.js` (la clave en ningún fichero; sin variable, nada).

## Vista 3D (2026-11-08)

Botón «3D» (arriba a la izquierda, bajo el 🌐): abre encima un mapa MapLibre
propio (`assets/js/vista-3d.js`), en el mismo sitio, inclinado 60°, que se
gira e inclina con dos dedos. Leaflet no se puede inclinar: por eso es una
vista aparte. Relieve gratis de las Terrain Tiles de AWS Open Data
(terrarium; incluyen batimetría solo hasta zoom 10, por eso el fondo y la
forma 3D salen de zoom ≤ 10 ampliado y el sombreado de tierra del detalle),
mar coloreado por profundidad (`color-relief`), ortofoto PNOA en España y el
agua de OpenFreeMap encima de la foto. **EMODnet (2026-11-08):** dentro de
`ZONAS_EMODNET` (Iberia, Canarias, Madeira, Azores) el fondo y la forma 3D
salen de teselas propias del DTM de EMODnet (~115 m, CC BY 4.0) que prepara
`relieve-emodnet.yml` (a mano, `scripts/relieve/emodnet_teselas.py`) en
`fuentes-gratuitas/relieve-emodnet/`; fuera, AWS. Inclinación mínima 25°
(Mikel: «cuando lo inclino, pasa a 2D»). Tests:
`test/vista-3d.test.js`.

**«🌊 Vaciar el mar» en la vista 3D (2026-12-17, aprobado por Mikel el 14/12;
lo pidió un usuario tras el reel):** botón abajo en el 3D
(`assets/js/vista-3d-vaciar.js`). Mide el fondo de lo que se ve (48 muestras
de `queryTerrainElevation`) y baja el mar hasta él en 11 s con el deslizador
cuadrático, el contador «Nivel del mar», «⏸ Pausa» y «↺ Llenar» de
/vacia-el-mar (`nivelDeDeslizador`, `fmtNivel` y `RAMPA`, ahora exportada de
`vacia-el-mar-calculo.js`). Sin malla propia ni peticiones nuevas: solo
cambia la paleta de la capa `profundidad` (agua por debajo del nivel con los
colores de siempre, fondo al aire con la rampa pública, isóbatas y filo
ocre; paradas ≥ 0,5 m porque MapLibre las empaqueta como alturas del DEM),
como mucho cada 60 ms, y enciende `sombra-fondo`. Nota fija: datos oficiales,
~100–150 m por punto, ni rocas sueltas ni carta náutica. Evento
`ver_vaciar_mar` (`detalle.fondo_m`). «Reducir movimiento»: por paradas.
Tests: `test/vista-3d-vaciar.test.js` y `test/navegador/vista-3d.test.mjs`
(teselas inventadas; con `CAPTURA_VACIAR=<carpeta>` usa las de verdad y guarda
`vaciar-app-antes/durante/despues.png`; `VACIAR_SITIO=lat,lon,zoom`).

## Cámaras sin servicio: aviso, reserva, reemplazo y noche/avería (2026-12-17, Mikel, tras Mundaka)

Caso real: la cámara de Mundaka (KOSTASystem) tenía la misma foto desde el
2026-10-25. El robot de salud la escondió bien, pero el volcado de las 03:00
UTC no traía `hash_desde` y la rutina de cámaras caídas la leyó como
«congelada de noche» cada día: ni aviso ni búsqueda de sustituta en casi dos
meses. Todo sin IA, en `scripts/camaras/sin-servicio.mjs` (test
`test/camaras-sin-servicio.test.js`):

- **Noche o avería** (`nocheOAveria`): «noche» solo si la imagen cambió
  durante la última luz del día del spot (sol por encima de -6°, con sus
  coordenadas; sin ellas, 07-21 en su zona horaria) y se paró al oscurecer.
  Con más de 2 h de luz con la misma imagen es «averia», desde `hash_desde`
  (o el Last-Modified del dueño: `imagen_parada` y `windy_congelada` lo
  guardan ahora en `hash_desde`). El volcado diario de `camaras-salud.yml`
  (`scripts/camaras/volcar-estado.mjs`) lleva `hash_desde`, `comprobado_en` y
  un `diagnostico` por cámara; la rutina ya no deduce nada por la hora.
- **A los 3 días sin servicio** (cualquier estado que no sea OK ni
  `no_verificable_*`, ni «noche»): sale en el informe diario en
  «📷 Cámaras sin servicio» (paso `camaras_sin_servicio` de
  `daily-report.yml`, `scripts/camaras/informe-sin-servicio.mjs`: cámara,
  spot, motivo, desde cuándo y qué se hace) y pasa a la **reserva**
  (`datos-robots/camaras-reserva.json`). Oculta en la app (ya lo estaba a las
  24 h); `comprobar-camaras.mjs` no la pide salvo una vez al mes o, como mucho
  una vez al día, si la otra cámara del spot también cae
  (`tocaRevisarReserva`); las `sin_robot` nunca. Si vuelve a funcionar se
  enseña sola y sale de la reserva.
- **Reemplazo**: si el spot no tiene otra cámara que funcione (regla de la
  app, `estadoCamaraSpot`), entra en `buscar_reemplazo`; la rutina buscadora
  de fuentes (`scripts/saldo/rutina-buscador-fuentes.txt`, miércoles y
  sábados) trabaja esa cola antes que la zona del día. La caída no se borra:
  queda de respaldo. `buscar-camaras.mjs` también cuenta como hueco un spot
  con la cámara caída (o congelada, por `hash_desde`) más de 3 días.
- **Borrado a los 5 meses en reserva** sin volver: `para_borrar` (y «🗑 para
  borrar» en el informe); la rutina de cámaras caídas la quita del código.
  Sustituye a la «retirada a las 3 semanas» de `ROBOT_REGLAS.md`.

Lo que habría salido el 17/12 con los datos reales: «cámara propia (Mundaka):
la imagen no cambia desde el 25/10/2026 (53 días) — en reserva, el spot tiene
otra cámara (Surfline); próxima revisión 16/01/2027».

## Buscador de cámaras nuevas (2026-10-31)

`buscar-camaras.yml` (lunes 06:47 UTC, sin IA) corre
`scripts/camaras/buscar-camaras.mjs`: spots sin ninguna cámara (ni del proxy
`/webcam/` ni de `camaras-externas.js`) a menos de 5 km y, con el secret
`YOUTUBE_API_KEY`, directos de YouTube que nombran el spot o están cerca y no
están ya en la app. Deja un Issue `camaras-candidatas` con casillas para
Mikel y cierra el de la semana anterior; no toca la app. Lo marcado se añade
a mano a `camaras-externas.js` como `enlace` (paywall). Tests:
`test/buscar-camaras.test.js`.

**Mejoras del 2026-11-08** (Mikel: "no puede ser que no encuentre
ninguna"): las cámaras HLS de `index.html` (`WEBCAMS_HLS`) cuentan como
cámara (antes Hondarribia, Deba, Orio... salían como huecos); YouTube busca
con `regionCode`/idioma del país del spot, 25 resultados y "en directo/ao
vivo/live", y descarta canales de otro país (`channels.list`); fuentes nuevas
sin IA: OpenStreetMap (`webcam=*` y `contact:webcam=*` a menos de 8 km,
Overpass, sin clave) y Windy Webcams si existe el secret `WINDY_WEBCAMS_KEY`
(gratis). Lo ya propuesto en Issues anteriores va a un desplegable y no
cuenta como nuevo.

**Robots de cámaras, 2026-11-08 ("mejora el robot de cámaras", los tres):**
- Buscador: `miniatura()` de cada candidata (Windy: imagen de día; YouTube:
  miniatura; OSM: la imagen) para revisarlas, pero NO en el Issue: Mikel
  quiere verlas en el chat de la sesión. Descarta solo los enlaces de OSM
  caídos (404/410/5xx) o con la imagen parada (Last-Modified > 30 días), y
  los spots cuya cámara propia lleva > 7 días caída (`camaras-estado.json`)
  cuentan como hueco para buscarles sustituta.
- Salud (`camaras-salud.yml`, `scripts/camaras/apis-externas.mjs`): con
  `YOUTUBE_API_KEY` un directo terminado es `youtube_sin_directo` (oembed
  daba 200); con `WINDY_WEBCAMS_KEY` una cámara de Windy inactiva o sin
  imagen nueva en 2 días es `windy_inactiva`/`windy_congelada`. Una llamada
  por pasada para todas.
- Oleaje: `ajustarCalibracion` guarda la `correlacion` espuma-ola y
  `habilidadCamara` la resume, solo como dato: Mikel ve que la altura por
  cámara "no va mal del todo", así que no apaga ninguna cámara.

## Cámaras de Nueva Zelanda: embebidas con interruptor por dueño (2026-10-11)

`assets/js/camaras-nz.js` lista webcams de terceros con mar a la vista para
los spots de NZ, con el mismo formato que `camaras-externas.js` pero aparte.
Desde el 2026-10-11 están conectadas: `camaras-externas.js` las suma a
`CAMARAS_EXTERNAS` y a `CONDICIONES`, así que salen en la ficha de cada spot
NZ (con `nombre_en` en inglés y el nombre corto del dueño) y el robot de
salud las comprueba como las de España (401/403/429 en enlace o iframe =
`no_verificable`). `test/nz-region.test.js` exige que se carguen.

**Embebidas: decisión de Mikel 2026-10-11 ("Embeberlas", como Skyline),
pendiente de respuesta escrita de cada dueño.** **CoroLive verificada por escrito el 2026-10-31 (CoroLive): «yep sure go ahead» al embebido con su iframe oficial y el crédito.** **Sails Ashore (Halfmoon Bay, Stewart Island) dio permiso escrito el 2026-11-07** a la petición de embeber y analizar («Happy for you to use our web cam images»; pide el enlace a la página): embebida con su `snapshot1.jpg` (`imagen_oficial`); análisis permitido pero no se usa (bahía en calma, sin rompiente, `NO_SIRVEN_NZ`). **Castlepoint Lighthouse dio permiso escrito el 2026-11-07** (Peter Munn, Harvest Electronics: «Sure no problem - just add acknowledgement»): embebido con el reproductor de YouTube que usa su web (`youtube.com/embed/live_stream?channel=…`, `iframe_oficial`; `https://www.youtube.com` entra en `frame-src` por `ORIGENES_IFRAME_NZ`) y su crédito; nunca se analiza (YouTube). No dicen nada del análisis: sigue a la espera de decisión de Mikel. Interruptor por dueño
`NZ_EMBED_AUTORIZADO`: si un dueño dice que no, se pone
su clave a `false` y sus cámaras vuelven solas a `enlace` (CoroLive sale
además de `frame-src` de la CSP, que se arma con `ORIGENES_IFRAME_NZ`). Se
usa solo lo que publica el dueño: imagen `latest` documentada de GeoNet
(licencia CC BY 3.0 NZ verificada, la única con licencia), `latest.jpg` del
almacén público de Cam-Era (sin licencia: NIWA excluye las fotos de su CC
BY), imagen de Napier City Council, imagen de SouthLoop (por https) e
iframe oficial de CoroLive (`iframe_oficial`, modo nuevo; CoroLive pide que
le avisen para su lista blanca). Siempre con atribución visible y enlace al
dueño: `htmlCamaraIncrustada()` en `camaras-externas.js` («Image: GeoNet,
CC BY 3.0 NZ»). Siguen en `enlace` por motivo técnico (`motivo_sin_embed`):
Primo y Port Otago (solo imágenes con la hora en el nombre, sin URL
estable). **Primo DENEGÓ por escrito el 2026-10-12** (su helpdesk, ticket
#81475): ni embebido, ni URLs directas de imagen, ni análisis automático;
el acceso a sus webcams queda en su web. Solo se ENLAZA a su página pública
de webcams (`https://www.primo.nz/info/primo-webcams`): `primo: false` en
`NZ_EMBED_AUTORIZADO` y en `NZ_ANALISIS_AUTORIZADO`, `denegacion` en
`CONDICIONES_NZ.primo`, y nada (ola, miniaturas, capturas) pide su imagen.
No volver a pedirlo ni a proponerlo salvo que Primo cambie su política
(registro en `permisos/registro.json` de comun, estado `denegada`). GeoNet y Cam-Era
sirven `application/octet-stream`: el robot lo acepta en `imagen_oficial`.
Reglas que siguen: sus fotogramas solo se analizan para la ola, con el
interruptor por dueño de la sección siguiente; nada de Facebook ni
Instagram; YouTube solo como enlace; nunca saltarse un bloqueo. Cada
entrada lleva `verificada` (fecha y cómo: imagen de hoy y fotograma de día
mirado). Bloqueadas desde la nube (no se rodean): ECan,
Waikato Regional Council (Incapsula), DCC, Timaru DC, Tasman DC, Port Nelson
(403), Surf2surf (ahora Surfline, reto de Cloudflare) y la cámara de Westland
DC (puerto 85). Coastal Cams y Outdoor Access son de pago.

**Repaso de día (2026-10-12, 07:30-07:55 NZDT) de las 15 pendientes.** Se
añadieron 8 cámaras SOLO COMO ENLACE (ni embebidas ni analizadas hasta el
permiso escrito; dueños nuevos con `NZ_EMBED_AUTORIZADO` y
`NZ_ANALISIS_AUTORIZADO` en `false`): Whangamatā Beach (Destination Hauraki
Coromandel), Raglan Bar (Raglan Sport Fishing Club, YouTube enlazado por la
web del club), Castlepoint (su web), Beacon Hill (Greater Wellington, CC BY
4.0), Nelson Harbour (Nelson City Council), y en SouthLoop Ocean Beach (Bluff)
y Oban, más Sails Ashore (Halfmoon Bay). Las 8 van en `NO_SIRVEN_NZ` (no se
miden). Las 7 descartadas van en `NO_SIRVEN_NZ` con clave
`nz-descartada-<id>` y motivo «DESCARTADA (no está en camaras-nz.js): ...»
(Coromandel Harbour y Manu Bay sin mar visible ese día, Plimmerton sin poder
comprobar el directo, Kaikōura con el mar como franja lejana, Waikanae sin
stream, Coastguard Whakatāne con 401 fuera de su web y uso comercial
prohibido, Picton sin imagen comprobable). Peticiones de permiso de los
dueños nuevos: `permisos/registro.json` de `comun`.

## Oleaje por cámara en NZ: todas, con interruptor por dueño (2026-10-11)

**Decisión expresa de Mikel (2026-10-11):** calcular la altura de la ola con
TODAS las cámaras de NZ, como en España, aunque los dueños aún no hayan dado
permiso (los emails para pedirlo están en preparación).

- **Interruptor `NZ_ANALISIS_AUTORIZADO`** (en `assets/js/camaras-nz.js`), uno
  por dueño, en `true` por decisión de Mikel. Si un dueño dice que no, se pone
  su clave en `false` y su cámara deja de analizarse en la siguiente ejecución
  (`camaras.mjs` la saca de `CAMARAS`; `analisis_permitido` de cada dueño y
  cámara sale de ahí). Excepción fijada por Mikel: si los términos publicados
  del dueño prohíben EXPRESAMENTE el uso automatizado, el scraping o el
  análisis de sus imágenes, se queda en `false` y lo decide Mikel. Hoy:
  **`earth_sciences_camera` = false** (Cam-Era de Tairua y Pauanui): sus
  términos (niwa.co.nz/about-niwa/terms) dicen «Use any text or data mining or
  web scraping tool in relation to our web applications without our express
  written permission, including by using any "robot", "bot", "spider",
  "scraper" [...] or other automated device or tool to access, monitor,
  compile or copy any part of our web applications or material» (cita en
  `prohibicion`). El resto, `true`. Si Mikel pusiera Cam-Era en `true`, haría
  falta además dibujar su referencia y su ROI en `CAMARAS_NZ_OLA`.
- **Mismo sistema que en España** (sección "Oleaje por cámara" de abajo):
  referencia + ROI de la rompiente por cámara (solo fotogramas de día y con el
  mismo encuadre que la referencia), métrica de espuma, calibración
  `a·espuma^p` por cámara y las mismas barreras de `camaraSustituyeModelo()`:
  todas empiezan "en calibración" (`sustituye_modelo = false`; si la cámara es
  propia del spot, solo la "referencia de cámara" secundaria).
- **Qué se mide (`CAMARAS_NZ_OLA` en `camaras.mjs`, referencias
  `referencias/nz-*.jpg` del amanecer del 12-10 en NZ):** Napier (Marine
  Parade, cámara 1 del ayuntamiento; rompiente sobre grava junto a la orilla,
  que apenas se mueve con la marea; para el spot de Ahuriri es VECINA, peso
  0,8, como Santoña), Aramoana (Port Otago, Taiaroa Head cámara 2: la boca del
  puerto más allá del espigón; la URL de la foto cambia en cada captura y se
  lee de su página pública de webcams) y Riverton (SouthLoop, barra del
  Aparima). **Qué no y por qué (`NO_SIRVEN_NZ`):** Cam-Era (términos), Primo
  Port Taranaki (DENEGADO por escrito el 2026-10-12: análisis en false; además
  fuera de su red sus fotos redirigen a /camera-access-info/), CoroLive Whitianga y Whangamatā
  (panorámicas lejanas sin rompiente) y GeoNet Whakatāne y Te Kaha (cámaras de
  volcán, mar abierto sin costa). Las "pendientes" del inventario de NZ que no
  están en `camaras-nz.js` no entran.
- **Sin imagen pública:** sin permiso escrito, las de NZ llevan
  `sinMiniaturaPublica` (no se suben al bucket `oleaje-camaras`; Napier, por
  ejemplo, no permite reproducir sus imágenes en otro sitio). Se guarda la
  cifra, no la foto.
- **Referencia física:** no hay boyas de oleaje de NZ en Copernicus In Situ
  GLO (`index_latest.txt` del 2026-10-11: solo Argo, boyas a la deriva sin
  olas y barcos) y las de ECan/BoPRC no tienen licencia verificada. La
  referencia automática es el oleaje de Open-Meteo (peso 0,5; en NZ siempre
  Open-Meteo, `envMarRegion`, porque Copernicus IBI no cubre NZ). Las
  etiquetas mandan, y la ola del modelo nunca es la verdad de una etiqueta:
  en el `lote.json` de NZ ni siquiera va el modelo.
- **Luz:** cada cámara se mide solo con el sol ≥ 8° en su sitio
  (`camarasConLuz`); en NZ, ~18-06 UTC (Pacific/Auckland). `espuma-camaras.yml`
  tiene dos líneas de cron: `7,37 5-18` (España) y `7,37 0-4,19-23` (NZ, las
  horas que faltan): entre las dos, cada 30 min todo el día, ~15 s sin luz.
  Las boyas de Copernicus (IBI) solo se piden con luz en España.
- **pg_cron:** `espuma-camaras.yml` ya está en la lista cerrada de
  `lanzar_workflow_github()`; la línea de NZ necesita un `cron.schedule` nuevo,
  `20261011180000_programador_espuma_nz.sql`, **SIN APLICAR** (pendiente del
  sí de Mikel). Sin ella, el `schedule:` de GitHub hace de respaldo.
- **/prevision?region=nz** aplica las lecturas igual que España
  (`aplicarCamarasASpots` + `aplicarReferenciasCamara`; una subpetición más a
  Supabase).
- **Etiquetas:** `RUTINA_ETIQUETADO.md` cubre NZ (`--region nz`, una segunda
  rutina hacia las 23:00 UTC = mediodía en Auckland). **Pendiente (Mikel):**
  crear esa segunda rutina. Una cámara de NZ sustituye al modelo, como en
  España, con ruido ≤ ±30 % en ≥ 3 pares de lecturas cercanas, o 5 etiquetas
  de personas, o 8 de Claude en ≥ 2 franjas de 2 h con error ≤ 75 %, o ≥ 3
  días con alturas variadas.
- Tests: `test/oleaje-camaras.test.js` ("NZ: …") y
  `test/camaras-externas.test.js` (interruptor).

## Oleaje costero: mar abierto frente a "en la playa" (2026-10-08)

**Caso real (Mikel, 2026-10-08):** Hondarribia salía con "3.7–4.5 m" y su
webcam enseñaba la bahía de Txingudi casi en calma. Diagnóstico con los
números de ese día (11:57 hora de Madrid):
- La celda de Open-Meteo Marine que toca a Hondarribia está en
  43.458, -1.792: **~9,4 km mar adentro**, frente a la costa francesa. En el
  Cantábrico la rejilla es de ~9 km y TODAS las celdas de los spots caen a
  6-19 km de la costa (Mundaka 15 km, Ribadeo 19 km). El modelo da 2,98 m
  (Hs total, mar de fondo 2,84 m del NW 322° + mar de viento).
- ×1,38 de Gipuzkoa → 4,11 m; el "rango" es ±10 % artificial alrededor de ese
  único valor → 3,7–4,5 m. No es swell + mar de viento ni una incertidumbre.
- La boya Pasaia II medía 3,5-3,8 m (máx. 6,7 m) del NW: **el mar abierto
  era de verdad de ~3,6 m**. El número no estaba mal calculado; estaba mal
  rotulado: es mar abierto, y Hondarribia está detrás del cabo Higuer.
- A la misma hora, las webcams: Zarautz y Deba rompiendo en varias líneas,
  Orio y Zurriola rompiente moderada, Mutriku dentro del puerto en calma,
  Hondarribia con una orilla de espuma mínima.
- Además, la celda de Hondarribia (fila 43.458) es más exterior que la de
  Pasaia (43.375) con la que se calibró el ×1,38: ese día 2,98×1,38 = 4,1 m
  frente a 3,6 m de la boya (+14 %). Un solo dato: no se ha tocado el factor.

**Mar abierto enseñado en Hondarribia (2026-11-26, mar grande del 25/11):**
enseñaba 5,3–5,6 m con Donostia/Pasaia en 3,9–4,2 y la boya Pasaia II en
2,8 m. Su celda es más exterior que la calibrada: en 437 horas de
`oleaje_camara_lecturas`, celda de Hondarribia / celda de Donostia = 1,333
de mediana. `AJUSTE_MAR_ABIERTO_MOSTRADO` (×0,75) se aplica al final de
`/prevision` (`ajustarMarAbiertoMostrado`), después de cámaras y vecinos:
solo cambia el número de mar abierto que se enseña, nunca la orilla.

**Qué se cambió (`functions/_lib/oleaje-costero.js`, tests en
`test/oleaje-costero.test.js`):**
- `/prevision` devuelve en cada bloque `alturaMarAbierto` (lo del modelo, con
  el ×1,38 si toca) y `altura` = lo esperado en el spot; y por spot
  `zonaOleaje` (abrigada/abierta, parámetros, criterio y a cuántos km está la
  celda del modelo).
- **Spots claramente abrigados** (`ABRIGO_SPOTS`): Hondarribia, Pasaia,
  Getxo (Ereaga), Santander (bahía), Santoña, Ribadeo y Faro/Olhão.
  Coeficiente por dirección de llegada: ventana abierta (`centro`,
  `semiancho`) con `coefAbierto`, fuera `coefAbrigado`, transición lineal de
  30°; sin dirección, el mayor. Son **estimaciones por geometría**, elegidas
  por el lado alto (subestimar una ola es lo peligroso). Criterio para entrar:
  el spot está dentro de bahía/puerto/ría/laguna con un obstáculo físico claro
  Y la celda del modelo está en mar abierto. Por eso NO están Cangas,
  Vigo/Cíes, Sanxenxo ni Portosín (sus celdas ya están dentro de la ría y el
  modelo ya da 0,6-0,9 m: corregir otra vez sería contar dos veces).
  Candidatos dudosos, sin tocar a propósito: Plentzia, Laredo,
  Camariñas, Getaria, Mutriku, Donostia (la coordenada cae entre La Concha y
  Zurriola, y su cámara es Zurriola, expuesta), Palma, Platja de Muro.
  Mundaka entró el 2026-10-08 (ver "Oleaje por cámara").
- En el panel (`pintarOleajePanel()` en `index.html`): spot abrigado →
  "~0,6–0,7 m" + "en la playa (zona muy abrigada, estimación) · mar abierto:
  3,7–4,5 m"; resto → el valor + "mar abierto (modelo a ~N km de la costa);
  en la orilla puede ser menos". El índice de mar y la ventana de actividad
  usan la altura en la playa (la ventana recibe los parámetros de
  `zonaOleaje` y aplica la copia de `coeficienteAbrigoDesdeParametros()`; un
  test comprueba que la copia es idéntica).
- **×1,38 (d):** corrige el MAR ABIERTO (la boya Pasaia II es exterior); el
  abrigo se aplica después, sobre ese valor. Y solo se aplica si el oleaje
  viene de Open-Meteo (`factorOleaje(lat, lon, fuente)`): con
  `FUENTE_OLEAJE=copernicus` no, hasta recalibrarlo contra la boya.
- Pendiente: `diario.html` (contexto de la salida) y las ubicaciones
  personalizadas siguen guardando/enseñando el mar abierto sin coeficiente.

**Calibración por cámara, sin IA (`scripts/oleaje-camaras/`,
`espuma-camaras.yml`; desde el 2026-10-08 cada 30 min, 13 cámaras, y la app
ya usa el resultado: ver "Oleaje por cámara" justo debajo; lo que sigue es
la primera versión):** fracción de píxeles de
espuma (claros y casi sin color) en un ROI de mar fijado a mano para las 6
cámaras de vídeo de la Diputación, junto con el mar abierto del modelo, la
dirección, el nivel del mar y la boya Pasaia II → `datos-robots/
oleaje-camaras/espuma.jsonl`. No cambia nada de la app. Con semanas de
datos: `umbralRotura()` (altura de mar abierto a la que la mitad de las
lecturas ya ven espuma) por cámara y sector de dirección, y
`coeficienteRelativo()` frente a Zarautz (expuesta). Los coeficientes
calibrados se enseñan a Mikel antes de sustituir los estimados.
Trampas ya vistas el primer día:
- **Las cámaras de la Diputación hacen ronda de encuadres** (Hondarribia
  cambia de plano general a primer plano; Deba barre la playa). Por eso cada
  cámara tiene `referencias/<spot>.jpg` y solo se miden frames con similitud
  ≥ 0,8 (huella en gris de la mitad inferior); si en ~5 min no pasa por el
  encuadre, la línea queda `otro_encuadre`. Ese día Zarautz, Deba y Mutriku
  no volvieron al suyo en 2,5 min: si pasa a menudo, añadir más encuadres de
  referencia por cámara.
- Arena con bruma y espuma con luz cálida tienen el mismo color: el ROI no
  debe tocar la orilla en ninguna marea (revisar con bajamar y pleamar).
- La lección de 2026-09-15 sigue en pie: nada de contar bordes, y nunca
  comparar una cámara con otra en absoluto.

## Oleaje por cámara: "si hay cámara, utiliza nuestro cálculo" (2026-10-08)

Pedido de Mikel: "utiliza las cámaras en todos los spots para ajustar la
ola. Veo que Mundaka también está mal. Si hay cámara, utiliza nuestro
cálculo". Ampliado el mismo día (aprobado por Mikel): lecturas cada 30 min,
boyas de Copernicus como verdad de terreno, página para etiquetar fotos y
botón "ola real que veo". Todo sin IA ni API de pago: píxeles.

**Piezas:**
- `scripts/oleaje-camaras/camaras.mjs`: inventario (qué cámara sirve, sus
  encuadres con imagen de referencia y ROI, y `NO_SIRVEN` con el motivo).
- `scripts/oleaje-camaras/espuma.mjs`: métrica de espuma + guarda de la
  orilla (si entra arena en el ROI, la lectura es `orilla` y no cuenta) +
  zona DINÁMICA (busca el mar entre horizonte y orilla en cada fotograma)
  para las cámaras que barren sin repetir plano (Zarautz, Berria).
- `scripts/oleaje-camaras/calibracion.mjs`: espuma → metros
  (`altura = a·espuma^p` por cámara y encuadre), incertidumbre, etiquetas,
  elevación solar.
- `scripts/oleaje-camaras/boyas-copernicus.py`: boyas de Copernicus Marine
  In Situ (Pasaia II, Donostia, Bilbao II, Bilbao-Vizcaya, Gijón, Peñas,
  Estaca, Langosteira, Villano, Silleiro, Leixões).
- `scripts/oleaje-camaras/medir-espuma.mjs` + `.github/workflows/
  espuma-camaras.yml`: cada 30 min de 05:07 a 18:37 UTC (cubre la luz de
  todo el año; con el sol < 8° corta en ~15 s; repo público, Actions
  gratis). El `schedule:` de GitHub casi no corre en este repo (el primer
  día, ninguna vez): lo fiable es pg_cron (migración
  `20261008210000_programador_espuma_camaras.sql`, SIN APLICAR, y necesita
  la clave de "Tareas cada 30 min", que a 2026-10-08 nunca se guardó).
  workflow_dispatch también respeta la luz salvo con `forzar_luz`. Escribe
  `datos-robots/oleaje-camaras/espuma.jsonl` (histórico, de ahí sale la
  calibración) y `calibracion.json`, y con la migración aplicada publica en
  `oleaje_camara_lecturas` + miniaturas en el bucket `oleaje-camaras`.
- `functions/_lib/oleaje-camaras.js`: qué cámara usa cada spot, vigencia,
  corrección de la previsión y `aplicarCamarasASpots()` (lo usa /prevision).
- `etiquetar-olas.html` (solo admin, enlace en admin.html) y el botón
  "🌊 Ola real que veo" del panel (con sesión).
- Migración `supabase/migrations/20261008180000_oleaje_camaras.sql` **SIN
  APLICAR** (baseline ya actualizado). Sin ella todo funciona como antes:
  /prevision no encuentra lecturas y sigue con modelo × coeficiente.
- Tests: `test/oleaje-camaras.test.js` (en tests.yml).

**Inventario (fotogramas del 2026-10-08, 12:20-12:50, mar de fondo NW de
3,1-4,0 m en las boyas):** sirven 13: Hondarribia, Zurriola, Orio (su
stream daba 404 todo el día), Zarautz, Getaria (Malkorbe, abrigada: casi
nunca hay espuma en el ROI; sin etiquetas no calibra), Zumaia, Deba,
Mutriku (fuera del dique), Mundaka (barra de la ría, KOSTASystem), Bakio
(imagen velada, la métrica satura pronto), Sopela (foto de Detectia, no el
vídeo de IPCamLive que tiene gotas), Berria (la playa expuesta de Santoña,
NO la bahía del spot) y Castro (Ostende, la de reserva de tendsys). No
sirven (motivo en `NO_SIRVEN`): Lekeitio, Getxo, Pasaia, todas las de
Galicia (rías y puertos sin rompiente, o mar lejano), las de cantabria.es
(503 ese día: Suances, Comillas, San Vicente, Santoña fija; Laredo gris) y
todo el Mediterráneo (la ola rompe en la misma orilla y son miniaturas).

**Encuadres:** las de la Diputación hacen ronda (cambian de plano cada
~20 s). Cada cámara tiene varias referencias y se mide el fotograma que se
parece a alguna (≥ 0,8 y ganando a la segunda por 0,05). Zarautz pasó por
15 planos en 7 min sin repetir: además usa la zona dinámica. Berria cambia
de zoom cada minuto: solo zona dinámica. Las fotos fijas que no han cambiado
desde la medida anterior no se guardan dos veces.

**Mundaka (diagnóstico 2026-10-08 12:20):** la celda del modelo cae en
43.54, -2.71, ~15 km al N por fuera de Matxitxako; 2,78 m del NW (330°).
Bizkaia no tiene el ×1,38, así que el panel decía "2,5–3,1 m" como si fuera
la altura en el spot. Las boyas medían 3,1-3,5 m (Bilbao II, Bilbao-Vizcaya:
el mar abierto del modelo salía BAJO en Bizkaia, -10/-20 %), pero el spot
está en el pueblo, dentro de la boca de la ría, y la cámara de la barra
enseñaba series de ~1,5-2,5 m (a ojo). Arreglo: Mundaka entra en
`ABRIGO_SPOTS` (ventana N-NNW 345° ±25°, 0,70 / 0,35, "semiabrigada") y,
con lectura vigente, manda su cámara.

**Cálculo "según cámara":**
1. Espuma en el ROI (o zona dinámica) → `altura = a·espuma^p`. Muestras
   para ajustar: lecturas automáticas con altura de referencia = boya
   costera más cercana (Copernicus, < 4 h; peso 1) o el modelo con su
   factor (peso 0,5), por el coeficiente PREVIO del sitio que ve la cámara
   (1 en las expuestas); etiquetas de Mikel sobre fotos (peso 5) y "ola
   real que veo" (peso 3, emparejada con la lectura de la cámara propia en
   ±45 min); etiquetas de Claude mirando el fotograma (peso 2, ver
   "Etiquetas de Claude" abajo). Ajuste en logaritmos; p fijo en 1 hasta tener ≥ 12 muestras
   con alturas que varíen ×1,8. Se calibra SIN la lectura actual.
2. Incertidumbre: exp(rms log) - 1, con mínimo ±50 % mientras no haya 3
   días distintos y alturas que varíen ×1,5. **Hoy (un solo estado de mar)
   la escala solo reproduce boya × coeficiente de este día: la cámara aporta
   la variación de ahí en adelante y las etiquetas la corrigen.** Entre dos
   lecturas a 10 min de distancia la espuma de una misma cámara varió
   ±30 % (series de olas, encuadre): de ahí que el ±50 % no sea pesimista.
3. Varios encuadres de una cámara: media geométrica ponderada por 1/error².
   Sin espuma visible en el ROI no se da altura (la rompiente puede estar
   fuera del ROI: Castro, 2026-10-08): el spot sigue con modelo ×
   coeficiente. Con calibración de pocos datos (error ≥ 50 %) el cociente
   cámara/modelo se acota a 0,6-1,6 (Bakio: la espuma pasó de 0,13 a 0,41
   en 30 min con el mismo mar, por la exposición de la foto).
   **Cámaras ruidosas no sustituyen al modelo** (pedido de Mikel,
   2026-10-08, "no quiero enseñar 4,7 m en Bakio con el modelo a 2 m sin
   calibrar"): por cámara y automático (`camaraSustituyeModelo()` en
   calibracion.mjs). Ruido = mediana de la variación de la espuma entre
   lecturas `ok` del mismo encuadre separadas ≤ 45 min. Si es > ±30 % o aún
   no hay 3 pares para medirlo, la cámara solo sustituye al modelo con ≥ 5
   etiquetas (o su equivalente con las de Claude: 8 en ≥ 2 franjas) o ≥ 3
   días con alturas variadas. Mientras tanto se mide, se
   guarda y calibra, pero la fila sale con `sustituye_modelo = false` y
   /prevision no la usa (ni para el spot, ni para la previsión, ni para las
   vecinas). Con los datos del 2026-10-08 ninguna cámara pasa todavía
   (Zarautz ±49 %, Zumaia ±43 %, Deba ±103 %, Zurriola ±230 %, Bakio ±219 %;
   el resto sin pares suficientes): hoy el panel sigue con modelo ×
   coeficiente en todos los spots, y las cámaras empezarán a mandar con las
   etiquetas de Mikel.
4. En /prevision: lectura `ok`, < 3 h y con estimación → el bloque más
   cercano a la lectura toma la altura de la cámara (`fuenteAltura:
   "camara"`), el panel dice "según cámara (Zarautz), 12:30 · mar abierto
   (modelo): …". Las horas siguientes: modelo × coeficiente × factor, con
   factor = 1 + (cámara/modelo - 1)·max(0, 1 - Δh/18) (cociente acotado a
   0,25-3): a las 18 h ya es el modelo con el coeficiente estático. La
   ventana de actividad de index.html aplica la misma corrección (copia de
   `factorCamara()`, un test comprueba que no se desvía).
4b. **Cámara como referencia (2026-10-08, aprobado por Mikel).** Mientras
   la cámara PROPIA del spot no sustituye al modelo, /prevision añade por
   spot `camaraReferencia: {altura, rango, hora, fecha, camara, nombre}`
   (`filasLecturas()` + `camaraReferenciaDeSpot()` en
   `_lib/oleaje-camaras.js`; ahora /prevision lee todas las filas `ok` de
   3 h, sustituyan o no). Condiciones: última medida `ok` (encuadre, sin
   orilla), < 3 h, sol ≥ 8° a la hora de la lectura, con espuma y
   estimación, cámara propia (nunca vecina; Santoña tampoco) y que la
   cámara no esté ya mandando en el spot. Panel, en secundario debajo del
   modelo: "La cámara apunta a ~1,2 m (0,8–1,9 m, sin calibrar · 16:30)"
   (redondeo a 0,1 m; el navegador lo oculta si pasa de 3 h). Sin espuma no
   se dice nada (decidido: la rompiente puede estar fuera del ROI, Castro y
   Getaria, y "no ve rompiente" junto a un modelo de 2 m invitaría a fiarse).
   No entra en las piezas de Instagram. Tests:
   `test/camara-referencia.test.js`. `elevacionSolar`, `ELEVACION_MINIMA` y
   `ESPUMA_MINIMA` viven ahora en el lib (calibracion.mjs las reexporta).
5. Spots sin cámara: la cámara EXPUESTA más cercana con la misma orientación
   de costa (±60°, < 60 km; orientación sacada a mano del trazado de costa)
   corrige su modelo con `peso` (0,8 si está a ≤ 11 km, 0,5 si más lejos);
   su abrigo propio se mantiene. Panel: "… · ajustado con la cámara de X".
   Tabla (`FUENTE_POR_SPOT`): Ondarroa ← Mutriku; Lekeitio ← Deba; Pasaia ←
   Zurriola; Plentzia ← Bakio; Getxo ← Sopela; Santoña, Laredo, Santander,
   Suances ← Berria. Sin cámara a menos de 60 km (Comillas, San Vicente,
   Asturias, Galicia, Mediterráneo...): modelo × coeficiente, como antes.

**Copernicus Marine In Situ (licencia):** comprobado el 2026-10-08 en
marine.copernicus.eu/user-corner/service-commitments-and-licence: licencia
gratuita, "for any purpose" (incluido comercial) con atribución "Generated
using E.U. Copernicus Marine Service Information" + DOI (In Situ IBI:
10.48670/moi-00043). Las boyas de Puertos del Estado llegan redistribuidas
ahí; la API directa de Puertos del Estado NO está autorizada para uso
comercial: ya no la usa este robot ni el mapa de la app (abajo).
Los ficheros "latest" se leen sin cuenta del almacenamiento público.

**Boyas del mapa vía Copernicus (2026-10-08, pedido de Mikel):** las 26
boyas de `BOYAS` (prevision.js) llevan su id de Copernicus (`copernicus`,
comprobado con el `platform_name` de cada NetCDF; todas están en el producto
IBI, también las del Mediterráneo y Canarias). `boyas-copernicus.yml` (cada 2
h, ~360 min/mes) corre `boyas-copernicus.py` y sube `boyas/copernicus.json`
al bucket `fuentes-gratuitas`; /prevision lo lee (`boyaDesdeCopernicus()`,
descarta medidas de más de 6 h). Ya no se llama a poem.puertos.es desde la
app. Atribución visible: tooltip de cada boya y línea bajo el panel ("Boyas:
Puertos del Estado vía E.U. Copernicus Marine Service … doi:10.48670/
moi-00043"). Nazaré (Instituto Hidrográfico) sigue igual. Queda
`scripts/fuentes/comparar-boyas.mjs` (comparativa interna) llamando a
Puertos del Estado directamente: pendiente de pasar también.

**Pendiente:** aplicar la migración (Mikel); revisar los ROI con bajamar
fuerte (se dibujaron con marea media subiendo; la guarda de arena cubre la
arena con color, no la arena gris con bruma); Orio caída; cuando haya
semanas de datos y etiquetas, revisar `calibracion.json` y los coeficientes
estimados de `ABRIGO_SPOTS` con los de las cámaras.

**Etiquetas de Claude (2026-10-08, Mikel: "puedes calibrar tú la cámara.
Debes, de hecho"):** Claude mira fotogramas de las cámaras (en una sesión o
en una rutina del plan de Claude, NUNCA con la API ni `claude -p`) y anota la
banda de ola que ve en `datos-robots/oleaje-camaras/etiquetas-claude.jsonl`
(cámara, encuadre, fecha UTC, banda o `no_se_sabe`, confianza, motivo,
espuma medida con el mismo código del robot, hash del fotograma; sin
imágenes). Procedimiento y texto de la rutina diaria:
`scripts/oleaje-camaras/RUTINA_ETIQUETADO.md`; lote con
`preparar-lote-etiquetado.mjs` (captura o miniaturas del bucket, y
`--anotar`); recalcular con `medir-espuma.mjs --solo-calibrar` (el robot
también las lee en cada ejecución). La rutina sube a
`robot/etiquetas-olas-AAAA-MM-DD` y `robot-diseno-pr.yml` le abre la PR.
**Un solo dueño de `calibracion.json` (2026-10-15):** lo escribe el robot
`espuma-camaras.yml`, el único con todas las fuentes (etiquetas de Mikel en
Supabase + las de Claude). La rutina, sin la clave, la reescribía sin las de
Mikel (Bakio de 3 a 0), su PR #251 chocó con el push del robot y en la sesión
se dijo a Mikel "0 etiquetas tuyas" leyendo ese fichero. Ahora
`--solo-calibrar` sin clave no escribe, y el robot gana el choque al subir
(`-X theirs`); lo cubren dos pruebas de `test/oleaje-camaras.test.js`. Para
contar etiquetas o mirar la calibración real, usa las filas de `espuma.jsonl`
(campo `calibracion`) o `/prevision`, nunca un fichero que pudo escribir quien
no tenía todos los datos (trampa 22 de comun).
**Pendiente (Mikel):** crear la rutina en claude.ai/code/routines con el
texto del final de `RUTINA_ETIQUETADO.md` (diaria, con luz, p. ej. 14:00
UTC).
- Peso 2 (1 si la confianza es `baja`): menos que Mikel (5) y "ola real"
  (3), más que las automáticas (1 / 0,5). `no_se_sabe` no cuenta. Solo
  calibran fotogramas `ok`, o `otro_encuadre` con `encuadreVerificado`
  (Claude comprobó con `<id>-roi.jpg` que es el encuadre de la referencia y
  el ROI cae en la rompiente; lo que falló fue la huella por marea o luz).
- `camaraSustituyeModelo()`: una etiqueta de Claude vale 5/8 de una de
  personas (8 solas, o 3 de Mikel + 4 de Claude) y además tienen que venir
  de ≥ 2 franjas de 2 h UTC (`franjaHoraria()`): mirar 8 veces el mismo mar
  no basta. Y la calibración de algún encuadre con esas etiquetas tiene que
  cuadrar con ellas (errorRel ≤ 75 %, `ERROR_MAXIMO_CLAUDE`): Berria tenía 9
  etiquetas en 2 franjas el primer día pero ±100 % (boya 3,1 m, etiquetas
  1,5 m, zona dinámica que cambia con el zoom) y NO sustituye.
- `p` (exponente) solo se ajusta con muestras de ≥ 2 días: en un día, la
  "variedad" de alturas puede venir solo de que boya y etiquetas discrepan
  para el mismo mar (daba p = 0,5 en Berria). `nEtiquetas` sigue contando solo las de personas;
  `nEtiquetasClaude` y `franjasClaude` van aparte en `calibracion.json`,
  que ahora lleva también `sustitucion` por cámara.
- Trampas vistas el primer día (15:45-17:25 UTC): por la tarde la mayoría
  de las cámaras de la Diputación están en planos que no son los de
  referencia (Mutriku mira al puerto, Deba y Zurriola a otro sitio) y salen
  `otro_encuadre`; **Sopela (Detectia) cambia de encuadre**: la foto es
  horaria (hh:04) y salió con tres planos distintos (la referencia de las
  10:20 UTC, uno más cerrado a las 15:04 y otro inclinado a las 16:04 y
  17:04); en los dos nuevos el ROI cae en mar abierto detrás de la
  rompiente (espuma 0,002-0,14) y no calibra. Parecía la marea y no lo era.
  Falta saber si son posiciones fijas (entonces, una referencia y un ROI
  por posición) o la cámara se mueve sola; Bakio a contraluz tiene brillos del
  sol dentro del ROI; con luz cálida la espuma tiene color de arena y la
  guarda la marca `orilla` (Mundaka 17:50 local).

## Sin Open-Meteo: MET Norway y Copernicus Marine por defecto (2026-12-05)

Mikel confirma que **no tiene el plan comercial de Open-Meteo** y Costaviva
cobra suscripciones: el host gratuito (solo uso no comercial) no se puede
usar. Desde este cambio la web y las Functions **no llaman nunca a
Open-Meteo sin `OPEN_METEO_API_KEY`** (paso 1; las series con ERA5 son el
paso 2, más abajo). Antes de esto producción ya iba a medias: la cuota
gratuita daba 429 casi siempre y el respaldo servía MET/Copernicus; los
spots de NZ salían sin bloques (Copernicus aún no tenía NZ).

- **Por defecto** (`functions/_lib/fuentes.js`, `FUENTE_LIBRE`): atmósfera
  de MET Norway (un punto en vivo, muchos desde `atmosfera/todos.json` y,
  para NZ, `atmosfera/nz.json`); mar de Copernicus Marine (IBI en
  `mar/spots.json` para España y Portugal; GLOBAL en `mar/nz/spots.json` para
  NZ; celdas de costa de las dos en `mar/celdas/`). Misma forma de Open-Meteo:
  el motor del índice no cambia. Cada respuesta trae `fuentes_datos` y
  `fuentes_variables` (de dónde salió cada variable).
- **Open-Meteo solo con key**: `pedirOpenMeteo` sin key lanza `sin_clave` sin
  pedir nada (salvo `permitirHostGratuito: true`, que hoy no usa nadie).
  `FUENTE_*=openmeteo` solo vale con key; sin ella cuenta como la libre. Con
  key y sin interruptores, Open-Meteo da solo lo que las libres no tienen.
  Respaldo: libre que falla + key -> Open-Meteo; Open-Meteo con
  401/403/429/5xx -> libres; sin key, el error sube (nunca Open-Meteo).
  `test/sin-open-meteo.test.js` lo garantiza (proxy con todas las variables,
  /prevision de España y NZ, /viento-campo, ningún host de Open-Meteo en la
  web).
- **Lo que no tiene alternativa libre sale `null`** (nunca inventado):
  ~~`wind_gusts_10m`~~ (MET solo da rachas en Escandinavia, comprobado en
  `/complete` para Bizkaia y Auckland; **desde el 2026-12-06 salen de ECMWF
  Open Data**, sección siguiente) y `swell_wave_peak_period`
  (Copernicus no lo da; `periodoFondoPico` usa el periodo medio con el
  cociente de las boyas). Mar de fondo: `VHM0_SW1`/`VTM01_SW1`/`VMDR_SW1`
  (columnas `swh`/`swp`/`swd` de `descargar-ibi.py`; hasta la primera pasada
  del job `mar` tras el merge, la mar de fondo de España sale null).
- **NZ**: `descargar-ibi.py --region nz` (job `capas_nz`, 16:53 UTC) con
  `cmems_mod_glo_wav_anfc_0.083deg_PT3H-i` (oleaje cada 3 h; las horas de en
  medio, interpoladas en línea recta entre dos valores del modelo, las
  direcciones por vectores, nunca extrapoladas) y
  `cmems_mod_glo_phy_anfc_0.083deg_PT1H-m` (sin marea: la de NZ es LINZ).
  DOIs 10.48670/moi-00017 y moi-00016 (comprobados en el STAC el
  2026-12-05). `instantanea-met.mjs` hace en la misma pasada
  `atmosfera/nz.json` (68 spots + rejilla de 2° que cruza el antimeridiano
  para `/viento-campo`; ~0,6 MB, ~55 s medidos).
- **×1,38 de Gipuzkoa solo con oleaje de Open-Meteo** también en el
  navegador y en las fichas (`fuenteOla(marino)` en index.html y
  diario.html, `planificador.js`, `seo/indice-hoy.js`): IBI no tiene ese
  sesgo (MAE en Pasaia II 0,20 m frente a 0,53 de Open-Meteo, COMPARATIVA.md).
- **Atribución**: por defecto «MET Norway» + «Generated using E.U. Copernicus
  Marine Service Information» con los 4 DOIs (`meteo.js`, i18n
  `mapa.atrib.meteo*`, `meteo.atrib.copernicus`, pies de las páginas
  públicas y de los reels). Open-Meteo solo si una respuesta sale de allí.
- **Ola de calor marina** (2026-12-09, sección «Avisos del agua»): solo
  Copernicus. Climatología 2016-2025 de los reanálisis IBI_MULTIYEAR_PHY_005_002
  (DOI 10.48670/moi-00029) y GLOBAL_MULTIYEAR_PHY_001_030 (moi-00021) en
  `climatologia-agua/` (`climatologia-agua.yml`, a mano) y el agua de cada
  día del análisis en `agua-diaria/` (jobs `mar` y `capas_nz`). La tarjeta
  cita la atribución y esos DOIs; las series por spot (Open-Meteo) no se usan.
- `scripts/fuentes/periodo-boyas.mjs` sin key no recalcula (la tabla
  guardada sigue). `comparar-boyas.mjs` sin key se queda sin la columna de
  Open-Meteo (cada fuente va en su try).
- **Secretos**: ninguno nuevo. Copernicus solo se usa en GitHub Actions
  (`COPERNICUSMARINE_USERNAME`/`_PASSWORD`, ya puestos); las Functions solo
  leen el bucket público. Si algún día hay plan comercial:
  `OPEN_METEO_API_KEY` como Secret en Cloudflare Pages (Production y Preview)
  + redeploy (trampa 1) y en GitHub Actions.
- **Pasado reciente guardado al vuelo** (`functions/_lib/pasado-met.js`):
  MET no tiene pasado y ERA5T llega con ~6 días de retraso. Cada pasada de
  `instantanea-met.mjs` guarda lo que MET prevé desde la hora anterior a
  ahora hasta ahora + 3 h en `atmosfera/pasado/<es|nz>/<día UTC>-spots.json`
  y `-rejilla.json` (la pasada siguiente lo pisa con algo más reciente).
  `fuentes.js` rellena con eso las horas pasadas que hayan quedado null (MET
  en vivo y ERA5 sin publicar), de los últimos 8 días, sin pisar nada; un
  punto suelto usa el spot guardado a ≤ 15 km o la rejilla interpolada.
  `/viento-campo` no lo lee (`pasado: false`). Empieza a llenarse al
  fusionar: antes de esa fecha no hay nada guardado. Es previsión de corto
  plazo, no observación. Tests: `test/pasado-met.test.js`.
- Comparación al hacer el cambio (5/12): ver la descripción de la PR #773.

- **El diario, sin Open-Meteo pase lo que pase (2026-12-13, Mikel: «quita
  Open-Meteo»)**: todas sus peticiones al proxy van con `libre=1`
  (`meteoLibre` en diario.html; `pedirMeteo(api, q, { libre: true })` en
  `meteo.js`). El proxy, con `libre=1` (público: solo quita una fuente),
  aplica `envSinOpenMeteo(env)` de `fuentes.js`: sin key y sin
  `FUENTE_*=openmeteo`, así que aunque algún día exista
  `OPEN_METEO_API_KEY` el diario sigue en MET Norway / ERA5 / ECMWF /
  Copernicus; firma de caché propia. `fuenteOla` sin dato ya no supone
  Open-Meteo (antes aplicaba el ×1,38 de Gipuzkoa). Pasado: atmósfera de
  ERA5 (y lo guardado de MET, 8 días); mar solo los
  `MAX_DIAS_PASADO_MAR = 9` días que guarda la instantánea de Copernicus
  (`descargar-ibi.py --dias-atras 10`): más atrás no se pide mar ni marea,
  la salida se guarda «parcial» con `indice_factores.condiciones_nota =
  "sin_mar_fecha_antigua"` y la ficha lo dice (`diario.estado.sin_mar`).
  Ya no hay los ~92 días de Open-Meteo. Tests: `test/sin-open-meteo.test.js`
  (libre=1 con key y FUENTE_*=openmeteo: ni una petición),
  `test/indice-pesca-v2.test.js`. Lo que queda de Open-Meteo en el resto de
  la app (todo solo con key, que no existe): series por spot
  (`scripts/series/`), aprendizaje (`datos.mjs`, `matriz.mjs`),
  observaciones, `comparar-boyas.mjs`, `periodo-boyas.mjs`, turbidez,
  espuma de cámaras (NZ fuerza `FUENTE_MAR=openmeteo`), el selector de
  administrador de index.html (`fuente=openmeteo`) y el ×1,38 por defecto
  de `fuenteOla` en index.html, `planificador.js` y `seo/indice-hoy.js`.

**Pendiente (paso 2 y siguientes):**
- Series históricas por spot (`series-spots.yml`, `scripts/series/`),
  aprendizaje (`scripts/aprendizaje/datos.mjs`, `matriz.mjs`) y
  observaciones (`scripts/observaciones/descargar.mjs`): siguen pidiendo
  Open-Meteo **solo con key** (sin ella ya se saltan); pasarlas a ERA5
  (`descargar-era5.py`) + Copernicus reanálisis.
- ~~Rachas: ECMWF Open Data~~: hecho el 2026-12-06 (sección siguiente).

## Rachas de viento: ECMWF Open Data (2026-12-06, pedido de Mikel)

Desde la PR #773 `wind_gusts_10m` salía null (MET Norway solo da rachas en
Escandinavia). Ahora sale del modelo IFS de ECMWF, sin IA, sin cuenta ni
clave y sin Open-Meteo.

- **Datos** (comprobados en los `.index` y con eccodes el 2026-12-06):
  `data.ecmwf.int/forecasts/<día>/<00|12>z/ifs/0p25/oper/`, ejecuciones de
  00 y 12 UTC, pasos 3..144 cada 3 h. `10fg` (pasos 3-90, stepRange
  "2-3": racha máxima de la hora anterior, lo mismo que `wind_gusts_10m` de
  Open-Meteo) y `10fg3` (pasos 93-144: la máxima de las 3 h anteriores). El
  paso 0 no tiene racha. Se baja solo ese campo de cada paso (HTTP Range con
  el `.index`, ~0,6 MB) y la máscara `lsm` del paso 0: ~28 MB por ejecución.
- **Licencia y condiciones** (ecmwf.int/en/forecasts/datasets/open-data):
  "governed by the Creative Commons CC-BY-4.0 licence and the ECMWF Terms of
  Use ... may be redistributed and used commercially, subject to appropriate
  attribution". El portal limita las conexiones simultáneas y guarda las
  últimas 12 ejecuciones: el script usa una conexión, con pausa, dos veces
  al día, y no baja nada si la ejecución ya está en el bucket. Crédito
  «Rachas: ECMWF Open Data (CC BY 4.0)» en `ATRIBUCIONES_HTML.ecmwf`,
  `assets/js/meteo.js` (sale por defecto, con MET y Copernicus), i18n
  `meteo.atrib.ecmwf`, `mapa.atrib.meteo*`, `index.html` y el planificador.
  Las páginas públicas y los reels no enseñan rachas: no lo citan.
- **Robot**: `scripts/fuentes/descargar-rachas-ecmwf.py` (eccodes 2.41.0 y
  numpy fijos en `requirements-rachas.txt`), job `rachas` de
  `fuentes-gratuitas.yml`, `schedule` 09:13 y 21:13 UTC (ECMWF publica ~8 h
  después de cada ejecución; si aún no está, usa la anterior) y a mano
  (`parte=rachas`). Si los cron de GitHub se saltan a menudo (trampa 15),
  pasarlo a pg_cron. Medido: ~2-2,5 min por pasada, ~470 MB de RAM antes de
  recortar por paso (ahora solo guarda las celdas). Repo público: minutos de
  Actions gratis.
- **Instantáneas** `atmosfera/rachas-es.json` (España, Portugal, boyas) y
  `atmosfera/rachas-nz.json`: celdas de 0,25° a ≤ 2 celdas de algún spot
  (1.092 y 928 celdas, ~190 kB cada una), racha en m/s × 10 cada 3 h,
  `ejecucion`, `generado_en`, `inicio` y `tierra` (celdas con lsm ≥ 0,5).
  Cada pasada añade delante hasta 24 h de la instantánea anterior para que
  las horas ya pasadas de hoy no se queden en blanco. Caché del borde: 1 h
  (`ttlEdge`). Vigía de frescura: `rachas_ecmwf` y `rachas_ecmwf_nz` (26 h).
- **Lectura** (`functions/_lib/rachas-ecmwf.js`): `fuenteDeVariable` manda
  `wind_gusts_10m` a `ecmwf` cuando la atmósfera va por MET (con
  `OPEN_METEO_API_KEY`, como antes, a Open-Meteo). Vale para el proxy
  `/meteo/forecast` (planificador, diario) y para `pedirDatosMeteo` con
  muchos puntos (`/prevision`, que hoy no pide rachas). Hora a hora: lineal
  entre dos pasos de 3 h, nunca fuera del primero ni del último ni sobre un
  hueco. Espacio: bilineal entre las 4 celdas, **solo con las de mar si hay
  alguna** (en Getaria y Bakio la bilineal con celdas de tierra daba rachas
  por debajo del viento medio). Punto lejos de los spots, instantánea que
  falta, caducada (> 36 h) o rota: null, y la petición sigue sin citar a
  ECMWF. **La racha nunca menor que el viento medio de la misma respuesta**
  (`rachaNoMenorQueViento` de `fuentes.js`): en Cádiz MET y ECMWF no casan.
- **Comprobación al hacerlo** (6-12-2026, noche de calma; ejecución de las
  12 UTC del día 5): contra la racha máxima de 25 estaciones de AEMET
  (`estacionesAemet` de `/prevision`, `vmax`), sesgo +0,8 m/s, MAE 1,3 m/s,
  RMSE 1,7 m/s (medido 3,9 de media, ECMWF 4,8). Coherencia con el viento
  medio de MET en las 66 h siguientes: con solo mar, la racha ≥ viento en
  todas las horas de Bakio, Getaria y A Coruña; Tutukaka 1 hora y Cape Reinga
  4 de 66 por debajo; Cádiz 22 de 66 (de ahí el suelo). Factor racha/viento
  mediano de 1,1 a 2,0; rachas máximas de 29-52 km/h. Falta validarlo en un
  día de temporal.
- Tests: `test/rachas-ecmwf.test.js` y `test/rachas_ecmwf_test.py` (en
  `tests.yml`).

## Corrientes medidas por radar HF (2026-12-08, Mikel: «ok, hazlo también»)

Corriente de superficie MEDIDA (no prevista) por los radares HF de la costa
ibérica, sin IA, sin cuenta ni clave. La previsión de corriente sigue siendo
la del modelo IBI; esto es «lo medido hace unas horas».

- **Fuente y licencia** (comprobado el 2026-12-08): Copernicus Marine In
  Situ `INSITU_GLO_PHY_UV_DISCRETE_NRT_013_048` (DOI 10.48670/moi-00041),
  dataset `cmems_obs-ins_glo_phy-cur_nrt_radar-total_irr_202211`, un NetCDF
  por red y día UTC en S3 público
  (`s3.waw3-1.cloudferro.com/mdl-native-03/native/…/latest/AAAAMMDD/GL_TV_HF_HFR-<RED>-Total_AAAAMMDD.nc`).
  **Solo esta copia** (licencia CMEMS: uso comercial y productos derivados
  con atribución «Generated using E.U. Copernicus Marine Service
  Information» + DOI). **Nunca** erddap.hfrnode.eu ni EMODnet EUHFR
  («contact PI prior to commercial use»). Además se cita la institución de
  la red (atributo `institution` del fichero; Euskadi: «AZTI; Ifremer»).
- **Redes**: EUSKOOS (Euskadi, 43,3-44,6 N, −3,2 a −1,2), DeltaEbro,
  ICATMAR, Ibiza, Gibraltar, Lisboa, South (Cádiz-Algarve) y PLOCAN
  (Canarias). Galicia, sin datos desde el 2026-10-20. NZ no tiene. Rejilla
  regular (~1-5 km), horaria, ~4-5 h de retraso. Las celdas pegadas a la
  costa no tienen dato (frente a Getaria el primero sale a ~12 km).
- **Robot** `scripts/fuentes/descargar-radar-hf.py` (netCDF4 1.7.2 y numpy
  fijos en `requirements-radar.txt`), workflow propio
  `corrientes-radar.yml` (lo lanza `prevision-precalculada.yml` cuando
  `indice.json` tiene ≥ 5 h 45 min; schedule de respaldo 02:47, 08:47, 14:47
  y 20:47 UTC con `FUENTES_GRATUITAS=true`, y a mano; pausa; sin `pull_request`). Baja el
  fichero de hoy y el de ayer de cada red; solo celdas-hora con `QCflag`,
  `GDOP_QC` y `VART_QC` = 1, < 3 m/s y a ≤ 30 km de algún spot o boya
  (`puntos.mjs`). Sube a `fuentes-gratuitas/corrientes-radar/`:
  `indice.json` (cajas, institución, último dato), `<RED>/ultimo.json`
  (por celda, la última hora buena; lo lee el planificador) y
  `<RED>/<AAAA-MM-DD>.json` (todas las horas buenas del día UTC; lo lee la
  matriz). u/v en cm/s. Una red sin fichero no borra nada y el índice
  conserva su entrada. ~30 s y ~4 MB por pasada; los diarios de más de 45
  días los borra `limpiar-radar-hf.mjs`. Vigía de frescura:
  `corrientes_radar_hf` (14 h).
- **Lógica** `assets/js/corrientes-radar.js` (pura): celda buena más cercana
  a ≤ 6 km (si no hay, **null**: nunca se inventa ni se rellena con el
  modelo), nudos, rumbo **hacia** el que va el agua y edad en horas.
- **Planificador** (ruta en barco): cada tramo lleva, si hay celda a ≤ 6 km
  de su inicio, mitad o final y el dato tiene ≤ 12 h, «〰 corriente medida
  hace 4 h: 0,3 nudos hacia el E (radar HF)» (CLI, texto y admin) y el pie
  «Previsión: …» cita a Copernicus, el DOI y la institución. Solo el
  planificador del admin y el CLI lo enseñan: no hay texto nuevo en i18n.
  `--radar-dir <dir>` en el CLI lee una salida local del robot (pruebas).
- **Matriz** (`matriz.mjs`): si el punto del momento cae en la caja de una
  red, `momento.corriente_radar = { kn, hacia_grados, edad_h }` con la
  medida más cercana en el tiempo (± 3 h; `edad_h` > 0, antes del momento)
  de una celda a ≤ 6 km; dentro de la red sin dato, «corriente_radar» en
  `faltan`; fuera, no aplica. Sin cambiar `VERSION_MATRIZ`: solo los
  momentos nuevos (no hay histórico de antes del 2026-12-08).
- Tests: `test/corrientes-radar.test.js` y `test/radar_hf_test.py` (en
  `tests.yml`).

## Open-Meteo: licencia comercial, API key y proxy `/meteo/` (2026-10-08)

> **Superado el 2026-12-05**: sin plan comercial, Open-Meteo solo con key; ver la sección de arriba.

**Situación de la licencia.** Costaviva tiene suscripciones de pago, así que
es una app **comercial** para Open-Meteo ("Subscriptions or ads make a site or
app commercial", open-meteo.com/en/terms). La API gratuita es solo para uso no
comercial (10.000/día, 5.000/hora, 600/min, 300.000/mes). Mikel compra el plan
de pago (Standard, 1M llamadas/mes; Professional, 5M/mes), que da licencia
comercial y una API key para los hosts `customer-` (`customer-api.open-meteo.com`,
`customer-marine-api.open-meteo.com`, ...; la key va en `&apikey=`). Los datos
son CC BY 4.0: **atribución visible obligatoria** ("Datos meteorológicos:
Open-Meteo.com (CC BY 4.0)", en la atribución del mapa, al pie del panel de
spot y bajo el contexto ambiental del diario). No quitarla.

**Cuota: Open-Meteo cuenta por ubicación** (ROBOT_REGLAS.md, 2026-09-14): una
petición con las 105 coordenadas de `SPOTS` gasta ~105 llamadas, y más de 14
días o más de 10 variables multiplican. Las peticiones de servidor ya agrupan
spots; lo que se paga es eso, no el número de fetches.

**Cómo está hecho:**
- `functions/_lib/open-meteo.js` es el único sitio que construye URLs de
  Open-Meteo (`urlOpenMeteo`, `pedirOpenMeteo`). Con `OPEN_METEO_API_KEY`
  usa el host comercial y la key; sin ella, el gratuito. Sus errores llevan
  la URL con la key tapada (`/prevision` devuelve el texto del error en su
  JSON público). Lo usan `prevision.js`, `viento-campo.js`,
  `registrar-presion.js` y `scripts/turbidez/medir-turbidez.mjs`, desde el
  2026-10-08 a través de `pedirDatosMeteo` de `functions/_lib/fuentes.js`
  (interruptor por variable, ver "Fuentes gratuitas" abajo).
- **El navegador nunca habla con Open-Meteo**: usa `pedirMeteo(api, consulta)`
  de `assets/js/meteo.js`, que pide a `/meteo/forecast` o `/meteo/marine`
  (`functions/meteo/[api].js`). El proxy NO es abierto: lista blanca de APIs,
  parámetros y variables (`PROXY_PERMITIDO`), una sola coordenada, ventanas de
  fechas acotadas; lo demás, 400 sin llamar a nadie. Redondea a 0,01° y
  cachea en el edge con la Cache API (30 min forecast, 60 min marine, 24 h si
  todo es pasado), así que usuarios cercanos comparten una llamada. Si una
  pantalla nueva necesita otra variable, se añade a `PROXY_PERMITIDO` y a
  `test/open-meteo.test.js`; ese test falla si algún `.html` o `assets/js/*.js`
  llama a `*api.open-meteo.com` directamente.
- La CSP no tenía hosts de Open-Meteo (connect-src admite `https:` entero),
  así que no cambia; las rutas `/meteo/forecast` y `/meteo/marine` están en
  `rutas-publicas.js` como rutas exactas, no como prefijo.

**Secretos (nombre: `OPEN_METEO_API_KEY` en los dos sitios):**
- **Cloudflare Pages → costaviva → Settings → Variables and Secrets**, como
  *Secret*, **en Production Y en Preview** (van por separado: si solo está en
  Production, las previews de las PR siguen en el host gratuito).
- **Después hace falta un redeploy** (un commit nuevo o "Retry deployment"
  del último despliegue de producción): un secret nuevo no llega a lo ya
  desplegado (trampa 1 de comun).
- **GitHub → Settings → Secrets and variables → Actions**:
  `OPEN_METEO_API_KEY`, para `turbidez.yml` (el único workflow que llama a
  Open-Meteo directamente; `presion-historico.yml` llama a
  `/registrar-presion`, que usa el secret de Cloudflare). Si el secret no
  existe, llega vacío y se usa el host gratuito.
- Para comprobar que ya va por el plan de pago: el panel de cliente de
  Open-Meteo muestra el consumo; si no sube tras el redeploy, el secret no ha
  llegado.

## Fuentes gratuitas: MET Norway y Copernicus Marine en paralelo (2026-10-08)

> **Desde el 2026-12-05 son las fuentes por defecto** (sección "Sin
> Open-Meteo" más arriba); lo de abajo es cómo se montaron.

Decisión de Mikel: "por ahora gratis". Se montan dos fuentes gratuitas y
válidas para uso comercial **en paralelo** a Open-Meteo, se comparan contra
las boyas y se cambia **variable a variable** solo cuando Mikel vea la
comparativa. Interruptores apagados; **desde el 2026-12-01 el viento de
/prevision sale de MET Norway** con Open-Meteo de respaldo (sección "Viento
de /prevision", arriba); lo demás sigue en Open-Meteo.

**Condiciones verificadas (2026-10-08):**
- **MET Norway Locationforecast 2.0** (api.met.no/doc/TermsOfService):
  "All requests must (if possible) include an identifying User Agent-string
  (UA)" con "a company email address or a link to the company website";
  "If we cannot contact you in case of problems, you risk being blocked
  without warning". "Anything over 20 requests/second per application (total,
  not per client) requires special agreement". "don't repeat requests until
  the time indicated in the `Expires` response header" y "use the
  `If-Modified-Since` request header". "truncate all coordinates to max 4
  decimals" (5+ da 403). No se puede usar "Yr" en el nombre del servicio.
  Licencia (api.met.no/doc/License): "licensed under the Norwegian Licence for
  Open Government Data (NLOD) 2.0" y "Creative Commons 4.0 BY International";
  crédito: "Data from MET Norway" / "Based on data from MET Norway". CC BY 4.0
  permite uso comercial; exige crédito, enlace a la licencia e indicar
  cambios (por eso el texto dice "adaptados").
- **Copernicus Marine** (marine.copernicus.eu/user-corner/service-commitments-and-licence):
  licencia "worldwide, non exclusive, royalty free, perpetual"; cláusula
  2.2(b): crear y distribuir productos derivados "for any purpose"
  (comercial incluido). Cláusula 2.4(a): crédito "Generated using E.U.
  Copernicus Marine Service Information" + DOI, "clearly visible on the home
  page of the Licensee's website or at least on the page allowing to access to
  the products". Cuenta personal obligatoria (2.7: usuario y contraseña
  "personal to the signatory ... non-transferable"); 2.6 pide guardar
  registro del uso (el workflow y este fichero lo son).
  Productos (IDs comprobados con `copernicusmarine describe`):
  `IBI_ANALYSISFORECAST_WAV_005_005` (DOI 10.48670/moi-00025), dataset
  `cmems_mod_ibi_wav_anfc_0.027deg_PT1H-i`: VHM0, VMDR, VTM10, VTPK.
  `IBI_ANALYSISFORECAST_PHY_005_001` (DOI 10.48670/moi-00027), dataset
  `cmems_mod_ibi_phy_anfc_0.027deg-2D_PT1H-m`: thetao, zos (CON marea; hay
  datasets aparte `..._detided`), uo, vo. Rejilla 1/36°, 10 días de
  previsión, dominio 26-56 N y 19 W-5 E: cubre los 105 spots (península,
  Baleares, Canarias); **no cubre Azores**.
- **Mareas de Puertos del Estado: AUTORIZADO desde el 2026-11-20** (Samuel Galán, Banco de Datos): predicciones de marea y valores de referencia de PORTUS, obtenidos con los servicios de descarga del portal (nunca sus endpoints internos de forma automatizada), con «Fuente: Puertos del Estado» y enlace a https://portus.puertos.es/, sin redistribuirlos como propios. Las predicciones por API llegarán con su servicio POEM: volver a escribirles a mediados de enero de 2027. Aplicado el 2026-11-21: `functions/_lib/marea-referencias-datos.js` (nivel medio sobre el cero de la tabla de 33 mareógrafos REDMAR, leído por Mikel en «Ceros - Referencias > Esquema Datum») y `marea-referencia.js`: en los spots de España con mareógrafo a ≤ 60 km, la altura va sobre el cero de la tabla del puerto (serie del modelo centrada + nivel medio del puerto); el resto, como antes. Texto antiguo (ya superado):
- ~~Mareas de Puertos del Estado: NO se pueden reutilizar.~~ Su manual de
  descarga (bancodatos.puertos.es/BD/peticiones/Manual_Usuario_Descargaportus.pdf):
  "Puertos del Estado solo autoriza el uso de los datos para el propósito
  específico de la descarga, y, en ningún caso, se permite la transferencia de
  los datos a terceros"; el aviso legal de puertos.es exige "autorización
  escrita previa" para reproducir o distribuir. Parado. La comparativa con sus
  boyas es uso interno de validación (no se redistribuye).
- **Tablas de marea del Instituto Hidrográfico (PT): NO.** "© Copyright
  Instituto Hidrográfico 2025" sin licencia abierta; su aviso legal remite a
  fichas de metadatos por producto y al contacto centrodados@hidrografico.pt.
  Parado. La marea sale de `zos` de IBI (Copernicus), que sí se puede usar.

**Cómo está hecho:**
- `functions/_lib/fuentes.js`: `pedirDatosMeteo(api, consulta, { env })`
  sustituye a `pedirOpenMeteo` en `prevision.js`, `viento-campo.js`,
  `registrar-presion.js`, `scripts/turbidez/medir-turbidez.mjs` y el proxy
  `/meteo/`. Sin interruptores hace **exactamente** la llamada de siempre a
  Open-Meteo. Con ellos, reparte las variables por fuente, pide cada parte a
  la suya y las junta por etiqueta de hora. Cada respuesta lleva
  `fuentes_datos` (y `/prevision`, `fuentesDatos`).
- `functions/_lib/eje-horario.js`: eje de horas idéntico al de Open-Meteo.
  Ojo, comprobado en real: Open-Meteo usa **un único desfase** para toda la
  respuesta (el de la zona en el momento de pedir) y siempre 24 horas por día.
- `functions/_lib/met-norway.js`: Locationforecast compact -> forma de
  Open-Meteo Forecast (windspeed/winddirection_10m, pressure_msl, cloudcover,
  temperature_2m, precipitation = `next_1_hours` de la hora anterior). Un
  punto (el proxy del navegador) va en vivo con caché en el edge que respeta
  Expires/If-Modified-Since; muchos puntos leen la instantánea
  `atmosfera/todos.json` (spots + rejilla de 1° que `viento-campo` interpola
  por componentes u/v). MET da horario ~60 h y luego cada 6 h, y **no tiene
  pasado**: esas horas salen `null`.
- `functions/_lib/copernicus-mar.js`: instantáneas `mar/spots.json` (spots y
  boyas) y `mar/celdas/<k>.json` (celdas de mar alrededor de cada spot, cajas
  de 0,5°) -> forma de Open-Meteo Marine (wave_height, wave_direction,
  wave_period = VTM10, wave_peak_period = VTPK, sea_surface_temperature,
  sea_level_height_msl = zos, ocean_current_velocity en km/h,
  ocean_current_direction hacia donde va). Ventana guardada: 10 días atrás y
  10 adelante. Ubicaciones personalizadas a más de 15 km de una celda
  guardada: `null` + `aviso`.
- `functions/_lib/instantaneas.js`: lee de Supabase Storage, bucket público
  `fuentes-gratuitas` (migración `20261008100000_bucket_fuentes_gratuitas.sql`,
  **sin aplicar**). Más de 36 h de antigüedad -> error, nunca una previsión
  vieja con aspecto de actual.
- `.github/workflows/fuentes-gratuitas.yml` (sin IA): `atmosfera` cada 3 h
  (`scripts/fuentes/instantanea-met.mjs`, 293 puntos, ~75 s, ~0,85 MB), `mar`
  una vez al día a las 04:47 UTC (`scripts/fuentes/descargar-ibi.py`, toolbox
  `copernicusmarine==2.5.0`, servicio arco-time-series: solo los bloques de
  16x16 celdas donde caen los puntos; `--prueba` genera datos sintéticos sin
  cuenta) y `comparativa` a diario. Los `schedule` solo actúan con la
  variable de repositorio `FUENTES_GRATUITAS=true`; a mano corre siempre.
- **Comparativa**: `scripts/fuentes/comparar-boyas.mjs` archiva cada día lo
  que cada fuente prevé para las 24 h siguientes en las 26 boyas de `BOYAS`
  (`datos-robots/fuentes/pronosticos/`, 45 días) y lo cruza con lo medido
  (solo marca de calidad 1) en `datos-robots/fuentes/COMPARATIVA.md`: sesgo,
  MAE y RMSE por variable, **en las mismas horas para todas las fuentes**.
  Es aparte de la rutina nocturna "Calibración y salud nocturna" (que sigue
  con Open-Meteo en `CALIBRACION.jsonl`); esa rutina puede leer este fichero.
- Atribución: `assets/js/meteo.js` cambia el texto de `.atribucion-meteo` y
  del mapa a las fuentes que de verdad se pintan (mismos textos que
  `ATRIBUCIONES_HTML` de `fuentes.js`; lo comprueba
  `test/fuentes-gratuitas.test.js`). Copernicus exige su frase en inglés tal
  cual y los DOI; no traducirla.

**Interruptores** (Cloudflare Pages → Settings → Variables, **Production y
Preview por separado, y redeploy**, trampa 1; para `turbidez.yml`, variables
de repositorio): `FUENTE_ATMOSFERA=openmeteo|metno`, `FUENTE_MAR=openmeteo|copernicus`
y, por encima, por grupo: `FUENTE_VIENTO`, `FUENTE_PRESION`,
`FUENTE_NUBES_LLUVIA`, `FUENTE_TEMPERATURA`, `FUENTE_OLEAJE`,
`FUENTE_TEMP_AGUA`, `FUENTE_MAREA`, `FUENTE_CORRIENTE`. Probar primero en
**Preview**. Con `metno` hace falta `METNO_CONTACTO` en el mismo entorno.

**Pendiente de Mikel antes de activar nada:** cuenta gratuita de Copernicus
Marine y los secrets `COPERNICUSMARINE_USERNAME`/`COPERNICUSMARINE_PASSWORD`
(GitHub Actions); decidir el contacto del User-Agent de MET (web o email de
empresa, nunca personal). Por defecto se usa `datos@costaviva.org` (decidido por Mikel, 2026-10-08); `METNO_CONTACTO` (variable de
repositorio y de Cloudflare); aprobar y aplicar la migración del bucket;
`FUENTES_GRATUITAS=true`. Antes de quitar Open-Meteo del todo: el diario
retroactivo ya tiene atmósfera pasada con ERA5 (fase 2, abajo) salvo los
últimos ~6 días, y la ventana de actividad (`past_days=1`) sigue sin pasado
con MET.

### Fase 2 (2026-10-08, aprobada por Mikel): costa entera, capas, pasado y selector de admin

Sin IA en tiempo de ejecución; todo gratuito y válido para uso comercial con
atribución; nunca se inventa un dato (lo que falta sale `null` + `aviso`).

- **Franja costera de Copernicus** (`scripts/fuentes/descargar-ibi.py`,
  `celdas_costeras`): además de spots y boyas, se guardan las celdas de mar a
  menos de ~20 km de tierra en España y Portugal (península, Baleares, Ceuta,
  Melilla, Canarias, Madeira; se recortan Francia, Marruecos atlántico y
  Argelia), una por cuadro de 3x3 celdas (~8 km), la más pegada a la costa.
  Mismo formato `mar/celdas/<k>.json` (cajas de 0,5°), con el campo `anillo`.
  `copernicus-mar.js` busca en las cajas a menos de 0,2° y se queda con la
  celda más cercana de verdad; más de 20 km (`MAX_KM_CELDA`) -> `null` +
  `aviso`. **Medido en real (2026-10-08)**: 131 spots/boyas + 2.933 celdas
  costeras en 203 cajas, 59,4 MB en total (12,9 MB con gzip), caja mayor
  0,64 MB (límite 30 MB), 222 + 219 bloques, 23,5 min y 1,1 GB de RAM en un
  runner de GitHub. Distancia a la celda guardada más cercana en 32 puntos de
  costa (de Hondarribia a El Hierro, Funchal y Porto Santo): de 0,3 a 8,2 km.
  **Descarga**: indexado vectorial por tandas de 30 bloques; pedir bloque a
  bloque en hilos fue ~10 veces más lento (125 de 172 bloques en 49 min)
  porque se volvían a bajar trozos ya bajados. Ojo con `EXCLUSIONES`: un
  recorte de "Marruecos atlántico" sin límite oeste se comió Canarias y
  Madeira; ahora el script falla en rojo si alguna zona sale sin celdas.
- **Capas del mapa 🌿 Clorofila y 🌡 Temperatura del agua**
  (`scripts/fuentes/descargar-capas.py`, en el job `mar`):
  `capas/clorofila.json` = satélite `OCEANCOLOUR_ATL_BGC_L4_NRT_009_116`
  (dataset `cmems_obs-oc_atl_bgc-plankton_nrt_l4-gapfree-multi-1km_P1D`,
  `CHL`, DOI 10.48670/moi-00288; "gapfree": los huecos por nubes los
  interpola el productor y la leyenda lo dice) a 1/24°;
  `capas/temperatura-agua.json` = `thetao` de IBI físico (DOI
  10.48670/moi-00027) de hoy a las 12 UTC, a 1/18°. Un byte por celda en
  base64 (255 = sin dato; escala log10 o lineal en el propio JSON) porque el
  bucket **solo admite JSON** (no PNG). Medido en real: 369 kB y 208 kB
  (66 kB y 38 kB con gzip), 21 s. `index.html` las pinta en un `<canvas>`
  re-muestreado a Mercator (`assets/js/capas-mar.js`, puro y con tests),
  botones en la columna de ríos/boyas, leyenda con la explicación
  (corregida el 2026-10-09 con el texto de Mikel: la clorofila dice dónde
  el mar es productivo, NO dónde están los peces; azul = poca, verdosa =
  moderada e interesante, verde intenso = posible floración con agua turbia;
  lo que vale es el borde verde/azul, mejor con cambio de temperatura;
  satélite solo superficie, nubes, y la costa y las desembocaduras falsean
  el dato), toque en el mapa = valor, y atribución de Copernicus + DOI en el mapa y en la leyenda. Botones
  en la columna B debajo de Boyas (260/322 px; 234/290 en móvil), estilo de
  `.boyas-toggle`; la imagen va en `tilePane` (entre el mapa base y los
  marcadores); leyenda con variables de `costaviva.css`. Una capa a la vez hasta el 2026-10-09 (ahora varias, ver "Varias capas de mar a la vez"); más vieja de 7 días (clorofila) o 3 (temperatura), no se
  pinta.
- **〰 Frentes y corrientes (2026-10-09, pedido de Mikel; PR pendiente de
  su sí)**. Sin IA ni APIs de pago: sale de lo que ya baja
  `descargar-capas.py` más la corriente media del día **sin marea** de IBI
  (`cmems_mod_ibi_phy-cur_anfc_detided-0.027deg_P1D-m`, `uo_detided` /
  `vo_detided`, mismo producto y DOI 10.48670/moi-00027; sin marea porque en
  la plataforma la corriente de marea de una hora tapa la circulación).
  Fichero `capas/frentes.json` (malla común de 1/18°, ~5-6 km; ~255 kB) y
  copia diaria `capas/historico/frentes-AAAA-MM-DD.json` (zlib, ~50-80 kB)
  para el aprendizaje. Mismo bucket, mismo paso del job `mar`; el paso de
  subida va con `!cancelled()` para que, si fallan los frentes, clorofila y
  temperatura se suban igual (el job sale en rojo). Cero subrequests de
  Cloudflare: el navegador lo pide directo al bucket.
  **Método** (Belkin y O'Reilly 2009, J. Mar. Syst. 78:319-326, DOI
  10.1016/j.jmarsys.2008.11.018, simplificado): mediana 3x3 + Sobel en
  unidades físicas; frente de clorofila si |∇log10 CHL| ≥ 0,03 por km (se
  duplica en ~10 km), térmico si |∇T| ≥ 0,08 °C/km (0,8 grados en 10 km;
  era 0,05 hasta el 2026-10-09, ver "Ajuste" abajo).
  Chang y Cornillon 2015 (DSR II 119:40-47, DOI 10.1016/j.dsr2.2013.12.001)
  llaman fuertes a > 0,2 K/km y débiles a < 0,1 en imágenes de ~1 km; aquí
  son más bajos porque la malla de ~5 km suaviza. **Umbrales de Claude, por
  validar con el primer mes real**: el script imprime el % de celdas y avisa
  si pasa del 25 %. **Primera ejecución real (2026-10-09, rama de la PR):** 81.568
  celdas de mar; frente de clorofila 0,79 %, térmico 8,64 %, los dos 0,45 %,
  convergencia 0,23 %, nubes 49,8 %, franja costera 1,7 %; 255 kB + 60 kB de
  histórico. El térmico sale mucho más que el de clorofila (la mitad del mar
  estaba bajo nubes ese día): vigilarlo antes de tocar umbrales.
  **Ajuste (2026-10-09, Mikel con captura del iPhone: "no me aparece el
  combinado de clorofila"; solo salía naranja, en líneas rectas).** Con los
  campos reales del día bajados por un workflow temporal (sin escribir en el
  bucket; reproducción del frentes.json de producción al 100 %): (1) la
  clorofila del 7 oct dejaba el golfo de Bizkaia con el 2,6 % observado (97 %
  "nubes"): ni verde ni morado posibles. Ahora **compuesto de hasta 5 días**:
  el gradiente se calcula con cada día por separado (nunca mezclando días en
  un mismo Sobel, que inventaría bordes en la costura) y cada celda toma el
  día más reciente en que se pudo calcular; `fecha_clorofila_desde` en el
  JSON y la tarjeta dice "Satélite del X al Y (lo último sin nubes)". Bizkaia
  pasa de 3 % a 83 % con clorofila. (2) Las líneas naranjas **no eran un
  fallo de malla**: IBI y la malla de 1/18° casan 2:1 sin filas vacías, la
  temperatura media del día da lo mismo que la de las 12 UTC, y el campo
  tiene esos bordes; eran bordes suaves de filamentos del modelo que pasaban
  justo el 0,05 en líneas de una celda. Con **0,08 °C/km** el térmico baja
  del 8,6 % al 3,5 % del mar y quedan los bordes fuertes (afloramiento junto
  a Asturias y la franja fría junto a las Landas: 17,5-18 °C pegado a la
  costa frente a 19,5-20 °C a 15 km, que está en el campo de IBI). Además,
  **frentes de menos de 3 celdas unidas fuera** (ruido; Cayula y Cornillon
  1992). (3) El morado sale solo donde coinciden de verdad: el 30 % de los
  frentes de clorofila tiene térmico en la misma celda frente al 3 % del mar
  (10 veces el azar). Resultado del día real: clorofila 1,03 %, térmico
  3,53 %, los dos 0,32 %, nubes 1,6 %; en Bizkaia 135 naranjas, 24 verdes y
  11 morados (antes 344, 0 y 0). Tests: `test/frentes_capas_test.py`
  (Python, en tests.yml). Convergencia: -(∂u/∂x + ∂v/∂y) ≥ 0,1·f (|δ|/f, McWilliams
  2016, Proc. R. Soc. A 472, DOI 10.1098/rspa.2016.0117); lo que converge
  acumula lo que flota (D'Asaro et al. 2018, PNAS 115:1162-1167, DOI
  10.1073/pnas.1718453115). IBI va a 1/36° (~2-3 km) y se promedia a 1/18°;
  cerca de la costa el modelo pierde detalle y las diferencias centradas
  necesitan vecinos de mar, así que en la primera celda junto a tierra no
  hay convergencia. **Máscaras**: tierra; franja de 5 km desde tierra donde
  la clorofila del satélite no es fiable (aguas "caso 2": sedimentos y
  materia orgánica disuelta de ríos, IOCCG 2000, informe 3; y el efecto de
  adyacencia de tierra): ahí ni frente ni nivel de clorofila (el térmico y
  la convergencia sí); y nubes: la variable `flags` del L4 "gapfree"
  (máscara 2 = INTERPOLATED, 1 = LAND, comprobado en los metadatos STAC del
  dataset el 2026-10-09) marca lo que el productor rellenó; celda con menos
  de la mitad observada = nube, sin frente ni nivel. El borde con tierra o
  con nube nunca da frente (Sobel necesita los 8 vecinos). Nivel de
  clorofila: baja < 0,2, moderada, alta ≥ 2 mg/m³ (clases de Antoine et al.
  1996, GBC 10:57-69, DOI 10.1029/95GB02832, adaptadas al Cantábrico).
  **Mapa**: botón 〰 "Frentes" debajo de T. agua (384/74 px; 346/66 en
  móvil), una capa de mar a la vez, misma tarjeta del dock con muestras de
  color en vez de barra: morado = dos señales a la vez (clorofila + térmico,
  o frente con la corriente juntando el agua en esa celda o al lado), verde
  = borde de clorofila, naranja = térmico, celeste tenue = la corriente
  junta, gris = sin dato fiable (nubes o costa). Flechas de corriente
  (polilíneas SVG, clase `.flecha-corriente`, como mucho 12 por lado de
  pantalla, largo según la fuerza) que se rehacen en `moveend` (se quita el
  manejador al apagar). Toque = frase llana ("Borde de clorofila y de
  temperatura a unos 4 km: lo más prometedor. Corriente hacia el NE: 1,1
  km/h (0,6 nudos)"), sin cifras de umbral. Cálculo puro en
  `assets/js/frentes.js` (`window.Frentes`). Analítica: `ver_capa_frentes`.
  **Índice: desde el 2026-10-09 (PR "frentes en el índice") cuatro reglas
  con fuente y peso pequeño leen esta capa**, ver "〰 Frentes en el índice";
  el resto sigue en la sombra del aprendizaje semanal (ver "Aprendizaje
  autónomo del índice", frentes en la sombra).
  Tests: `test/frentes.test.js` (en tests.yml; fixture
  `test/fixtures/frentes-mini.json` generado con las funciones de Python).
- **🌊 Corriente (2026-10-09, Mikel: "¿La corriente se puede mostrar por
  manchas (con direcciones)?"; PR pendiente de su sí)**. Botón 🌊 "Corriente"
  debajo de 〰 Frentes (446/74 px; 402/66 en móvil; etiqueta a 8 px para que
  quepa), una capa de mar a la vez, misma tarjeta del dock. **Sin fichero
  nuevo**: lee `capas/frentes.json`, que desde este cambio trae
  `corriente.velocidad` (fuerza en m/s en la malla de los códigos, 1/18°, un
  byte, 0,02 m/s por unidad, 255 = tierra; los mismos bytes que el
  histórico, `bytes_velocidad` en `descargar-capas.py`; +207 kB en crudo,
  ~+40 kB con la compresión br del bucket) además de u/v de la malla de las
  flechas (1/6°). Mismo job `mar`, cero subrequests de Cloudflare. Si el
  fichero aún no trae `velocidad` (antes de la primera ejecución del job con
  este cambio), la fuerza sale de u/v de 1/6°: se ve igual, más borroso y
  pisando algo la costa. **Manchas**: un color por tramo, violeta de un solo
  tono de claro (floja) a oscuro (fuerte), que no se confunde con el azul
  del mar del mapa base; imagen a 3 píxeles por celda con la fuerza
  interpolada entre celdas de mar (bordes curvos, no escalones de 5 km) y
  re-muestreada a Mercator como clorofila/temperatura; opacidad 0,75.
  **Tramos** (nudos, km/h en la leyenda): < 0,15 / 0,15-0,3 / 0,3-0,5 / 0,5-1
  / > 1. Elegidos con el fichero real del 2026-10-09: en el Cantábrico y la
  fachada atlántica la mediana es ~0,19 nudos, p90 ~0,4 y p99 ~0,6; solo el
  Estrecho, el Mediterráneo y Canarias pasan de 1 nudo. Con < 0,2 / 0,2-0,5 /
  0,5-1 / > 1 el Cantábrico salía en dos colores. **Flechas**: rejilla fija
  de pantalla (como mucho 12 en el lado largo, nunca a menos de 56 px),
  dirección interpolada de la malla de 1/6°, largo de 12 a 34 px según la
  fuerza (tope en 1 nudo), tinta con halo blanco (`.flecha-corriente-halo` +
  `.flecha-corriente-tinta`) para leerse sobre violeta claro y oscuro; solo
  en el mar; se rehacen en `moveend`. **Toque**: "Corriente hacia el NE, 0,6
  nudos (1,1 km/h)." (fuerza de la malla fina, la que da el color). Leyenda:
  la frase visible dice "Media del día sin la marea: en rías, puertos y
  pegado a la costa manda la marea"; la explicación lo amplía (el modelo
  pierde detalle cerca de la costa). Créditos de Copernicus + DOI como las
  demás. **En 〰 Frentes las flechas se quedan** (decisión de Claude): allí
  explican por qué la corriente junta el agua en un borde; la fuerza por
  manchas está en 🌊 Corriente y la explicación de Frentes lo dice.
  Cálculo puro en `assets/js/corriente.js` (`window.Corriente`). Analítica:
  `ver_capa_corriente`. Tests: `test/corriente.test.js` (en tests.yml;
  fixture `test/fixtures/corriente-mini.json` generado con `salida_frentes`).
- **Pasado para el diario (ERA5)**: `functions/_lib/era5.js`. Si la
  atmósfera va por MET Norway (`metno`) y la consulta es ENTERA del pasado
  (`ventanaPasada`), `fuentes.js` la manda a ERA5 (`fuentes_datos: ["era5"]`).
  Datos de la copia pública ARCO-ERA5 de Google (Zarr, **sin cuenta ni
  clave**), job `pasado` (`scripts/fuentes/descargar-era5.py`, 08:13 UTC):
  `pasado/<día UTC>/<floor(lat)_floor(lon)>.json` con las celdas de 0,25° de
  las 90 cajas de 1° con costa; celda más cercana, sin interpolar. Medido en
  real: ~5 s y ~1 MB por día. ERA5T llega con **~6 días de retraso**: el
  diario de los últimos días sale en blanco con `aviso` (con Open-Meteo no
  pasa). Relleno histórico: `workflow_dispatch` con `parte=pasado` y
  `dias_pasado` (máx. 120 días por ejecución). Licencia: catálogo del CDS
  `"license": "CC-BY-4.0"` (DOI 10.24381/cds.adbb2d47); desde el 2-7-2025 la
  licencia de productos Copernicus del CDS es CC BY 4.0 (foro de ECMWF); el
  README de ARCO-ERA5: "Yes, you can use our ERA5 data according to the terms
  of the Copernicus license". Crédito en `ATRIBUCIONES_HTML.era5` y en
  `assets/js/meteo.js`.
- **Selector de fuentes, solo admin**: en el panel de spot
  (`#adminFuentes`), "Previsión (admin): la normal / Open-Meteo / Gratuitas /
  Las dos, lado a lado" -> tabla aparte con ola, viento, agua, marea,
  corriente, presión, nubes y lluvia. Se enseña solo si
  `supabase.rpc("es_admin")` da `true`. El proxy `/meteo/` honra
  `&fuente=openmeteo|gratuitas` SOLO tras `requireAdmin` de
  `functions/_lib/admin.js` (el mismo de invitaciones: JWT validado en
  `/auth/v1/user` y luego RPC `es_admin` con ese token). Cualquier otro -> 403 antes de mirar la
  caché y sin pedir datos; sin `fuente` no se llama a Supabase. Respuesta
  forzada: `private, no-store`.
- Tests: `test/fuentes-fase2.test.js` (en `tests.yml`).

## 🌡 T. agua: escala fija por grados e isotermas (2026-10-09, capturas de Mikel)

Con la escala continua de 10 a 28 °C el Cantábrico (17-21 °C) salía todo del
mismo verde. La PR #158 estiró la paleta al mar visible; Mikel la rechazó ("El
color debiera ser el mismo"): **la misma temperatura, siempre el mismo color,
en cualquier zona y zoom. No volver a proponer una escala adaptativa.** Ahora,
sin IA ni peticiones nuevas (mismo `capas/temperatura-agua.json`):

- **Escala fija por bandas de 1 °C**, de 8 a 30 °C (`PALETA_TEMP_AGUA` en
  `assets/js/isotermas.js`): tono de turbo de azul a rojo y luminosidad
  alterna entre grados vecinos. ΔE2000 entre vecinos ≥ 12 en visión normal y
  ≥ 11 simulando deuteranopía (lo comprueba el test, umbral 10). Leyenda:
  barra fija 8-30 °C con el tramo visible recuadrado y una casilla por grado
  visible con su número. Opacidad 0,8. Frase del ⓘ y de la tarjeta: "Cada
  color es un grado…; las líneas marcan el grado exacto".
- **Isotermas**: marching squares sobre el campo suavizado 3x3, solo lo
  visible, sin tierra ni celdas sin dato; cada 1 °C, 0,5 °C si el rango
  visible es < 2,5 °C, 2 °C a zoom 5; como mucho 10 niveles. Etiquetas "18°"
  con halo, ≤ 8, a ≥ 90 px entre sí y fuera de la columna de botones en el
  móvil (pane `isotermasEtiquetas`, z 450, debajo de los spots).
- Al tocar: "18,4 °C en superficie" (coma decimal).
- Código: `assets/js/isotermas.js` (puro, `test/isotermas.test.js`) y
  `pintarIsotermas()`/`leyendaBandas()` en `index.html`. La imagen se pinta
  una vez; mover el mapa cuesta ~3 ms en Chromium con el fichero real.

## 🌡 Celda vacía junto a la costa y sonda en el diario (2026-10-10, pedido de Mikel)

Mikel midió con su sonda Furuno 19,55 °C frente a Armintza (16:26 UTC); la
app decía 20,3 °C (Open-Meteo) y la capa IBI no tenía dato en el punto (celda
enmascarada por la costa; a 3,6 km mar adentro, 20,75 °C).

- **Celda vacía**: `valorCercano()` en `assets/js/capas-mar.js`: si la celda
  del punto no tiene dato, la celda de mar válida cuyo centro esté a ≤ 5 km
  (`MAX_KM_CELDA_CERCANA`). Se usa al tocar el mapa con 🌡 (sola o con otras
  capas): "20,8 °C a 4 km, el modelo no llega a la orilla" (clave
  `capas.tagua.formato_cerca`). Más lejos, sin dato. El pintado no rellena
  tierra. La ficha y el índice no leen esta capa (van por `/prevision` y
  `copernicus-mar.js`, que ya busca la celda más cercana a ≤ 20 km).
- **Sonda en el diario** (opcional, coma o punto, 0-35 °C): se guarda en
  `salidas_pesca.indice_factores.temp_agua_sonda` (jsonb existente, **sin
  migración**) con el modelo a esa hora y en ese punto: `open_meteo_c` (serie
  de mar de la salida antes de cambiarla por la boya; `fuente_serie` dice si
  era Open-Meteo o Copernicus), `ibi` (capa 🌡 del día, 12:00 UTC, solo
  salidas de hoy y solo si hay medida) y `boya`. Código puro:
  `assets/js/temp-agua-sonda.js`. La ficha de la salida lo enseña en una
  línea.
- **Aprendizaje**: `scripts/aprendizaje/sesgo-temp-agua.mjs` (sonda − modelo
  por región y modelo, n y personas) desde `semanal.mjs`; público en
  `datos-robots/aprendizaje/sesgo-temp-agua.json` **solo con 5 personas o
  más** (aquí lo del dueño solo NO se publica: lo ve en admin.html, calculado
  en su navegador). Propuesta (siempre con sí) solo si supera
  `aprendizaje/config.json → sesgo_temp_agua`: 30 medidas, 5 personas,
  |sesgo| ≥ 0,3 °C, 3 errores típicos y el mismo signo en el 30 % reciente.
- Puntos de calibración aportados por el dueño:
  `datos-robots/calibracion-temp-agua.jsonl` (sin nombre, lat/lon a 0,01°).
  El primero es el de Armintza.
- Tests: `test/temp-agua-sonda.test.js` (en tests.yml).

## 🌿🌡〰🌊 Varias capas de mar a la vez (2026-10-09, pedido de Mikel)

Mikel: "Debiéramos poder seleccionar varios campos a la vez… y el resumen
igual debiera ir en otro lugar o en otro formato". Antes, una capa de mar a la
vez; ahora los cuatro botones son **conmutadores independientes**
(`aria-pressed`; encender uno no apaga otro). Sin peticiones nuevas: mismos
ficheros del bucket, una petición por fichero aunque Frentes y Corriente la
pidan a la vez (`cargandoCapasMar`), y las imágenes se guardan por capa.

- **Con UNA capa, todo como antes** (imagen, isotermas, flechas, tarjeta,
  globo; la captura de solo T. agua es idéntica píxel a píxel a la de main).
- **Con VARIAS, solo una pone el color de fondo**: la que el usuario tocó en
  su fila de la leyenda o, por defecto, clorofila > temperatura > corriente >
  frentes. 〰 Frentes nunca es el fondo si hay otra. Las demás: 🌡 isotermas
  con número (halo blanco); 🌿 líneas verdes 0,2 (punteada) · 0,5
  (discontinua) · 2 mg/m³ (continua); 〰 solo los trazos (doble, clorofila,
  térmico; sin el gris ni el celeste) con halo blanco, `pixelesFrentesTrazo`,
  4 px por celda; 🌊 flechas (manchas solo de fondo). Las flechas de Frentes
  no salen si 🌊 está encendida. Viento (partículas) va aparte y convive.
- **Leyenda conjunta** "CAPAS DEL MAR" en la misma `#capaMarPanel`: una fila
  por capa (icono, nombre, mini leyenda, "Fondo" / "poner de fondo"; la fila
  es un botón de 44 px). Minimizada: los iconos y la escala del fondo. Fechas
  de cada capa en "Cómo se leen juntas"; créditos de Copernicus con los DOIs
  de todas en la tarjeta y en ⓒ Fuentes.
- **Toque**: un globo con una línea por capa ("🌿 Clorofila moderada (0,45
  mg/m³)", "🌡 19,4 °C en superficie", "〰 Borde de agua verde y azul a unos 3
  km", "🌊 Corriente hacia el NE, 0,3 nudos (0,6 km/h)"), estrecho (195 px)
  para no quedar debajo de la columna de botones.
- **Recuerdo**: `cv_capas_mar` en localStorage (`{activas, fondo}`, try/catch).
  Desde el 2026-11-07 al abrir solo se recupera el fondo elegido: las capas
  empiezan apagadas (ver "Al abrir la app, solo los spots").
- Medido (Chromium, 390x844, CPU x4): mover el mapa con las 4 capas ~28 ms;
  la imagen de trazos, una vez, ~260 ms.
- Código: `assets/js/capas-combinadas.js` (puro), `componerCapasMar()` /
  `leyendaVariasCapas()` / `globoCapasMar()` en `index.html`. Tests:
  `test/capas-combinadas.test.js` (en tests.yml).

## Capas del mar de Nueva Zelanda (2026-10-09, fase 2 de NZ; públicas desde el lanzamiento del 2026-10-11 en cuanto se suban)

- `descargar-capas.py --region nz` genera `capas/nz/{clorofila,temperatura-agua,frentes}.json`
  (+ `capas/nz/historico/frentes-AAAA-MM-DD.json`) con **Copernicus GLOBAL**
  en la caja 165-179 E, 48-34 S (sin cruzar el antimeridiano): GLO PHY 1/12°
  (`cmems_mod_glo_phy_anfc_0.083deg_PT1H-m` thetao a las 00 UTC = mediodía
  en NZ; `cmems_mod_glo_phy-cur_anfc_0.083deg_P1D-m` uo/vo de 0-1 m: GLO no
  tiene marea, su corriente diaria ya va "sin marea") y OCEANCOLOUR GLO 4 km
  (`cmems_obs-oc_glo_bgc-plankton_nrt_l4-gapfree-multi-4km_P1D`, flags 2 =
  INTERPOLATED como la ATL). Coberturas comprobadas con `copernicusmarine
  describe` (trampa 19), anotadas en `REGIONES["nz"]` del script.
- Mismo cálculo (`calcular_frentes`); umbrales a 2/3 de los de España por
  la malla de 1/12° (0,02 log10 CHL/km, 0,053 °C/km, 0,067·|f|), franja
  costera de 8 km, flecha cada 2 celdas. **Provisionales**: revisarlos con
  el primer día real, como se hizo en España. La convergencia usa |f| (en el
  sur f < 0; en España no cambia nada).
- Sin `--region` la pasada de España sale byte a byte igual (comprobado
  contra main con `--prueba`). `--desde` con `--region nz`: error (sin
  histórico hacia atrás todavía).
- Workflow: `fuentes-gratuitas.yml`, parte **`capas_nz`**, solo a mano (ni
  cron ni "todo"). El mapa las pide cuando se mira Nueva Zelanda
  (`capas/nz/`, `cambioRegionCapasMar` en index.html). El bucket es público: una vez subidas, quien sepa la URL
  puede leerlas (son datos de Copernicus, sin nada de usuarios).
- **Fallo de la primera pasada real (2026-10-11, arreglado):** 57 % de
  temperatura con dato, 35 % de "franja costera" y 0,0 % de frentes. Causa:
  los puntos de GLO caen justo en los bordes de las celdas de 1/12° y, con
  coordenadas float32, `rejilla()` dejaba vacía una de cada tres filas; los
  huecos contaban como tierra y el Sobel (8 vecinos) no daba ningún frente.
  `rejilla()` asigna ahora con 1e-3 celdas de tolerancia (España, igual).
- Tests: `test/capas_nz_test.py` (Python) y `test/capas-nz.test.js`.

## Informe diario — Search Console real, conteo de cámaras, robot de especies (2026-09-20)

> **2027-01-01, Mikel: el email diario ya no hace falta** (lo sustituye el
> cuadro de mando en tiempo real). `daily-report.yml` ya no llama a
> `/informe-diario-email`: el informe queda en el Issue «Informe diario»
> (se edita su cuerpo, lo que no manda notificaciones) y en el resumen de
> la ejecución. Lo que solo iba en el email porque es privado (Search
> Console por país, embudo, buzón de ideas, fin de prueba, errores del
> navegador) no se publica en ningún sitio público; la Function sigue ahí
> (con `X-Cron-Secret`) para el cuadro de mando. Los avisos que solo salen
> cuando algo se rompe (vigías, alarmas, SOS) NO cambian. Lo de abajo sobre
> el email es histórico.

Pedido explícito del usuario: ampliar `daily-report.yml` con (1) cuántas
webcams funcionan bien y cuántas no, (2) cuántas cámaras nuevas encontró
el robot buscador de fuentes, (3) evolución del robot de especies, (4)
resumen de Instagram, (5) conclusiones de Search Console. Antes de tocar
nada se investigó qué existía ya — (1), (2), (3) y (4) ya tenían la
infraestructura montada (tabla `camara_estado`, `ROBOT.md`, el paso
"marketing" con métricas reales de Instagram vía `CALIBRACION.jsonl`),
solo hacía falta pulir el informe. (5) no existía — decisión previa
explícita de no montar la API de Google, revertida hoy tras preguntarle
al usuario.

**Cambios en `daily-report.yml`**:
- Paso "Estado de las webcams": ahora imprime `N de M cámaras funcionan
  correctamente` como primera línea, antes de listar caídas/con reserva.
- Prompt de "Síntesis del día": pide explícitamente el número de
  cámaras nuevas propuestas por el robot buscador de fuentes en las
  últimas 24h (línea `**Cámaras nuevas encontradas:**`), y separa la
  investigación de migración/cría de especies en su propia línea
  (`**Robot de especies:**`) dentro de "Trabajo externo" — esa pasada
  solo corre los jueves, así que la mayoría de días debe decir
  explícitamente "no le tocaba pasar hoy" en vez de inventar novedades.

**Search Console — integrado de verdad, sin clave descargable.** La
cuenta de Google del usuario tiene activada una política de
organización (`iam.disableServiceAccountKeyCreation`) que bloquea crear
claves JSON para cuentas de servicio — común en cuentas nuevas, medida
de seguridad real de Google, no un fallo. En vez de pedir que se
desactive (puede que ni haya un admin de políticas al que recurrir, es
una cuenta personal), se montó **Workload Identity Federation**: GitHub
Actions se autentica directo contra Google Cloud con su propio token
OIDC de cada ejecución, sin ningún secreto guardado en ningún sitio (ni
en el repo, ni como GitHub Secret).

Recursos creados (todo esto vive en Google Cloud, no en este repo):
- Proyecto: `project-5a5d60f4-a099-4065-a23` (número `1029831673189`).
- Cuenta de servicio: `costaviva-search-console-reade@project-5a5d60f4-a099-4065-a23.iam.gserviceaccount.com`
  (el nombre se truncó solo a 30 caracteres, límite de Google Cloud —
  "reade" en vez de "reader" es correcto, no un error). Dada de alta a
  mano en Search Console → Configuración → Usuarios y permisos, con
  acceso **Restringido** (solo lectura) sobre la propiedad
  `sc-domain:costaviva.org`.
- Workload Identity Pool: `github-actions-pool`.
- Proveedor OIDC dentro del pool: nombre visible `github-actions-provider`,
  emisor `https://token.actions.githubusercontent.com`, atributos
  `google.subject=assertion.sub`, `attribute.repository=assertion.repository`,
  `attribute.repository_owner=assertion.repository_owner`. Acceso
  concedido a la cuenta de servicio filtrando por
  `attribute.repository == Mikel1972/Costaviva`.

**Trampa real encontrada al usarlo por primera vez, para no repetir la
búsqueda**: el **ID real del proveedor no es el "nombre visible"** —
Google Cloud generó el ID con un guion delante:
`-github-actions-provider` (no `github-actions-provider`). La lista de
proveedores solo muestra el "nombre visible" sin guion, así que es
fácil copiar mal el `workload_identity_provider` del workflow (pasó en
la primera prueba real con `workflow_dispatch`, dio `invalid_target`).
Se confirmó el ID real comparando contra el texto
"Público predeterminado" que la propia consola de Google Cloud mostró
al configurar el proveedor (ese sí lleva el nombre de recurso completo
y correcto). **Si algún día hay que tocar este proveedor de nuevo**:
verificar siempre el ID real antes de asumir que coincide con el
nombre visible.

`workload_identity_provider` completo, tal como vive en
`daily-report.yml`:
```
projects/1029831673189/locations/global/workloadIdentityPools/github-actions-pool/providers/-github-actions-provider
```

El paso "Search Console" usa `google-auth-library` (no el paquete
`googleapis` completo, mucho más pesado) para conseguir un token de
acceso y llama directo a la API REST clásica de Search Console
(`www.googleapis.com/webmasters/v3/...`) con `fetch` — mismo patrón
que el resto de endpoints externos del repo. Datos que muestra: clics/
impresiones/CTR/posición media de los últimos 7 días (con variación
frente a los 7 anteriores) y el top 5 de búsquedas — o un aviso
explícito de que Google no desglosa búsquedas concretas cuando el
volumen es tan bajo que entra en su umbral de privacidad (pasa con
`costaviva.org` ahora mismo, SEO muy reciente). Verificado en real dos
veces con `workflow_dispatch` antes de mergear — la propiedad detectada
es `sc-domain:costaviva.org` (propiedad de dominio, no de prefijo URL).

**Search Console por país en el email diario (2026-12-02, Mikel).** Paso
`paises` de `daily-report.yml`: tabla fija Nueva Zelanda / España / Portugal
(clics, impresiones, CTR y posición media, con % frente a los 7 días
anteriores) y top 3 de búsquedas y de páginas de Nueva Zelanda. Filtro
`dimensionFilterGroups` por `country` en ISO alfa-3 minúsculas (`nzl`,
`esp`, `prt`); misma autenticación (Workload Identity, sin clave). Retraso
de Google: las dos ventanas terminan en el último día **cerrado**
(`dataState: "final"`), los provisionales no cuentan. **Solo email**: el
script escribe en `$RUNNER_TEMP/informe-paises.txt` (nada en el log ni en
el Issue, repo público) y el paso del email lo añade al final. Lógica:
`scripts/seo/informe-paises.mjs`; formato puro en `informe-paises-lib.mjs`,
probado en `test/informe-paises.test.js` (en `tests.yml`).

**Indexación en Google (añadido 2026-09-28)**, pedido explícito del
usuario: además del rendimiento, el informe diario trae qué URLs del
`sitemap.xml` ha indexado Google y, las que no, agrupadas por motivo
("Rastreada: actualmente sin indexar", "Descubierta: actualmente sin
indexar"...), con la variación frente a la pasada anterior (marcador
`<!-- INDEXACION indexadas=N -->` en el Issue, mismo truco que
`KPI_AUTONOMO`). Usa la API de inspección de URLs
(`searchconsole.googleapis.com/v1/urlInspection/index:inspect`) con la misma
cuenta de servicio. Cuota de Google: 2.000 inspecciones/día y 600/min por
propiedad — con ~116 URLs se inspeccionan todas cada día. Lógica en
`scripts/seo/indexacion-google.mjs`; también se lanza a mano con el workflow
**Comprobar indexación en Google** (`indexacion-google.yml`), que deja el
resultado en el resumen del run. Si la API responde 403, el script lo dice
explícitamente: la cuenta tiene acceso "Restringido" y habría que subirla a
"Completo" (el script solo pide `webmasters.readonly`).

**`/login` fuera del sitemap, pero SIN `noindex` (2026-09-28).** `login.html`
es en la práctica la portada pública: `index.html` redirige a `/login.html`
a quien no tiene sesión (Googlebot incluido), y `login.html` lleva el
título/descripción SEO, el vídeo y `<link rel="canonical" href="https://costaviva.org/">`.
Se quitó del sitemap porque listar una URL cuya canónica es otra es una
señal contradictoria para Google. **No añadirle `noindex`**: Google
renderiza `/`, sigue la redirección y vería el `noindex` — podría sacar la
portada del índice. Tampoco tiene efecto de seguridad en ningún sentido: la
protección real del login es Supabase Auth + CAPTCHA + RLS.

**Robot de SEO y diseño (2026-09-28)**, pedido explícito del usuario:
"que el robot optimice la web para que sea atractiva visualmente para el
usuario y sobre todo para el SEO". Es una **rutina en la nube del plan de
Claude** (no gasta saldo de API), martes y viernes, creada por el usuario en
claude.ai/code/routines con el repo conectado; su prompt vive desde el
2026-10-11 en comun, `rutinas/robot-seo-redes.md` (ver abajo).
Decisión del usuario sobre la autonomía:
- **SEO invisible → directo a `main`**: solo `functions/mareas/**`,
  `sitemap.xml`, `robots.txt` y el `<head>` de `login.html`/`index.html`
  (títulos, descripciones, JSON-LD con datos reales, enlaces internos). Máx.
  3 ficheros / ~100 líneas por pasada, con `node --check`, test de rutas
  públicas y JSON-LD validado. Nunca `noindex` ni canonical nuevo en
  `login.html` (ver "/login fuera del sitemap").
- **Diseño visible → rama `robot/diseno-AAAA-MM-DD-<tema>`**, nunca `main`.
  Las rutinas no pueden abrir PR, así que `robot-diseno-pr.yml` lo abre al
  recibir el push (y si GitHub no deja a Actions crear PR — Settings →
  Actions → General → "Allow GitHub Actions to create and approve pull
  requests" —, abre un Issue con el enlace para crearlo). El usuario lo ve en
  el preview de Cloudflare y decide.
- **Mide con datos reales**: `indexacion-google.yml` corre martes y viernes a
  las 03:23 UTC y deja `SEO_ESTADO.md` (indexación + clics/impresiones/CTR/
  posición por página y búsqueda de 28 días), porque la rutina no llega a
  Search Console. El robot anota en `SEO_ROBOT.md` (historial, se añade al
  final) los números, lo que cambió y qué espera ver la próxima vez.

**Robot de SEO y robot de redes: uno solo (2026-10-11, Mikel).** Las
palabras clave son la fuente común de la web y de Instagram/Facebook. Ficha,
prompt y reparto de tareas en comun: `rutinas/robot-seo-redes.md` (desde
ese día `scripts/seo/rutina-seo-diseno.txt` solo apunta allí).
- `palabras-clave.yml` de **comun** (lunes, sin IA) cruza Search Console,
  Bing y Wikipedia, escribe `seo/palabras/costaviva.md` en comun (top 50,
  huecos, acumulados semanales de web y redes), **un informe por país**
  (`costaviva-es`, `costaviva-pt` en portugués, `costaviva-nz` en inglés), y
  deja aquí `datos-robots/seo/palabras-<país>.json` con un commit `[skip ci]`.
- `scripts/seo/gsc-palabras.mjs` (paso de `indexacion-google.yml`, martes y
  viernes) deja `datos-robots/seo/gsc-consultas.json`: búsquedas y semanas
  de Search Console, con el país de cada fila, para comun, que no puede
  autenticarse aquí (la Workload
  Identity Federation solo acepta este repo).
- La rutina "Robot de SEO y diseño" (PARTE C) actúa sobre los huecos en
  ramas `robot/palabras-*` (máx. 3 cambios por pasada, solo páginas públicas
  y metadatos, datos reales; primero el país más alejado de su objetivo en
  `datos-robots/kpis/objetivos.json`); `robot-diseno-pr.yml` abre la PR y
  `fusion-robot-seo.yml` la fusiona sola si todo está en la lista blanca y en
  verde (2026-10-11; si no, etiqueta `revisar` y decide Mikel). Cada cambio se mide en comun (`seo/palabras/costaviva-cambios.json`).
- Redes: `scripts/marketing/palabras-redes.mjs` (lógica pura,
  `test/palabras-redes.test.js`) hace que el calendario elija, entre las
  especies que ya valen (temporada, veda, modalidad) y dentro de la zona que
  toca, la especie y el spot que más se buscan y suben; añade hashtags de los
  términos con demanda y enlaza la ficha web de la especie. Lee
  `palabras-es.json`; sin él (o con más de 21 días), rotación de siempre. La publicación: automática
  con veto de 12 h (2026-10-11, ver "Publicación automática con veto").
- Métricas comunes: `medir-metricas-instagram.mjs` apunta además una foto
  diaria de seguidores (`instagram_cuenta` en `CALIBRACION.jsonl`); comun
  las suma por semana junto a las de la web.

## Páginas públicas de pesca: /spots y /especies (2026-10-08, pedido de Mikel)

"Costaviva no tiene visibilidad en buscadores": Google solo indexaba 4 URLs.
Detalle y pasos de Search Console/Bing en `SEO.md`.

- **Páginas** (HTML hecho en el servidor, sin JS ni IA): `/spots`,
  `/spots/region/<región>` (las 8 de `/mareas/region/`), `/spots/<spot>`,
  `/especies`, `/especies/<especie>` (id con guion: `bonito-norte`). Código en
  `functions/spots/**`, `functions/especies/**` y `functions/_lib/seo/`
  (`paginas.js` HTML, `datos.js` lógica pura, `indice-hoy.js` condiciones e
  índice de hoy, `carga.js` red, `base.js` plantilla/caché, `sitemap.js`,
  `indexacion.js`). Estilo en `assets/css/publico.css` (tokens Amanecer).
  `/spots/<spot>` va de pesca y `/mareas/<spot>` de marea: se enlazan, cada
  una con su canonical.
- **Índice de hoy en el servidor**: misma cuenta que la ficha
  (`VA.indiceSpot`, modalidad costa, con fondo, batimetría, turbidez y caudal),
  con `/prevision` + `/meteo/*` del spot. Página en Cache API 30 min (1 h las
  fijas); si un dato tarda > 4 s sale sin ese bloque y se guarda 5 min.
- **Nada interno en público**: `TEXTO_INTERNO_PUBLICO` (datos.js) filtra
  notas de especies.json; el test recorre las 158 páginas. Cámaras de
  terceros solo como enlace a su dueño. `RIOS_SPOT` es copia de
  `assets/datos/rios.json` (el test avisa si se desvía).
- **`sitemap.xml` generado**: `node scripts/seo/generar-sitemap.mjs` (284
  URLs); no editarlo a mano, el test falla si está desfasado.
- **Un solo dominio** (`_lib/seo/indexacion.js`, en `_middleware.js`): GET de
  páginas en `fishnow-59u.pages.dev` → 301 a `costaviva.org` (endpoints y
  POST no se tocan); previews `*.fishnow-59u.pages.dev` con `X-Robots-Tag:
  noindex`; http → https; páginas privadas de la app con noindex y **sin** `Disallow` en
  `robots.txt` (2026-11-30: bloqueadas, el buscador no veía el noindex y
  Bing indexó `admin.html`). **Nunca noindex en `/` ni `/login`** (ver arriba).
- Tests: `test/seo-paginas.test.js` (en tests.yml).
- **Rendimiento (2026-10-08, PageSpeed móvil 87 → objetivo ≥ 95)**: nada
  bloquea el pintado. Sin Google Fonts en ninguna página: letras propias en
  `assets/fonts/` (las mismas woff2 variables de Google, latin + latin-ext con
  sus unicode-range, OFL al lado; caché de un año en `_headers`, así que si
  cambia un fichero, cambia su nombre). La CSP ya no admite
  fonts.googleapis.com ni fonts.gstatic.com. Las páginas públicas llevan el
  CSS **en línea** (`functions/_lib/seo/estilos.js`, GENERADO desde
  `costaviva.css` + `publico.css` por `generar-sitemap.mjs` /
  `generar-estilos.mjs`: si tocas un CSS, regenera o el test falla) y
  precargan los dos "latin" (`FUENTES_PRECARGA` en `base.js`). Ojo con los
  pesos: la app declara rangos (`costaviva.css`, como pedía a Google) y las
  públicas pesos sueltos 400/600/800 y 700/800 (`publico.css`), porque así
  las pedían a Google y un 700 en Manrope se veía a 800; el generador quita
  las `@font-face` de `costaviva.css` al ponerlo en línea. Test
  `test/rendimiento-publico.test.js`. Para que el cambio de letra no mueva
  la página (CLS), `publico.css` trae letras de reserva ("Manrope fallback",
  "Unbounded fallback": Arial/Liberation con `size-adjust` y overrides
  medidos con fontTools, y `unicode-range` = los glifos de cada woff2, para
  que →, ▲ sigan saliendo en system-ui). `/mareas/*` ya iba con estilos en línea
  y letras del sistema: no se tocó.

## Fichas con valor propio: especies (2026-12-02, Mikel: «que cada página pública sea distinta», solo datos reales)

Debajo del h1 (nunca título, descripción ni h1: regla de las medidas), en
/especies/<slug>, /en/species/<slug> y /pt/especies/<slug> (España, Portugal
y NZ): `functions/_lib/seo/fichas-especie.js` (puro) y
`carga-fichas.js` (tipo-fondo.json por env.ASSETS), aplicado en cada handler
sobre el HTML ya hecho (`conFichaEspecie`), así no se pisan los ficheros de
plantilla que tocan otras ramas.

- Frase propia al final del primer párrafo (zonas, temporada más larga y más
  corta, freza, número de spots), «Mes a mes» (12 meses por zona: ✓ temporada,
  F freza, V veda, y la talla mínima de la zona con su norma), «Dónde se
  pesca» (3-6 spots con su porqué: temporada ahora, fondo que prefiere;
  máximo dos por región y desempate estable por especie) y «Cómo
  reconocerla» (nombres con su fuente, grupo, fondo, profundidad
  verificada) y una foto con licencia libre (ver abajo); sin foto válida, lo dice.
- **Regla de Mikel: nunca inventar y nunca esconder un bloque.** Sin talla con
  fuente → «Consulta la talla mínima en…» con el enlace oficial (BOE RD
  560/1995, tabla de la DGRM o MPI). NZ: ninguna cifra, siempre MPI. Los
  nombres es/pt de NZ son traducciones nuestras: no salen como «otros nombres».
- Medida `fichas-especie-valor-propio`. Test `test/fichas-especie.test.js`.

### Fotos de especies con licencia libre (2026-12-03)

- En «Cómo reconocer X» (es/en/pt, España, Portugal y NZ): `<figure>` con la
  foto (`loading="lazy"`, ancho y alto puestos) y pie «Foto: autor · licencia
  (enlace) · Wikimedia Commons (enlace)», más un `ImageObject` en JSON-LD
  (contentUrl, creator, license, acquireLicensePage, creditText,
  copyrightNotice). Sin foto válida, la nota de siempre.
- Datos en `datos/especies-fotos.json` (privado, se lee por env.ASSETS en
  `carga-fichas.js`); imágenes propias en `assets/img/especies/<slug>.webp`
  (800 px, WebP ~75, < 80 KB; caché de una semana en `_headers`). Nunca
  enlazar a Wikimedia (CSP y velocidad).
- Los genera, sin IA y a mano, `scripts/especies-fotos/generar.mjs`
  (`NODE_USE_ENV_PROXY=1` en la nube; con ids, solo esas especies): Wikidata
  P225 → P18, si no, búsqueda en Commons. Solo CC0, dominio público, CC BY o
  CC BY-SA; autor en texto; la categoría o descripción del fichero nombra el
  nombre científico (o un sinónimo de `SINONIMOS`); sin dibujos ni personas.
  Revisión a ojo: lo que no sirve va a `DESCARTADAS` con su motivo. Sin
  nombre científico concreto (urta, medregal, bicuda, palometa, «Trachurus
  spp.») no se elige especie: sin foto. Wikimedia limita mucho desde las IP
  de la nube (429 con Retry-After de 10 min): el script reintenta, prueba la
  miniatura de 500 px y el original, y guarda lo descargado en una caché
  (`FOTOS_CACHE`) para volver a ejecutarlo.
- Medida `especies-fotos`. Test `test/especies-fotos.test.js`.

### Secciones con la redacción de las búsquedas y preguntas rotatorias (2026-12-02)

- `busquedas-especie.js`: 2-4 secciones por especie con el título como se
  busca (palabras-{es,pt,nz}.json y Search Console: «pesca de lubina»,
  «pesca ao robalo», «snapper fishing», «spinning», «surfcasting»…): «Pescar
  X desde costa», «Cebos y señuelos para X», «Cuándo se pesca X: mejor época y
  hora», «Pescar X desde embarcación» (en: «X fishing from the shore», «Best
  bait and lures for X»…; pt: «Pescar X de terra», «Iscos e amostras para
  X»…). Solo datos de especies.json (cebos con su técnica y su fuente,
  meses pico por zonas, freza, actividad si habla de horas, consejo de
  profundidad) + guías de Aprende por técnica (`GUIA_TECNICA`) y spots. En
  en/pt, nada que no tenga su campo traducido. Medida `especies-busquedas`.
- `preguntas-especie.js`: «Preguntas frecuentes» desde
  `datos/especies-preguntas.json` (rama `claude/preguntas-especies`; sin el
  fichero no sale: función pendiente, la excepción a «nunca esconder»). 5-6
  candidatas por especie; se ven 3, rotando cada 14 días desde el
  2026-12-03 (`rotacion(id, n, periodo)`, determinista: todo el mundo,
  Googlebot incluido, ve lo mismo; sin cloaking). Las de un `tipo` que ya
  tiene sección fija no rotan («cuando» y «hora» → «Cuándo se pesca X»,
  «cebo_senuelo» → «Cebos y señuelos», y «como» si pregunta por pescar desde
  costa → «Pescar X desde costa»). Formato del fichero: `{ version, especies:
  { id: [ { tipo, demanda, q, a, fuentes } ] } }`, lo genera
  `scripts/especies-preguntas/generar.mjs` (no editarlo a mano). Entran en el FAQPage de la página (el que ya
  haya o uno nuevo) solo las visibles. Medida `especies-preguntas-rotacion`.
- Análisis sin IA: `scripts/seo/preguntas-resultados.mjs` (en
  indexacion-google.yml, martes y viernes) escribe
  `datos-robots/seo/preguntas-rotacion.json` y `preguntas-resultados.json`
  (por pregunta: periodos visible, impresiones/clics/CTR de las búsquedas que
  encajan con sus palabras en esa página, totales de la página).
  **Fijar las ganadoras** (campo `<idioma>_ganadoras`, sale cuando cada
  candidata ha salido 2 ciclos completos) es un paso de la rutina de SEO:
  dejar solo esas 3 en `datos/especies-preguntas.json` (o un `fijas: true`)
  con una PR y una medida nueva. Test `test/busquedas-especie.test.js`.

## Fichas con valor propio: spots (2026-12-02, mismo pedido)

/spots/<slug>, /en/spots/<slug> y /pt/spots/<slug> (España, Portugal y NZ),
debajo del h1 y antes de «Condiciones de hoy»: `fichas-spot.js` (puro),
aplicado en cada handler (`conFichaSpotIB`/`conFichaSpotNZ`,
`carga-fichas-spot.js`). Ayudantes (las mareas tienen los suyos en
`valor-marea.js`, `mejoresHorasHoy`/`solYLuna`, hechos a la vez; si se unifican,
que sea sobre `VA.indiceSpotHoras`, que usan los dos):

- `functions/_lib/seo/mejor-hora.js`: `mejorHoraDelDia(especiesDatos, horas,
  contexto, ahoraISO)` = el índice de la app (mismo resultado que
  `VA.indiceSpot`, el test lo compara) para cada hora de lo que queda de hoy
  (o mañana entero si quedan < 3 h), con `VA.indiceSpotHoras` sobre el trozo
  de serie necesario: decenas de ms de CPU en vez de ~100.
  `contextoIndiceSpot` (indice-hoy.js) da el contexto;
  `bloqueMejorHora(m, idioma, especie)` el HTML.
- `functions/_lib/seo/sol-luna-hoy.js`: `solYLunaHoy(lat, lon, zona)`
  (solDelDia + lunaCalculada, sin red; con horas de luz y culminación de la
  luna) y `bloqueSolLuna(x, idioma)`.

España y Portugal reutilizan la serie que ya pide `datosPaginaSpot`
(devuelve `mejorHora`, `solLuna`, `aguaAlt`); NZ pide /meteo/* en paralelo a
/prevision (caché en el edge, mismo límite de 4 s). Además: «Especies de
temporada aquí» con la talla de su zona y su norma (NZ: MPI), «Cámara» solo
si el spot no tiene (la más cercana con distancia) y frase de abrigo
(`ABRIGO_SPOTS`) al final del primer párrafo.

**Nunca esconder un bloque** (regla de Mikel): sin datos de hoy,
«Temporalmente no disponible» (en/pt igual); sin especies este mes, en qué
mes vuelven y cuáles; «💧 Agua hoy» (apagada desde el 2/1/2027, ver «Color del agua de las cámaras: apagado») ya no desaparecía: `lineaAguaHoy(…, alt)`
con `aguaCercana` dice «temporalmente no disponible» si la cámara no ha leído
hoy ni ayer, o la cámara más cercana con lectura si el spot no tiene.
Medida `fichas-spot-valor-propio`. Test `test/fichas-spot.test.js`.

## Páginas «a un paso» de la primera página (2026-12-03)

Páginas que Google ya enseña en las posiciones 8-20 (o con 20+ impresiones y
CTR < 2 % en posición <= 20), sumando todas las búsquedas y países de
`datos-robots/seo/gsc-consultas.json`.

- **Lista sin IA**: `scripts/seo/a-un-paso.mjs` (en `indexacion-google.yml`,
  justo después de `gsc-palabras.mjs`, martes y viernes) escribe
  `datos-robots/seo/a-un-paso.json` (privado: cada página con sus búsquedas,
  impresiones y posición) y `functions/_lib/seo/a-un-paso-enlaces.js`
  (GENERADO: solo ruta, idioma y texto del enlace; no editar a mano, el test
  comprueba que corresponde al JSON). Máximo 15 páginas; solo las que existen
  (el texto sale de los mismos datos que la página).
- **«Lo más buscado»** (`mas-buscado.js`): hasta 8 enlaces a esas páginas, en
  el idioma de la página, al final de `/spots`, `/especies`, `/mareas`,
  `/aprende` y las páginas de región (es/en/pt). Se pone en `conCache`
  (base.js) y a mano en `/mareas` y `/mareas/region/*`. No va en `/` ni en
  `/login` (portada = login, ver arriba).
- **Mareas de NZ** (`mareas-nz-extra.js`, /en/tides/nz-*, /mareas/nz-*,
  /pt/mareas/nz-*, spots y pueblos): frase con las pleamares y bajamares de
  hoy y mañana debajo del h1, «Sol y luna hoy» y preguntas frecuentes (pleamar
  hoy, bajamar hoy, mañana) con FAQPage. Sin datos de LINZ: «Temporalmente no
  disponible» y sin preguntas.
- **Fichas de spot** (es/en/pt, España, Portugal y NZ): «Mareas para pescar
  hoy» (`bloqueMareasPesca` en `fichas-spot.js`) detrás de «Mejor hora»:
  mareas del día, marea ahora y si a la mejor hora sube o baja (el siguiente
  extremo tras esa hora), con enlace a la página de mareas del spot.
- Título, descripción y h1 sin tocar. Medida `a-un-paso`. Test
  `test/a-un-paso.test.js`.

### Las 20 páginas con más recorrido (2026-12-12, Mikel: «tendríamos que estar en 70-80 clics a la semana»)

Medida `seo-20-paginas` (hasta el 2027-01-02): 21 páginas en posición 4-20
con impresiones y ~0 clics (lista, base y cómo leerla en `medidas.json`).
Títulos, descripciones y h1 sin tocar. Test `test/seo-20-paginas.test.js`.

- **Aprende** (`preguntas-aprende.js`, es/en/pt): preguntas con la redacción
  de lo buscado para circle hook, limpiar caña y carrete, inchiku, pescar
  fondeado, nudo FG y Albright; las respuestas son SOLO campos de la ficha
  (para, resumen, pasos, como_es, medidas, ojo, resistencia), visibles y con
  FAQPage. En todos los materiales: el paso a paso (estaba en los datos y no
  salía) abierto y con HowTo, y el primer apartado abierto.
- **Especies** (es/en/pt): respuesta a «dónde se pesca X» encima de los spots
  (`respuestaDondeSePesca`, «no desde costa» solo con `aplica: false`), el
  nombre español en en/pt («In Spanish it is called “chopa”») e intro «Se
  pesca desde embarcación».
- **Mareas de España y Portugal en en/pt** (`mareas-hoy-ib.js`): tabla de
  todas las pleamares y bajamares de hoy y mañana antes de la llamada y sus
  preguntas con FAQPage, como /mareas en español. Sin `hoyManana`, nada.
- **Enlaces**: `objetivos-seo.js` (a mano) va delante de la lista de
  a-un-paso en «Lo más buscado», que pasa de 8 a 16 enlaces.
- Mareas de NZ y la ficha de Kawakawa Bay: solo enlaces (mide su CTR
  `mareas-nz-kawakawa-ctr`). «high tide kaiapoi» queda fuera: sin puerto de
  LINZ cerca, no hay respuesta honesta.

### Títulos según lo buscado en 28 páginas de España y Portugal (2026-12-24, aprobado por Mikel)

Páginas es/en/pt con impresiones en posición <= 15 y 0 clics (tres semanas
completas de `gsc-consultas.json` + el bloque de 28 días; nunca sumar el
bloque de 28 días como total: se trunca a 2.000 filas). Título de **60 o
menos** (Google no lo corta) que empieza por lo buscado y descripción de 155
o menos sin horas ni valores: `functions/_lib/seo/titulos-gsc-dic.js` (se
enciende el DESDE, 24/12; va en `documento()` de base.js detrás de
`titulos-a-un-paso.js`, y a mano en `functions/mareas/[slug].js`). H1 sin
cambios. Fuera las de `seo-20-paginas` y `titulos-a-un-paso-9dic` y todo lo
de NZ y EE. UU. Medida `titulos-gsc-dic` (hasta el 2027-01-14). Test
`test/titulos-gsc-dic.test.js` (longitud, unicidad, búsqueda delante,
plantillas reales). Una página nueva aquí = su línea en la medida.

## Descripción de las páginas de mareas sin horas y lastmod del día (2026-12-02, captura de Google de Mikel)

- Google guarda la meta description días: el resultado de /mareas/bakio decía
  «hace 5 días — próxima pleamar 17:55», que parece un dato caducado. Desde
  ahora la descripción (meta, og y twitter) de /mareas/<spot>, /pt/mareas/<spot>
  y /en/tides/<spot> de España y Portugal no lleva horas ni valores:
  `descripcionMarea()` en `functions/_lib/seo/descripcion-mareas.js`. Las
  horas siguen en la página; título y h1 sin cambios. Medida
  `mareas-descripcion-fresca` en `datos-robots/seo/medidas.json`.
- **Excepciones con fecha** (`DESCRIPCION_CONGELADA`, mismo fichero): no se
  cambia a mitad de una medida de SEO que mide título o descripción.
  /mareas/(getxo|laspalmas|santander|santona) siguieron con la descripción
  con datos hasta el 2026-12-09 (`pueblos-mareas`); ese día se quitó su
  línea y pasaron a la medida `mareas-descripcion-pueblos`. Nueva Zelanda
  (`mareas-nz-hoy-y-manana`) acabó el 2026-12-12: /en/tides/nz-*,
  /mareas/nz-* y /pt/mareas/nz-* usan `descripcionMareaNZ()` (mismo fichero:
  sin horas ni valores, con LINZ, sin coeficiente; los pueblos sin olas ni
  viento, que su página no tiene). Hoy no queda ninguna línea.
  `test/mareas-descripcion.test.js` comprueba que cada `hasta` = fecha de su
  medida + 14 días.
- **Mareas de NZ y Kawakawa Bay (2026-12-12, medida `mareas-nz-kawakawa-ctr`
  hasta el 26/12).** Resultado de `mareas-nz-hoy-y-manana` (en su entrada de
  `medidas.json`): sin efecto medible; Kawakawa Bay, ~270 impresiones en
  posición ~10 y 0 clics. Título de /en/tides/nz-*: `tituloMareaNZ()` de
  `paginas-en.js` («X tides today & tomorrow: high & low tide times for
  fishing» si cabe en 70, si no sin «for fishing»); h1 y títulos es/pt sin
  cambios. /en/spots/nz-kawakawa-bay con título y descripción propios
  (`SPOT_NZ_PROPIO`), solo con lo que la página enseña (especies del área
  MPI, profundidad, olas/viento/agua, LINZ, cercanos). Sin «boat ramp»: el
  punto OSM del spot es un muelle y la página no habla de rampas. Prueba:
  `test/mareas-nz-kawakawa.test.js`.
- **Mareas de NZ para clics y altas (2026-12-14, medida `nz-mareas-clics`
  hasta el 28/12; sustituye a `mareas-nz-kawakawa-ctr`, que no llegó a medir
  nada).** Título inglés `tituloMareaNZ()`: «X tides: today, tomorrow & 7-day
  high & low tide times» (si no cabe, versiones más cortas; nunca «for
  fishing», nadie lo busca); h1 «X tide times today and tomorrow»; tabla
  «next 7 days» (`mareasSemanaNZ` → `datosMareaNZ().semana` →
  `conExtraMareasNZ(…, semana)`, en/es/pt); fecha de hoy en la frase de
  debajo del h1; pregunta «Where do the X tide times come from?» (puerto de
  LINZ y km) en la FAQPage; mareas cercanas con km y pueblos
  (`cercanosMareaNZ`). Botones de /en/tides/nz-* y /en/spots/nz-* a
  `/empieza?lang=en&utm_campaign=seo-nz-tides|seo-nz-spots`
  (`hrefEmpiezaNZ`); `hrefConOrigen` de `_lib/visitas.js` añade fuente y
  medio también a los enlaces a /empieza y en las páginas /en/ y /pt/ (antes
  su alta llegaba sin origen). Prueba: `test/nz-mareas-clics.test.js`.
- **lastmod del sitemap**: `sitemap.xml` sigue siendo estático (lo escribe
  `scripts/seo/generar-sitemap.mjs`, `--check` en CI), pero el middleware lo
  sirve con el lastmod de hoy (UTC) en las páginas que cambian cada día
  (`RE_CONTENIDO_DIARIO` en `functions/_lib/seo/sitemap.js`: cada spot en
  /spots, /mareas y /tides en los tres idiomas, mareas por región y /mareas),
  sin ETag y con una hora de caché. Sin commits diarios. El resto conserva la
  fecha de sus datos. `indexnow.mjs --esperar` compara el sitemap servido sin
  esas fechas.

## IndexNow, imágenes OG, PWA y 404 (2026-10-08, pedido de Mikel)

Detalle y lo que le queda a Mikel en `SEO.md` ("IndexNow y mejoras
gratuitas"). Todo sin IA ni coste.
- **IndexNow** (Bing, Yandex, Seznam, Naver, Yep; Google no):
  `.github/workflows/indexnow.yml` avisa al fusionar en main de las URLs
  afectadas (espera al despliegue) y una vez al día de `/spots/<spot>` y
  `/mareas/<spot>`. Clave pública en `/<clave>.txt` (raíz, lista blanca);
  lógica en `functions/_lib/seo/indexnow.js`, script `scripts/seo/indexnow.mjs`.
  Espera 200/202; otra cosa, run en rojo. Sin pg_cron: los `schedule:`
  diarios sí corren cada día aquí.
- **Imágenes OG** por sección y región en `assets/og/` (sin IA:
  `python3 scripts/seo/generar-imagenes.py`); `documento()` acepta `imagen`.
  Una región nueva necesita su imagen (el test avisa).
- **PWA**: iconos PNG en `assets/iconos/` (192, 512, maskable, apple-touch
  180); `icon.svg` es ya el logo Amanecer.
- **404**: `404.html` (lo genera `generar-sitemap.mjs` desde
  `htmlNoEncontradaGeneral()` de `base.js`) y el middleware da la misma
  página fuera de la lista blanca. Sin 404.html, Pages devolvía la app con 200
  para cualquier fichero inexistente.
- `/.well-known/security.txt` caduca el **2027-10-01** (el test falla).
- `_headers`: caché de 1 día/1 semana para imágenes y de 1 año para
  `assets/fonts/` (nombres fijos: si cambia, nombre nuevo); nunca CSS/JS.
- Tests: `test/seo-extra.test.js` (en tests.yml).

## Observaciones abiertas, concursos y "Comparte tu captura" (2026-10-08, aprobado por Mikel)

"Añade todo lo legal". Sin IA en ejecución. Cuatro piezas:

- **Observaciones abiertas** (`.github/workflows/observaciones.yml`, martes,
  `scripts/observaciones/descargar.mjs` + `lib.mjs`): API de ocurrencias de
  GBIF para nuestras especies en España y Portugal, a ≤ 25 km de un spot,
  solo HUMAN_OBSERVATION/OCCURRENCE/MACHINE_OBSERVATION. **iNaturalist se toma
  de GBIF** (su exportación oficial), no de su API: la API de iNaturalist dice
  "not data scraping" (detalle y citas en `datos-robots/observaciones/LEEME.md`).
  Salida en `datos-robots/observaciones/`: `comercial/` (CC0, CC BY) y
  `no-comercial/` (CC BY-NC, **solo referencia interna: ni en la app ni para
  calibrar el índice**). Coordenadas ocultadas por iNaturalist (p. ej. lubina)
  se guardan a 0,2° y marcadas; nunca se afinan. Condiciones del spot:
  Copernicus (instantánea, ~10 días) y Open-Meteo archive/marine **solo con
  `OPEN_METEO_API_KEY`** (tope 150 llamadas/pasada). Carga histórica: lanzarlo
  a mano con `desde` (p. ej. 2010); si tarda más de 15 min, GBIF pide usar su
  API de descargas (cuenta + DOI).
- **Concursos** (`datos-robots/concursos/`): FEPyC y FPPD reservan todos los
  derechos; `concursos.json` vacío hasta que Mikel tenga permiso escrito. Sin
  nombres de participantes. Lo valida `scripts/observaciones/concursos.mjs`.
- **Rutina de los viernes** (`ROBOT_REGLAS.md`, "Viernes: estudios sobre
  factores de pesca" y "Concursos de pesca"): propone reglas/pesos del índice
  con fuente en `robot/especies-AAAA-MM-DD-factores`; `robot-diseno-pr.yml`
  abre el PR. **El .txt de la rutina cambió: hay que pegarlo en
  claude.ai/code/routines.**
- **Comparte tu captura** (diario): casilla por captura, apagada por defecto
  (`assets/js/compartir-captura.js`). Migración
  `20261008150000_capturas_compartidas.sql` (**sin aplicar**; al aplicarla,
  actualizar `supabase/baseline-seguridad.json`): marca propia en
  `capturas_compartidas`, copia anónima en `capturas_comunidad` (sin usuario,
  celda de ~5 km, RLS sin policies) y solo agregados con ≥ 5 usuarios
  distintos (`comunidad_capturas_por_zona`, `comunidad_capturas_por_condiciones`).
  Retirar = borrar la marca. Sin la migración, el diario no enseña la casilla.
  Texto en `privacidad.html` (nueva, en la lista blanca de rutas).
- Tests: `test/observaciones.test.js` (en `tests.yml`).

## Analítica de uso propia (`eventos_uso`, añadida 2026-09-17)

Pedido explícito del usuario: entender qué usa de verdad cada usuario
para (1) poder darle mejor servicio y (2) decidir qué rediseñar/quitar
en base a uso real, no intuición. Cloudflare Web Analytics no sirve
(agregado/anónimo, sin usuario).

Tabla `public.eventos_uso` (user_id, tipo, detalle jsonb, creado_en),
RLS: cada usuario solo puede **insertar** sus propios eventos, nadie
puede leer nada desde el cliente (ni admin.html, ni el propio dueño).
Lectura solo vía dos funciones `security definer` restringidas a
`es_admin()`:
- `admin_resumen_eventos_uso()` — por tipo de evento: total, usuarios
  distintos, último uso. Para ver qué se usa/no se usa.
- `admin_eventos_uso_usuario(p_user_id)` — desglose de un usuario
  concreto. Para ayudar a alguien en particular.

Helper `registrarEvento(tipo, detalle)` duplicado en cada página
(mismo criterio que otros helpers del repo, sin build step para
compartir código) — nunca bloquea la interacción si falla. Eventos ya
instrumentados: `ver_mapa`, `ver_capa_batimetria/estaciones/rios/boyas/
radar_lluvia`, `crear_ubicacion_personalizada`, `marcar_favorito`
(index.html); `crear_salida`, `crear_captura` (diario.html, solo altas
nuevas, no ediciones); `pulsar_sos` (alarma.html); `crear_grupo`,
`unirse_grupo` (grupos.html); `ver_suscripcion`, `iniciar_checkout`
(suscripcion.html). **No duplica** los datos de pesca en sí (especie,
talla, spot, etc.) — eso ya vive completo en `capturas`/`salidas_pesca`
desde antes, `eventos_uso` es solo sobre qué funciones se tocan.

`functions/geocodificar.js` ampliado con `?cp=<código postal>`
(geocodificación directa) — usado para centrar el mapa de index.html en
la zona del usuario (`perfiles.codigo_postal`, recogido en el alta).

**Robot de patrones de uso** (`.github/workflows/robot-patrones-uso.yml`,
añadido el mismo día): pedido explícito del usuario ("debiera haber un
robot analizando patrones de uso... para proponer cambios y mejoras").
Semanal (sábados, no diario — con pocos usuarios una semana ya dice más
que un día, y evita gastar cuota de API sin nada nuevo que aportar,
mismo criterio que el recorte de `robot-buscador-fuentes.yml` del
2026-09-16). Lee `eventos_uso`/`capturas`/`salidas_pesca` por REST con
`SUPABASE_SERVICE_ROLE_KEY` (bypassa RLS, solo lectura) — no puede usar
`admin_resumen_eventos_uso()`/`admin_eventos_uso_usuario()` porque esas
comprueban `es_admin()` vía `auth.email()`, que no existe en un token de
service_role. **Regla más estricta que el resto de robots del repo**:
nunca implementa ningún cambio de producto/UI por su cuenta bajo ningún
argumento (decidir qué rediseñar/quitar es puramente decisión del
usuario) — solo puede escribir en `ROBOT.md`, nada más. Publica su
resumen en el mismo Issue "Informe diario — Costaviva" que el resto.
**Pendiente de primera ejecución real** (probar con `workflow_dispatch`
antes de fiarse del `schedule`, mismo criterio que el resto de rutinas).

## ✅ RESUELTO (2026-09-17): fin de la aprobación manual de altas + repo renombrado a Costaviva

**Bug real encontrado el mismo día, tras probar con un alta real**: la
primera versión de este cambio (migración `20260917080000`) arregló
`handle_new_user()` — pero esa función es **código huérfano**, no está
enganchada a ningún trigger. El trigger de verdad (`on_auth_user_created`
en `auth.users`) llama a **`gestionar_alta_perfil()`** (la función real,
definida en `schema.sql` y redefinida con un campo más en
`schema_diario_alarma.sql`), que seguía insertando `aprobado=false`. Una
cuenta de prueba creada después del primer merge quedó bloqueada al
segundo login pese a la migración. Arreglado en
`20260917092621_fix_gestionar_alta_perfil_aprobado.sql` (la función
correcta esta vez) — **si algo similar vuelve a tocar el alta, comprobar
SIEMPRE qué función ejecuta de verdad `on_auth_user_created` antes de
tocar ninguna función con un nombre parecido.**

**Pedido explícito del usuario**: el alta copiaba el patrón de Etxeapala
(cuenta creada pero bloqueada hasta que el admin la aprobaba a mano desde
Supabase, avisado por email vía `aviso-alta.js` justo al registrarse) —
eso tiene sentido en Etxeapala (app familiar cerrada) pero no aquí, Costa
Viva es de alta abierta y el paso extra solo añadía fricción sin
seguridad real (ninguna RLS de tabla de usuario comprueba `aprobado`,
todas comprueban `auth.uid() = user_id`; la barrera real de quién entra
ya la pone la confirmación de email obligatoria de Supabase).

**Cambio, migración `20260917080000_alta_autoaprobada.sql`**:
- `perfiles.aprobado` pasa a `default true` (y el trigger `handle_new_user`
  a insertar `true`) — las altas nuevas quedan activas desde el momento
  del registro, sin esperar nada. Las que estaban pendientes de aprobar
  antes de este cambio también se pusieron a `true` (grandfathered).
- El campo `aprobado` **no desaparece**: `admin.html` sigue usándolo para
  "Pausar/Reactivar" una cuenta después del alta (moderación), vía
  `admin_fijar_acceso()` — eso no cambia.
- `login.html`: ya no llama a `/aviso-alta` ni muestra "un administrador
  debe aprobarla" — ahora dice "revisa tu email para confirmar la
  cuenta". El check de `aprobado === false` al iniciar sesión se queda,
  pero ahora es "cuenta pausada por el admin", no "pendiente de aprobar".
- `functions/aviso-alta.js` **eliminado**, sustituido por
  `functions/notificar-altas.js` (llamado cada 30 min por
  `.github/workflows/notificar-altas.yml`, mismo `CRON_SECRET` que
  `/registrar-presion`): avisa al admin por email (a) cuando alguien
  confirma su email de verdad (alta activada, informativo) y (b) cuando
  alguien lleva más de 48h sin confirmar (posible fallo de entrega) —
  cada alta se avisa como mucho una vez por tipo, controlado por las
  columnas nuevas `perfiles.email_confirmado_avisado` /
  `alta_fallida_avisada` y las funciones `security definer`
  `altas_activadas_pendientes_aviso()` / `altas_sin_confirmar_pendiente_aviso()`
  (grant solo a `service_role`, nunca a `authenticated`).

**Repo renombrado el mismo día**: `Mikel1972/Fishnow` → `Mikel1972/Costaviva`
en GitHub (con `gh repo rename`) — GitHub redirige el nombre antiguo
automáticamente. El proyecto de Cloudflare Pages (interno, URL
`fishnow-59u.pages.dev`) **sigue llamándose "fishnow" por dentro** —
pendiente, requiere tocar DNS/Turnstile a mano por el usuario (ver
"Triggers / rutinas" más abajo y el incidente de DNS de 2026-09-13/14).
`costaviva.org` no se ve afectado por nada de esto.

## ✅ RESUELTO (2026-09-13/14): recuperación de contraseña arreglada + CAPTCHA en login.html

**Bug original**: el enlace de "recuperar contraseña" autenticaba de
verdad (Supabase lo hace así a propósito, para poder llamar a
`updateUser()`), pero `login.html` no tenía ninguna pantalla para
cambiarla — el login simplemente veía que ya había sesión y mandaba
directo al mapa, sin dejar nunca escribir la contraseña nueva.

**Causa real, encontrada tras tres intentos fallidos de arreglar el
código de `login.html`**: el problema nunca estuvo en `login.html`. El
enlace del email (`https://<proyecto>.supabase.co/auth/v1/verify?...
&redirect_to=...`) llevaba un `redirect_to` que apuntaba a la raíz de
`fishnow-59u.pages.dev` (sin `/login`) — la "Site URL" configurada en
Supabase (Authentication → URL Configuration), de antes de que
existiera esta pantalla de recuperación. El enlace caía siempre en
`index.html` (el mapa), que solo ve una sesión válida y la muestra sin
más — ningún cambio dentro de `login.html` podía arreglar esto nunca,
porque el enlace no llegaba a ese fichero en absoluto. Encontrado
inspeccionando el enlace real del email en crudo (copiándolo sin
abrirlo) — **esta es la comprobación que había que hacer desde el
principio** en vez de seguir cambiando la lógica de eventos de
`login.html` a ciegas.

**Arreglo real, dos partes**:
1. En Supabase → Authentication → URL Configuration: "Site URL"
   actualizada a `https://costaviva.org` y añadida
   `https://costaviva.org/**` a "Redirect URLs" (antes solo estaba
   `https://fishnow-59u.pages.dev/**`).
2. `resetPasswordForEmail()` en `login.html` pasa ahora un `redirectTo`
   explícito (`${window.location.origin}/login`) — no basta con
   arreglar la Site URL, porque sin `redirectTo` explícito en el
   propio código, cualquier cambio futuro a esa configuración del panel
   volvería a romper esto en silencio. Si la URL de `redirectTo` no
   está en la lista blanca de "Redirect URLs", Supabase la ignora en
   silencio y vuelve a usar la Site URL — por eso las dos partes son
   necesarias juntas.

**Lección para la próxima vez que "el enlace de un email hace algo
raro"**: comprobar el enlace real en crudo (mantener pulsado sobre el
botón del email → Copiar, sin abrirlo) ANTES de tocar el código de la
página de destino — un `redirect_to`/Site URL mal configurado en
Supabase produce exactamente el mismo síntoma visible ("me entra
directo") que un bug real de JavaScript en la página, y sin mirar el
enlace en sí es indistinguible de fuera.

**Además, endurecido por el camino** (no era la causa del bug, pero es
una mejora real que se queda): la detección de la sesión ya no depende
de `supabase.auth.onAuthStateChange()` + la detección automática del
SDK (`detectSessionInUrl`) — se comprobó en real que no dispara el
evento `PASSWORD_RECOVERY` de forma fiable para el flujo PKCE
(`?code=`) de este proyecto. `login.html` ahora gestiona el código a
mano (`gestionarAccesoInicial()`: lee `?code=` y llama a
`supabase.auth.exchangeCodeForSession()`, con un respaldo por hash
`#access_token=...&type=recovery` + `setSession()` para el formato
antiguo) — determinista, sin eventos ni márgenes de tiempo.

**CAPTCHA (Cloudflare Turnstile)**, pedido explícito del usuario ("como
en Pólizas.ai"): Site Key `0x4AAAAAAEywlSn_bxleOonO`, widget "costa
viva", modo Managed. El token (leído de
`input[name="cf-turnstile-response"]`, que el script de Turnstile crea
solo) se exige antes de `signUp`, `signInWithPassword` y
`resetPasswordForEmail`, y se resetea (`window.turnstile.reset()`, los
tokens son de un solo uso) tras cada intento. La clave secreta se
configuró directamente en Supabase (Authentication → Settings → Enable
Captcha protection), nunca pasó por aquí. **Hostname Management del
widget**: tuvo que incluir no solo `costaviva.org`, sino también
`fishnow-59u.pages.dev` con subdominios (las URLs de preview de
Cloudflare Pages usan subdominios distintos en cada deploy, ej.
`ad90e324.fishnow-59u.pages.dev`) — sin esto, Turnstile falla con
"Error 300031" (hostname no permitido) en cualquier preview.

**Verificado en real de extremo a extremo, 2026-09-14**: pedido un
enlace nuevo, confirmado en crudo que `redirect_to=
https://costaviva.org/login`, clic en el enlace → aparece "Nueva
contraseña" → contraseña guardada → acceso concedido. El ciclo completo
de login/registro/recuperación con CAPTCHA queda verificado en
producción real.

## ✅ RESUELTO (2026-09-13): el SOS ya llega de verdad — dominio propio verificado

**Historial del problema** (crítico, sin resolver desde 2026-09-12):
`sos-alerta.js` mandaba el email de socorro desde `sos@costaviva.app`,
un dominio que ni siquiera era nuestro (despliegue de Vercel de otra
persona) y que nunca estuvo verificado en Resend. Confirmado en real en
su momento: Resend rechazaba con `403 "domain is not verified"`
cualquier envío a un destinatario que no fuera el dueño de la cuenta de
Resend — y los contactos de emergencia son siempre otra persona, así
que la alarma SOS probablemente no avisó a nadie en producción durante
un tiempo, sin que el resto del flujo (RLS, auth, la respuesta que veía
el usuario) lo delatara.

**Arreglo real, el mismo día**: el usuario compró `costaviva.org` (vía
Cloudflare Registrar) y lo dio de alta en Resend (región `eu-west-1`,
sin click/open tracking — son emails transaccionales de seguridad, no
marketing). Registros DNS añadidos en Cloudflare (públicos por diseño —
el DKIM es la clave PÚBLICA, Resend se queda la privada — sin ningún
secreto real en esta tabla):

| Tipo | Host/Name | Valor | TTL |
|---|---|---|---|
| TXT | `resend._domainkey` | `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCYovm3KUA1AMQvuuJ3CJz2LI8VvBc8hoKTnnH5J0K3A/cDiNc/mbQScSk2LC1AA/XLoOQvX6qia9FAv7p7GsWoQ+B1lzFfQHy5KQeqFzzVBUhFKY+ez2HWKB1rV0npqayH0GdZvWTS1/boD8VF3/3o5DwFCwbVSJXSQMzWChFcSQIDAQAB` | Auto |
| CNAME | `rsend` | `rsend-euw1.forge.rmta.net` | Auto |
| CNAME | `send` | `send.forge.rmta.net` | Auto |
| TXT (opcional, DMARC) | `_dmarc` | `v=DMARC1; p=none;` | Auto |

`sos-alerta.js` (`sos@costaviva.org`) y `aviso-alta.js` (sustituido el
2026-09-17 por `notificar-altas.js`, mismo remitente
`avisos@costaviva.org`, ya no depende del remitente de pruebas
`onboarding@resend.com`) actualizados y desplegados.

**Verificado en real de extremo a extremo, 2026-09-13**: se añadió el
email del propio usuario como contacto de emergencia temporal, se
disparó un SOS real desde `alarma.html` (`btnSOS`), el endpoint
respondió `"Aviso enviado a 1 contacto(s)"` sin error, **el email
llegó de verdad** (confirmado por el usuario, revisando spam
incluido), y se borró el contacto temporal para dejar todo como
estaba. La alarma SOS de este repo ya avisa a alguien de verdad.

**Resuelto también, mismo día**: Supabase Auth usa su PROPIO sistema de
email interno para confirmaciones de alta/recuperación de contraseña —
completamente aparte de Resend, con su propio límite de cupo del plan
gratuito (el "email rate limit exceeded" que bloqueó recrear las
cuentas de prueba tras borrarlas desde el panel de admin). Configurado
el SMTP personalizado de Supabase (Authentication → Emails → SMTP
Settings) apuntando a Resend (`smtp.resend.com`, puerto 465, usuario
`resend`, contraseña = `RESEND_API_KEY`, remitente
`noreply@costaviva.org`) — verificado en real pidiendo un
restablecimiento de contraseña para uno de los alias de prueba del
administrador (cuentas de `smoke-test.yml`/`auth-test.yml`)
vía `POST /auth/v1/recover`: `200` y el email llegó de verdad. Ya no
depende del límite de Supabase.

## Bug de seguridad corregido — CLAUDE.md y el código de functions/ se servían en público (2026-09-13)

Auditoría completa pedida por el usuario. Dos exposiciones reales
confirmadas en vivo (`200` en producción) antes del fix, ambas en
`functions/_middleware.js`:

1. **Este mismo fichero (`CLAUDE.md`) nunca se añadió a
   `RUTAS_BLOQUEADAS`** al crearla el 2026-09-12 (se bloquearon
   `ROBOT.md`, `ROBOT_REGLAS.md`, `CALIBRACION.jsonl`, `README.md` y
   `start.ps1`, pero no este) — es el fichero más sensible de todos,
   sirviéndose en público con el aviso de que el SOS probablemente no
   avisa a nadie, emails de las cuentas de prueba y detalle interno de
   RLS/esquema.
2. **Cloudflare Pages sirve el código fuente completo de cada
   `functions/*.js` como archivo estático** en su ruta literal (ej.
   `/functions/sos-alerta.js`), aparte de ejecutarlo como Function en su
   ruta reescrita (`/sos-alerta`) — confirmado también con
   `/functions/prevision.js`. Ningún fichero del frontend pide nunca
   `/functions/...` (solo las rutas ya reescritas), así que bloquear ese
   prefijo no rompe nada real.

Corregido añadiendo `/CLAUDE.md` a `RUTAS_BLOQUEADAS` y `/functions/` a
`PREFIJOS_BLOQUEADOS`. Verificado en preview antes de mergear: las 3
rutas dan `404` y las rutas reescritas (`/prevision`, `/login`,
`/diario`, `/luna`) siguen respondiendo igual que antes. **Cualquier
fichero nuevo que se añada a la raíz del repo o a `functions/` sigue el
mismo riesgo por defecto** (Cloudflare sirve todo lo que hay en el árbol
de git salvo que se bloquee explícitamente) — revisar `_middleware.js`
cada vez que se cree un fichero interno nuevo, no solo cuando se detecta
por accidente.

## Qué es esta app

App de condiciones costeras (oleaje, mareas, corriente, webcams, rayos,
especies por temporada) + un cuaderno de pesca (`diario.html`) + una
alarma SOS con detección de caída (`alarma.html`). La alarma SOS es la
parte más crítica del repo: un fallo ahí no es "un dato mal mostrado", es
"alguien no recibe ayuda o la reciben personas equivocadas con datos de
otro usuario". Cualquier cambio que toque `alarma.html`,
`functions/sos-alerta.js`, o las tablas `contactos_emergencia` /
`alertas_sos` merece más cuidado que el resto del repo.

## Stack y despliegue

- HTML + JS plano, sin build step. Cloudflare Pages sirve el árbol de git
  tal cual, salvo lo que bloquee `functions/_middleware.js` —
  **cualquier fichero que añadas al repo es servido en público** salvo
  que lo excluyas explícitamente ahí. Antes de añadir un fichero con
  datos internos/operativos, añade su ruta a `RUTAS_BLOQUEADAS` o
  `PREFIJOS_BLOQUEADOS` en `functions/_middleware.js`. (Se intentó
  primero con un fichero `_redirects` de solo-código — Cloudflare lo
  ignoraba en silencio por faltarle un destino; el middleware sí
  funciona, verificado en vivo.)
- `functions/*.js` son Cloudflare Pages Functions (edge, red real — a
  diferencia de las sesiones de robot/auditoría en la nube, que tienen la
  salida de red bloqueada salvo dominios de infraestructura, ver
  `ROBOT.md` 2026-08-31). Si una rutina programada necesita verificar una
  fuente externa nueva con una petición real, esa comprobación debe vivir
  en un endpoint de `functions/` o un workflow de GitHub Actions — nunca
  intentar sortear el bloqueo de red de la propia sesión.
- No hay build/test framework instalado (no hay `package.json`). `node
  --check archivo.js` es la validación mínima antes de commitear un
  cambio en `functions/`.
- `start.ps1` arranca todo en local vía Wrangler (funciones de backend
  reales, no solo estáticas).

## Supabase

- Proyecto real: **`imncbmizxkorotpeisic`** (no lo confundas con el de
  otro proyecto — Pólizas.ai, Etxeapala y Lurnahi tienen el suyo propio).
- Clave pública (2026-12-01): la **publishable** (`sb_publishable_...`),
  en un solo sitio, `assets/js/supabase-publica.js`, que importan las
  páginas, las Functions, los scripts y los tests; los workflows la leen de
  ahí con `grep` (o la llevan escrita en su `env`, con el nombre de variable
  `SUPABASE_ANON_KEY` de siempre). Es pública por diseño. Lo que nunca debe
  aparecer en el repo es una `service_role`/`sb_secret_` ni ningún secreto
  equivalente. No es un JWT: va solo en `apikey`; en peticiones anónimas
  NO se manda `Authorization: Bearer <clave>` (con un valor distinto del de
  `apikey` Supabase lo rechaza); con sesión, `Authorization: Bearer <token
  del usuario>` como siempre. La anon key JWT antigua ya no se usa en el
  repo; antes de desactivar las claves legacy en Supabase hay que cambiar
  también `SUPABASE_SERVICE_ROLE_KEY` (GitHub y Cloudflare) por una
  `sb_secret_`, porque desactivarlas apaga también la service_role JWT.
- `RESEND_API_KEY` (para el email de SOS) vive solo en Cloudflare Pages
  como variable de entorno tipo "Secret" — nunca en el repo.
- `EUSKALMET_EMAIL` (2026-11-05): el email de la cuenta asociada a
  `EUSKALMET_API_KEY`, que va dentro del JWT de
  `functions/actualizar-euskalmet-rios.js`. Secret de Cloudflare Pages
  (Production) porque es una dirección personal y el repo es público; sin
  él la Function responde 503 ("Falta el secret EUSKALMET_EMAIL en
  Cloudflare Pages") y no llama a Euskalmet. Tras añadirlo hace falta un
  redeploy.
- **Ningún email personal en el repo** (2026-11-05, Mikel: "los emails no
  pueden quedar a la vista del público"): ni en código, ni en docs, ni en
  migraciones. El icono del admin lo decide `es_admin()`, no el email en
  el cliente; las cuentas se describen ("la cuenta del administrador", "los
  alias de prueba del administrador"). `test/sin-emails-personales.test.js`
  falla si aparece una dirección de gmail, yahoo, hotmail, outlook, icloud,
  proton, gmx, etc. en cualquier fichero del repo; solo admite una lista
  cerrada de direcciones de mentira de los tests. Las migraciones antiguas
  llevan `admin@costaviva.invalid` / `persona@costaviva.invalid` en su lugar
  (ya estaban aplicadas en producción; ese texto no se vuelve a ejecutar).
- Tablas y RLS (todas con `using/with check (auth.uid() = user_id)`,
  definidas en `supabase/schema.sql` y
  `supabase/schema_diario_alarma.sql`):
  - `perfiles` — una fila por usuario, `aprobado` boolean. Desde
    2026-09-17 ya NO es aprobación manual inicial (eso era el patrón de
    Etxeapala, no aplica aquí — alta abierta) — el default es `true` y
    solo se pone a `false` si el admin pausa la cuenta después, desde
    `admin.html` (`admin_fijar_acceso()`). Ver migración
    `20260917080000_alta_autoaprobada.sql`.
  - `salidas_pesca`, `capturas`, `captura_fotos` — cuaderno de pesca.
  - `contactos_emergencia`, `alertas_sos` — alarma SOS.
  - Bucket de Storage `capturas-fotos`: cada usuario solo lee/escribe su
    propia carpeta (`<user_id>/...`).
  - `spots_usuario`, `spots_favoritos` (añadidas 2026-09-12, ver
    "Ubicaciones personalizadas" más abajo) — **excepción al patrón de
    arriba**: `spots_usuario` permite además `select` cuando
    `publica = true` (no solo `auth.uid() = user_id`), a propósito —
    es la tabla que sostiene el mapa colaborativo.
  - `especies_comunidad` (añadida 2026-09-12) — otra excepción: lectura
    Y escritura abiertas a cualquier usuario logueado (`to authenticated
    using (true)` / `with check (auth.uid() = creado_por)`), mismo
    criterio de "enriquecer entre todos" que `spots_usuario`.
  - `presion_historico` (añadida 2026-09-12, Fase 4) — otra excepción:
    lectura pública sin sesión (`using (true)`), sin política de
    insert/update/delete para clientes — solo escribe
    `functions/registrar-presion.js` (protegido con secreto
    compartido). No son datos personales de nadie.
  - `grupos`, `miembros_grupo`, `invitaciones_grupo` (añadidas
    2026-09-13, Fase 5 — ver más abajo) — visibilidad de grupo, con
    helper `es_miembro_de()` para evitar RLS recursivo.
  - `perfiles.nombre` (añadida 2026-09-13) — apodo público opcional,
    solo el propio usuario puede escribirlo (`grant update (nombre)`,
    ver Fase 5 más abajo).
  - `sinonimos_especie` (añadida 2026-09-13) — nueva responsabilidad del
    robot de datos (ver `ROBOT_REGLAS.md`): investiga sinónimos
    regionales de especies/cebos (txipirón/chipirón, róbalo/lubina...)
    vía `WebSearch` y los propone aquí. Lectura pública; la anon key
    solo puede insertar con `verificado=false` (la propia RLS lo obliga
    — un intento de insertar ya verificado falla), verificación manual
    desde el Table Editor, mismo patrón que `perfiles.aprobado`.
- **Verificado en vivo el 2026-09-12**: petición sin token de sesión (solo
  anon apikey) contra las 6 tablas de usuario devuelve `200 []` en todas
  — RLS está activo y funcionando, no solo declarado en el `.sql`.
  Pendiente (no hecho todavía, requiere confirmación antes de crear
  cuentas de prueba reales): la prueba cruzada "token de usuario A leyendo
  fila de usuario B".
- `sos-alerta.js` usa siempre el token del que llama, nunca
  `service_role`. Hay **dos excepciones** en el repo: `notificar-altas.js`
  (llama por REST a dos funciones `security definer` con `grant ... to
  service_role` — `altas_activadas_pendientes_aviso()` /
  `altas_sin_confirmar_pendiente_aviso()`, ver migración
  `20260917080000` — nunca lee tablas de usuario directamente, y solo lo
  llama el cron de `notificar-altas.yml`, protegido con `CRON_SECRET`) y
  `stripe-webhook.js` (sí escribe una tabla `public.*`, `suscripciones`,
  pero solo tras verificar a mano la firma criptográfica
  `Stripe-Signature` — ver la sección del paywall más abajo).

## Diario de pesca — campos añadidos 2026-09-12

`salidas_pesca`: `tipo_salida` (costa/embarcación/submarinismo — primero
en el formulario). **Solo embarcación** usa la boya real más cercana
(Puertos del Estado, vía `/prevision`) en vez del modelo por
coordenadas — `boya_usada` guarda cuál, solo informativo. Submarinismo
se pesca cerca de costa (como "costa"), así que NO usa la boya de mar
abierto — es una corrección explícita del usuario, no lo cambies de
vuelta sin preguntar.

`capturas`: ya tenía especie/talla/peso/cebo/notas/fotos, todo opcional
— no hacía falta añadirlos. Lo nuevo es `hora` (por captura, solo
informativo — a qué hora se pescó ese pez en concreto) y `tecnica`
(lista verificada con búsqueda real: Surfcasting/Spinning/Jigging/
Curricán/Fondo/Flotador-Corcheo/Popping/Eging/Otra) con el campo
condicional que activa: técnicas de señuelo (Spinning/Jigging/Curricán/
Popping/Eging) piden "tipo de señuelo" (texto libre); el resto sigue
con "Aparejo" (Plomo/Corcho/Otro, ya existía).

**Hora de inicio/fin (2026-09-12, Fase 3 del plan de mejoras):**
`salidas_pesca.hora` se renombró a `hora_inicio` y se añadió
`hora_fin` (migración `20260912190000_hora_inicio_fin_salida.sql`).
Las dos son opcionales — no se fuerza a rellenarlas (alguien en una
embarcación moviéndose puede querer registrar una captura de un momento
concreto sin más contexto), solo se valida que `hora_fin` sea posterior
a `hora_inicio` cuando las dos están puestas (asume que la salida no
cruza medianoche, limitación conocida). `capturas.hora` sigue siendo
por captura y opcional; si cae fuera de `[hora_inicio, hora_fin]` de su
salida no se bloquea el guardado, solo se avisa (no tiene sentido negar
un dato real de campo por no encajar en el rango declarado).

Todos los selectores de hora de la app (`hora_inicio`, `hora_fin`, la
hora de cada captura) usan el mismo componente `crearSelectorHora()`:
dos `<select>` nativos (hora, minuto), primera opción "--" para "sin
especificar". Se probó antes una rueda de scroll/snap hecha a mano (dos
intentos) que en la práctica no se veía bien para el usuario — un
`<select>` nativo ya trae scroll de fábrica con muchas opciones, así
que es la vía más simple y fiable. Vanilla JS/CSS, sin librerías (el
repo no tiene build step).

**Varias entradas por día + edición (2026-09-12):** una fecha puede
tener más de una salida (p.ej. embarcación por la mañana y costa por la
tarde, o dos spots distintos el mismo día) — `salidasPorFecha[fecha]`
es una LISTA de `{salida, capturas}`, no un único objeto. El calendario
sigue siendo una celda por día (verde si alguna entrada tiene capturas,
rojo si no), pero al abrirlo se ve la lista de entradas con "➕ Añadir
otra entrada este día" al final. Cada entrada y cada captura tienen
botón "✏️ Editar" (mismo formulario de creación, precargado, guarda con
`update` en vez de `insert` — `guardarSalida(fecha, idExistente)` /
`guardarCaptura(salidaId, fecha, idExistente, ordenFotoBase)`) y
"🗑 Borrar" — borrar ya es por entrada/captura suelta, nunca "todo el
día" (así lo pidió el usuario explícitamente, tras un primer diseño que
solo dejaba borrar el día completo). Editar una captura permite además
añadir fotos nuevas sin tocar las que ya hubiera (nunca las reemplaza).

Todas las migraciones probadas en real antes de mergear (rama +
preview): login con cuenta de prueba, salida embarcación → boya real
usada correctamente (y NO usada para submarinismo, verificado tras la
corrección); captura con técnica Spinning → campo de señuelo apareció y
se guardó bien; hora exacta (07:40 y 08:15) guardada y mostrada
correctamente tanto en la salida como en la captura.

**Especie de la captura por bloques (2026-12-04, Mikel: «Ayer que pesqué
pintarrojas debe aparecer ya en Lemoiz»):** el desplegable tiene tres
`<optgroup>`: «En este spot» (lo que el usuario ya pescó en ese spot o a
menos de 2 km, de más a menos veces; después lo que la ficha pública del spot
da como de temporada: `VA.especiesDeTemporada` con región, mes de la salida y
modalidad, sin las que el fondo descarta con `VA.topeHabitat`), «Resto de
especies» (especies.json + `especies_comunidad`, alfabético) y «Otra». Lógica
pura en `assets/js/especies-captura.js` (test
`test/diario-especies-spot.test.js`). Las de siempre conservan su nombre
exacto (`ESPECIES_LEGADO`) y absorben su id de especies.json. «Txitxarro /
verdel» se separó en «Jurel / chicharro» y «Caballa / verdel» (2026-12-04,
Mikel); las capturas antiguas con ese texto se editan sin perderlo. Las
especies de Nueva Zelanda no salen en salidas de España/Portugal ni al revés
(Mikel, 2026-12-04: «sí»). Si la foto no reconoce la especie, el desplegable
se queda sin elegir con un aviso, no salta a «Otra». Lo escrito bajo «Otra»
que ya está en la lista (sin mayúsculas ni acentos) se guarda con el nombre
de la lista y no se da de alta en la comunidad. Sin cobertura usa lo que haya
en memoria (las capturas de la copia y, si el service worker lo tiene,
especies.json).

## Sesión de pesca "en curso" (2026-09-13)

Pedido explícito del usuario: poder abrir una entrada de salida al
llegar al spot y dejarla abierta mientras dura la jornada (apuntando
notas, añadiendo capturas conforme van pasando), en vez del modelo
anterior donde una entrada nacía siempre ya completa. `salidas_pesca`
tiene ahora `concluida boolean not null default true` (migración
`20260913030000_sesion_en_curso.sql`) — las filas ya existentes se dan
por concluidas (eran registros completos), una entrada nueva se crea con
`concluida = false` y solo pasa a `true` al pulsar "✅ Concluir jornada"
en `diario.html`, que además rellena `hora_fin` con la hora actual
(Madrid local) **solo si no se había puesto ya** — no pisa una hora de
fin que el usuario haya escrito a mano. Editar una entrada ya existente
(`guardarSalida` con `idExistente`) nunca toca `concluida`, así corregir
una nota o el spot de una jornada ya cerrada no la vuelve a abrir.

En la UI, una entrada en curso se distingue con una insignia "🟢 En
curso" y borde en color de acento (`resumenEntradaHTML()` en
`diario.html`); mientras está en curso se sigue pudiendo "➕ Añadir
captura" con normalidad. **Probado en real por el usuario en producción
2026-09-13**: abrir una entrada, ir añadiendo capturas y concluir la
jornada funciona bien.

## Lluvia: radar OPERA de las últimas 3 horas, animado (2026-10-08)

Pedidos de Mikel: el botón **Lluvia** enseña la evolución de las últimas 3 h,
en bucle por defecto, con pausa/play y la hora de Madrid de cada toma (la
última dura más), y **"es imprescindible que sea lo más cercano en tiempo"**:
el panel dice siempre el retraso de la última toma ("hace 6 min"; en rojo si
pasa de 20 min).
- **Fuente principal: radar EUMETNET OPERA** (composición europea DBZH con
  los radares de AEMET, IPMA y Météo-France). Publica una toma cada 5 min,
  ~4-5 min después de su hora: retraso visto en la app 5-10 min. La animación
  usa **una cada 10 min y siempre la última publicada** (decisión de Mikel
  2026-10-08, `submuestrear()`): ~19 tomas en 3 h; el refresco de cada
  minuto mete la nueva al momento.
  Bucket S3 público de 24 h `s3.r1.cloud.eumetsat.int/openradar-24h` (desde
  el 2026-12-14; antes cloudferro, ver «Vigía de frescura en rojo»), sin
  clave ni coste. **Licencia CC BY 4.0** ("EUMETNET ... has decided to
  distribute these products under the CC BY 4.0 license",
  github.com/EUMETNET/openradardata-documentation). Atribución en el mapa.
- **Respaldo: satélite EUMETSAT H SAF H60B** (WMS de EUMETView, CC BY 4.0,
  cada 15 min, ~45 min de retraso) solo donde el radar no llega (mar
  abierto, Canarias, radares caídos: el de A Coruña no daba datos el
  2026-10-08), más tenue y dicho en el panel. Si el radar entero falla, se
  anima solo el satélite.
- **Cómo llega**: el bucket no manda CORS. `functions/lluvia/tomas.js` lista
  las tomas (caché del edge 60 s) y `functions/lluvia/toma.js` lee la cabecera
  del GeoTIFF y reenvía SIN descomprimir las 2 teselas de la vista de 4 km
  que cubren la Península (caché del edge 24 h, inmutable). El navegador las
  descomprime (`DecompressionStream`), reproyecta de Lambert azimutal (lat0
  55, lon0 10) a Mercator y pinta un canvas por toma
  (`assets/js/lluvia-animada.js`). Nada se guarda en Supabase ni en GitHub.
- **Coste**: 0 €. 1 invocación de Functions por toma al abrir la capa y 1 por
  minuto mientras está abierta (unas 20 invocaciones al abrir); ~3,5 MB de
  descarga para las ~19 tomas (luego quedan en la caché del navegador 24 h).
- Descartados: RainViewer (2 h y sin uso comercial), AEMET OpenData (solo la
  última imagen, GIF con mapa de fondo, clave), Météo-France (clave; sus
  radares ya están en OPERA), IPMA (radar "solo informativo"), Rain Alarm
  (app cerrada, sin API).
- Tests: `test/lluvia-animada.test.js` (en `tests.yml`).

## Bug corregido (histórico, ya no se usa RainViewer) — radar de lluvia mostraba "Zoom Level Not Supported" (2026-09-13)

Reportado por el usuario: al acercar el mapa de nubes/lluvia
(`toggleNubes`, capa RainViewer en `index.html`), aparecía el texto
"Zoom Level Not Supported" pintado sobre el mapa. **No es un fallo
nuestro de red ni un error HTTP** — verificado en vivo pidiendo teselas
directamente: a partir de zoom 8 la API de RainViewer responde `200` con
una tesela PNG real que lleva ese texto dibujado dentro, para cualquier
x/y. La documentación oficial de RainViewer lo confirma: "Maximum zoom
level is 7". Arreglado añadiendo `maxNativeZoom: 7` al `L.tileLayer` de
`capaRadarLluvia` (index.html, dentro de `prepararCapaRadarLluvia()`) —
Leaflet sigue dejando acercar el mapa, pero a partir de zoom 8 reescala
la última tesela real de zoom 7 en vez de pedir una que no existe.
**Probado en real por el usuario en producción 2026-09-13**: confirmado
que ya no aparece el aviso al acercar el mapa.

**Bug real corregido 2026-09-12 — "ahora" en UTC contra horas en
local:** el usuario vio nubosidad 100% cuando en realidad no pasaba del
20%. Causa: Open-Meteo (con `timezone=Europe/Madrid`) etiqueta su array
horario en hora LOCAL, pero el cálculo de "ahora" usaba
`new Date().toISOString()` (UTC) — con CEST eso desplazaba el "ahora"
2h hacia atrás. Bug preexistente (no introducido en esta sesión de
mejoras), presente en `functions/prevision.js`
(`calcularMarea`/`calcularPresion`, afectaba a TODOS los spots fijos),
`diario.html` (`contextoAmbiental`) y el `datosAmbientalesPunto` nuevo
de `index.html`. Corregido con un helper `horaActualMadridISO()`
(`Intl.DateTimeFormat` con `timeZone` real) duplicado en los tres
sitios. Segundo bug relacionado, también preexistente:
`actualizarDesdeBackend()` en `index.html` cogía SIEMPRE el bloque de
"12pm" de `/prevision` sin importar la hora real — ahora coge el bloque
de 3h más cercano a la hora real de Madrid (`bloqueMasCercanoAAhora()`).

**Altura de marea confusa, corregida 2026-09-12:** `sea_level_height_msl`
de Open-Meteo es una anomalía respecto al nivel medio del mar (podía
salir negativa, ej. "-2.3m"), no la altura de marea de una tabla
náutica normal que espera alguien que no es oceanógrafo. Se
re-referencia contra el mínimo de la ventana de datos pedida, para
mostrar siempre un número positivo e intuitivo ("cuánta agua hay por
encima de la bajamar más cercana") — no es el cero hidrográfico oficial
de un puerto (eso exigiría datos batimétricos reales que no tenemos),
solo una aproximación honesta. Misma corrección en
`functions/prevision.js` (`calcularMarea`) y `diario.html`
(`contextoAmbiental`).

**Coeficiente de marea (2026-09-12):** mareas vivas (coeficiente alto,
hasta 120) cerca de luna nueva/llena, muertas (bajo, ~45) cerca de los
cuartos — aproximación astronómica por fase lunar
(`coeficienteMarea()`, duplicada en `functions/prevision.js` y
`diario.html`), NO un dato oficial de un servicio hidrográfico (eso
requeriría análisis armónico real por puerto). Se muestra junto a la
altura de marea en el panel de cada spot del mapa y se guarda también
por salida (`salidas_pesca.marea_coeficiente`).

**Dos bugs reales encontrados y corregidos el 2026-09-13, el usuario
los cazó comparando contra tides4fishing.com para Armintza (Vizcaya):**
- **`marea_coeficiente` del diario usaba `new Date()` (el momento de
  guardar), no la fecha real de la salida.** Una salida del 7 de
  septiembre guardada/editada más tarde mostraba el coeficiente de HOY,
  no el del 7 de septiembre — `contextoAmbiental()` ahora recibe `fecha`
  y la usa (a mediodía de ese día, la hora del día es irrelevante para
  la fase lunar). **Esto revela un problema más amplio, sin resolver
  todavía**: `contextoAmbiental()` sigue pidiendo a Open-Meteo el
  forecast de "ahora" (`forecast_days=1`, sin `start_date`/`end_date`)
  para TODO lo demás (oleaje, viento, presión, nubosidad, temp. agua,
  altura de marea) — para cualquier entrada guardada en una fecha
  distinta a cuando se guardó de verdad (registro retroactivo), esos
  datos también estarían mal, mismo tipo de fallo que el del
  coeficiente. Pendiente de arreglar con `start_date=end_date=fecha` en
  vez de `forecast_days=1`.
- **La fórmula del coeficiente no tenía en cuenta el "retraso de la
  marea"** (la marea real no responde al instante a la luna nueva/llena
  — desfase físico real de varios días según el puerto, por fricción y
  propagación de la onda). Comparado contra tides4fishing.com para
  Armintza del 5 al 10 de septiembre de 2026 (ver `CALIBRACION.jsonl`,
  `tipo: "coeficiente_marea_vs_tides4fishing"`), la fórmula sin retraso
  salía sistemáticamente ~2 días adelantada (ej. 7 sept: fórmula 92,
  real 66 — pero el real del 9 sept es 92). Corregido con
  `RETRASO_MAREA_DIAS = 2`.

**Coeficiente real por spot, sustituye al índice nacional (2026-09-13):**
al calibrar el punto anterior contra más puertos (Vigo, Cádiz, Valencia,
Las Palmas, Peniche), salió un hallazgo que cambió el enfoque:
**tides4fishing.com publica el mismo coeficiente, día a día, en TODOS
los puertos comprobados** (Cantábrico, Atlántico Galicia, Golfo de
Cádiz, Mediterráneo, Canarias y Portugal) — no es un dato por puerto,
es un índice astronómico nacional compartido, así que calibrar un
`RETRASO_MAREA_DIAS` por zona (lo que se dejó preparado en
`ROBOT_REGLAS.md`) no tenía sentido: el número de referencia no varía
entre zonas.

En vez de seguir afinando esa aproximación, `coeficientePorSpot()`
(`functions/prevision.js` y `diario.html`) calcula uno real y distinto
por spot: el rango de marea (pleamar menos bajamar) que Open-Meteo
modela para ESE punto concreto cada día, normalizado contra el rango
mínimo y máximo del propio spot en una ventana que cubre un ciclo
vivas-muertas completo (~14.77 días; ±8 días alrededor de la fecha en
el diario). Escala 20-120 igual que el índice nacional, pero ahora sí
varía de un punto a otro porque usa el modelo de oleaje/marea propio de
cada coordenada. `coeficienteMarea()` (la fórmula astronómica con el
retraso calibrado) se queda como **respaldo**, solo si la ventana ancha
no trae datos suficientes (menos de 10 días válidos, o sin variación
real que normalizar).

**Incidente real en producción, mismo día (2026-09-13):** la primera
versión pedía la ventana ancha (`forecast_days=16`) con las 7 variables
marinas de golpe (~2.9 MB para los 95 spots) — funcionaba en pruebas
locales con Node.js (sin límite de tiempo/CPU), pero en Cloudflare
Pages `/prevision` empezó a devolver **503** en producción (el Worker
cortaba la respuesta a medias por pasarse del presupuesto de
tiempo/CPU). `previsionTodosSpots()` ahora hace DOS peticiones a la
Marine API en vez de una: la de siempre (7 variables, solo
`forecast_days=2`, para bloques/oleaje/temperatura/corriente) y una
aparte, ligera (una sola variable, `sea_level_height_msl`,
`forecast_days=16`, ~920 KB) solo para `coeficientePorSpot()`.
Verificado en real tras el arreglo: `/prevision` vuelve a responder
`200` en ~1s. Nota para la próxima vez que se amplíe una ventana de
datos: el preview de esa misma rama SÍ respondió `200` al probarlo antes
de mergear (una sola vez) — el límite de tiempo/CPU de Cloudflare
Workers parece tener algo de variabilidad caso límite (según qué tan
"caliente" esté el Worker, la ubicación de borde, etc.), así que una
única comprobación en preview que sale bien no es garantía si la
petición va muy justa de presupuesto — mejor quedarse con margen de
sobra (payload bastante más pequeño del límite) que apurar al límite y
confiar en que una prueba puntual lo confirme.

**Aclaración de UX añadida 2026-09-13**: el usuario probó el coeficiente
por spot contra un caso real (Armintza, 7 de septiembre) y vio 47 en
vez del 66 que muestra tides4fishing.com — no es un bug (se replicó el
cálculo a mano y es correcto: el rango de marea de ese día, dentro de
la ventana de 17 días de ESE punto, cae en la parte baja de la subida
hacia el pico de vivas), es la consecuencia esperada de comparar contra
la propia ventana del spot en vez del índice nacional. Como esto puede
parecer "mal" a quien lo compare con otra web de mareas sin saber que
es un cálculo distinto a propósito, se añadió una nota siempre visible
(no solo un `title`, que en móvil no se ve) junto al coeficiente tanto
en `index.html` (`#panelMareaCoefNota`) como en `diario.html`
(`contextoHTML()`) explicándolo. Decisión confirmada con el usuario:
mantener el cálculo por spot en vez de volver al índice nacional.

**Bug real corregido 2026-09-13 — un día con datos parciales inflaba el
coeficiente de toda la ventana:** el usuario pegó la tabla completa de
septiembre 2026 de tides4fishing.com para Armintza y, comparándola
contra `coeficientePorSpot()`, salía sistemáticamente 10-28 puntos por
encima del real, todos los días (no solo el 7 de septiembre, que ya se
sabía que iba a diferir a propósito). Causa: Open-Meteo devuelve el
array horario completo para toda la ventana pedida
(`forecast_days=16`), pero el horizonte real de previsión de
`sea_level_height_msl` es más corto — a partir de ~9 días vista, el día
trae solo 1-2 horas con valor real (el resto `null`), verificado también
en Bakio y A Coruña (mismo patrón exacto en las 3 costas, así que afecta
a los 95 spots en cada pasada del cron horario). Ese día "a medias"
entraba igual en el cálculo de `rangoMin`/`rangoMax` de la ventana con
un rango de marea falsamente pequeño, desplazando al alza el coeficiente
de todos los demás días. Corregido exigiendo un mínimo de 20 horas
válidas por día (`HORAS_MINIMAS_POR_DIA`) antes de dejarlo entrar en la
normalización, en `functions/prevision.js` y su copia en `diario.html` —
regla general documentada en `ROBOT_REGLAS.md` para cualquier futura
ventana de datos horaria. Verificado con datos reales: el error medio
frente a tides4fishing.com baja de ~20 a ~11-12 puntos, tanto en
Armintza como en A Coruña (la diferencia residual es la esperada por
diseño, ver párrafo anterior — no es el bug). Cron forzado a mano tras
el merge para refrescar ya el valor cacheado en producción.

**Especies enriquecidas por la comunidad (2026-09-12):** el
desplegable de especies del diario muestra el nombre científico entre
paréntesis (verificado por especie, `ESPECIES` en `diario.html`). Una
especie escrita a mano bajo "Otra" se da de alta en
`especies_comunidad` (pública de lectura y escritura para cualquier
usuario logueado — mismo criterio de "enriquecer entre todos" que
`spots_usuario`) para aparecer como opción real la siguiente vez, en
vez de perderse en el campo de texto libre de esa única captura.

**Pendiente, aparcado a propósito (Fase 5, grupos privados):**
atribución de "quién subió esta captura/ubicación" — solo tiene sentido
cuando algo es visible para más gente que su dueño, que es justo lo que
grupos privados va a añadir. Se implementa junto con eso, no antes.

## Ubicaciones personalizadas (Fase 2 del plan de mejoras, 2026-09-12)

Cualquier usuario puede marcar un punto nuevo en el mapa de
`index.html` (clic, con el botón ➕) o usar su GPS (botón 📍). Nunca
escribe el nombre a mano: sale siempre de `/geocodificar` (proxy a
Nominatim/OpenStreetMap, `functions/geocodificar.js` — necesita
User-Agent propio, por eso no se llama directo desde el navegador) para
que la lista de spots se enriquezca con nombres reales, no apodos. Al
crear una ubicación se elige:
- **Tipo** (🪨 Costa / 🚤 Embarcación / 🤿 Buceo): Costa sí resuelve un
  nombre de localidad real por geocodificación inversa. Embarcación y
  Buceo son puntos de mar abierto — forzarles un nombre de localidad
  cercana sería engañoso (el punto no está ahí, está varios km mar
  adentro) — así que se identifican por sus coordenadas
  (`🚤 43.4123°N, 2.6789°W`), sin llamar a la geocodificación para el
  nombre. Corrección hecha tras probar la Fase 2 en real con el
  usuario — no revertir a "siempre geocodificar" sin volver a hablarlo.
- **Privada o pública**: pública la ve cualquier usuario de la app;
  privada, solo su creador. La visibilidad "compartida con mi grupo"
  (Fase 5, grupos privados, sin empezar todavía) se añadirá aparte vía
  funciones RPC — la tabla y su RLS no se tocan para eso.

Tabla `spots_usuario` (`nombre`, `tipo`, `pais`, `ccaa`, `lat`, `lon`,
`publica`) + `spots_favoritos` (favoritos por usuario, vale tanto para
un spot fijo como para uno personalizado). Nunca tienen cámara — nunca
llevan el punto verde de webcam en directo. Su índice de mar/pesca no
sale de `/prevision` (que solo conoce su lista fija de siempre) sino de
una llamada a Open-Meteo hecha desde el propio `index.html` (desde el
2026-10-08, a través del proxy `/meteo/`), igual que ya hacía `diario.html`
para "mi ubicación actual".

`diario.html` filtra el desplegable "Spot" según el tipo de salida
elegido (costa/embarcación/submarinismo): los ~90 spots fijos cuentan
todos como "costa"; cada ubicación personalizada aparece solo para su
propio tipo (buceo ↔ submarinismo). Si no hay ninguna ubicación de ese
tipo todavía, el desplegable lo dice en vez de mostrarse vacío sin
explicación.

## Endpoints (`functions/`)

| Ruta | Fichero | Qué hace | Auth |
|---|---|---|---|
| `/prevision` | `prevision.js` | Oleaje/viento/marea/corriente (Copernicus Marine + MET Norway desde el 2026-12-05; Open-Meteo solo con key; + boyas Puertos del Estado) + caudal de ríos por spot | No requiere sesión |
| `/meteo/forecast`, `/meteo/marine` | `meteo/[api].js` | GET: proxy de datos meteorológicos para el navegador (MET Norway y Copernicus por defecto desde el 2026-12-05, forma de Open-Meteo), con lista blanca de parámetros, coordenadas a 0,01° y caché en el edge; añade la key comercial si existe `OPEN_METEO_API_KEY`; con los interruptores `FUENTE_*` sirve MET Norway / Copernicus con la misma forma (ver secciones de Open-Meteo y de fuentes gratuitas arriba) | No requiere sesión |
| `/luna` | `luna.js` | Fase y posición lunar por coordenadas (`?lat=&lon=`) | No requiere sesión |
| `/rayos-imagen` | `rayos-imagen.js` | Proxy del mapa de rayos de AEMET | No requiere sesión |
| `/webcam/<slug>` | `webcam/[slug].js` | Proxy de imagen de webcam (evita CORS/hotlinking) | No requiere sesión |
| `/sos-alerta` | `sos-alerta.js` | POST: manda el aviso SOS (email vía Resend) a los contactos de emergencia del usuario que llama | **Requiere** `Authorization: Bearer <token de sesión>` |
| `/geocodificar` | `geocodificar.js` | GET: geocodificación inversa (`?lat=&lon=`) para nombrar ubicaciones personalizadas, vía Nominatim | No requiere sesión |
| `/notificar-altas` | `notificar-altas.js` | POST: avisa al admin por email de altas activadas (email confirmado) y de altas sin confirmar tras 48h — sustituye a `aviso-alta.js` (eliminado 2026-09-17) | Sin sesión de usuario — protegido con secreto compartido (`X-Cron-Secret` / `CRON_SECRET`, mismo que `/registrar-presion`) |
| `/registrar-presion` | `registrar-presion.js` | POST: guarda la presión real de cada spot en `presion_historico` (Fase 4) | Sin sesión de usuario — protegido con secreto compartido (`X-Cron-Secret` / `CRON_SECRET`) |
| `/crear-checkout-stripe` | `crear-checkout-stripe.js` | POST: crea una Stripe Checkout Session (suscripción mensual/anual, con prueba) para el usuario que llama | **Requiere** `Authorization: Bearer <token de sesión>` |
| `/crear-portal-stripe` | `crear-portal-stripe.js` | POST: crea una sesión del Billing Portal de Stripe para gestionar/cancelar la suscripción propia | **Requiere** `Authorization: Bearer <token de sesión>` |
| `/admin-invitaciones` | `admin-invitaciones.js` | GET/POST: lista, crea (cupón de Stripe + email), reenvía y anula invitaciones | **Admin**: token + `es_admin()` comprobados en el servidor antes de `service_role` |
| `/borrar-cuenta` | `borrar-cuenta.js` | POST: borra la cuenta del token y todos sus datos (Stripe, grupos, fotos, auth), con la palabra tecleada | **Requiere** `Authorization: Bearer <token de sesión>` |
| `/cuentas-inactivas` | `cuentas-inactivas.js` | POST semanal: avisos y borrado de cuentas inactivas (por defecto solo cuenta) | `X-Cron-Secret` |
| `/canjear-invitacion` | `canjear-invitacion.js` | POST: canjea un código de invitación para el email de la sesión, una sola vez | **Requiere** `Authorization: Bearer <token de sesión>` |
| `/stripe-webhook` | `stripe-webhook.js` | POST: recibe eventos de Stripe (checkout/suscripción/`invoice.payment_failed`) y actualiza `suscripciones`; idempotente por `event.id` (tabla `stripe_eventos`, 2026-10-07) | Sin sesión — verifica la firma `Stripe-Signature` con `STRIPE_WEBHOOK_SECRET` |

Ninguno de los cuatro primeros toca tablas de usuario en Supabase.
`sos-alerta.js` sí, y usa siempre el token de quien llama.
`crear-checkout-stripe.js`/`crear-portal-stripe.js` también usan el
token de quien llama. `stripe-webhook.js` es la única excepción de
esta lista que usa `service_role` (ver sección del paywall más abajo).

## URL de producción

**`https://costaviva.org/`** (dominio propio, añadido como dominio
personalizado del proyecto de Cloudflare Pages el 2026-09-13 —
verificado en real que sirve la app de verdad, `/login` y `/prevision`
responden bien). `https://costaviva.org/` sigue funcionando
exactamente igual (mismo despliegue, dos puertas) pero ya no es la URL
canónica — usar `costaviva.org` en código/documentación nueva.
`costaviva.app` (sin la "org") NO es este despliegue — responde con
cabeceras de Vercel y 404 en rutas que sí existen aquí; no usarlo para
verificar nada de este repo (fácil de confundir con el dominio real).

**Incidente y arreglo — CNAME de la zona en "DNS only", no "Proxied"
(2026-09-13/14)**: `costaviva.org` empezó a fallar de forma
intermitente (timeout puro, sin respuesta HTTP) unas horas después de
migrar el dominio — confirmado que no era cosa de esta red/máquina
(mismo fallo desde `WebFetch`, que corre en infraestructura de
Anthropic, completamente aparte). El panel de Cloudflare Pages →
Custom domains seguía mostrando "Active, SSL enabled" durante el fallo
— **ese estado no es fiable para descartar este problema**. Ni el
certificado (válido, confirmado en SSL/TLS → Edge Certificates) ni el
DNS (correcto, confirmado registro a registro) eran la causa; quitar y
volver a añadir el custom domain en Pages tampoco lo arregló.

Diagnóstico real, de un agente de soporte de Cloudflare: al añadirse la
zona DNS de `costaviva.org` a la cuenta el mismo día que ya existía el
custom domain en Pages, quedó un conflicto entre el certificado "SaaS"
que usa Pages para custom domains y el certificado Universal SSL propio
de la zona — distintos nodos de borde de Cloudflare elegían uno u otro
de forma inconsistente, y los que elegían el de la zona intentaban un
proxy naranja-a-naranja hacia `*.pages.dev` que nunca resolvía (de ahí
la intermitencia). **Arreglo verificado en real**: en la zona DNS (no en
Pages) → DNS → Records → cambiar el CNAME `costaviva.org` →
`fishnow-59u.pages.dev` de "Proxied" (nube naranja) a **"DNS only"**
(nube gris). Efecto inmediato. Se pierde el proxy de zona (WAF/
analíticas a ese nivel) para este registro, irrelevante para esta app
(sin reglas de WAF propias) — Cloudflare Pages sigue sirviendo el sitio
igual de bien por su propia red. **Si esto vuelve a pasar en cualquiera
de los otros proyectos hermanos** (Pólizas.ai, Etxeapala, Lurnahi) al
añadir un dominio nuevo: sospechar de esto primero, no perder tiempo
revisando certificado/DNS/remove-readd (ver memoria de sesión).

**Exposición pública confirmada y corregida el 2026-09-12**: antes de
añadir `functions/_middleware.js`, `ROBOT.md`, `CALIBRACION.jsonl`,
`README.md`, `start.ps1` y ambos `supabase/*.sql` se servían con `200` en
producción (contenido revisado: sin secretos ni datos reales de
usuarios, pero sí detalle interno de esquema/RLS e historial operativo —
exposición de información, no fuga de datos de usuario). **Verificado en
vivo el 2026-09-12 tras el deploy**: las 7 rutas bloqueadas devuelven
`404`, y `/`, `/login`, `/prevision`, `/webcam/<slug>`, `/luna` y
`/sos-alerta` (incluido su rechazo 401 sin token) siguen funcionando
igual que antes.

## Fórmulas del índice de mar / índice de pesca (`index.html`)

**Índice de mar nuevo (2026-12-23, ver «Índice de mar 0-100» al final).**
Hasta ese día `indiceMar(s)` era `alturaNorm*40 + vientoNorm*35 +
factorOposicion*25` (alturaNorm = altura/1,2 m, vientoNorm = viento/30 km/h,
más alto = más movido), con 4 copias; sin fuente y saturado en cuanto había
algo de mar (Bakio con 7,5 m daba 76, casi lo mismo que un día corriente).

**Corregido 2026-09-12 — vigencia máxima de 1h, por spot.** Antes,
`indiceMar()` no distinguía "dato real de ahora" de "dato ausente": si el
backend no tenía viento para esa hora, el código dejaba el valor
placeholder cargado al abrir la página (o el de la última vez que sí
respondió) y calculaba el índice igual, con el mismo aspecto de
confianza — el mismo tipo de bug que un denominador-a-0 interpretado como
"100% cumplido". Además, `/prevision` solo se pedía una vez al cargar la
página: dejarla abierta horas mostraba un índice cada vez más viejo sin
ningún aviso.

Ahora cada spot guarda `s.actualizadoEn` (timestamp del último fetch de
`/prevision` que sí trajo datos para ESE spot en concreto — es por spot,
no un flag global, porque un spot puede fallar mientras el resto se
actualiza bien). `indiceMar(s)`/el índice de pesca devuelven `null` (se
pinta "S/D" en gris, nunca un número) si ese spot no tiene un fetch de
verdad de la última hora (`spotVigente(s)`, `VIGENCIA_MAX_MS` en
`index.html` ~línea 993). Además:
- `actualizarDesdeBackend()` ahora se repite cada hora (antes: solo al
  cargar) vía `setInterval`, y hay un tick ligero cada minuto
  (`refrescarIndicesVisibles()`) que recalcula vigencia/colores aunque el
  refresco de red esté fallando — así el índice pasa a gris en cuanto
  toca, no solo cuando alguien vuelve a pintar la pantalla.
- El header muestra un indicador de vigencia general
  (`#estadoVigenciaGlobal`) y cada panel de spot muestra el suyo
  (`#panelIndiceNota` / `#panelIndicePescaNota`).

**Simplificación consciente, no un gap oculto:** la vigencia es por
spot, no por campo — si un spot se actualiza pero solo le falta el
viento de esa hora concreta, ese spot entero cuenta como vigente (el
campo de viento en sí seguiría con lo último que hubo, no con `null`).
Ir a vigencia por campo sería un rediseño mayor de todo el pipeline de
render; no se ha hecho porque el bug real y crítico (mostrar un índice
con aspecto fiable calculado con datos de horas/días atrás) ya queda
cerrado con la vigencia por spot.

**Índice de pesca**: desde el 2026-10-08 es el índice v2 (ver "Índice de
pesca v2" más abajo): la puntuación de la mejor especie de temporada de la
pestaña en la hora actual. Hereda la vigencia por spot del punto anterior
(sin datos de la última hora, S/D).

## Fichas de especies y ventana de actividad (2026-10-07, aprobado por Mikel)

- **`assets/datos/especies.json`**: ficha versionada de cada especie para toda
  España y Portugal (nombres es/eu/gl/ca/pt, científico, hábitat, profundidad,
  presencia por región, freza por región, actividad, temperatura, alimentación,
  tallas mínimas y vedas por jurisdicción, cebos típicos) con **fuente por campo** (ids de la
  tabla `fuentes`, cada una con licencia y fecha) y la lista `pendiente` de lo
  que falta. `jurisdicciones` dice qué normativa está revisada y cuál no (UE,
  Estado, cada comunidad autónoma, Portugal, Azores, Madeira). Vive en
  `/assets/` porque esa carpeta ya es pública en la lista blanca (W2 de comun
  prohíbe meter `data/` en ella).
- **Regla de fuentes**: nunca inventar (null + nota); solo fuentes oficiales o
  abiertas no-NC. **FishBase es CC BY-NC y Costaviva es comercial**: no se añaden
  datos de FishBase; los que ya había en `ESPECIES*` de `index.html` siguen ahí
  marcados con `fuentePendiente` y listados en `fishbase_pendientes`, y en la
  ventana de actividad un rango de temperatura de FishBase **no puntúa**
  (`excluir_del_calculo`). Tampoco FAO (CC BY-NC-SA) ni contenido de apps
  competidoras (Fizk).
- **`assets/js/ventana-actividad.js`**: módulo ES puro (sin DOM ni red, con
  tests en `test/ventana-actividad.test.js`). Puntuación por hora con la
  escala logística v2 (`100·σ(Σ peso_lo × valor)`, ver "Índice de pesca v2"),
  con un motivo y su aporte en puntos por cada factor (luz con
  amanecer/anochecer calculados, marea, temperatura del agua, oleaje, viento,
  tendencia de presión ±1 hPa/3 h, turbidez). Los pesos están en el JSON
  (`reglas_por_defecto` + `reglas` por especie) con `criterio`/`fuente` y
  `tipo: heuristica_experta` cuando lo son. **La marea se escala con el rango
  local** (máx-mín en ±12 h del nivel del mar del propio spot frente a 2,5 m):
  en el Mediterráneo no cuenta. Mar > 2,5 m: aviso de ola peligrosa aparte,
  sin tope (ver "Ola peligrosa: aviso aparte"). Luna: peso 0.
- **UI**: tarjeta "Ventana de actividad por horas" del panel del spot
  (`pintarVentanaActividad` en `index.html`): selector de especie (las que
  tienen presencia en la región del spot, en temporada primero), Hoy/Mañana,
  tira de 24 horas, el porqué de la hora tocada, mejores ventanas, aviso de
  freza y talla mínima con enlace oficial. Los datos horarios se piden a
  Open-Meteo **desde el navegador** al abrir el panel (caché 1 h por spot, con
  el factor de oleaje de Gipuzkoa), sin tocar `/prevision`. Sin `on*=`: todo
  con `addEventListener`.
- **Mantenimiento**: la pasada de los jueves de la rutina del buscador de
  fuentes (`scripts/saldo/rutina-buscador-fuentes.txt`, sección "Fichas de
  especies" de `ROBOT_REGLAS.md`) sube cambios a `robot/especies-AAAA-MM-DD` y
  `robot-diseno-pr.yml` abre el PR. **Si cambias el .txt, hay que pegar el
  texto nuevo en la rutina de claude.ai/code/routines.**
- **Fuente única de especies (2026-10-08)**: las listas `ESPECIES`,
  `ESPECIES_MEDITERRANEO`, `ESPECIES_GOLFO_CADIZ` y `ESPECIES_CANARIAS` se
  retiraron de `index.html`, junto con la tarjeta "¿Qué esperamos pescar hoy?".
  Ahora todo lee `especies.json`:
  - **Índice de pesca** (`pintarIndicePesca` en `index.html`): desde el
    2026-10-08, índice v2 (sección propia más abajo). El ratio de especies con
    el agua en su rango × 70 + presión quedó retirado. El JSON se pide al cargar
    la página.
  - **Post de Instagram de los miércoles** (`scripts/marketing/especie-post.mjs`):
    región según la última zona de `rotacion-zonas.json` (por defecto Cantábrico;
    `REGION_POST` la fuerza), prioriza especies con temporada verificada, nunca
    una en veda, y el texto se compone con temporada + fuente, actividad,
    alimentación, cebos, freza y talla. Ya no publica las notas antiguas (algunas
    citaban FishBase).
  - **Vedas**: `vedas[].meses` + `regiones` en el JSON. El abadejo lleva la veda
    recreativa 1 ene–30 abr (Reg. (UE) 2025/202 según ICES), pendiente de
    verificar para 2026 (Reg. (UE) 2026/249): no aparece como de temporada, ni en
    el índice ni en los posts, y la ventana de actividad muestra "En veda" sin
    recomendar horas.
  - Lo que tenía la lista antigua y no tiene el JSON: la división costa/mar
    adentro (solo la usaba la tarjeta retirada) y las notas largas (sustituidas
    por campos con fuente). `diario.html` sigue con su propia `ESPECIES` (solo
    nombre + científico para el desplegable de capturas): es otra cosa y no se toca.
- **Modalidades de pesca (2026-10-08, pedido de Mikel)**: "debemos separar
  pesca de costa de pesca de embarcación o submarinismo; no se pesca lo mismo"
  y "no tiene sentido poner Mundaka y que me aparezca bonito". El panel del
  spot tiene tres pestañas accesibles (`role=tablist`, flechas/Inicio/Fin)
  encima del índice de pesca: **Desde costa**, **Embarcación** y
  **Submarina**. Abre la del tipo del punto propio (embarcación/buceo), si no
  la última elegida (`localStorage.va_modalidad`, solo comodidad), si no
  costa. La pestaña filtra el desplegable de especies de la ventana de
  actividad, las especies del índice de pesca, los cebos (submarina: sin
  cebos) y la normativa; el post de Instagram es de costa por defecto
  (`MODALIDAD_POST` lo cambia) y nunca saca una especie de mar adentro.
  - **Modalidad global en el mapa (2026-10-22, diseño aprobado por Mikel;
    sustituye a las pestañas de arriba)**: píldora 🪨 🚤 🤿
    (`#modalidadPildora`, `role=radiogroup`, flechas/Inicio/Fin, nombre un
    momento debajo al tocar) arriba a la izquierda del mapa, junto al zoom;
    se ve también con el ☰ plegado y con la ficha abierta en el móvil. Sin
    pregunta la primera vez (Desde costa); luego la última elegida
    (`va_modalidad`). Mikel quitó las pestañas de la ficha: la ficha solo
    dice cuál está puesta (`#modActual`). Un punto propio de
    embarcación/buceo cambia la modalidad global al abrirlo (sin guardarla).
    Único sitio que la cambia: `ponerModalidad()` en index.html, que emite
    `document` → `CustomEvent("modalidad", { detail: { modalidad } })` y deja
    `<html data-modalidad>` (para quien cargue después: la capa de la flota
    lo escucha). Capas: desde el 2026-11-07 la modalidad no enciende
    ninguna (antes Embarcación encendía las isóbatas y Submarina el tipo de
    fondo; ver "Al abrir la app, solo los spots"). Los spots fijos no
    tienen tipo costa/mar adentro: no se filtran. Tests:
    `test/modalidad-mapa.test.js` y `test/navegador/`.
  - Datos: `modalidades` por especie en `especies.json` (muchos-a-muchos:
    lubina en las tres, bonito solo embarcación; `aplica: null` = sin dato, no
    se muestra). Recupera la división costa/mar adentro que tenía la lista
    antigua de `index.html` (fuente `app_index_zona`), con matices (txitxarro y
    verdel también desde espigón). `reglas_por_modalidad`: costa = lo de
    siempre; embarcación = viento > 20 km/h y ola > 1 m restan, aviso para kayak
    (> 20 km/h o > 1,5 m) y para embarcación pequeña (> 30 km/h o > 2,5 m),
    con tope 35 / 15 **solo si lo supera el viento** (la ola solo avisa desde
    el 2026-10-08), marea peso 4; submarina = turbidez peso 20 (clara
    suma, turbia resta), mar en calma (óptimo < 0,5 m, > 1,5 m aviso de ola
    peligrosa, sin tope), lluvia
    de las 24 h previas y caudal alto del río del spot restan, y **de noche
    puntúa 0** (prohibida: RD 347/2011 art. 16.d, Portaria 14/2014 art. 8.3).
    En las modalidades distintas de costa, oleaje/viento/turbidez (y marea en
    submarina) los fija la modalidad, no la especie.
  - Normativa: `normativa_modalidades` con artículo, url y fecha (RD 347/2011,
    Gobierno Vasco, Portaria 14/2014 y FAQ DGRM 2026) y `pendiente` por
    jurisdicción; tarjeta "Normativa de esta modalidad" del panel.
  - Diario: la modalidad ya se guarda por salida (`salidas_pesca.tipo_salida`);
    solo se añadieron técnicas de submarina (espera/agachón/rececho) al
    desplegable de técnica (texto libre: sin migración).
  - La ventana pide además `precipitation` horaria a Open-Meteo (para la
    lluvia previa de la submarina). Tests: `test/modalidades.test.js` (en
    `tests.yml`).
- **25 especies más (2026-10-08, pedido de Mikel: "¿y el resto de especies?
  rodaballo, cabracho…")**: rodaballo, rémol, cabracho, rascacio, maragota,
  besugo, aligote, mero, gallo, raya, merluza, rape, chopa, mojarra, herrera,
  raspallón, oblada, sargo picudo, pez limón, bacoreta, atún rojo, llampuga,
  abade, anjova y pintarroja (53 en total). Tallas del RD 560/1995, Reg. (UE)
  2019/1241 y la tabla DGRM; nombres del anexo I del RD 347/2011, la DGRM y la
  guía de especies objetivo de la Generalitat (`gencat_guia_pr_2021`, licencia
  por confirmar). Presencia por región: la especie figura en la tabla de tallas
  de ese caladero, en la guía catalana (Mediterráneo) o tiene 20 o más
  registros de 2 o más conjuntos CC BY/CC0 en OBIS (`obis_cc_by`); los meses
  son heurísticos (residentes: todo el año). Normas: atún rojo solo captura y
  suelta (RD 46/2019 art. 7; Euskadi y Portugal lo prohíben) → veda todo el
  año, nunca de temporada; besugo, merluza y llampuga necesitan autorización
  (anexo II RD 347/2011); mero y rayas mosaica/bramante prohibidos en
  Portugal; el mero no sale en submarina hasta verificar cada comunidad.
  Datos de campo de Mikel en Bizkaia (`mikel_campo_bizkaia`, confianza
  media): rodaballo desde playa oct-dic, mejor con mareas
  vivas (coeficientes altos, no oleaje: la regla de coeficiente la pone el
  motor del índice); rayas y pintarroja desde costa nov-ene (Armintza); pargo
  (`bocinegro`), dorada y dentón en verano a unos 20 m y en invierno más
  profundo (`modalidades.embarcacion.profundidad_temporada`, consejo en la
  pestaña Embarcación con `consejoProfundidad`). La anjova entra en
  `@depredadores_costeros`.
- **Presencia por región: criterios A/B/C (2026-10-08)** (descritos en la
  fuente `obis_cc_by` del JSON). A: OBIS con 20 o más registros de 2 o más
  conjuntos CC BY/CC0. B: talla en la tabla oficial del caladero + al menos 1
  registro libre en OBIS. C: publicación regional (guía oficial, estudio CC BY,
  observación de Mikel) o un conjunto científico CC BY/CC0 con 20 o más
  registros. Con B se completaron especies antiguas (pargo/`bocinegro` en
  Cantábrico, Mediterráneo, Canarias, Portugal y Azores; dorada, salmonete,
  pulpo, lenguado…); maragota en Galicia (estudio IIM-CSIC, CC BY) y oblada
  en Canarias (CC0). **No se usan los rangos de FishBase ni de la Lista Roja
  de la UICN** aunque se pidan: sus condiciones prohíben el uso comercial.
  Pulpo en el Mediterráneo peninsular queda fuera a propósito: la pesca
  recreativa del pulpo en aguas exteriores del Mediterráneo andaluz está
  prohibida (Orden APA/973/2002, según la guía catalana; sin leer en el BOE).
- **Ojo, Open-Meteo**: la API gratuita es solo para uso no comercial; toda la
  app (no solo esto) la usa. Pendiente de decidir con Mikel (plan comercial de
  Open-Meteo o alternativa).

## Especies de Nueva Zelanda (2026-10-09, fase 2c de NZ; públicas en /en/species desde el 2026-10-11)

- 17 fichas en `especies.json` con `pais: "nz"` e id `nz-…` (nz-snapper,
  nz-kingfish…; el prefijo hace que cualquier fuga a una URL pública se vea
  en los tests de "oculto"). Nombres `en`/`mi` (y un `es` orientativo,
  `nombres_nota`), hábitat y profundidad con `valor_en`, presencia y freza
  **propias del hemisferio sur** por área de MPI (`regiones_nz`:
  nz_auckland_kermadec, nz_central, nz_challenger, nz_south_east,
  nz_kaikoura, nz_southland, nz_fiordland). Fuentes: MPI/Fisheries NZ (CC BY
  4.0: `mpi_popular_fish`, `fnz_plenary_2025`, documentos por especie) y un
  artículo CC BY de PMC (hāpuku). **Nunca FishBase ni Te Ara** (NC).
- La presencia es `heuristica_experta` (residentes, todo el año; la pota,
  enero-mayo): OBIS casi no tiene registros costeros de NZ con licencia libre
  (snapper: 3, uno mal identificado; consulta 2026-10-09). La temperatura,
  `rango: null` (no puntúa; el índice lo tolera). Cebos: `[]` con nota.
- Normativa: `talla_minima` con `valor_cm: null` y la URL de la página de MPI
  de cada área (jurisdicciones `NZ-AKE`…`NZ-FIO`); la ficha de la ventana de
  actividad enseña solo ese enlace, la app NZ Fishing Rules y el aviso de
  rāhui. Reglas sin cifras citadas de MPI (pāua sin botella; langostas con
  huevos o en muda) en `modalidades.*.normativa` con jurisdicción `NZ`.
- Región de PESCA: `regionPescaPorCoordenadas` (regiones.js) = la de siempre
  en España; en NZ, el área de MPI por coordenadas (`areaPescaNZ`, límites
  aproximados que coinciden con las 60 asignadas a mano). `VA.regionPorCoordenadas`
  (ventana-actividad.js, la que usan el mapa, el SEO y los scripts de
  especies) es ahora esa; `regiones.js` sigue dando "nueva_zelanda" para hora
  e idioma. `nz_*` cuentan como hemisferio sur (`usaDatosGenerales` false).
- Separación por país: `especiesDeTemporada`/`especiesParaModalidad` solo
  dan especies del país de la región (`paisEspecie`, `paisDeRegion`); una
  regla experta sin `regiones` solo aplica en España/Portugal.
- Desde el lanzamiento (2026-10-11): /especies (español) sigue solo con las
  de España (`especiesDePais(…, "es")`); las de NZ salen en inglés en
  `/en/species` (paginas-en.js). Tests: `test/nz-especies.test.js`.

## Tipo de fondo y orilla (2026-10-08, aprobado por Mikel)

Pedido de Mikel: saber el tipo de fondo de cada spot, sobre todo los primeros
~50 m desde la costa, usarlo **solo** desde costa y en submarina, y verlo como
capa del mapa al acercarse. Después pidió que la capa llegue "a mayor
profundidad, hasta donde tengamos": cubre plataforma y talud, no solo la
franja costera. Sin IA y sin coste.

- **Datos por spot** (`assets/datos/tipo-fondo.json`, ~30 KB, lo genera a mano
  `scripts/fondo/tipo-fondo.mjs`, Node sin dependencias; ver su cabecera):
  punto de costa más cercano al spot sobre `natural=coastline` de OSM; tipo de
  orilla a 50 m o menos de ese punto (`acantilado`, `roca`, `escollera`,
  `playa_arena`, `playa_cantos`, `playa` = playa de OSM sin superficie,
  `puerto`); fondo a 500 m y 1 km (fracciones de roca, arena, grava, fango,
  Posidonia, pradera, biogénico y `algas` = roca infralitoral) muestreando cada
  50 m EUSeaMap 2025 (EUNIS 2019, WFS de EMODnet) y las praderas de EMODnet;
  `cobertura` y `primer_dato_m` (a qué distancia de la orilla empieza el dato).
  Se re-ejecuta si cambian los spots (`--solo slug1,slug2` fusiona; `--punto
  "Nombre,lat,lon"` imprime un punto sin guardar). Overpass público: la
  principal (overpass-api.de) no respondía desde la nube el 2026-10-08; se usó
  la réplica `OVERPASS_URL=https://maps.mail.ru/osm/tools/overpass/api/interpreter`
  (da 504 a ratos: el script reintenta).
- **Licencias (verificadas el 2026-10-08)**:
  - OSM: "You are free to copy, distribute, transmit and adapt our data, as long
    as you credit OpenStreetMap and its contributors. If you alter or build upon
    our data, you may distribute the result only under the same license."
    (https://www.openstreetmap.org/copyright). `tipo-fondo.json` es base de
    datos derivada: queda bajo ODbL 1.0 (lo dice el propio JSON).
  - EUSeaMap 2025 (EMODnet Seabed Habitats): "Available under the Creative
    Commons Attribution (CC-BY) License v4.0 ... Credit: Licensed under CC-BY 4.0
    from the European Marine Observation and Data Network (EMODnet) Seabed
    Habitats initiative (https://emodnet.ec.europa.eu/en/seabed-habitats), funded
    by the European Commission." (metadatos ICES/EMODnet 4c810e39... y
    cec07b5e...). Praderas (Seagrass EOV 2025): el subconjunto europeo es CC BY
    4.0 (el del Caribe es CC BY-NC: no se usa).
  - EMODnet Geology (sustrato multiescala, Folk): "Creative Commons BY 4.0"
    (metadatos europe-geology.eu). No se pide directamente: EUSeaMap ya lo
    integra.
  - MITECO Ecocartografías (1:1 000-1:5 000, roca/arena/Posidonia): el aviso
    legal de MITECO permite reutilizar "sin necesidad de autorización expresa
    ... siempre que se cite la fuente" (Ley 37/2007), pero solo hay KMZ por
    provincia (Mediterráneo, Andalucía, Baleares, Canarias; nada del
    Cantábrico) y no se encontró un WMS verificable (wms.mapama.gob.es no
    respondía con TLS válido desde la nube). **No integrado**; candidato para
    el detalle de Posidonia en el Mediterráneo.
- **Calidad cerca de la orilla**: EUSeaMap es un modelo de escala amplia
  (celdas de ~100 m junto a la costa); los primeros 50-100 m casi nunca
  están resueltos (`primer_dato_m` típico 50-300 m) y en puertos y estuarios
  puede no haber dato. Para la orilla manda OSM. Orientativo, nunca para
  navegar.
- **Índice** (`especies.json`, 5 reglas nuevas al principio de
  `reglas_expertas.reglas`, todas `por_validar`, confianza 0,5-0,55, nunca en
  embarcación): `orilla_roca_espuma` (costa, orilla de acantilado/roca/escollera:
  lubina, sargo, sargo picudo, maragota, pulpo, congrio, cabracho, rascacio;
  la mitad con mar plana, entera de 1,5 a 2,5 m y se apaga hasta 0 a 3 m
con `efecto.atenua`: con mar grande se apartan), `orilla_playa_arena` (costa,
  playa: rodaballo, lenguado, raya; `mikel_campo_bizkaia`),
  `dorada_arena_con_roca` (costa y submarina, arena ≥ 30 % y roca ≥ 10 %),
  `fondo_roca_submarina` (submarina, roca ≥ 35 %, graduada) y `posidonia_cerca`
  (Mediterráneo y Baleares, costa y submarina, Posidonia ≥ 15 %: sepia, dorada,
  salema/salpa). Variables de contexto nuevas: `orilla_tipo`, `fondo_roca`,
  `fondo_arena`, `fondo_fango`, `fondo_grava`, `posidonia`, `algas`
  (`contexto.fondo` de `calcularVentana`; en embarcación el motor las pone a
  null aunque lleguen). Fuentes nuevas: `cheminee_2021_nurseries` y
  `marco_mendez_2016_salpa` (CC BY 4.0), `emodnet_euseamap_2025`, `osm_orilla`.
- **Ficha del spot**: línea `panelFondo` bajo las coordenadas, "Fondo: roca y
  arena · orilla de acantilado" (`textoFondo`, sin números). Punto propio: el
  dato del spot fijo a 1,5 km o menos; si no hay, se pregunta en vivo a
  EMODnet el sustrato del propio punto (GetFeatureInfo, sin orilla).
- **Capa "Tipo de fondo"** ("Tipo de fondo" en el selector del botón único
  "Fondo", ver "Botón único Fondo" en la sección de Batimetría): WMS `eusm_subs_group` de EMODnet Seabed Habitats (el
  grupo cambia solo de simplificación según la escala: costa, plataforma y
  talud), opacidad 0,6, desde zoom 7, leyenda propia (roca, arena, grava,
  fango, Posidonia, sin clasificar) y atribución CC BY. La CSP ya admite
  `https:` en img-src y connect-src: no hubo que tocarla.
- Tests: `test/tipo-fondo.test.js` (en `tests.yml`).

## Índice de pesca v2: escala logística y reglas expertas (2026-10-08, aprobado por Mikel)

**Fórmula** (`assets/js/ventana-actividad.js`, `INDICE_VERSION =
"v2-logistica-2026-10-08"`): `P = 100·σ(b0 + Σ peso_lo·f)`, `f ∈ [-1, 1]`,
`b0 = 0` (`especies.json.indice`). Los pesos están en log-odds (`peso_lo` =
puntos antiguos / 25; cerca de 50 un factor aporta casi lo mismo que antes:
los tests comparan con la v1 y no se mueve más de 8 puntos). El porqué sigue
en puntos: `P - 50` se reparte en proporción al log-odds de cada factor
(`repartirAportes`), así que 50 + la suma de los aportes da la puntuación.
Temperatura del agua: gaussiana alrededor del centro del rango (σ = media
anchura; +1 en el centro, ~+0,2 en los bordes, tiende a -1). Rangos solo de
FishBase siguen sin puntuar.

**Filtros fuera de la fórmula**: veda (la especie no entra), freza (aviso
"si lo pescas, devuélvelo", nunca suma), tope por viento en embarcación
(kayak 35 / embarcación pequeña 15; se aplica al final y sale como un motivo
"tope de seguridad"), submarina de noche = 0, datos caducados = S/D
(`spotVigente`).

**Ola peligrosa: aviso aparte, sin tope (decisión de Mikel, 2026-10-08).**
Antes la altura de ola recortaba la nota ("tope de seguridad (mar de 2,5-3 m,
peligrosa desde costa: máximo 20)"). Ahora la nota se calcula sin ese tope (el
factor de oleaje sigue puntuando como siempre) y el resultado lleva
`avisoOla` (`avisoOlaPeligrosa` en `ventana-actividad.js`): "⚠️ Ola peligrosa
desde costa (2,5-3 m): extrema la precaución". **No es un motivo con
flecha**: se pinta como nota aparte con la clase `.aviso-ola` de
`costaviva.css` (tokens `--peligro-*`). Umbral = `oleaje.max_seguro_m` de la
modalidad, estrictamente por encima: costa 2,5 m ("desde costa"), embarcación
2,5 m ("para salir en embarcación de recreo"), submarina 1,5 m ("para
bucear"); `tope_si_peligrosa` desapareció del JSON. Dónde sale: índice del
spot (encima de los motivos), ventana (franja con las horas con aviso, el
detalle de la hora y "⚠️ ola peligrosa" en las mejores ventanas), diario
(`indice_factores.aviso_ola`) y piezas de Instagram (`resumenDelDia().avisoOla`,
en la plantilla y en el texto del post y del reel). En embarcación, los
avisos de kayak / embarcación pequeña siguen saliendo también por ola, pero su
tope solo lo pone el viento. Desde costa, en los depredadores costeros el
factor de oleaje lo sustituyen las reglas de mar plana/poca/movida (hasta
2,5 m); por encima, `mar_grande_depredadores` ("mar demasiado grande: se
apartan de la orilla", `tipo: cientifica`, Bacheler 2019, Udyawer 2013 y la
flota de lubina 2022; casi 0 justo por encima de 2,5 m y en línea recta hasta
-1,6 log-odds a 4 m) cierra el hueco que dejó quitar el tope, y "mar algo
movida" se apaga entre 2,2 y 2,5 m: la nota baja sin escalones (test de
continuidad de 2,0 a 4,0 m, pasos de 0,1, ninguno de más de 8 puntos). Dorada
de la captura de prueba (Bakio): 78 / 72 / 70 / 57 / 34 a 2,0 / 2,5 / 2,6 /
3,1 / 4,0 m (con tope daba 72 a 3,1 m). En embarcación y submarina ninguna
regla sustituye al oleaje, así que no hay hueco (un test lo vigila).

**Índice del spot** (`indiceSpot`): la mejor especie de temporada (sin vedas)
de la pestaña en la hora actual, con su nombre y su porqué; es exactamente la
puntuación de la ventana de esa especie. Sustituye al antiguo "ratio de
especies con agua en rango × 70 + presión" (que daba 85-95 casi siempre en el
Cantábrico en otoño; el v2 da ~70 con un día normal).

**Fiabilidad** (`fiabilidad`): ★ solo criterio experto (lo normal hoy); ★★ si
más de la mitad del log-odds viene de factores con mecanismo científico u
oficial citado (regla `tipo: cientifica/oficial` o rango de temperatura
verificado con fuente propia); ★★★ validado con el diario y ★★★★ temporada
confirmada con desembarcos, marcados a mano en
`validacion_fiabilidad.por_combinacion["especie|modalidad|region"]`. Rebajas:
previsión a más de 48 h (-1), menos del 60 % del peso con dato (-1), modelo y
no medido (-0,5); nunca baja de ★, pero las rebajas se dicen en el texto. **El usuario no ve
la fiabilidad** (decisión de Mikel, 2026-10-08): se calcula, se guarda en
`indice_factores` y solo sale en el desplegable "Detalle (admin)".

**Datos**: la ventana y el índice piden a `/meteo/forecast` 5 días hacia
atrás (`past_days=5`, para tendencias y retardos de las reglas) y la dirección
del viento; una sola petición compartida por índice y ventana (la caché por
spot guarda la promesa).

### Reglas expertas (`reglas_expertas` en `especies.json`)

Conocimiento local convertido en datos; el motor genérico
(`assets/js/reglas-expertas.js`) las aplica sin tocar código. Cada regla suma
`efecto.logodds × intensidad × confianza` como un factor más, con su texto.
**Cada variable cuenta una sola vez por hora** (feedback de Mikel en la
preview: salían "+ mar algo movida" y "− mar de 2-2,5 m" a la vez): cada regla
declara su `variable`; si es la de un factor base, lo sustituye
(`sustituye`), y las reglas de una misma variable tienen condiciones
excluyentes (las de presión: 6 h si cae ahora, 24 h solo si las últimas 6 h
están quietas, subida tras el frente). El aviso de ola peligrosa va aparte y
sale aunque el factor esté sustituido. Un test recorre especies,
modalidades y escenarios y falla si una variable puntúa dos veces.
**Presentación (decisión de Mikel, 2026-10-08)**: la nota y una lista de
motivos, cada uno con una flecha por dirección y peso (▲▲ / ▲ / ▼ / ▼▼, el
doble desde 6 puntos) y el concepto en lenguaje llano, ordenados por impacto.
Para el usuario, ningún número por factor (ni en tooltip) ni etiqueta de
fuente ("regla de Mikel", "por validar"...).
**Solo motivos con flecha y avisos útiles (Mikel, 2026-10-08)**: lo neutro
(aporte 0, antes con "·": "pleno día", "marea casi nula: no cuenta", "agua a
20 °C (rango pendiente de fuente abierta: no cuenta)"), lo interno y la
fiabilidad van solo al "Detalle (admin)". El filtro es `paraUsuario`
(`ventana-actividad.js`, regex `TEXTO_INTERNO`), y lo usan la ficha, la
ventana, las mejores ventanas, el diario (misma regex en línea) y los posts
(`motivosDestacados`). Avisos útiles = notas `legal` (submarina) y
`seguridad` (kayak / embarcación pequeña), con la clase `.aviso-nota`; el de
ola peligrosa va en `avisoOla`. También para admin: "Técnicas habituales
(práctica, sin fuente citable)", "Talla mínima: sin dato verificado" y
"Pendiente de revisar" de la normativa. Un test de `indice-pesca-v2` falla
si la salida de usuario tiene "·", "pendiente", "no cuenta" o "fuente". La presentación es igual en la ventana, el índice
del spot y la línea del diario. El admin (`window.esAdminCostaviva`,
cosmético) tiene un desplegable "Detalle (admin)" con puntos, fuente, estado,
confianza y la fiabilidad; la tabla de `admin.html` sigue listando las reglas.
Hoy hay 18 reglas (más las de fondo y orilla y `mar_grande_depredadores`,
ver arriba): 11 de Mikel (fuente `mikel_experiencia_local`, tipo
`heuristica_experta_local`, estado `por_validar`; los umbrales son la
traducción de Claude de lo que contó Mikel; y 2 que completan la escala de
ola de los depredadores costeros con la heurística que ya tenía la app,
`mar_poca_` 0,5-1 m y `mar_plana_` < 0,5 m; y 5 científicas, `tipo:
cientifica`, del top 10 de evidencia que aprobó Mikel, ver más abajo):
1. Presión bajando en 6 h (graduada, de -1 a -4 hPa) y en 24 h (≤ -4 hPa):
   suma a los depredadores costeros (`@depredadores_costeros`: lubina, sargo,
   dorada, corvina, dentón, palometa, bicuda, medregal, urta); subiendo tras
   el frente, resta un poco. Sustituyen a la tendencia de 3 h por defecto en
   esas especies (`sustituye: ["presion"]`).
2. Mar algo movida (1-2,5 m) desde costa: suma a esos depredadores y
   sustituye al factor de oleaje (con las dos reglas de escala de arriba);
   por encima de 2,5 m sale el aviso de ola peligrosa (sin tope).
3. Río crecido (caudal "alto", `assets/js/caudal-nivel.js`) a ≤ 3 km de la
   desembocadura: suma a la lubina y resta al resto (salvo la lisa). Río del
   spot = `spotCosta` de `assets/datos/rios.json` (`rioDeSpot`); spot sin río
   asociado o río sin caudal real (los vascos) = sin dato, no aplica.
4. Levante en el Cantábrico (al menos media ventana de 6 h con viento del
   sector 33,75°-146,25° = NE..SE, y 8 km/h o más de media): resta.
5. Bonito (embarcación, Cantábrico, junio-septiembre): al menos el 25 % de
   las horas de hace 5 a hace 1 día con viento WSW-NW de 25 km/h o más suma
   un poco (confianza 0,3), **solo si el viento ya ha calmado** (media de
   las últimas 12 h < 20 km/h; evidencia: la mar agitada baja las capturas).
6. Congrio con luna llena (`congrio_luna_llena`, observación de campo de
   Mikel): de noche, con la luna iluminada al 80 % o más, resta (más cuanto
   más llena; costa y embarcación).
7. Mareas vivas (`coeficientes_altos`, coeficiente ≥ 90, solo desde costa,
   nunca en embarcación): suma a todas las especies; refuerzo
   `rodaballo_mareas_vivas_otono` para el rodaballo de playa de octubre a
   diciembre (Bakio). Es la amplitud de la marea, no el oleaje. El
   rodaballo entró como especie 29 con solo lo que contó Mikel (Cantábrico,
   costa, octubre-diciembre); talla, nombres y demás, pendientes de fuente.

**Evidencia científica aprobada (2026-10-08)**: de
`datos-robots/evidencia/EVIDENCIA_FACTORES.md` y
`especies.json → propuestas_evidencia`, Mikel aprobó el top 10 (más la mitad
de peso de la presión por defecto). Activo: `rio_crecido_cefalopodos`
(-1,0; pulpo, sepia y calamar salen de la regla general del río, y también
la dorada), `lluvia_fuerte_pulpo`, `enfriamiento_brusco_agua`,
`bonito_mar_agitada_previa`, `lubina_noche_invierno`; confianza de las 3 de
presión 0,4/0,35/0,3 y `reglas_por_defecto.presion.peso_lo` 0,12; bonito
16-18 °C y pulpo 16-21 °C. Lo activado queda anotado en
`propuestas_evidencia.activadas`; el resto (lisa, levante a 0,5, luna del
calamar y del congrio en cuartos, sepia) sigue sin activar.

La página de admin (`admin.html`) lista las reglas con su ámbito,
condiciones, efecto, fuente, estado y cualquier error de forma.

### Cómo añadir una regla experta

1. Añade un objeto a `reglas_expertas.reglas` de `assets/datos/especies.json`
   (el formato completo está en `reglas_expertas.formato` del propio JSON):
   `id` único, `nombre`, `texto` (lo que verá el usuario), `fuente` (un id de
   `fuentes`; si es nueva, añádela con `licencia` y `fecha_consulta`), `tipo`,
   `confianza` (0-1), `estado: "por_validar"`, `validacion`, `ambito`
   (regiones, modalidades, especies o `@grupo`, especies_excluidas, meses),
   `condiciones` (todas deben cumplirse), `efecto.logodds` (±2 como mucho;
   0,4 ≈ 10 puntos; `escala` lo gradúa y `atenua: { var, de, a }` lo apaga de
   forma continua, 1 en `a` y 0 en `de`), `variable` (la que puntúa; `nombre@etiqueta` si mira
   otra ventana de tiempo) y, si es la de un factor base, `sustituye`. Dos
   reglas de la misma variable deben ser excluyentes.
2. Condiciones: `{ "var": "presion", "agregado": "delta", "desde_h": -6,
   "hasta_h": 0, "op": "<=", "valor": -1 }`. Variables horarias: ola, viento,
   viento_dir, presion, temp_agua, lluvia, nivel_mar; de contexto:
   caudal_rio, rio_desembocadura_km, turbidez, mes, hora_local, luz,
   luna (fracción iluminada 0-1, `iluminacionLunar`) y coeficiente_marea
   (20-120, `coeficienteMareaAstronomico`, ajustado a los coeficientes
   reales de CALIBRACION.jsonl). Las dos se calculan en el motor, sin red.
   Y de batimetría (EMODnet, ver "Batimetría"): profundidad, prof_max_5km y
   dist_fondo_10_30m_km. Y de 〰 Frentes (solo hoy; ver "〰 Frentes en el
   índice"): frente_km, frente_clorofila_km, clorofila_nivel y corriente_ms.
   Agregados: media, min, max, suma, delta, fraccion (con `cumple`).
   Operadores: `<`, `<=`, `>`, `>=`, `==`, `!=`, `en`, `entre`, `sector`.
   Ventanas hacia atrás de hasta 5 días (120 h): es lo que trae la serie.
3. Sin dato (menos del 60 % de horas, río desconocido...) la regla no
   aplica: nunca se inventa.
4. `node --test test/indice-pesca-v2.test.js` valida la forma de todas las
   reglas (`validarRegla`); añade un test con un caso real si la regla es
   nueva. Para retirarla sin borrarla: `estado: "retirada"`.
5. La calibración con el diario es automática desde el 2026-10-09 (ver
   "Aprendizaje autónomo del índice"): una regla nueva y dudosa entra mejor
   como retador en `aprendizaje/retadores/` (en la sombra) que directamente.

### Fase 0: condiciones de las salidas del diario por su fecha

`assets/js/condiciones-salida.js` (puro, con tests). Una entrada retroactiva
guardaba datos de HOY en cuatro casos: sin hora de inicio usaba la hora de
ahora (y la serie de mar de ±8 días sí la contiene), la boya de embarcación
era la de ahora, `/luna` siempre es la de hoy y 23:40 caía en las 00 del
mismo día. Ahora la hora sale siempre de la fecha (mediodía si no hay hora,
marcado `hora_estimada`), boya y `/luna` solo para salidas de hoy (si no, luna
calculada para la fecha), y fuera del alcance de Open-Meteo (más de 90 días
atrás o más de 15 adelante) las condiciones quedan a null con
`condiciones_estado` (`sin_dato_fecha_antigua`, `sin_prevision_fecha_lejana`).
Las ventanas (atmósfera de fecha-5 a fecha+1; mar ±8 días) caben en el proxy
(≤ 31 días). Cuando exista el histórico ERA5 de la rama de fuentes gratuitas,
el modo "antigua" podrá usarlo. Además se rellenan `presion_tendencia` y
`viento_dir`, que nunca se guardaban.

Cada salida guarda el índice v2 a su hora (`indice_version`,
`indice_puntuacion`, `indice_especie`, `indice_factores` con cada factor y
regla, la fiabilidad y el ranking de especies) para calibrar.
**Migración `20261008120000_indice_pesca_salida.sql`: aplicada en producción** (confirmado el 2026-10-09). `guardarSalida` sigue reintentando sin esas columnas si PostgREST responde PGRST204 (inofensivo).

## Aprendizaje autónomo del índice (2026-10-09, pedido de Mikel)

Mikel: que los algoritmos aprendan solos de los resultados, propongan ideas,
afinen lo conocido y solo le pregunten sí/no una vez por semana ("meros
opinadores de las ideas, frente a generadores netos"). Contrato común de las
4 apps: `Mikel1972/comun`, `estandares/aprendizaje.md` (aquí se cumple tal
cual: `aprendizaje/senales.json`, `propuestas.json` como LISTA con `id`
estable sin fecha, `decisiones.json` con `propuesta_id`, `RESUMEN.md`). Mikel
decide en el Issue semanal de comun; `registrar-decisiones.yml` de comun (o
su rutina, o una sesión) copia cada sí/no a `aprendizaje/decisiones.json`.

**Piezas (todas sin IA salvo la rutina, que va contra el plan):**
- `scripts/aprendizaje/` (puro salvo `datos.mjs`; tests en
  `test/aprendizaje.test.js`, en tests.yml):
  - `casos.mjs`: salidas terminadas del diario → casos (índice guardado en
    `indice_factores`, ¿se pescó algo?, qué especies). Fuera cuentas de
    prueba, salidas en curso y condiciones `error`/antiguas.
  - `rejugar.mjs`: rehace el índice de un caso. Con la serie de su día
    (Open-Meteo con `OPEN_METEO_API_KEY`; sin key no se pide nada, el plan
    gratis es no comercial) pasa por `indiceSpot()` con el especies.json que
    sea; sin serie, rejuega los términos guardados (multiplicar el término de
    una regla = cambiar su confianza: un test lo comprueba contra el motor).
    Retadores: `aplicarRetador()` (ops `anadir_regla`, `modificar_regla`,
    `retirar_regla`, `peso_defecto`, `b0`, `anadir_fuente`; nunca cambia el
    signo, nunca reglas `oficial`, vedas, tallas ni seguridad; fuentes NC
    rechazadas; `validarRegla` a todo lo tocado).
  - `metricas.mjs`: Brier (y habilidad frente a la tasa media), log-loss,
    AUC, calibración por tramos de 20 puntos, ECE, bootstrap emparejado, PSI.
  - `ajuste.mjs`: `P = σ(b0 + Σ m_u·L_u)` con prior normal m_u ~ N(1, 0,25²)
    (encogimiento hacia el criterio experto), Newton + Laplace (± sd).
  - `deriva.mjs`: frescura de fuentes (git log de datos-robots y última fila
    de presion_historico, turbidez_historico, oleaje_camara_lecturas),
    sesgo modelo/boya por semana (de `espuma.jsonl`; el primer día ya avisó:
    Bilbao II −22 %), error de calibración de cámaras frente a la semana
    anterior, **panel fijo de 3024 escenarios** (7 regiones × 4 meses × 3
    olas × 3 vientos × 2 presiones × día/noche × 3 modalidades: si un cambio
    de pesos lo mueve, se ve) y PSI del índice en 9 spots vigía (48 h, 2
    llamadas a Open-Meteo con key) y en las salidas de la semana.
  - `senales.mjs`: reglas que nunca se activan en su ámbito, especialización
    por región, estacionalidad de las observaciones abiertas (GBIF CC0/CC BY,
    corregida por el esfuerzo de cada mes) y **aprendizaje activo**: qué
    fotogramas de cámara etiquetar primero (`datos-robots/aprendizaje/
    etiquetar.json`: fuera del rango calibrado o cámara/modelo discrepan).
  - `propuestas.mjs`: contrato y barandillas de comun (no insistir con lo
    rechazado salvo evidencia ×2, diciéndolo; máximo 5 nuevas por semana por
    impacto; tasa por tipo (sí+1)/(decididas+2)).
  - `especies-texto.mjs`: cambia `confianza` en el TEXTO de especies.json
    (sangría de 1 espacio, no se reescribe) y guarda `confianza_experta` la
    primera vez (el ancla).
  - `semanal.mjs`: la pasada completa; `probar-retador.mjs`: banco de
    pruebas público (sin datos privados) para la rutina.
- `.github/workflows/aprendizaje-semanal.yml`: lunes 04:41 UTC, lo lanza
  pg_cron (`20261009140000_programador_aprendizaje.sql`, **SIN APLICAR**; el
  `schedule:` queda de respaldo, trampa 15). Service_role solo GET. Falla en
  rojo sin el secret. **Sin caché de Actions** (la leerían las PR de forks:
  fecha + lugar de una salida es dato personal). Segundo trabajo: al subir
  una rama `robot/aprendizaje-*` con retadores, los evalúa con los datos del
  diario ejecutando el código de **main** (de la rama solo lee JSON) y deja
  `aprendizaje/evaluacion-retadores.json` en la rama.
- Rutina del plan **"Costaviva - Investigador semanal"**
  (`scripts/saldo/rutina-investigador-semanal.txt`, cloud, repo Costaviva,
  sin conectores; sugerido `CRON_TZ=Europe/Madrid 47 8 * * 1`, después del
  workflow): lee decisiones, señales, backtest y evidencias; propone reglas,
  factores, especies y fuentes con fuente citable; **cada idea va como
  retador y pasa por `probar-retador.mjs` antes de proponerse**; escribe en
  `propuestas.json` (siempre `requiere_si: true`) en una rama
  `robot/aprendizaje-AAAA-MM-DD` (`robot-diseno-pr.yml` abre la PR). Nunca
  activa nada. **Pendiente (Mikel): crearla en claude.ai/code/routines.**

**Privacidad (repo público, `privacidad.mjs`):** solo agregados de 5
usuarios distintos o más, o solo del dueño (tabla `administradores`); nunca
ids, fechas, horas, spots ni coordenadas de una salida. `comprobarPublicable`
revisa cada fichero antes de escribir (uuid, email, lat/lon) y aborta.
`admin.html` enseña la calibración (`assets/datos/aprendizaje-indice.json`),
una columna "Lo que dicen los datos" por regla (n, peso ×m ± sd, ayuda o
estorba, valor experto si se ajustó) y, **solo en el navegador del admin**,
sus 5 salidas donde el índice más falló, para que anote qué pasó.

**Qué se aplica solo y qué no (barreras, `aprendizaje/config.json`):**
- Solo la `confianza` de reglas expertas. Cada semana ±20 % como mucho,
  nunca fuera de ±50 % de `confianza_experta`, entre 0,05 y 1, nunca cambia
  el signo (si los datos piden darle la vuelta o m ≤ 0,3 → propuesta de
  retirarla). Evidencia: ≥ 80 salidas (≥ 15 con y sin pesca), ≥ 30 con la
  regla activa y de **≥ 5 personas** (comun L4: nunca una sola, tampoco
  Mikel solo), y el dato se aleja del prior más que su sd.
- Validación fuera de muestra: se ajusta con el 70 % más antiguo y en el
  30 % más reciente el log-loss baja ≥ 0,002, el Brier no sube y el AUC no
  cae > 0,01. Panel de referencia: ≤ 3 puntos de media y ≤ 10 en cualquier
  escenario. Máximo 3 cambios por semana. Nunca tipo `oficial` ni reglas con
  `bloqueo_auto: true`.
- El workflow corre los tests de tests.yml con el cambio; si pasan, abre la
  PR `aprendizaje/auto-AAAA-MM-DD` y la fusiona él (squash). Si algo falla
  (tests, abrir o fusionar la PR) o `auto_aplicar` es false o hay pausa
  (`AUTOMATION_PAUSED`, `ROBOT_PAUSADO`), el cambio queda como propuesta con
  `requiere_si: true`. Ojo: comun clasifica los `peso` como "necesita sí";
  aquí el ajuste automático es la excepción acotada que pidió Mikel y que
  comun recoge en "Parámetros autoajustables... solo cuando haya volumen".
  Si Mikel prefiere preguntarlo todo: `"auto_aplicar": false`.
- Un "no" de Mikel a un cambio aplicado: el lunes siguiente vuelve a
  `confianza_experta` (aplicado solo) y la regla queda bloqueada.
- Pesos base, b0 (calibración global), retirar, partir por región, temporada
  nueva, promover un retador: siempre propuesta.

**Frentes, clorofila y corrientes en la sombra (2026-10-09, Mikel: "hay que
validar para todas las artes y especies").** `scripts/aprendizaje/frentes-sombra.mjs`:
para cada salida, la capa 〰 Frentes de SU día (`datos.mjs`
`leerHistoricoFrentes`, bucket público, una petición por fecha, tope 200)
da 9 rasgos binarios: frente de clorofila / térmico / los dos / convergencia
/ frente con convergencia a ≤ R km (R = 10 km costa y submarina, 20 km
embarcación: elección de Claude), clorofila baja / moderada / alta y
corriente fuerte (≥ 0,25 m/s, ~medio nudo). Para CADA modalidad del diario
(costa, embarcación, submarina; la técnica —spinning, curricán, fondo...—
solo está en `capturas.tecnica`, sin salidas "sin captura" por técnica, así
que no se puede evaluar sin sesgo) × CADA especie de especies.json (las
salidas donde la especie estaba en el ranking del índice o se pescó) ×
rasgo, ajusta y ~ σ(logit(índice de esa especie) + a + β·x) con β ~ N(0,
0,5²): **sin signo supuesto** (un bloom puede restar). Barreras: las de
`config.json → ajuste` (80 salidas, 15 con y 15 sin captura, 30 con y 30 sin
el rasgo, 5 personas o más con el rasgo, k ≥ 5 para publicar) + `frentes`
(|β| ≥ 3 desviaciones: hay ~1.400 combinaciones y con 2 saldrían falsos
positivos por azar; mejora del log-loss ≥ 0,002 en el 30 % más reciente con
el mismo signo). Lo que supera todo va a `propuestas.json` (siempre
`requiere_si`, tipo `regla`); el resto se queda acumulando y RESUMEN.md lo
dice. Público: `datos-robots/aprendizaje/frentes-sombra.json` (solo
agregados; sin motivos con cifras si hay menos de 5 personas). Hipótesis
previas por grupo, **solo documentadas, nunca activadas**:
`aprendizaje/frentes-hipotesis.json` (bonito del norte juvenil: sin relación
consistente con frentes térmicos y quizá sí con los de clorofila en
agosto-septiembre, Sagarminaga y Arrizabalaga 2014, DSR II 107:54-63, DOI
10.1016/j.dsr2.2013.11.006, repositorio con licencia NC: solo se cita).
Activar una combinación aceptada = una regla en especies.json con las
variables de contexto de frentes (ya existen, ver "〰 Frentes en el índice").
La copia diaria empezó el 2026-10-09; las salidas anteriores tienen capa
cuando se lanza el histórico hacia atrás (`parte=historico_frentes`, ver abajo).

**Campeón/retadores:** `aprendizaje/retadores/*.json` (estado `sombra`) se
calculan cada lunes sobre los mismos casos y se apuntan en
`datos-robots/aprendizaje/historial.jsonl` (no se enseñan a nadie). Con ≥ 4
semanas, ≥ 3 victorias de las últimas 4 y probabilidad de mejora ≥ 0,9 se
propone activarlo. Más un retador interno "ajuste-libre" (sin barreras) como
referencia. Sembrados el 2026-10-09 con lo no activado de
`propuestas_evidencia`: levante a 0,5, lisa con río crecido, calamar con luna
llena. Activar uno aceptado: moverlo a especies.json y poner el retador en
`promovido`.

**Estado a 2026-10-09:** la migración `20261008120000_indice_pesca_salida.sql`
está aplicada, así que cada salida nueva del diario guarda `indice_factores`
y entra en el banco de pruebas; con `OPEN_METEO_API_KEY` también se
recalculan las antiguas a partir de lugar, fecha y hora. Los ficheros de
`aprendizaje/` y `datos-robots/aprendizaje/` del repo salen de una pasada
local sin Supabase (`senales.json` en `error` hasta la primera ejecución del
workflow). Ideas no hechas: `ideas` de `aprendizaje/config.json` (salen en
RESUMEN.md).

## 〰 Frentes en el índice y borde de borrasca (2026-10-09, pedido de Mikel; PR pendiente de su sí)

Mikel quería frentes, clorofila y corriente en el índice "sin saber cómo
ponderarlo". Plan acordado (gasto 0, sin IA ni APIs de pago): **priors
pequeños con fuente citada que el aprendizaje ajusta solo**, y un histórico
hacia atrás para que haya datos desde el primer lunes.

**Reglas** (`especies.json → reglas_expertas.reglas`, todas `por_validar`,
`tipo: cientifica`, **confianza 0,4** = la mínima de las reglas con fuente
bibliográfica, `retirar_si_nulo: true`; ▲/▼ suaves: ~3 puntos cerca de 50,
como mucho ~4,5 con la confianza al +50 % que permite el ajuste):
- `frente_cerca_tunidos` (+0,3 × 0,4): atún rojo y bacoreta, embarcación,
  frente de clorofila o térmico a ≤ 10 km entero, se apaga hasta 20 km.
  Royer et al. 2004 (MEPS 269:249-263, DOI 10.3354/meps269249), Belkin 2021
  (Remote Sensing 13:883, DOI 10.3390/rs13050883, CC BY), Fiedler y Bernard
  1987 (DOI 10.1016/0278-4343(87)90003-3). "borde de aguas cerca: favorece a
  los peces de paso".
- `frente_clorofila_bonito` (+0,3 × 0,4): bonito del norte, embarcación,
  **solo agosto-septiembre y solo borde de clorofila** (Sagarminaga y
  Arrizabalaga 2014, DOI 10.1016/j.dsr2.2013.11.006: con los térmicos no hay
  relación consistente). "borde de aguas verdes y azules cerca: puede juntar
  al bonito".
- `clorofila_alta_submarina` (-0,3 × 0,4): submarina, todas las especies,
  clorofila alta (≥ 2 mg/m³) en la celda fiable más cercana a ≤ 15 km. Morel
  1988 (DOI 10.1029/JC093iC09p10749) y Utne-Palm 2002 (DOI
  10.1080/10236240290025644). "agua muy verde (floración): poca visibilidad
  bajo el agua".
- `corriente_fuerte_fondo` (-0,3 × 0,4): embarcación, especies de fondo
  (faneca, congrio, besugo, gallo, rape...), corriente media del día sin marea
  ≥ 0,5 m/s (~1 nudo; en el Cantábrico casi nunca). Stoner 2004. "corriente
  fuerte: cuesta pescar a fondo".
- **Descartadas por falta de fuente (siguen solo en la sombra)**: frente →
  caballa, jurel, lubina en superficie (hipótesis del texto de Mikel, sin
  estudio abierto); clorofila alta → spinning desde costa (el índice no sabe
  la técnica y en la franja de 5 km no hay clorofila fiable); convergencia
  (D'Asaro 2018 mide lo que flota, no peces); corriente desde costa (manda la
  marea, el modelo pierde detalle). Las fuentes de Crossref se comprobaron; los
  PDF de MDPI e Inter-Research no se pudieron abrir desde la sesión (bloqueo
  anti-robot): `leido` lo dice.

**Regla de Mikel `borde_borrasca_tunidos`** ("para los túnidos, los bordes de
las borrascas son interesantes"): `heuristica_experta_local`, confianza 0,6
(la habitual de sus reglas), +0,35 (▲, ~5 puntos), embarcación, bonito del
norte, atún rojo y bacoreta, `variable: presion@borde_borrasca`. **Definición
operativa (de Claude, con la serie del spot, sin peticiones nuevas)**: la
presión ha bajado de 2 a 10 hPa en 24 h (se acerca una borrasca; más de 10 =
bajada explosiva, el núcleo encima), sigue en 1000 hPa o más (no es el
centro), viento medio de las últimas 6 h de 10 a 30 km/h (viento de sistema,
ni calma ni temporal: desde 30 sale el aviso de embarcación pequeña) y ola
máxima de las últimas 6 h < 2,5 m (nunca con mar peligroso; el aviso de ola
sigue aparte). Sin bibliografía abierta que lo mida; Goñi 2015 (la mezcla por
temporal baja el bonito en superficie) justifica excluir núcleo y mar grande.
En el panel fijo mueve 2 escenarios 1 punto.

**Contexto** (`assets/js/frentes.js → contextoFrentes`, radio 30 km):
`frente_km`, `frente_clorofila_km` (99 = ningún frente; null = sin dato),
`clorofila_nivel`, `corriente_ms`: variables de contexto nuevas de
`reglas-expertas.js` (`VARIABLES_FRENTES`, `usaFrentes`). `ventana-actividad.js`
las mete con `frentesDelDia(contexto.frentes, día)`: solo el día de la capa o
el siguiente. **Sin capa, de otro día, nubes o costa: la regla no aplica y
tampoco rebaja la cobertura de la fiabilidad** (nunca penaliza). En
`index.html`, `frentesIndice()` carga `capas/frentes.json` **solo en
embarcación y submarina** (desde costa no hay reglas), con la misma caché y
petición que la capa del mapa (`cargarCapaMar`, directo al bucket, cero
subrequests de Cloudflare), tope de 4 s y solo si tiene ≤ 1,5 días;
`frentesDeSpot()` cachea por spot; solo `dia === 0`. El diario
(`diario.html`) y la página SEO del índice no leen la capa (sin esas reglas).

**Aprendizaje**: `semanal.mjs` saca el contexto de cada salida del histórico
de su día (`contextosFrentesCasos`) y lo pasa a `recalcular()`; a los casos
con solo los términos guardados por el diario les añade los de estas reglas
(`terminosFrentes`, sin duplicar). Así entran en el ajuste como cualquier
regla (±20 %/semana, ±50 % del valor inicial, nunca cambia el signo; m ≤ 0,3
→ propuesta de retirarla) y, por `retirar_si_nulo`, **con las barreras
cumplidas y efecto nulo (m < 0,7 y m - 2·sd ≤ 0) se propone desactivarla**
(propuestas.json, sí/no de Mikel). La regla de Mikel no lleva ese flag. La
sombra de frentes sigue igual (mide lo que queda por encima del índice, que ya
lleva estas reglas). `aprendizaje/frentes-hipotesis.json` dice en cada grupo
qué regla hay (`reglas_en_indice`). Panel fijo: sin capa o sin señal, 0 puntos;
con todas las señales a la vez en todos los escenarios, 0,4 de media y 3 como
mucho (test).

**Histórico hacia atrás** (`descargar-capas.py --desde AAAA-MM-DD --hasta
AAAA-MM-DD`): mismo cálculo (`construir_frentes` → `calcular_frentes`).
**Datasets por cobertura real (corregido el 2026-10-09 tras el primer
lanzamiento, run 37949198980: `CoordinatesOutOfDatasetBounds`)**: el STAC del
PRODUCTO decía clorofila NRT "desde 2025-10-04", pero el DATASET en el
servicio ARCO solo guarda ~10 días (2026-09-29 a 2026-10-08; su
`admp_valid_start_date` ya lo decía). Ahora, para cada día y variable, el
primer dataset de `HISTORICO_DATASETS` que lo cubre según
`copernicusmarine.describe(dataset_id=...)` (sin cuenta; `cobertura_real`,
se mira ANTES de pedir y las aperturas se recortan a esa cobertura):
- clorofila: NRT de la pasada diaria si cubre toda la ventana del compuesto;
  si no, **`cmems_obs-oc_atl_bgc-plankton_my_l4-gapfree-multi-1km_P1D`**
  (OCEANCOLOUR_ATL_BGC_L4_MY_009_118, DOI 10.48670/moi-00289; 1997-10-01 a
  2026-10-01 el 2026-10-09): misma malla de 1/96°, mismas variables `CHL` y
  `flags` y misma máscara 2 = INTERPOLATED, así que el cálculo no cambia; es
  la serie reprocesada, no la NRT que vio la pasada diaria;
- temperatura y corriente: el análisis de IBI de la pasada diaria (guarda
  desde 2024-10-18 / 2024-10-15: cubre 2026 entero); antes, el reanálisis
  IBI_MULTIYEAR_PHY_005_002 (DOI 10.48670/moi-00029:
  `cmems_mod_ibi_phy-temp_my_0.027deg_PT1H-m` y
  `cmems_mod_ibi_phy-cur_my_detided-0.027deg_P1D-m`, misma malla y nombres;
  hasta 2026-06-15).
Cada fichero dice qué dataset usó (`datasets_historico`). Un día que no cubre
ningún dataset, o un bloque que falla al abrir, se salta con aviso y la pasada
sigue (sale en rojo solo si no escribe nada). Clorofila: el mismo compuesto de
hasta 5 días que la pasada diaria (PR #149; `elegir_clorofila` compartida):
el día D, o el último con datos hasta 5 días antes, más los previos D-1..D-4,
nunca días posteriores a D (`fecha_clorofila_desde` / `fecha_clorofila` lo
dicen); mismo umbral térmico (0,08 °C/km) y filtro de frentes de menos de 3
celdas. Temperatura a las 12 UTC, corriente media del día.
`test/frentes_capas_test.py` (clases `Historico`, `EleccionDataset`,
`HistoricoSinAbortar`, sin red) lo comprueba. Solo escribe
`capas/historico/`, nunca las capas del día. Por bloques de 10 días, salta lo
que ya está en el bucket (HEAD público), tope `max_dias` (150) y 290 min por
ejecución. **Cómo lanzarlo (desde main, tras fusionar)**: Actions → "Fuentes
gratuitas" → Run workflow → `parte=historico_frentes`, `desde=2026-01-01`
(o la fecha de la salida más antigua del diario), `hasta` vacío (= ayer),
`max_dias=150`; se lanza otra vez para el resto (salta lo subido). ~281 días
hasta el 2026-10-08, ~50-80 kB por día ≈ 14-22 MB en el bucket. Trampa
apuntada en comun (TRAMPAS_COMPARTIDAS.md): la cobertura temporal se
comprueba en el propio dataset.

Tests: `test/frentes-indice.test.js` (en tests.yml).

## Batimetría: profundidad de los spots e isóbatas (2026-10-08, aprobado por Mikel)

**Fuentes y licencias** (verificadas, detalle en
`datos-robots/fuentes/BATIMETRIA.md`): **EMODnet Bathymetry DTM 2024**, CC BY
4.0 (uso comercial con atribución; DOI 10.12770/cf51df64-56f9-4a99-b1aa-36b8d7b743a1),
y de respaldo **GEBCO_2026** (dominio público, atribución pedida, "no para
navegar"). Atribución visible en el mapa al encender las isóbatas.
No quitarla.

**Profundidad por spot** (`assets/datos/profundidad-spots.json`, sin IA):
`node scripts/batimetria/profundidad-spots.mjs` pide al WCS de EMODnet
(`emodnet__mean`, text/plain, ~115 m) una caja de ~11 km por spot de `SPOTS`
(`functions/prevision.js`). Todo se mide desde la **orilla** (la celda de mar
más cercana al spot: muchos spots caen en la playa, el puerto o tierra
adentro): `zona_m` (mediana del fondo a 1 km), `prof_max_5km_m` (fondo más
profundo a 5 km o menos) y `dist_10_30m_m` (distancia al fondo de 10-30 m más
cercano), además de distancias desde el spot a 10/20/30/40/50/100 m. El cálculo
puro está en `assets/js/batimetria-calculo.js` (lo usan el script y el
navegador). GEBCO solo si EMODnet falla o no tiene mar a 1 km (OPeNDAP de
CEDA). El DTM no cambia: regenerar al añadir spots o con un DTM nuevo (y
actualizar el DOI). Puntos propios: el navegador pide al WCS de EMODnet (CORS
abierto, sin clave) una caja de ~6 km y hace el mismo cálculo (en un punto en
el mar, la orilla es el propio punto); repinta el índice al llegar.

**Índice: profundidad ALCANZABLE** (decisión de Mikel, 2026-10-08: "usa la
profundidad alcanzable"; un barco que sale de Pasaia o Hondarribia pesca
fuera del puerto). Variables de contexto de las reglas expertas
`prof_max_5km` (m) y `dist_fondo_10_30m_km` (km), más `profundidad`
(= `zona_m`, informativa), desde `contexto.batimetria` (las estadísticas;
`window.Batimetria.batimetria(s)` en `index.html`, `contextoReglas` las
traduce). Tres reglas de Mikel (`mikel_campo_bizkaia`, embarcación,
pargo/dorada/dentón, fuera de Canarias, Azores y Madeira, confianza 0,5):
agua ≥ 18 °C y fondo de 10-30 m a 5 km o menos suma; agua ≤ 15 °C y más de
40 m a 5 km o menos suma, si no resta; entre 15 y 18 °C no aplica. El
"verano/invierno" va por la temperatura del agua de la hora, no por meses.
El radio era 3 km; Mikel lo subió a 5 km (2026-10-08) para que Mundaka, cuya
orilla está dentro de la ría (27 m a 3 km), cuente con el fondo de fuera. Con
los datos de hoy, en invierno Mundaka (59 m a 5 km), Hondarribia (73 m),
Pasaia (72 m) y Bakio (79 m) suman; 38 de los 105 spots no llegan a 40 m y
restan.
Texto para el usuario sin números ("profundidad adecuada para la época").

**Mapa**: `assets/js/capa-batimetria.js` (módulo, `window.Batimetria`).
Isóbatas en dos ficheros para no cargar de golpe uno enorme (Mikel: "si
tenemos a mayor profundidad, hasta donde tengamos"):
`assets/datos/isobatas-profundas.json` (150, 200, 300, 500, 750, 1000, 1500,
2000, 3000, 4000 y 5000 m; rejilla de ~460 m, también mar abierto: golfo de
Bizkaia, llanura abisal, Alborán, Baleares, Canarias, Madeira y Azores; < 1 MB;
a cualquier zoom) y `assets/datos/isobatas.json` (20, 50 y 100 m, ~115 m,
solo costa; desde zoom 8). `node scripts/batimetria/isobatas.mjs profundas`
y `... someras` (~10 min cada uno; GEBCO si EMODnet no tiene un cuadro). El
WMS `emodnet:contours` no tiene la de 20 m. Colores discretos de claro a
oscuro y leyenda abajo a la izquierda; etiquetas "200 m" en puntos
precalculados (`etiquetas` de cada nivel) que caen en pantalla, las
profundas desde zoom 6 y las someras desde zoom 10, 120 como mucho. Solo
se encienden a mano con "Profundidad" en el selector del botón "Fondo"
(hasta el 2026-11-07 también solas en Embarcación); cada fichero se pide la
primera vez que hace falta. Tests: `test/batimetria.test.js` (en tests.yml).

**Botón único "Fondo" (2026-10-08, Mikel: "Fondos e Isób. muestran lo
mismo")**. Antes había tres botones: "Fondo" (WMS `emodnet:mean` estilo
`atlas_land` + `emodnet:contours` al 75 %), "Isób." y "Sustr.". Comprobado
pidiendo las imágenes al WMS: el "Fondo" viejo era el mismo DTM 2024 que el
relieve del mapa base (`emodnet:mean_atlas_land`, que además lleva
sombreado y por eso se ven los cañones), en tinte plano, más las isóbatas de
EMODnet (sin la de 20 m, peor que las nuestras). No añadía nada: quitado
(solo se veía por encima de zoom 11, donde el DTM de ~115 m ya no da más
detalle). Ahora un solo botón 📏 "Fondo" (columna A, donde estaba) abre un
selector Amanecer (`assets/js/selector-fondo.js`, test
`test/selector-fondo.test.js`) con dos casillas, "Profundidad" (isóbatas +
leyenda) y "Tipo de fondo" (sustrato + leyenda), y "Ninguno". **Se pueden
marcar las dos**: líneas finas encima de manchas al 60 % se leen bien y es
justo la pregunta del pescador ("¿roca a 30 m?"). Tocar fuera o Escape lo
cierra; el botón sale activo si hay alguna capa y su `aria-label` dice
cuáles. Las capas exponen `visible()` / `ponerVisible(v)`;
`capa-batimetria.js` avisa con `onCambio` cuando se encienden o apagan
las isóbatas, y el selector se refresca. Seis botones por
columna (Clorof. y T. agua suben a 260/322 px). Leyendas del fondo: abajo a
la izquierda por encima del ⓘ en escritorio; **en el móvil arriba a la
izquierda** (`esquinaLeyenda`), porque abajo las tapaban los créditos.
Analítica: `ver_capa_isobatas` y `ver_capa_sustrato` (ya no hay
`ver_capa_batimetria`).

## 🚤 Flota pesquera faenando (AIS): zonas calientes del día (2026-10-22, fase 2 aprobada por Mikel)

"Cada pez tiene su momento: anchoa 3 días, luego chicharro": se enseña el
DÍA, no un acumulado de 30 días.
- **Robot** (`scripts/flota/flota-ais.mjs`, `flota-ais.yml`, sin IA): escucha
  aisstream.io 20 min cada 2 h (pg_cron `lanzar-flota-ais` a los 11 de las
  horas pares; el `schedule:` es respaldo y se salta si pg_cron ya la lanzó).
  Guarda en `flota_faena` (cerrada, solo service_role) barco = HMAC, celda de
  0,05°, clase y **hora** de la escucha; al acabar recalcula `flota_zonas`.
- **`flota_zonas`** (lectura pública, `anon-ok`): periodo `24h` (últimas 24 h)
  o `ayer` (las 24 h anteriores), celda, clase (`todas`, `<24`, `24-40`,
  `>40`), `n_barcos` (barcos DISTINTOS) y `especie_probable` (null hasta
  cruzar con las lonjas). **Solo celdas con 3 barcos o más** (también un
  CHECK en la tabla). Por qué tabla de agregados y no vista/función: una
  vista se salta la RLS, una definer no puede ser de anon (D10) y una invoker
  obligaría a abrir `flota_faena`. Migración `20261022120000_flota_zonas_dia.sql`.
- **Mapa** (`assets/js/capa-flota.js`, `window.Flota`): **mapa de calor**
  (2026-10-23) en un `<canvas>` propio, sin librerías: una mancha de ~3,5 km
  de radio por celda (`radioBlobPx`, mínimo 7 px a zoom bajo), intensidad
  logarítmica de 3 a 30 barcos, gradiente amarillo → rojo; las manchas se
  juntan con el MÁXIMO ("lighten"), no sumando, para que a zoom bajo no
  salga una franja más roja que cualquier celda. Tooltip "N barcos" de la
  celda bajo el ratón o el dedo. **▶️ de 14 días**: `flota_zonas_dia`
  (migración `20261023100000_flota_zonas_historico.sql`; día de MADRID,
  hoy y ayer se recalculan en cada escucha, 60 días, mismo umbral y misma
  regla contra la resta); cada fotograma es un día suelto; con menos de 2
  días, "Aún no hay días suficientes". **🔴 Flota parada** (2026-10-23):
  foto de la ÚLTIMA escucha en `flota_parados` (migración
  `20261023130000_flota_parados.sql`): pesqueros con velocidad mediana
  < 0,5 nudos, contados en el puerto a menos de 2 km
  (`assets/datos/puertos.json`, aproximados ~1 km, + las lonxas de
  `scripts/lonjas/lonjas-galicia.json`) o por celda en el mar; solo ≥ 3
  barcos, sin desglose por eslora. Círculos rojos con la cifra en su panel
  (encima de los spots), casilla "🔴 Parados" encendida por defecto y
  "Última escucha: HH:MM"; caducan a las 6 h. Control "Hoy (24 h) / Ayer"
  + eslora, aviso sin datos y atribución "Datos AIS: aisstream.io". Solo con
  la modalidad Embarcación y gratis para todos. **Escucha el evento
  `modalidad`** (`document`, `{ detail: { modalidad } }`) que lanza
  `ponerModalidad()` (la píldora del mapa), no los clics; al arrancar lee
  `<html data-modalidad>` (si no, `localStorage va_modalidad`). Desde el
  2026-11-07 el control empieza siempre plegado en un chip "🚤 Flota ▾"
  (botón con `aria-expanded`) y la capa apagada hasta "Ver en el mapa"
  (ver "Al abrir la app, solo los spots"). Por eslora solo se publica una clase si
  "todas" menos ella (y menos todas las publicadas) es 0 o ≥ 3: nada de
  deducir un barco suelto restando. Tests:
  `test/flota-ais.test.js`, `test/capa-flota.test.js` y `test/navegador/`.

## Triggers / rutinas automatizadas

**Interruptores de pausa (2026-10-07, comun pruebas-y-alertas.md P8):**
- `ROBOT_PAUSADO` (fichero en la raíz): para los robots con Claude antes de
  arrancar la CLI.
- `AUTOMATION_PAUSED` (variable de repositorio, Settings → Secrets and
  variables → Actions → Variables): con valor `true` se saltan los jobs que
  escriben solos en producción, en el repo o mandan emails sin IA
  (camaras-salud, euskalmet-rios, notificar-altas, presion-historico,
  turbidez, indexacion-google, metricas-instagram,
  robot-marketing-instagram). Sin la variable, todo corre como siempre.

Desde el propio repo solo hay evidencia de **una** rutina programada: el
"robot de investigación/auditoría de datos" que escribe en `ROBOT.md` y
`CALIBRACION.jsonl`, con tres responsabilidades en la misma pasada:

1. **Fuentes nuevas** — busca/verifica fuentes de datos externas
   candidatas (nunca las da por buenas sin una petición real vista).
2. **Auditoría de datos** — revisa que lo ya integrado siga funcionando.
3. **Calibración** — compara el oleaje calculado contra boyas reales de
   Puertos del Estado; el factor de corrección resultante **nunca se
   aplica en automático**, siempre es una propuesta a confirmar por el
   usuario (regla ya escrita en `ROBOT.md`).

Reglas operativas ya declaradas en `ROBOT.md` (cabecera del fichero):
nunca inventar un dato (`null` siempre mejor que un número inventado);
fuente nueva de bajo riesgo → integrar en rama `robot/AAAA-MM-DD`
validando con `node --check`; cualquier cambio de frontend/diseño/mapa o
decisión de producto → solo proponer, no implementar; corrección trivial
de auditoría → corregir directo, cualquier otra cosa → proponer.

**Limitación de esta entrada:** no tengo visibilidad directa del panel de
rutinas cloud (cadencia exacta, qué tiene permiso real para tocar sin
supervisión) — esto es una reconstrucción a partir de lo que `ROBOT.md`
dice de sí mismo, no una fuente verificada de gestión de triggers.

**Red de seguridad de la automatización (añadida 2026-09-12, ver
`ROBOT_REGLAS.md`):** límite de volumen (más de 3 ficheros o ~80 líneas
en una pasada → cuarentena, proponer en vez de aplicar), interruptor de
pausa (fichero `ROBOT_PAUSADO` en la raíz → la rutina no escribe nada esa
pasada), y la instrucción de que una futura auditoría periódica debe
incluir muestreo de las pasadas de esta rutina. Es la regla escrita, no
una comprobación técnica externa — el robot tiene que leerla y
respetarla, igual que el resto de `ROBOT_REGLAS.md`.

## Test de autenticación (`test/endpoints-auth.test.js`)

Corre con `node test/endpoints-auth.test.js` (sin dependencias) contra
Supabase real y `https://costaviva.org`. Comprueba: las 6 tablas
de usuario no devuelven datos sin token (solo anon key), y `/sos-alerta`
rechaza peticiones sin token o con un token inválido. Programado a diario
en `.github/workflows/auth-test.yml` (no escribe nada, solo lee/rechaza —
seguro de tener en automático).

**Incluye también** la prueba más estricta (token de usuario A leyendo una
fila de usuario B) — opcional: solo corre si están `TEST_USER_A_EMAIL`,
`TEST_USER_B_EMAIL` y `SUPABASE_SERVICE_ROLE_KEY`; sin ellas se salta con
un aviso en vez de fallar. Cuentas de prueba
(los alias de prueba del administrador A y B, `TEST_USER_A_EMAIL` /
`TEST_USER_B_EMAIL`, alias de Gmail — llegan al mismo buzón del usuario; la misma cuenta A
sirve también para `smoke-test.yml`). **Ejecutado en real: el token de B
no vio la fila de A, ni por listado ni por id directo.**

**Sin password desde 2026-09-14**: activar el CAPTCHA de Turnstile en
Supabase bloqueó el login por password
(`/auth/v1/token?grant_type=password`) que usaban tanto esta prueba como
`smoke-test.yml` — mismo endpoint que un usuario real, sin
`captcha_token` Supabase lo rechaza siempre (`error_code:
"captcha_failed"`), y un script de CI no puede resolver un CAPTCHA real.
Arreglado generando la sesión vía API admin en su lugar
(`/auth/v1/admin/generate_link` con `SUPABASE_SERVICE_ROLE_KEY` +
`/auth/v1/verify` con la anon key) — `TEST_USER_A/B_PASSWORD` y
`SMOKE_TEST_PASSWORD` ya no hacen falta. **Dos detalles no obvios de la
API de Supabase, encontrados a base de probar en real** (documentar
aquí para no repetir la búsqueda si hace falta tocar esto otra vez):
- `/auth/v1/verify` espera el hash en el campo **`token_hash`**, no
  `token` (ese último es para el código OTP de 6 dígitos que trae
  `email_otp`, un campo distinto de la misma respuesta).
- El `type` en `/verify` debe ser **`"email"`**, no `"magiclink"` (ese
  valor está obsoleto específicamente ahí — sigue siendo válido como
  `type` al pedir el enlace en `/admin/generate_link`, son dos
  parámetros de dos llamadas distintas con el mismo nombre).

Credenciales fuera del repo (no commitear nunca contraseñas de estas
cuentas, ni de prueba). Secrets en GitHub Actions:
`TEST_USER_A_EMAIL`/`TEST_USER_B_EMAIL`/`SUPABASE_SERVICE_ROLE_KEY`
(compartida con `smoke-test.yml`), `SMOKE_TEST_EMAIL` — la prueba
cruzada ya corre de verdad en el `auth-test.yml` diario, no solo a mano.

## Rutinas programadas (todas activas y probadas en real, 2026-09-12)

Las cuatro originales se probaron primero a mano (`workflow_dispatch`)
antes de activar el `schedule` — `smoke-test.yml` falló en su primer
intento (ver abajo) y se corrigió antes de programarlo. Horas
escalonadas para no competir por runners:

| Workflow | Cron (UTC) | Qué hace |
|---|---|---|
| `security-scan.yml` | `30 4 * * 1` (lunes) | ZAP baseline (pasivo) contra producción → Issue "ZAP Scan Baseline Report" |
| `smoke-test.yml` | `0 5 * * *` | login real → `/prevision` → `/webcam/mundaka` → crea/borra una salida de pesca de prueba. `/sos-alerta` excluido a propósito (ver más abajo) |
| `daily-report.yml` | `13 6 * * *` + `13 7 * * *` (ver abajo) | salud + conteo real de SOS (24h) + síntesis del día → única entrada nueva diaria en el Issue "Informe diario — Costaviva" (se edita el cuerpo: sin notificación) y el resumen de la ejecución. **Sin email desde el 2027-01-01** (Mikel: lo sustituye el cuadro de mando en tiempo real) |
| `auth-test.yml` | `17 6 * * *` | RLS sin token + prueba cruzada A-lee-B (secrets ya puestos) |
| `presion-historico.yml` | `7 * * * *` (cada hora) | POST a `/registrar-presion` (secret `PRESION_CRON_SECRET`) — guarda la presión real de cada spot en `presion_historico`, para la tendencia real de `/prevision` (Fase 4, ver más abajo). **Activada y verificada en real el 2026-09-12**: primer intento falló (42501, faltaba política de `insert` en la RLS de `presion_historico` — ni el propio endpoint podía escribir con la anon key sin sesión), corregido en `20260912230000_fix_insert_presion_historico.sql`; segundo intento escribió filas reales, confirmado leyendo la tabla. |

**`daily-report.yml` — actualizado 2026-09-20 (pedido explícito del
usuario, tras notar que le llegaba "el informe" varias veces al día)**:
ahora es el ÚNICO workflow que toca el Issue "Informe diario" — antes
también publicaban por su cuenta `robot-buscador-fuentes.yml` (hasta 4
veces/día), `robot-experiencia-usuario.yml` (1x/día entonces; 1x/semana los lunes desde el 2026-09-28, recorte de gasto de API) y
`robot-patrones-uso.yml` (1x/semana); los tres siguen escribiendo en
`ROBOT.md` igual que antes, solo dejaron de tocar el Issue — ver la
entrada fechada 2026-09-20 más abajo para el detalle completo. Las dos
horas de cron (`13 6 * * *` / `13 7 * * *`) son las dos candidatas UTC
para que la pasada real caiga siempre a las 08:00 **hora de España**
(con el cambio de hora correctamente gestionado vía el job
`decidir_hora`, no a las 08:00 UTC fijas como antes) — GitHub Actions no
entiende zonas horarias, así que se declaran ambas y se descarta la que
no toca ese día. **Ojo, limitación real de GitHub, no de este repo**:
pese al ajuste de minuto para evitar la hora en punto, las pasadas
reales de este workflow se han observado saliendo con 4-5h de retraso
sobre la hora programada (confirmado revisando el historial de
`gh run list --workflow=daily-report.yml`) — es el propio planificador
de GitHub Actions bajo carga global, no algo arreglable solo ajustando
el cron.

- **`security-scan.yml`**: ZAP en modo baseline (pasivo, nunca payloads
  activos) contra `costaviva.org`.
- **`daily-report.yml`**: cuenta las alarmas SOS de las últimas 24h vía
  `contar_alertas_sos_24h()`, función `security definer` en Supabase
  (nunca filas ni user_id, solo el entero) — aplicada en producción el
  2026-09-12.
- **`smoke-test.yml`**: su primer intento falló (`42501`, RLS) porque el
  insert de prueba en `salidas_pesca` no mandaba `user_id` explícito —
  corregido extrayendo el id del login antes de programarlo.

## Disciplina de trabajo (añadida 2026-09-12, ver memoria de sesión)

- **Rama + preview antes de mergear a main**: cualquier cambio con efecto
  visible (frontend, un endpoint de `functions/`, cualquier cosa que
  cambie lo que ve/hace un usuario real) va en una rama; se espera el
  deploy de preview de Cloudflare Pages y se prueba ahí de verdad antes
  de mergear. Cambios inertes (documentación, workflows solo con
  `workflow_dispatch`, migraciones todavía sin aplicar) no necesitan este
  paso.
- **Migraciones de Supabase, no `.sql` suelto**: adoptado —
  `supabase/migrations/` con `20260912144111_conteo_alertas_sos_24h.sql`
  como primera migración real, aplicada con `supabase db push
  --db-url <connection pooling string>`. Notas para la próxima vez:
  - `supabase link` con un Personal Access Token de cuenta **no
    funcionó** (error de privilegios de la API de gestión de Supabase,
    incluso con el usuario confirmado como Owner y el token con todos
    los scopes) — no perder tiempo ahí de nuevo sin comprobar primero si
    Supabase lo ha arreglado.
  - La cadena de conexión **directa** (`db.imncbmizxkorotpeisic.supabase.co`)
    solo tiene registro DNS AAAA (IPv6) — falla en cualquier entorno sin
    salida IPv6 (`ENOTFOUND`). Usar siempre la de **Connection
    Pooling** (`aws-*.pooler.supabase.com`, usuario
    `postgres.imncbmizxkorotpeisic`), que sí resuelve por IPv4.
  - `supabase db pull` en modo migración necesita Docker (no disponible
    en este entorno) para la "shadow database" — no se pudo traer un
    baseline de `schema.sql`/`schema_diario_alarma.sql` como migración.
    Por eso esas dos tablas siguen siendo `.sql` suelto (ya aplicado
    hace tiempo, no se toca) y solo lo *nuevo* a partir de ahora usa
    `supabase/migrations/`. Migrar el histórico requeriría Docker
    Desktop en la máquina donde se ejecute.
  - `supabase db push --db-url "<pooler>" --include-all --yes` sí
    funciona sin Docker ni `link` — es la vía a repetir para la próxima
    migración.

**Actualización 2026-09-20 — credenciales persistentes + dos hallazgos
reales al usarlas por primera vez.** Pedido explícito del usuario: en
vez de darle SQL para pegar a mano en el editor de Supabase cada vez
(frágil — ver el bug de abajo), guardó él mismo la cadena de conexión
de **Connection Pooling** (con su contraseña real) en su propio
`~/.bashrc` como `SUPABASE_DB_URL` — **nunca escrita en este repo ni
pegada en el chat**, la puso él directamente en el fichero. Cualquier
sesión de Claude Code que abra una terminal Bash la hereda sola (el
shell se inicializa desde el perfil del usuario), así que a partir de
ahora se puede montar el comando `supabase db push --db-url
"$SUPABASE_DB_URL" ...` sin pedirle a nadie que pegue nada a mano — con
una excepción real, ver el punto siguiente.

- **El "clasificador de modo automático" de Claude Code bloquea en
  duro cualquier comando de Bash que escriba sobre la base de datos de
  producción** (`psql "$SUPABASE_DB_URL" ...`, `supabase migration
  repair ...`, `supabase db push ...`) cuando lo intenta ejecutar la
  propia sesión — no es un permiso que se pueda aprobar respondiendo en
  el chat, es un bloqueo previo a eso. Comandos de solo lectura contra
  la misma base (`supabase migration list`) sí funcionan bien desde la
  sesión. **La vía real**: preparar el comando exacto (ya con
  `$SUPABASE_DB_URL`, sin ningún dato sensible de más) y pedirle al
  usuario que lo pegue él mismo en su propio Git Bash — funciona sin
  problema al ejecutarlo él.
- **Historial de migraciones desincronizado, encontrado al usar
  `supabase migration list` por primera vez**: las ~13 migraciones
  aplicadas entre el 2026-09-17 y el 2026-09-19 se habían pegado a mano
  en el SQL Editor (antes de que existiera esta cadena de conexión), así
  que la tabla de seguimiento de la CLI nunca se enteró — salían como
  `"remote": ""` pese a estar de verdad en producción (confirmado, esas
  mismas migraciones ya estaban documentadas aquí como verificadas en
  real). Lanzar `db push` tal cual habría intentado re-ejecutarlas
  contra producción, con riesgo real de error (columnas/tablas que ya
  existen). Arreglado con `supabase migration repair --db-url
  "$SUPABASE_DB_URL" --status applied <lista de versiones>` (solo toca
  la tabla de metadatos de la CLI, ni esquema ni datos) antes de aplicar
  la migración nueva de verdad. **Para la próxima vez**: si alguna
  migración futura se vuelve a aplicar a mano en el editor en vez de por
  `db push` (por lo que sea), va a volver a aparecer este mismo hueco —
  correr siempre `supabase migration list` primero para comprobarlo
  antes de lanzar un `db push` a ciegas.

## Panel de admin — último acceso y duración de la última sesión (2026-09-20)

Pedido explícito del usuario, tras preguntar si un usuario concreto
había vuelto a entrar/navegar por la web — hasta entonces no había
ninguna forma de verlo sin ir al SQL Editor a mano.

- `admin_listar_usuarios()` ampliada con `ultimo_acceso`
  (`auth.users.last_sign_in_at`, dato real de Supabase Auth — no
  aproximado). Cambia el tipo de retorno, así que la migración hace
  `drop function` + `create function` en vez de `create or replace`
  (Postgres no deja cambiar las columnas de salida con `replace`).
- Nueva función `admin_ultima_sesion_usuarios()`: la duración de sesión
  no existe como tal en Supabase Auth (solo el último login, no cuánto
  duró) — se aproxima agrupando `eventos_uso` por huecos de más de 30
  minutos entre eventos consecutivos (heurística estándar de "sesión" en
  analítica web), y se calcula para todos los usuarios de golpe (no una
  función por usuario que el panel tuviera que llamar en bucle). Límites
  reales, mostrados también como nota en `admin.html`: solo hay datos
  desde el 2026-09-17 (fecha de alta de `eventos_uso`), y una última
  visita con un solo evento registrado se etiqueta "1 evento (sin más
  para medir)" en vez de "0 min", para no dar una falsa sensación de
  precisión.
- Migración: `supabase/migrations/20260920100000_admin_ultimo_acceso_duracion_sesion.sql`.
  `admin.html` pinta las dos columnas nuevas ("Último acceso", "Última
  sesión") junto a la tabla de usuarios existente.

## Grupos privados (Fase 5 del plan de mejoras, 2026-09-13)

Cuadrillas de amigos que comparten entre ellos ubicaciones, capturas
y/o calendario — sin admin: cualquier miembro puede invitar, cualquiera
puede salirse y borrar su propio contenido. Página nueva `grupos.html`
(mismo esqueleto de login-guard + `tabs-nav` que `diario.html`/
`alarma.html`, pestaña añadida en las 4 páginas).

**Decisión de seguridad clave — no tocada la RLS de `salidas_pesca`/
`capturas`.** Esas dos tablas tienen una política ya verificada con
pruebas cruzadas reales (`auth.uid() = user_id`, ver
`test/endpoints-auth.test.js`) — tocarla para meter la visibilidad de
grupo ahí habría sido el cambio de más riesgo de todo este plan. En vez
de eso, tres funciones `security definer`
(`obtener_calendario_grupo`/`obtener_capturas_grupo`/
`obtener_ubicaciones_grupo`, en la migración
`20260913010000_grupos_privados.sql`) hacen su propia comprobación de
pertenencia al grupo (`es_miembro_de()`, helper `security definer` que
evita el problema conocido de políticas RLS recursivas) + de si el
dueño de esa fila activó "compartir" esa categoría para ESE grupo, y
solo entonces devuelven las filas — como `jsonb` (no `setof <tabla>`,
para poder añadir `autor_nombre` sin enumerar a mano todas las columnas
de cada tabla).

**"Técnicas" plegado dentro de "capturas"** (simplificación deliberada,
ya anotada en el plan): el mensaje original del usuario pedía poder
compartir spot/capturas/técnicas/calendario como cuatro cosas
independientes. Separar la técnica del resto de una captura
(especie/talla/peso/fotos) exigiría una vista de solo-columnas-
permitidas, mucho más compleja de mantener segura — para esta primera
versión, activar "compartir capturas" comparte la captura entera,
técnica incluida.

**Atribución ("quién subió esto")**: se aparcó a propósito en la Fase 2
hasta que hubiera un sitio donde tuviera sentido (solo importa cuando
algo es visible para más gente que su dueño). Se añadió
`perfiles.nombre` (apodo público, antes no existía nada — solo el email
privado) para esto: cada usuario pone su propio apodo desde
`grupos.html`, nunca se expone el email. Para que nadie pueda
aprovechar un PATCH a `perfiles` para auto-aprobarse
(`perfiles.aprobado`), se revocó el `UPDATE` de tabla completa a
`authenticated` y se concedió solo en la columna `nombre` —
`grant update (nombre) on public.perfiles to authenticated`, además de
la política RLS normal por fila.

**Invitaciones**: solo por enlace/código por ahora
(`invitaciones_grupo`, consumido vía `unirse_a_grupo()` — la tabla en sí
no tiene política de select pública, así que el código no es
enumerable leyendo la tabla). **La opción de invitar por email NO se ha
implementado**: sufriría el mismo problema ya documentado al principio
de este fichero (`sos-alerta.js`) — mandar a un destinatario arbitrario
desde un dominio no verificado en Resend falla con 403. Implementarlo
ahora habría sido una función garantizada de no funcionar; se deja para
cuando se verifique un dominio propio.

**Sin probar en real con dos cuentas todavía** (pendiente, ver
`CLAUDE.md` sección de cuentas de prueba): la exploración de
`login.html`/entrada de contraseñas está fuera de lo que un asistente
puede hacer por su cuenta (nunca debe manejar contraseñas), así que esta
fase se verificó con `curl` + anon key (confirmado: sin recursión de
RLS, `grupos`/`miembros_grupo` responden `200 []` sin sesión) pero NO
con el flujo completo de dos usuarios reales creando/uniéndose a un
grupo. Probarlo así es el siguiente paso antes de dar la fase por
cerrada del todo.

**Compartir capturas por tipo de salida (2026-09-13):** "compartir
capturas" era todo o nada — pedido explícito del usuario: poder
compartir solo costa y no embarcación (o al revés), y que sea
independiente por grupo (mismo usuario puede compartir distinto en cada
cuadrilla, ya sale gratis porque `miembros_grupo` es por
`(grupo_id, user_id)`). Tres columnas nuevas
(`compartir_capturas_costa/embarcacion/submarinismo`, todas `default
true` para no recortar en silencio lo que ya se compartía) más 3
checkboxes en `grupos.html` bajo el interruptor maestro (se ocultan si
"Compartir mis capturas" está desactivado). `obtener_capturas_grupo()`
ahora une con `salidas_pesca` para filtrar por `tipo_salida` — filas
antiguas sin ese campo (antes de que existiera) se tratan como "costa".

## Tema claro (2026-09-13)

Pedido explícito del usuario: "utiliza colores claros" / "piensa en un
look&feel atractivo, moderno" — sustituido el tema oscuro por uno claro
en las 5 páginas (no un interruptor, se eligió reemplazar del todo).
Misma identidad de marca (dorado `#D4A24C`, Fraunces/Inter/IBM Plex
Mono), roles de luminosidad invertidos:

| Rol | Antes (oscuro) | Ahora (claro) |
|---|---|---|
| Fondo de página | `#0B2532` | `#F7F3E8` |
| Tarjeta/sección | `#0F2C38` | `#FFFFFF` |
| Fondo terciario (inputs, chips, iconos) | `#123B4D` | `#EEF2EF` |
| Texto principal | `#E8E2D0` | `#0B2532` (reutilizado — ya era el texto oscuro de los botones dorados) |
| Texto secundario | `#7FA3AF` | `#5C7680` |
| Texto apagado | `#9FB8BF` / `#6C8890` | `#5F7981` / `#42585F` |
| Bordes | `#1C3F4F` | `#DDE2DC` |
| Dorado como texto (antes ilegible en blanco) | `#D4A24C` | `#A8792A` (el dorado de fondo de botón no cambia) |

Mensajes de error/éxito/aviso reutilizan el antiguo color de borde
(ya bastante oscuro) como nuevo color de texto, y generan un borde
nuevo más claro (`#A8D4B8`, `#D9C08A`). `theme-color` y
`apple-mobile-web-app-status-bar-style` (pasó de `black-translucent` a
`default`) actualizados para que la barra de estado del móvil combine.

**Casos de doble rol que un reemplazo ciego habría roto** (revisados a
mano): texto claro sobre elementos con **fondo oscuro propio**
(distinto del fondo general de la página) se deja intencionadamente en
claro — el botón de ampliar el mapa de rayos, la insignia "EN DIRECTO"
de la webcam, el `.expandir-rayos`, y la cuenta atrás de SOS
(`.cuenta-atras-overlay`, fondo `rgba(11,37,50,0.96)` a propósito, para
que la emergencia destaque incluso en tema claro). `#7FA3AF` original
en `#comprobandoAcceso` (pantalla de carga) sí seguía el patrón general
sin excepción.

**Contraste ajustado tras revisar en real**: `#7C939A` (primera versión
del texto más apagado) daba ~3.4:1 sobre blanco, por debajo del mínimo
recomendado (4.5:1) — usado en TODAS las etiquetas de formulario de las
5 páginas. Sustituido por `#5F7981` (~4.8:1).

## Rediseño de cabecera/menús (2026-09-13)

Pedido explícito del usuario tras revisar la app en vivo desde el
móvil:
- **Menú de cuenta arriba a la derecha** (👤, en las 4 páginas): "📤
  Invitar a un amigo" (comparte el enlace de la app vía
  `navigator.share`, con fallback a copiar al portapapeles — mismo
  patrón que "Compartir ubicación" en `alarma.html`) y "🚪 Cerrar
  sesión" — sustituye al enlace "Salir" que vivía en el menú inferior
  (`.tabs-nav`).
- **Menú inferior** rediseñado: cada icono va dentro de un recuadro
  redondeado (`.tabs-nav a .icono`) en vez de flotar sobre fondo plano
  — pedido explícito: "que parece que están sacados de una excel".
- **`index.html`**: quitado el párrafo fijo de la cabecera y la nota
  "Coef. propio de este punto..." bajo MAREA (redundantes). Nuevo botón
  "ⓘ" expandible junto a "ÍNDICE DE MAR COMBINADO" y "ÍNDICE DE PESCA"
  que explica en una frase qué representa cada número (0-100, según
  nuestro propio algoritmo). "Qué se puede pescar" pasa a `<details>`
  por especie bajo el titular "¿Qué esperamos pescar hoy?", en vez de
  mostrar las 5-6 especies siempre expandidas de golpe. **Quitada el
  2026-10-08** (pedido de Mikel): la sustituye la tarjeta "Ventana de
  actividad por horas" (ver "Fichas de especies y ventana de actividad").

**3 bugs reales encontrados y corregidos probando en real en un iPhone
(PWA instalada), el mismo día del rediseño de arriba** — ninguno se
veía en escritorio, solo se detectaron con capturas reales del usuario:

1. **Menú inferior invisible en la PWA instalada**: en modo standalone
   (`apple-mobile-web-app-capable`), la app ocupa toda la pantalla
   incluida la franja del home indicator de iOS — sin ajuste de área
   segura, el contenido fijo del fondo puede quedar ahí. Arreglado con
   `viewport-fit=cover` en las 4 páginas + `body` a `100dvh` (con
   `100vh` de respaldo) + `.tabs-nav`/su padding-bottom sumando
   `env(safe-area-inset-bottom)` a los 64px de siempre. De paso se
   corrigió un `bottom: 54px` obsoleto en `.panel` (index.html) que
   seguía con la altura antigua del menú, antes del rediseño a 64px.
2. **Botón "✕" de cerrar el panel de spot, sin respuesta al toque**:
   16px sin padding es un objetivo táctil demasiado pequeño para un
   dedo (mínimo recomendado 44×44 en iOS/Android). Arreglado con
   padding + margen negativo (amplía la zona pulsable sin mover el
   icono visualmente) en `.panel .cerrar`.
3. **Ese mismo botón se iba con el scroll**: el panel de un spot es más
   alto que la pantalla de un móvil (hay que bajar el scroll para ver
   marea/corriente/índices), y el botón de cerrar no era `sticky` —
   dejaba de estar donde el usuario lo buscaba tras bajar el scroll.
   Arreglado con `position: sticky; top: 0` en `.panel .cerrar`,
   verificado en el navegador que se queda fijo tras 300px de scroll.

**Decisión de producto explícita, mismo hilo**: el usuario pidió que el
menú inferior se vea SIEMPRE, incluso con la ficha de un spot abierta
debajo — antes el panel (z-index 1000) podía quedar por encima del
menú (z-index 700) según la altura real en cada dispositivo. Ahora
`.tabs-nav` tiene z-index 1100 (por encima del panel) a propósito, para
garantizarlo pase lo que pase con el cálculo de alturas de cada móvil,
no solo confiando en el `bottom` offset del panel.

## Ideas aparcadas explícitamente (2026-09-13, no empezadas)

Tres pedidas por el usuario la misma noche del rediseño de arriba,
aparcadas a propósito por su tamaño/sensibilidad — no tocar sin
retomarlo expresamente con él:

- **Agente de "qué se está pescando ahora"**: agregar capturas reales
  de usuarios que hayan consentido (el checkbox de `login.html`,
  `consiente_uso_datos_capturas`, ya existe para esto) cruzándolo con
  los datos de temporada/temperatura ya en `ESPECIES` — "si no hay
  nada, sin comentarios, sin más" (nunca inventar). El usuario apuntó
  que el consentimiento podría acabar viviendo dentro del acuerdo de
  una futura suscripción en vez de un checkbox aparte — pendiente de
  que esa suscripción exista antes de diseñar esto del todo. Falta
  decidir un mínimo de capturas/usuarios distintos antes de mostrar
  nada agregado, para no des-anonimizar sin querer a quien haya
  pescado algo poco común en un spot con muy poca actividad.
- **Comprobación de normativa de pesca recreativa** al subir una foto
  de captura (talla mínima, cupo de piezas/kg por jornada) + un
  contador por salida que se ajusta según lo declarado. Requiere
  investigar tallas/cupos reales por Comunidad Autónoma (varían mucho,
  y España delega la competencia de pesca marítima recreativa en las
  CCAA) — dar un "OK" equivocado tendría consecuencias reales, así que
  esto necesita fuentes oficiales verificadas antes de escribir una
  sola regla, no unos valores aproximados.
- **Priorizar `spots_usuario` populares como candidatos para el robot
  de cámaras**: el robot de datos ya investiga fuentes nuevas por su
  cuenta (ver `ROBOT_REGLAS.md`) — la idea es darle una lista de
  ubicaciones personalizadas con más actividad como candidatas
  prioritarias en vez de buscar a ciegas. Documentación pendiente de
  añadir a `ROBOT_REGLAS.md`, no requiere código nuevo.

**Cuarta idea, pedida el 2026-09-14, misma categoría (aparcada, solo
investigación por ahora)**: **estimar la mar de fondo (swell de periodo
largo) combinando boyas exteriores + batimetría + imágenes de webcam**.
El oleaje de fondo viaja por aguas profundas con poca pérdida de
energía y a una velocidad de grupo calculable por su periodo, así que
en teoría se puede propagar la lectura de una boya exterior hasta cada
spot y contrastarla con la transformación por batimetría al acercarse a
la costa — calibrando ese modelo contra las boyas costeras que Puertos
del Estado ya tiene cerca de cada zona, mismo patrón que la calibración
de oleaje/coeficiente de marea que ya existe. Las webcams se ven más
como corroboración cualitativa (p.ej. % de espuma/rompiente visible)
que como fuente numérica independiente — visión artificial para altura
de ola real es un problema difícil y frágil (necesita calibración por
cámara, se rompe si alguien mueve la cámara). Añadido como tarea de
investigación para la pasada de "mareas y oleaje" del robot buscador de
fuentes (ver más abajo) — como todo lo que toca el índice de mar, sería
siempre una propuesta a confirmar, nunca un cambio directo.

**Quinta idea, pedida el 2026-09-15, misma categoría (aparcada, solo
diseñada por ahora, sin código)**: **botón de "trackeo" en `alarma.html`**
— quien va solo pulsa un botón, la app guarda su ubicación GPS cada
cierto intervalo (p.ej. 3 min) y la comparte con un contacto elegido, como
tranquilidad mientras dura la salida ("es una forma de estar tranquilo si
voy solo", palabras del usuario) — complementaria a la Alarma SOS (esa
avisa solo tras una caída detectada; esto es visibilidad continua elegida
a propósito, sin esperar a un incidente).

**Limitación técnica real que hay que dejar clara antes de construirlo**:
en iOS (Safari/PWA instalada, que es el uso principal de la app —
[[project-movil-primero]]), `watchPosition()`/`setInterval()` **se
pausan o se detienen en cuanto la pantalla se apaga o la app pasa a
segundo plano** — no hay geolocalización en background real sin ser una
app nativa con permiso "Always" (Costaviva es PWA, no tiene eso). Un
pescador con el móvil en el bolsillo y la pantalla apagada dejaría de
mandar ubicaciones sin ningún aviso — igual de peligroso que no tener el
botón, si se promete "cada 3 minutos" sin más matiz. Cualquier versión de
esto necesita, como mínimo: (a) dejarlo muy claro en la propia UI ("con
la pantalla encendida" o similar, no prometer algo que el sistema
operativo no permite cumplir), y/o (b) usar una notificación
persistente/Wake Lock API mientras el trackeo está activo para animar a
mantener la pantalla encendida, sabiendo que ni así hay garantía total.

**Diseño recomendado, no implementado todavía** (para cuando se retome):
reutilizar `contactos_emergencia` (ya existe, ya verificado con RLS) en
vez de crear una tabla de contactos aparte; nueva tabla
`trackeo_activo` (o similar) con `user_id`, `activo boolean`, y un
histórico de puntos `lat/lon/timestamp`, RLS igual que el resto
(`auth.uid() = user_id` para escribir; el contacto que recibe el trackeo
necesitaría una vía de lectura sin cuenta propia — probablemente un
enlace con token, no una cuenta Supabase, ya que un contacto de
emergencia no tiene por qué estar registrado en Costaviva). Igual que el
resto de ideas de esta sección: cuando se retome, es una propuesta de
diseño a confirmar con el usuario antes de escribir una sola línea de
RLS, no una implementación directa.

## Robot buscador de fuentes — 4 veces al día + 2 áreas 1x/día (2026-09-13)

Nuevo workflow `.github/workflows/robot-buscador-fuentes.yml`, pedido
explícito del usuario: investigar fuentes nuevas (cámaras, mareas y
oleaje, corrientes, presión) 4 veces al día, no solo en la pasada
nocturna. Un solo workflow (no 4 separados, decisión explícita del
usuario) que rota de área según qué cron lo disparó
(`github.event.schedule`), invocando una sesión de Claude Code en modo
no interactivo (`claude -p ... --dangerously-skip-permissions`) que
sigue las mismas reglas de `ROBOT_REGLAS.md` que la rutina nocturna
externa (nunca inventar datos, límite de volumen para aplicar cambios
directos, interruptor `ROBOT_PAUSADO`). Hasta el 2026-09-20 publicaba
además su propio resumen en el mismo Issue "Informe diario — Costaviva"
que ya usa `daily-report.yml` — ver el aviso más abajo, esa parte se
quitó.

**Ampliado el mismo día con 2 áreas más**, pedidas explícitamente por el
usuario, cada una 1 vez al día (no 4, a diferencia de las originales —
ver `ROBOT_REGLAS.md`, sección "Buenas prácticas de otras apps y
biología de especies"):
- **Buenas prácticas de otras apps** (Windy, Tides4fishing, Fishbrain,
  Meteoblue, Puertos del Estado, AEMET...) — qué datos en tiempo real o
  funciones tienen que Costaviva no. Siempre propuesta en `ROBOT.md`,
  nunca implementación directa (es una decisión de producto por
  definición).
- **Migración y cría de especies** — épocas de migración y rangos de
  temperatura para reproducción/cría/reposo de las especies de
  `ESPECIES` (`diario.html`), para enriquecer eso o `indicePesca` más
  adelante. Mismo criterio de "nunca inventar un dato" que los
  sinónimos regionales; siempre propuesta, nunca cambio directo.

**Limitación importante que hay que recordar**: la herramienta de cron
de una sesión de Claude Code normal (`CronCreate`) es solo de esa
sesión — se borra al cerrarla y caduca a los 7 días. Por eso esto se
montó como GitHub Action (igual que los otros 5 workflows del repo),
no como algo programado desde dentro de una conversación — es la única
vía duradera y versionada que esta sesión puede crear por sí misma. La
rutina nocturna "principal" (la que escribe en `ROBOT.md` con más
profundidad) sigue viviendo en otro sitio fuera de este repo, con una
cadencia y permisos que esta sesión no puede ver (limitación ya
reconocida arriba).

**Pendiente antes de fiarse del schedule** (mismo criterio que el
resto de rutinas de este repo): añadir el secret `ANTHROPIC_API_KEY` a
GitHub Actions (Settings → Secrets → Actions — es un almacén distinto
al de Cloudflare Pages, aunque se reutilice el mismo valor que ya usa
`functions/identificar-captura.js`) y probar con `workflow_dispatch`
antes de esperar a que dispare solo.

**Recortado el 2026-09-16 — gasto real de API más alto de lo esperado
en la cuenta (60 USD en un día), revisado junto con el usuario.** Las 4
áreas de datos en tiempo real verificables (cámaras, mareas/oleaje,
corrientes, presión) se quedan a diario. Las 4 de
"investigación/contenido, solo propuesta en `ROBOT.md`, nunca aplicación
directa" (caudal de ríos, buenas prácticas de otras apps, migración/cría
de especies, estudios académicos) pasan de diario a **semanal**, cada
una un día distinto (martes/miércoles/jueves/viernes) — no tenían la
misma urgencia que las de datos en tiempo real (nada se aplica solo,
siempre se revisa a mano) y eran las que más volumen de sesión sumaban.
Además, `--model claude-sonnet-5` y `--max-turns` fijados
explícitamente en este workflow y en `robot-experiencia-usuario.yml`
(antes ninguno de los dos limitaba modelo ni turnos — una sesión podía
quedarse investigando sin tope). **Corrección 2026-09-17**: esta
entrada decía "40" para los dos workflows, pero `robot-buscador-
fuentes.yml` se había quedado en `--max-turns 25` — insuficiente para
la tarea (búsquedas web + verificación HTTP + editar `ROBOT.md` +
a veces commit/push), así que casi todas las pasadas desde el
2026-09-16 agotaban el límite antes de llegar a escribir la entrada en
`ROBOT.md` o el resumen del Issue diario (perdían el trabajo entero de
la pasada, no solo fallaba el job en rojo). Subido a 40 (en su momento
igualado con `robot-experiencia-usuario.yml`, que ese mismo día se
subió otra vez a 60 — ver el párrafo siguiente).

**Quitada la publicación al Issue en cada pasada (2026-09-20)**, pedido
explícito del usuario tras notar que le llegaba "el informe" repetido
hasta 4 veces al día: cada una de las 4 pasadas diarias
(cámaras/mareas/corrientes/presión) editaba el Issue "Informe diario —
Costaviva" por su cuenta, además de escribir en `ROBOT.md` — como
`daily-report.yml` ya lee todo lo añadido a `ROBOT.md` en las últimas
24h y hace una única síntesis diaria, esa publicación aparte era pura
redundancia (cada edición generaba su propia notificación). Quitado el
paso "Publicar el resumen en el Issue" de
`.github/workflows/robot-buscador-fuentes.yml` — el robot sigue
escribiendo en `ROBOT.md` exactamente igual que antes, solo deja de
tocar el Issue directamente. Con esto, el único momento del día en que
se actualiza el Issue vuelve a ser la síntesis de `daily-report.yml`
(una vez al día).

**Continuación del arreglo, mismo día (2026-09-20)**: el usuario
confirmó que quería exactamente un informe al día, a las 08:00 —
resultó que `robot-experiencia-usuario.yml` (diario) y
`robot-patrones-uso.yml` (semanal, sábados) tenían el mismo patrón
redundante (escribir en `ROBOT.md` Y publicar aparte en el Issue), así
que se les quitó el mismo paso "Publicar el resumen en el Issue" —
ambos siguen escribiendo en `ROBOT.md` sin cambios. Para no perder sus
hallazgos al dejar de publicarse aparte, el prompt de síntesis de
`daily-report.yml` se amplió con una sección nueva, '## 🧪 Experiencia
de usuario y patrones de uso', entre "Trabajo interno" y "Trabajo
externo" — instruida para copiar los hallazgos del robot de experiencia
de usuario con el mismo detalle que trae `ROBOT.md` (nunca diluirlos a
"todo bien" si hay un bug real) y para decir explícitamente "no le
tocaba pasar esta semana" los días que no sea fin de semana, en vez de
inventar que no hubo novedades (mismo criterio ya usado para el robot
de especies, que solo corre los jueves).

Además, pedido explícito del usuario tras preguntarle si "08:00" se
refería a hora UTC o a hora de España: **hora de España**. Hasta
entonces el cron estaba fijado a "siempre 08:00 UTC exactas" (decisión
del 2026-09-15, para evitar la deriva por el cambio de hora) — eso en
verano llega a las 10:00 hora de España, no a las 08:00. Como el cron de
GitHub Actions no entiende zonas horarias ni DST, la solución no es un
único cron: se declaran las dos horas UTC candidatas (`13 6 * * *` para
cuando rige CEST/verano, `13 7 * * *` para cuando rige CET/invierno) y
un job nuevo, `decidir_hora`, usando `TZ="Europe/Madrid" date +%z`
(tzdata real del runner, conoce las fechas de cambio de hora sin
calcularlas a mano) decide cuál de las dos pasadas de hoy corresponde de
verdad — la otra sale y no hace nada (ni gasta Claude Code ni toca el
Issue), así nunca salen dos el mismo día. El job `informe` ahora
depende de `decidir_hora` vía `needs:` + `if:
needs.decidir_hora.outputs.ejecutar == 'true'`.

**Aviso importante que quedó documentado, no resuelto**: revisando
`gh run list --workflow=daily-report.yml` para verificar todo esto, las
pasadas reales de las últimas semanas han salido sistemáticamente con
4-5h de retraso sobre la hora programada (ej. programada 08:13 UTC,
ejecutada de verdad ~13:00 UTC) — **pese a que el ajuste de minuto
suelto del 2026-09-19 se hizo justo para evitar esto**. Es el propio
planificador de GitHub Actions bajo carga global (el repo es público,
sin límite de concurrencia propio que lo explique) — no hay ajuste de
cron que lo arregle del todo. El usuario no ha pedido investigar esto
más a fondo todavía; si se vuelve a tocar este workflow, no dar por
hecho que la hora de entrega real va a coincidir con la programada.

**Mismo problema encontrado también en `robot-experiencia-usuario.yml`,
mismo día (2026-09-17), pero enmascarado**: ese workflow tiene
`continue-on-error: true` en el paso de Claude Code, así que cuando
agota `--max-turns` el job queda en **verde** en GitHub Actions en vez
de en rojo — solo se nota porque el Issue "Informe diario" muestra el
mensaje de reserva "⚠️ El robot de experiencia de usuario no dejó
informe esta pasada". La pasada del 2026-09-16 sí completó dentro de 40
turnos y encontró 2 bugs reales (mareas absurdas en spots mediterráneos
de marea casi nula, y `eliminar_grupo()` sin desplegar en producción —
ver el detalle en `ROBOT.md`), pero la del 2026-09-17 agotó el límite y
perdió el informe entero. Subido `--max-turns` 40→60 ahí también. **Para
la próxima vez que se revise este workflow: un job en verde no garantiza
que la pasada terminara de verdad** — comprobar siempre el contenido real
del Issue, no solo el color del check.

**Corrección a la limitación de arriba, encontrada la misma sesión**: la
"rutina nocturna principal" SÍ es visible e inspeccionable — no vive
fuera del alcance de una sesión de Claude Code, vive como una **rutina
en la nube** (`claude.ai/code/routines`, herramienta `RemoteTrigger`/skill
`schedule`, distinta de `CronCreate`) — persiste igual que un GitHub
Action, no caduca a los 7 días ni se borra con la sesión. Es
"Fishnow - Calibracion y salud nocturna" (diaria, 01:12 UTC) más
"Fishnow - Robot de datos (fuentes, auditoria, calibracion)" (semanal).
**Hallazgo más importante de esa misma revisión**: la cuenta tiene
además **~10 rutinas en la nube de Pólizas.ai**, varias más frecuentes
que cualquier cosa de este repo (una cada 6h, una 3x/día) — es multi-
proyecto, así que un gasto alto en un día concreto no implica
necesariamente que la causa esté en Fishnow. Dos de las de Pólizas.ai
(Diccionario del sector, antes cada 6h; Catálogo de mercado, antes
3x/día) se bajaron a diario ese mismo día como parte de este ajuste.
Antes de asumir que un gasto alto viene de este repo, revisar también
`RemoteTrigger`/`claude.ai/code/routines` de la cuenta completa, no solo
los workflows de este repo.

## Tareas cada 30 min: las lanza pg_cron, no el `schedule:` de GitHub (2026-09-28)

GitHub trata los `schedule:` como "cuando pueda": `camaras-salud.yml` y `notificar-altas.yml`, programadas cada 30 min, corrían ~7 veces al día. No es por coste: el repo es público y Actions no cobra. Ahora pg_cron (Supabase) las lanza puntualmente vía la API de GitHub (`workflow_dispatch`, que GitHub arranca al momento): migración `20260928160000_programador_workflows_github.sql`, función `lanzar_workflow_github()` con lista cerrada de workflows permitidos.
- La clave de GitHub (fine-grained, solo este repo, permiso Actions: Read and write) vive en Supabase Vault como `github_lanzar_workflows`. Se guarda con `guardar-token-programador.yml` desde el secret `PROGRAMADOR_GITHUB_TOKEN`; ese workflow hace además una prueba real (204 = funciona). **Si la clave caduca o se rota, actualizar el secret y relanzarlo.** Nunca pegarla en el chat ni en el editor SQL.
- El `schedule:` de los dos workflows se queda como respaldo, con `concurrency` para que dos ejecuciones no se solapen.
- Para añadir otra tarea: añadir su fichero a la lista de `lanzar_workflow_github()` y un `cron.schedule` nuevo, en una migración.
- **Estado:** hasta el 2026-10-08 no funcionaba (sin clave en Vault: camaras-salud.yml corrió 50 veces por `schedule` y 6 a mano en 10 días, en vez de ~480). La clave ya está guardada (prueba 204 del 2026-10-08, 16:09 UTC); cada trabajo nuevo de pg_cron solo empieza a correr cuando se aplica su migración. `espuma-camaras.yml` se añade a la lista en `20261008210000_programador_espuma_camaras.sql`, y `robot-marketing-instagram.yml`/`robot-reel-instagram.yml` en `20261009130000_programador_marketing.sql` (calendario de redes; misma lista de seis que `20261009140000_programador_aprendizaje.sql`, que añade `aprendizaje-semanal.yml`). La clave ya está en Vault (prueba 204 del 2026-10-08, 16:09 UTC).
- **Robots nocturnos de la matriz (2026-12-04)**: `series-spots.yml` a las
  01:03 UTC y `matriz-momentos.yml` a las 03:03 UTC, en
  `20261204230000_programador_series_matriz.sql` (**sin aplicar**, pendiente
  del sí de Mikel; misma clave de Vault, ningún secreto nuevo). Horas elegidas
  para no coincidir con los pesados de la noche: copia-bd 02:17,
  lonjas-historico 02:41, retención (domingos) 03:17, vigía del esquema 03:41.
  El `schedule:` de cada uno se queda de respaldo, pero con el paso
  «¿Ya corrió hoy?» de `flota-ais.yml` (si hay un `workflow_dispatch` de hoy,
  UTC, que no falló, no hace nada): las series gastan cuota de Open-Meteo y
  no deben correr dos veces. Test: `test/programador-series-matriz.test.js`
  (la lista cerrada es la anterior más estos dos, y todo lo que lanza pg_cron
  está en ella). `probar` del 2026-12-04: era la única pendiente; crea la
  función y los trabajos 27 y 28, y ROLLBACK.

## Cámaras caídas: fuera de la vista a las 24 h, e IPCamLive resuelto en vivo (2026-09-28)

- **Más de 24 h sin señal = se oculta** (`camaraRetirada()` en `index.html`). Una noche dura ~12 h, así que 24 h es una caída real, casi siempre del proveedor (cantabria.es y SOCIB llevan días caídos). Se quita el punto del mapa y el panel dice, en tono neutro, que no está emitiendo. Vuelve sola cuando `camaras-salud.yml` la ve emitir; no hay que tocar nada. Motivo (pedido del usuario): un punto rojo permanente da imagen de app rota a quien llega por primera vez y resta suscripciones.
- **Congelada = cuenta desde que la imagen dejó de cambiar** (2026-10-11). Con `frame_congelado` la lectura es "buena" y `ultima_senal_en` se renueva cada 30 min, así que nunca llegaba a 24 h (Pasaia, 4 días con la foto del 7 de octubre). `/prevision` manda `congeladaDesde` (`hash_desde`) y `inicioSinSenal()` lo usa. Las de SOCIB (calamillor, sonbou, muro) se quitaron ese día: imágenes paradas desde 2024-2025; Muro tiene un enlace de YouTube. El monitor guarda `origen_<código>` en vez de `http_502` (ver `ROBOT_REGLAS.md`).
- **Punto de cámara del mapa = lo que verá el usuario en la ficha** (2026-10-11, Mikel: "Verde = cámara. Rojo = no cámara"). Regla única `estadoCamaraSpot()` en `assets/js/camaras-externas.js` (test `test/estado-camaras.test.js`), la usa `pintarPuntoCamara()` de index.html en TODOS los spots de España y Portugal (en NZ no: `/prevision?region=nz` no trae `camaras`). Verde: la propia sin `sinSenal` (la reserva cuenta, el proxy cambia solo de fuente) o una de terceros con motivo `ok`. Rojo: ninguna funciona (propia sin señal, congelada u oculta por > 24 h, retirada del código, o el spot no tiene cámara). Las de terceros `no_verificable_*` (MEO, CoroLive: 403 a los robots) cuentan como verde (decisión de Mikel, 2026-10-11); la rutina de cámaras caídas las mira a mano el día 1 de cada mes (ROBOT_REGLAS.md, "Revisión mensual...") y marca las caídas de verdad con `caida_comprobada: { fecha, nota }` en su entrada (`externaMarcadaCaida`: fuera de la ficha y del color). `inicioSinSenal()` = la más antigua de `ultimaSenalEn` y `congeladaDesde`.
- **El robot ya no da por sana una cámara con error del origen** (`scripts/camaras/decidir-estado.mjs`, 2026-10-11): `origen_4xx/5xx` o `http_4xx/5xx` = sin señal desde el primero (el parte decía "✓ suances: origen_522" y salían en verde); solo `sin_respuesta`, `error_descarga` y `frame_plano` esperan a la segunda pasada. Un fallo tampoco saca del rojo a una cámara cuyo último fotograma ya estaba congelado más de 3 h.
- **IPCamLive (Santoña, Sopelana)**: cambia servidor y streamid sin aviso (se rompieron el 21, el 25 y el 28 de septiembre). `functions/webcam/hls/[slug].js` resuelve el alias del reproductor en cada petición y redirige al stream real. Si falla, redirige a la última URL conocida. `index.html` y `comprobar-camaras.mjs` apuntan a `/webcam/hls/<slug>`. **No volver a pegar la URL final en el código**: si cambia el alias, se cambia en `IPCAMLIVE` de ese fichero. Test: `test/webcam-ipcamlive.test.js`.

## Cámaras con mar: se integran siempre, y el robot ya puede crear spots (2026-09-25)

Pedido explícito del usuario, a partir de un caso que recordaba de días
atrás ("había una cámara en una playa de Galicia, pero como no era spot no
la incluiste"): **en la pasada de cámaras, toda cámara con mar a la vista
se integra, y si no existe spot para ese punto, se crea**. Antes se
quedaban solo anotadas en `ROBOT.md` como candidatas.

Al investigarlo salieron **dos** bloqueos, no uno — y el segundo era el más
dañino porque nadie lo había visto:

1. **Sin spot, no se integraba.** Crear un spot era decisión de producto,
   así que solo se proponía. Caso real: la pasada del 2026-09-14 verificó
   11 cámaras de MeteoGalicia (Burela, Viveiro, Cariño, Cedeira,
   Narón/Aldea Nova, Arteixo, Ribeira/Sálvora, Vilanova/Corón,
   Marín/Aguete, Bueu/Ons, Poio/Castrove) y no integró ninguna, porque el
   norte de Lugo y Ferrolterra no tienen spot fijo. La pasada del
   2026-09-21 volvió a esa zona y concluyó "no hay ningún spot fijo sin
   cámara aquí" — las 11 seguían intactas.
2. **El límite de volumen le prohibía tocar `functions/` — así que no podía
   integrar NINGUNA cámara de imagen fija, ni siquiera en spots que ya
   existían.** `WEBCAMS` vive en `functions/webcam/[slug].js`, y la "Red de
   seguridad de la automatización" de `ROBOT_REGLAS.md` veta cualquier
   cambio directo en `functions/`. Eso es lo que dejó las 7 cámaras de
   Windy Webcams de la pasada de Portugal del 2026-09-23 en "sin integrar
   todavía" pese a estar verificadas y ser de spots ya creados. El robot
   llevaba semanas encontrando cámaras que estructuralmente no podía
   aplicar.

**Regla nueva**: sección "Cámara con mar a la vista → se integra siempre, y
si no hay spot se crea" en `ROBOT_REGLAS.md`, con las tres referencias
cruzadas puestas para que no se contradiga con las reglas que ya había (el
bullet de "decisión de producto → solo proponer", la regla de
`puntaluzero`, y el límite de volumen). Lo que define:

- **Qué cuenta como "tiene mar"**: mar abierto, playa, rompiente, ría,
  bocana, y también la dársena de un puerto o marina (se pesca desde los
  muelles). No cuentan ríos de interior, embalses, ni una cámara donde el
  mar es una franja lejana de la que no se puede leer el estado del agua.
  **Se decide mirando la imagen con `Read`, nunca por el nombre de la
  cámara** — una "playa de X" puede estar apuntando al paseo. Si la fuente
  es solo HLS y no se puede sacar un fotograma en esa pasada, no se crea el
  spot: se propone diciendo que la comprobación visual no se pudo hacer.
- **Crear un spot son 7 puntos de edición**, no uno: `SPOTS` en
  `index.html` *y* en `functions/prevision.js` (si falta en una de las dos,
  el spot nace en S/D permanente), el Set de especies por zona,
  `SPOTS_CON_WEBCAM`, la cámara en `WEBCAMS`/`WEBCAMS_HLS`, y las listas
  manuales de `comprobar-camaras.mjs` y `medir-turbidez.mjs`.
- **Comprobación obligatoria que evita un spot nacido roto**: pedir de
  verdad a la Marine API de Open-Meteo el `lat`/`lon` nuevo antes de
  commitear. Si la coordenada cae tierra adentro devuelve `null` en todo, y
  el spot se publica sin oleaje, marea ni temperatura. La coordenada es
  donde se pesca (la playa, el muelle), no donde está montada la lente.
- **Campos de siembra a cero**, nunca a un valor plausible inventado —
  `indiceMar()` ya devuelve `null` (S/D) hasta que el spot tenga un fetch
  real de `/prevision`, así que no se llega a mostrar nada falso.
- **Tope de 5 spots nuevos por pasada** (integrar cámaras en spots que ya
  existen no cuenta contra el tope). El resto queda como cola en `ROBOT.md`
  para la siguiente pasada de esa zona.
- **La excepción al límite de volumen es acotada a propósito**: vale solo
  para esos puntos de edición y solo de forma aditiva. Cualquier otro
  cambio en `functions/` o `supabase/` sigue con la regla de siempre.

`ROBOT_REGLAS.md` lleva además una "Cola pendiente de arranque" con las 7
de Portugal, las 11 gallegas y `puntaluzero`, para que el robot las recoja
cuando la rotación vuelva a sus zonas en vez de redescubrirlas.

**Compromiso asumido a sabiendas**: el robot hace commit y push directo a
`main`, sin rama ni preview, y crear un spot SÍ tiene efecto visible para
el usuario — así que esto se salta la disciplina de "rama + preview antes
de mergear" del final de este fichero. Se acepta porque era lo pedido ("si
no existe spot, se crea"), y en su lugar las guardas son la comprobación
real contra Open-Meteo, los `node --check` obligatorios, el tope de 5 y el
carácter puramente aditivo del cambio. Si algún día se prefiere lo
contrario, la alternativa natural es que el robot abra un PR en vez de
empujar a `main` — pero eso vuelve a convertirlo en una propuesta.

**Aviso operativo encontrado el mismo día: el robot estaba parado, no
inactivo.** Las 4 pasadas del 2026-09-24 fallaron a los ~20 segundos con
`Credit balance is too low` — la `ANTHROPIC_API_KEY` de GitHub Actions se
quedó sin saldo, así que la última entrada real en `ROBOT.md` era del
2026-09-20 pese a que los crons seguían disparando. **Ninguna regla nueva
de este repo sirve de nada mientras eso siga así.** Para la próxima vez que
parezca que el robot "no encuentra nada": mirar primero
`gh run list --workflow=robot-buscador-fuentes.yml` y, si los fallos duran
~20s, es saldo de API, no la tarea — un fallo de saldo es indistinguible de
"sin novedades" si solo se mira el Issue diario.

## Panel de administrador (2026-09-13)

Pedido explícito del usuario: "como en Pólizas.ai", ver quién está
inscrito, pudiendo pausarlo o eliminarlo. `admin.html` — no aparece en
el menú inferior de ninguna otra página; el acceso visible es un icono
⚙️ junto al botón de cuenta (`title="Admin"`), solo pintado para
la cuenta del administrador (antes se comparaba su email en JS en las 4
páginas con cabecera; desde 2026-11-05 lo decide la RPC `es_admin()`). Esa comprobación en el cliente es solo
para no anunciar el icono a nadie más — la seguridad real está en
Supabase. La propia `admin.html` tiene su cabecera a juego con el
resto de la app: botón "← Volver al mapa" + botón de cuenta con
desplegable para cerrar sesión (pedido explícito tras el primer
despliegue: "no tengo botón para echar para atrás").

**Decisión de diseño clave**: nada de esto usa `service_role` ni un
segundo endpoint de Cloudflare. Tres funciones `security definer` en
Postgres (`supabase/migrations/20260913090000_panel_administrador.sql`):
- `es_admin()` — `auth.email()` igual a la cuenta del administrador. **Pendiente de
  aplicar (2026-10-07, comun auth.md A4):** `20261007150000_admin_por_tabla.sql`
  la cambia a `exists` en `public.administradores` (por `user_id`, sin
  policies). Al aplicarla, actualizar `supabase/baseline-seguridad.json`.
- `admin_listar_usuarios()` — salta el RLS de `perfiles` (que solo deja
  ver la fila propia) SOLO si `es_admin()`.
- `admin_fijar_acceso(user_id, aprobado)` — "pausar" reutiliza la
  columna `perfiles.aprobado` que ya existía y ya estaba probada
  (login.html bloquea el acceso si es `false`) — no hace falta una
  columna "pausado" aparte, es el mismo estado real. Bloquea que el
  admin se pause a sí mismo.
- `admin_eliminar_usuario(user_id)` — borra directamente de
  `auth.users` (el rol que ejecuta la función tiene permiso sobre el
  esquema `auth`, no hace falta la Admin API ni service_role);
  cascada automática a todas las tablas de usuario por las FK ya
  existentes (`references auth.users(id) on delete cascade`).
  Bloquea que el admin se elimine a sí mismo. **Irreversible** —
  `admin.html` pide confirmación con `confirm()` antes de llamarla.

**Bug de seguridad real encontrado y corregido en la misma sesión**
(`20260913091500_fix_es_admin_null.sql`): `es_admin()` devolvía `NULL`
(no `false`) sin sesión, porque `auth.email() = 'x'` con `auth.email()`
NULL da NULL — y en PL/pgSQL `if not es_admin()` con NULL nunca entra
en la rama, así que las funciones no rechazaban llamadas sin
autenticar. Detectado probando con la sola anon key (`admin_fijar_acceso`
devolvía `204` en vez de un error) antes de dar el panel por bueno.
Corregido con `coalesce(..., false)` en `es_admin()`. Verificado tras
el fix: las 3 funciones rechazan con `400 "no autorizado"` sin sesión.

**Probado en real con datos reales** (2026-09-13): el panel muestra
correctamente los usuarios registrados hasta ahora, incluidas las
altas nuevas del mismo día; pausar/reactivar probado de verdad sobre
uno de los alias de prueba del administrador (restaurado a como estaba
después).
"Eliminar" no se ha probado en real todavía (es irreversible) — la
capa de autorización sí está verificada.

## Estaciones de monte (precipitación/presión real) — en curso, 2026-09-14

Pedido explícito del usuario tras investigar el hueco de `caudal: null`
en los ríos vascos de `RIOS` (`index.html`) — ver el comentario en
`functions/prevision.js` sobre URA/Bizkaia bloqueando el acceso
automático. Idea: usar precipitación/presión real de estaciones de
monte (en vez de solo el modelo de Open-Meteo) como dato complementario
donde no hay caudal real. Alcance decidido con el usuario: **solo
rellenar el hueco de los ríos vascos** (no un rediseño de todo `RIOS`),
**Euskalmet para Euskadi, AEMET para el resto**.

**Email propio del proyecto para altas externas**: `datos@costaviva.org`
(Cloudflare Email Routing, activado 2026-09-14 — reenvía al Gmail del
usuario, sin buzón real). Mismo criterio que las direcciones de Resend
(`sos@`/`avisos@`/`noreply@`): nunca mezclar altas de servicios externos
con el email personal del usuario.

**AEMET OpenData — hecho y verificado**: alta en
`https://opendata.aemet.es/centrodedescargas/altaUsuario` con
`datos@costaviva.org`. Key obtenida y probada con una petición real
contra `/opendata/api/observacion/convencional/todas` (patrón de dos
pasos: esa llamada devuelve una URL corta en `datos`, hay que hacer un
segundo `GET` a esa URL para las lecturas reales) — confirmado en vivo:
Bilbao Aeropuerto, Santander Aeropuerto y Donostia Aeropuerto con
`prec` (precipitación de la hora) y `pres`/`pres_nmar` (presión) reales
del 2026-09-14. Cobertura nacional (~10.000 lecturas de golpe, todas
las estaciones), sirve para "AEMET para el resto".

**Caduca cada ~100 días (~3 meses) — decodificado del propio JWT
devuelto**: `iat` 2026-09-14, `exp` **2026-12-23**. Antes de esa fecha,
pedir una key nueva desde el mismo formulario con `datos@costaviva.org`
(la vieja deja de funcionar, no hay renovación automática) y
actualizar el secreto `AEMET_API_KEY` en Cloudflare Pages. **Recordar
esto explícitamente la próxima vez que se toque este fichero cerca de
esa fecha.**

Guardada como secreto `AEMET_API_KEY` en Cloudflare Pages (Settings →
Environment variables), nunca en el repo — mismo patrón que
`RESEND_API_KEY`.

**Implementado en código y verificado end-to-end en preview
(2026-09-14)**: `ESTACIONES_AEMET` + `datosEstacionesAemet()` en
`functions/prevision.js` (25 estaciones curadas, código `idema` +
coordenadas verificados uno a uno con una petición real antes de
escribirlos), expuesto en `/prevision` como `estacionesAemet`. En
`index.html`, marcador propio (🌧, sin dato inventado — igual que las
boyas, si no hay lectura real no se dibuja) que al pulsar abre un modal
con el detalle completo (precipitación, presión, temperatura,
viento...).

**Incidente real al configurar el secreto en Cloudflare Pages, mismo
día — para la próxima vez que algo similar "no llega" pese a estar bien
puesto**: la variable `AEMET_API_KEY` aparecía correctamente en el
dashboard (nombre bien, en el proyecto correcto, en Preview) pero
`context.env.AEMET_API_KEY` seguía dando el mismo error que si no
existiera — **se había guardado con el valor vacío** (un fallo de
copia/pegado en el propio formulario de Cloudflare, no nuestro). La
forma real de diagnosticarlo, más rápida que pelearse con los logs del
dashboard: añadir temporalmente al `Response` de la function un campo
con `Object.keys(context.env)` (nombres de variables, nunca valores) y
opcionalmente `.length` de la sospechosa — confirma en segundos si el
problema es "no existe la variable", "existe pero vacía", o el propio
código. Quitar el campo debug en cuanto se resuelva, nunca dejarlo en `main`.
("Retry deployment" sí recoge el valor actual de las variables al
volver a desplegar — lo que no hace es refrescar solo, hace falta
relanzarlo a mano tras cambiar una variable.)

**Pendiente, bloqueado del lado de Euskalmet**: perfil creado en
`https://api.euskadi.eus/met01uiApiKeyUsersWar/` con `datos@costaviva.org`
(dos intentos, 2026-09-14), pero el correo con la API key **nunca ha
llegado** — confirmado que no es un problema nuestro: MX/SPF de
`costaviva.org` están bien propagados (verificado con DNS real) y el
usuario revisó los logs de Cloudflare Email Routing. A diferencia de
AEMET (instantáneo), Euskalmet parece pasar por gestión/aprobación
manual (típico de una administración pública) — puede tardar. No
reintentar el alta ni tocar DNS por esto. **2026-09-14, mismo día**:
enviado email a soporte de Open Data Euskadi (`opendata@euskadi.eus`,
contacto oficial confirmado en su documentación) explicando el
problema. Respondieron pidiendo probar el acceso por **XLNets**
(sistema de identificación electrónica del Gobierno Vasco) — probado,
pero el email prometido **sigue sin llegar**, mismo síntoma que antes.
Refuerza que el problema es de Euskalmet, no nuestro: la key de AEMET
llegó instantánea a la misma dirección (`datos@costaviva.org`), así que
la recepción de correo funciona bien cuando el remitente lo hace bien.
Se ha respondido a soporte con este detalle — a la espera de nuevo. Una vez haya key,
guardar como `EUSKALMET_API_KEY` (mismo patrón) y entonces sí escribir
el código en `functions/prevision.js` (nueva función a estilo
`datosCaudalTodos()`) que, para los ríos vascos de `RIOS`, cruce por
CCAA/bounding box qué fuente usar y devuelva precipitación/presión real
de la estación de monte más cercana a la cabecera de cada río
(candidatas ya identificadas por su ubicación: Oiz — cabecera compartida
de Lea y Oka —, Urkiola, Berriatua, Sodupe). Nada de esto se ha
implementado en código todavía, solo la parte de credenciales.

## Webcams en vídeo de Gipuzkoa + turbidez + capas del mapa (2026-09-14)

Misma sesión que lo de arriba, tres piezas más añadidas en la rama
`feat/estaciones-monte-gipuzkoa`, verificadas de extremo a extremo:

**Webcams en vídeo real (HLS)** — 6 playas de Gipuzkoa (Hondarribia,
Donostia/Zurriola, Orio, Zarautz, Deba, Mutriku/Mutrikukaia), fuente
Diputación Foral de Gipuzkoa, CORS abierto (`Access-Control-Allow-Origin:
*`), cargadas directas sin proxy propio (`WEBCAMS_HLS` en `index.html`).
`puntuacionOleajeVisual()` generalizada para analizar tanto `<img>` como
`<video>`; para vídeo se capturan 3 frames espaciados 2.5s y se descarta
el que más se aparta de los otros dos (posible giro de cámara panorámica
a media captura) antes de promediar. **Bug real encontrado y arreglado
probando en vivo**: Chrome devuelve `"maybe"` en
`video.canPlayType('application/vnd.apple.mpegurl')` (válido según el
propio estándar, no implica soporte real) — el código comprobaba eso
antes que `Hls.isSupported()`, así que Chrome entraba siempre por la
rama "nativa" y el vídeo se quedaba colgado sin pedir nada al stream.
Arreglado invirtiendo la prioridad (hls.js primero siempre que esté
disponible). **Confirmado funcionando en un Chrome real del usuario**
tras el arreglo. Nota para la próxima vez que haga falta depurar vídeo/
HLS: el navegador automatizado de esta sesión (Claude in Chrome) no
decodifica bien streams HLS reales (manifiesto y segmentos se
descargaban perfectos vía `fetch()`, pero hls.js nunca llegaba a pedir
un fragmento) — es una limitación de ese entorno de pruebas, no del
código; para depurar reproducción de vídeo de verdad, pedir al usuario
que pruebe en su propio navegador en vez de fiarse de la automatización.

**✅ Quitada del todo (2026-09-15): la "lectura visual" de oleaje
(`puntuacionOleajeVisual()`/`etiquetaOleajeVisual()` de arriba) resultó no
ser un problema de umbral mal puesto, sino de raíz — la métrica confunde
"muchos bordes de alto contraste" con "oleaje".** Reportado por el
usuario ("por qué pone esto siempre?"), investigado descargando 5
imágenes reales de cámaras de proveedores distintos y replicando el
cálculo exacto en Node (`sharp`) fuera del navegador: Laredo y Calpe
(puertos deportivos llenos de barcos amarrados, agua totalmente en calma)
puntuaron 93 y 100 — MÁS alto que Bakio (58, oleaje real con espuma) —
porque los cascos/mástiles/reflejos de los barcos generan tantos "bordes"
como la espuma de una ola rompiendo. Mundaka, con el mar liso, ya
puntuaba 38 (por encima del umbral de "rompiente", 35) solo por el ruido
de sensor/compresión JPEG y los edificios de la orilla en el recorte
inferior. No hay un único umbral que separe bien ambos casos porque el
puerto en calma ya puntúa por encima del mar agitado de verdad — subir el
umbral rompería la detección real (Bakio, 58) antes de dejar de marcar
falsos positivos en los puertos. Decisión del usuario, con este hallazgo
ya sobre la mesa: quitar la función entera en vez de intentar excluir a
mano las ~15 cámaras de puerto/marina de `SPOTS_CON_LECTURA_VISUAL`. Se
borraron `SPOTS_CON_LECTURA_VISUAL`, `analizarFrame()`,
`puntuacionDeGris()`, `diferenciaMediaGris()`, `puntuacionOleajeVisual()`,
`promedioVisualMultiFrame()`, `etiquetaOleajeVisual()`,
`actualizarLecturaVisual()`/`actualizarLecturaVisualVideo()` y el `<div
id="lecturaVisual">` de los dos paneles de webcam (imagen fija y HLS) —
las webcams en sí (imagen y vídeo HLS) se quedan igual, solo desaparece
el indicador "👁 ...". Los comentarios de
`scripts/turbidez/medir-turbidez.mjs` que citaban esta función (es un
cálculo HSV independiente, nunca importó nada de `index.html`) se
actualizaron para no referenciar algo que ya no existe.

**Turbidez relativa del agua** — pieza completa nueva (no confundir con
el oleaje visual, es un cálculo aparte): tabla `turbidez_historico`
(migración `20260914100000_turbidez_historico.sql`,
aplicada), endpoint `/registrar-turbidez` (mismo `CRON_SECRET` que
`/registrar-presion`), workflow diario `turbidez.yml` (mediodía Madrid,
runner de GitHub Actions con `sharp`+`ffmpeg` porque Cloudflare Workers
no tiene API de imagen/vídeo) que analiza saturación/tono HSV del agua
de cada webcam (imagen fija y vídeo) y lo guarda. Nunca se compara un
spot contra otro (el ángulo de cada cámara lo haría sin sentido, mismo
problema que ya existía con el coeficiente de marea) — cada lectura se
clasifica en no turbia/turbia/muy turbia por percentil contra el propio
histórico de 90 días de ESE spot, y con menos de 14 lecturas se queda
sin clasificar (S/D).

**✅ Cerrado y funcionando, comprobado en real el 2026-09-25** (esta
sección decía hasta hoy que la migración estaba sin aplicar y el workflow
sin ejecutar — las dos cosas eran ya falsas, quedó sin actualizar):
`supabase migration list` confirma `20260914100000` aplicada en
producción, `turbidez.yml` ha corrido en verde todos los días desde el
2026-09-14 (~5 min por pasada), y `turbidez_historico` tiene 380 filas
reales — 37 spots con lectura del día anterior. Con 11 lecturas por spot
todavía está por debajo de `TURBIDEZ_MIN_LECTURAS` (14), así que la app
sigue mostrando S/D a propósito: **empieza a clasificar sola alrededor
del 2026-09-28**, sin que haya que tocar nada.

**Spots, ríos y boyas como capas independientes** — pedido explícito del
usuario para un mapa limpio y personalizable: tras el login solo la capa
de spots empieza encendida (`capaSpots`, botón 📍 activo por defecto);
ríos (`capaRios`, botón 〰️) y boyas (`capaBoyas`, botón ⚓) quedan
apagadas hasta que el usuario las active, mismo patrón que batimetría/
radar/estaciones AEMET que ya eran opt-in. Apagar spots deshabilita
también el botón "+" de añadir ubicación (`.deshabilitado`, pointer-
events:none) — no tiene sentido añadir un punto que no se va a poder
ver. Verificado en preview real: los spots (incluidos los nuevos de
Gipuzkoa) se pintan bien, el resto de capas arrancan apagadas.

## Paywall de suscripción — Stripe (2026-09-15, en curso)

> **Desde el 2026-10-11 manda "Cobro: precios por zonas y ámbitos"** (arriba):
> prueba de 14 días, plan gratuito sin bloqueo, precios 3,99/34,99 € y
> fundador. Lo de abajo es la historia y los detalles de Stripe que siguen
> valiendo (firma, portal, trampas test/live).

Pedido explícito del usuario: pasar de app gratis a **7 días de prueba
desde el alta, luego bloqueo total** (no freemium) salvo suscripción
activa — **3,99€/mes o 39,99€/año**. Proveedor: **Stripe**, vía web
(las tiendas siguen "próximamente", ver `project_movil_primero` en
memoria). Producto real en Stripe (modo TEST de momento):
`prod_VGVio7rbJPK1Oh` "Costaviva Premium", precios
`price_1UFyhEGXcSRiyJYIvGpTzjZu` (mensual) y
`price_1UFyhEGXcSRiyJYIdjCv5aFH` (anual).

**Diseño**: tabla `public.suscripciones` (migración
`20260915160000_suscripciones_stripe.sql`) con RLS "deny by
default" — solo lectura propia (`auth.uid() = user_id`), **sin**
políticas de escritura; la única escritura es `stripe-webhook.js` vía
`service_role`, justificado porque ahí no hay sesión de usuario y la
prueba de autenticidad es la firma `Stripe-Signature` de Stripe
(verificada a mano con Web Crypto, sin SDK — el repo no tiene build
step). Es la **segunda excepción** del repo al patrón "nunca
service_role", junto a `notificar-altas.js`.

Toda la lógica de acceso vive en una única función
`security definer`, `mi_estado_suscripcion()`: el trial sale de
`perfiles.creado_en` (7 días, sin columna nueva), el admin
(`es_admin()`) siempre tiene acceso, y pasado el trial solo hay acceso
con `estado` `trialing`/`active` en `suscripciones`. El frontend
(`index.html`/`diario.html`/`alarma.html`/`grupos.html`/`admin.html`,
cada uno con su propio guard duplicado, sin partial compartido) llama
a esta función justo después de comprobar que hay sesión, y redirige a
`suscripcion.html` si `con_acceso === false` — fallo silencioso si la
RPC falla por red, solo bloquea un `false` explícito.

`suscripcion.html` es la pantalla de pago/gestión (mismos tokens
visuales que `login.html`): dos botones que llaman a
`/crear-checkout-stripe` (nunca acepta el price id crudo del cliente,
solo `"monthly"`/`"annual"` traducido server-side) y redirigen a la
URL de Stripe Checkout devuelta. `success_url`/`cancel_url` se
calculan del origen de la petición (`new URL(request.url).origin`),
no hardcodeados a `costaviva.org`, para que funcione igual en preview
y producción. `allow_promotion_codes=true` en la sesión de Checkout —
los cupones (% o importe fijo, con caducidad o límite de usos) se
gestionan enteramente desde el Dashboard de Stripe, no hace falta
código para cada cupón nuevo.

**Cancelación y reembolsos, decisión explícita del usuario**: se puede
cancelar cuando se quiera (vía `/crear-portal-stripe`, que abre el
Billing Portal de Stripe), pero el plazo ya pagado **no se
reembolsa** — el acceso sigue activo hasta el final de ese periodo y
luego no se renueva. Esto es el comportamiento natural de Stripe con
una cancelación "al final del periodo" (no inmediata): el estado sigue
`active` hasta que el periodo termina de verdad, así que
`mi_estado_suscripcion()` no necesita lógica extra para esto. **Pendiente
de configurar a mano en el Dashboard de Stripe** (no es algo que se
pueda fijar desde el código sin la API de configuración del portal):
Settings → Billing → Customer portal → Cancellations → "Cancel at end
of billing period" (no "Cancel immediately").

Para el plan **anual**, además, `suscripcion.html` exige marcar una
casilla de consentimiento explícito antes de activar el botón de pago
— no basta con decir "no reembolsable" en la UI: por defecto, en la UE
el usuario tiene 14 días de derecho de desistimiento en compras
online, así que la casilla declara explícitamente que el servicio
empieza de inmediato y que renuncia a ese derecho para esa compra. Sin
ese consentimiento explícito, la cláusula de "no reembolsable" podría
no ser válida ante una reclamación real.

**Trial de Stripe vs. trial de la app**: `crear-checkout-stripe.js`
calcula `subscription_data[trial_period_days]` dinámicamente
(`7 - días desde el alta`, mínimo 1) en vez de fijarlo siempre a 7 —
evita regalar otros 7 días de prueba de Stripe encima de una prueba de
la app ya parcialmente consumida si el usuario se suscribe tarde
dentro de su semana gratis. `subscription_data[metadata][supabase_user_id]`
(no solo el `metadata`/`client_reference_id` de nivel superior de la
Checkout Session) es imprescindible para que el `user_id` llegue a los
eventos `customer.subscription.*` del webhook — el objeto Subscription
de Stripe no hereda el metadata de nivel superior de la Session.

**✅ Verificado en real de extremo a extremo, 2026-09-15** (rama
`feat/stripe-suscripciones`, modo TEST): migración aplicada, checkout
mensual completo con tarjeta de prueba (`4242 4242 4242 4242`),
webhook entregado y procesado, fila real en `suscripciones` con
`estado: "trialing"` y los IDs de Stripe correctos. Cuatro bugs reales
encontrados y corregidos por el camino — documentados aquí para no
repetir la investigación:

1. **`return` a nivel superior del módulo en `index.html` — SyntaxError
   real.** El gate de suscripción se escribió primero con
   `if (...) { ...; return; }` dentro de un `else` que NO está envuelto
   en ninguna función (script de módulo con top-level `await`, como el
   resto de páginas) — `return` fuera de una función es un error de
   sintaxis en JS, así que el navegador ni siquiera podía parsear el
   script entero. Síntoma: "Comprobando acceso…" colgado para siempre,
   sin ningún error visible en pantalla (el resto de páginas usan
   `throw new Error(...)` en el mismo sitio, que SÍ es válido a nivel
   superior — por eso solo `index.html` tenía este bug). Arreglado
   sustituyendo el `return` por un flag (`conAcceso`) que envuelve el
   resto del bloque. **Lección**: `node --check` sobre el contenido de
   un `<script type="module">` extraído (no sobre el `.html` en sí)
   habría detectado esto al instante — hacerlo la próxima vez que se
   toque el top-level de un módulo de estas páginas.
2. **"Managed Payments" de Stripe (activado por defecto en cuentas
   nuevas) exige un `tax_code` de producto.** Sin él, `crear-checkout-
   stripe.js` recibía `400 "Invalid line_items[0]: the product tax
   code is missing"`. Como no se configuró Stripe Tax a propósito (ver
   más arriba), se desactiva con `managed_payments[enabled]=false` al
   crear la Checkout Session, en vez de rellenar un código fiscal.
3. **`Subscription.current_period_end` ya NO vive en el objeto de
   nivel superior en esta versión de la API de Stripe (`2026-08-26.
   dahlia`)** — venía `null` siempre. El dato real está en
   `items.data[0].current_period_end` (a nivel de `subscription_item`).
   `stripe-webhook.js` corregido para leer de ahí, con `trial_end`
   (que sí sigue en el nivel superior) como respaldo.
4. **Cambiar un secret en Cloudflare Pages no refresca los despliegues
   ya existentes** (mismo comportamiento ya documentado para
   `AEMET_API_KEY` en su sección propia) — tras corregir un valor
   equivocado de `SUPABASE_SERVICE_ROLE_KEY` (que daba
   `401 "Invalid API key"` en el webhook), hizo falta forzar un
   redeploy nuevo (`git commit --allow-empty` + push) para que la
   Function empezara a usar el valor corregido — "Reenviar" el evento
   sin redeploy seguía dando el mismo error viejo.

**Confirmado también**: Cloudflare Pages tiene los secrets de Preview
y Production en ámbitos totalmente separados (`wrangler pages secret
list --env preview` solo devolvía `AEMET_API_KEY` hasta que se
añadieron los de Stripe explícitamente ahí también) — al añadir
cualquier secret nuevo, marcar también "Preview" en el Dashboard, o
probar directamente tras mergear a main.

**Pendiente antes de dar esto por cerrado**:
- Reenviar/confirmar también el evento `checkout.session.completed`
  (el de `customer.subscription.created` ya quedó verificado en
  `200`).
- Mergear a main y registrar un segundo webhook en Stripe contra
  `https://costaviva.org/stripe-webhook` (la URL de preview no sirve
  en producción).
- ✅ Configurada en el Dashboard de Stripe la cancelación "al final del
  periodo" y el cambio de plan (mensual↔anual) con prorrateo
  facturado de inmediato — ambas en Settings → Billing → Customer
  portal. `suscripcion.html` ya marca el plan vigente ("✓ Tu plan
  actual") y ofrece "Cambiar a..." en el otro, pedido explícito del
  usuario: subir de plan se aplica al momento con el saldo del mes ya
  pagado descontado del cobro nuevo — comportamiento por defecto de
  Stripe una vez el Portal tiene el cambio de plan activado, no
  requirió código de prorrateo propio.
- ✅ **Pasado a modo LIVE en producción, 2026-09-15.** Cuenta de Stripe
  activada y verificada (negocio/banco), perfil público configurado
  ("Costaviva", @costaviva, categoría Software/SaaS, uso comercial,
  sin app móvil todavía). Producto "Costaviva Premium" recreado en
  live con **Stripe Tax activado** (decisión explícita, dado que se
  vende un servicio digital a clientes de la UE — con las reglas de
  IVA de servicios digitales, hay obligación real de cobrarlo; nota:
  no es asesoría fiscal, confirmarlo con gestoría si hace falta más
  seguridad legal) — a diferencia de test, aquí el producto SÍ lleva
  código fiscal ("SaaS, uso comercial, sin app móvil"), así que
  `managed_payments[enabled]=false` en `crear-checkout-stripe.js` ya
  no es estrictamente necesario por esa causa (se dejó igual, sin
  probar con Managed Payments activado). Nuevos Price ID live:
  `price_1UG0hPGVID60u22aXMcBJNF3` (mensual) y
  `price_1UG0hPGVID60u22a3GO1Cflj` (anual) — actualizados en
  `crear-checkout-stripe.js` y `stripe-webhook.js`. `STRIPE_SECRET_KEY`
  y `STRIPE_WEBHOOK_SECRET` en Cloudflare Production sustituidos por
  los valores live (nuevo webhook `costaviva-webhook-live` registrado
  contra `https://costaviva.org/stripe-webhook`), producción
  redesplegada para recogerlos.
  **Pendiente — nunca se ha probado con dinero real todavía**: el
  usuario decidió no hacer una compra real de prueba por ahora ("ya la
  haré"). Todo lo verificado en real (checkout, webhook, portal,
  cancelación, cambio de plan) fue en modo test — modo live comparte
  el mismo código pero es la primera vez que corre con la cuenta live
  de verdad. Antes de anunciar el cobro a usuarios reales, sería
  prudente hacer al menos una compra real de prueba (mensual, 3,99€) y
  confirmar que el ciclo completo funciona con dinero de verdad.

## Sin saldo de API, nada se rompe (2026-09-25)

Pedido explícito del usuario tras el incidente del 2026-09-24
("asegúrate que cuando no hay saldo nada se rompe"): la cuenta de Anthropic
se quedó sin saldo y **cada pieza que depende de ella lo manifestó de una
forma distinta, todas malas**:

| Pieza | Qué hacía sin saldo |
|---|---|
| `/identificar-captura` | Devolvía `502` con el **texto crudo del proveedor**: el usuario que subía la foto de su captura veía "Your credit balance is too low…" y el `request_id` interno en pantalla |
| `smoke-test.yml` | En rojo varios días seguidos por ese único motivo, tapando cualquier regresión real |
| `robot-buscador-fuentes.yml` | Moría en ~20s con un rojo indistinguible de un bug propio |
| `robot-experiencia-usuario.yml` | **En verde**, sin haber hecho nada (tiene `continue-on-error: true`) |
| `robot-patrones-uso.yml` | Igual, en verde sin hacer nada |
| `daily-report.yml` | Era el único que degradaba bien (ya tenía un texto de reserva) |

**Criterio adoptado: identificar la foto es una AYUDA opcional, no una pieza
crítica.** La captura se registra igual a mano, así que un problema de
facturación nunca debe presentarse como un error de la app ni como un repo
roto. Dos cambios, uno de producto y otro de operaciones:

**1. `functions/identificar-captura.js` — clasifica el fallo y nunca
reenvía el cuerpo del proveedor.** Nueva función
`clasificarFalloProveedor()` que devuelve un `codigo` estable y un mensaje
legible:

- `sin_credito` → `503`. Ojo, **Anthropic devuelve el saldo agotado como
  `invalid_request_error` con status `400`, no como un `402`/`403`**, así
  que se reconoce por el mensaje (`credit balance`, `billing`,
  `purchase credits`) — un `400` a secas sí es un fallo nuestro (imagen mal
  formada), y confundirlos sería tratar un bug propio como una degradación.
- `saturado` → `503` (429/529, `overloaded_error`, `rate_limit_error`).
- `sin_configurar` → `503` (falta `ANTHROPIC_API_KEY`; antes era un `500`).
- `fallo_proveedor` → `502` para todo lo demás.

El cuerpo crudo del proveedor va **solo al `console.error` del Worker**,
nunca al cliente. Esto cierra además una fuga menor de detalle interno de
infraestructura que existía desde que se creó el endpoint.

**2. `diario.html` — lo trata como aviso, no como error.** Si el `codigo`
es uno de los tres de "no disponible", muestra un mensaje en tono neutro
recordando que **la foto ya está añadida** y que se puede escribir especie
y talla a mano. **Detalle que casi se colaba**: las únicas clases de
mensaje que existen en esa página son `error`/`ok`/`info`, y `.mensaje` es
`display: none` sin una de ellas — una clase inventada como `aviso` habría
dejado el mensaje **invisible**. Se usa `info` (ámbar), el mismo tono que
"🤖 Analizando la foto…".

**3. `smoke-test.yml` — avisa, no falla, y sigue probando el resto.** Si
`/identificar-captura` responde con uno de esos códigos, emite un
`::warning::` y continúa el recorrido con una especie de reserva, para que
los pasos siguientes (registrar y borrar una captura real) se sigan
probando. Un fallo de verdad del endpoint sigue poniendo el workflow en
rojo exactamente como antes — lo verificado con los 4 casos posibles
(sin saldo / éxito / error real / respuesta incompleta) antes de commitear.

**4. Guardarraíl común en los 4 workflows que llaman a Claude**
(`robot-buscador-fuentes`, `robot-experiencia-usuario`,
`robot-patrones-uso`, `daily-report`): la salida del CLI se captura, y si
el fallo trae `credit balance is too low` / `purchase credits`, el paso
emite un `::warning::` nombrando la causa, escribe el motivo en su fichero
de informe, lo deja en el `$GITHUB_STEP_SUMMARY` y **sale en verde**.
Cualquier otro fallo se propaga igual que antes. Patrón usado:
`... --allowedTools "…" > "$SALIDA_CLAUDE" 2>&1 || CODIGO=$?` — con `||` en
vez de `set +e`, porque el shell por defecto de GitHub Actions es
`bash -e` y sin eso la línea aborta el paso antes de poder inspeccionar
nada.

**Lo que esto NO arregla, a propósito**: `robot-experiencia-usuario.yml`
sigue saliendo en verde cuando agota `--max-turns` (el `continue-on-error:
true` que ya estaba documentado más arriba). Es un problema distinto del
saldo y no se ha tocado en este cambio — si algún día molesta, el arreglo
es el mismo patrón: detectar "Reached max turns" en la salida capturada y
emitir un `::warning::`.

**Cómo diagnosticar esto la próxima vez**: un fallo de saldo tarda ~20
segundos y ya no se confunde con nada, porque sale como aviso con la causa
escrita. Si aun así hay dudas,
`gh run list --workflow=<lo-que-sea>.yml` y mirar la duración: ~20s es
saldo o configuración, varios minutos es trabajo real.

## Identificación por foto: Haiku 5.5 y límites (2026-10-08)

Aprobado por Mikel para bajar el coste de `/identificar-captura` sin perder
calidad.

- **Modelo `claude-haiku-5-5`** (antes `claude-haiku-4-5-20251001`), esfuerzo
  `low`, `max_tokens` 1024 (Haiku 5.5 piensa por defecto y el pensamiento
  cuenta dentro de `max_tokens`; con 300 se cortaría). Sin `temperature` ni
  prefill (400 en Haiku 5.5). El texto se lee de los bloques `type: "text"`,
  no de `content[0]`. `stop_reason: "refusal"` → `422 rechazada` (aviso
  neutro, sin reintento; Haiku 5.5 no tiene fallback en servidor). JSON mal
  formado queda en `uso_claude` como `respuesta_invalida`.
- **Evaluación** (`scripts/eval-identificacion/evaluar.mjs`, misma petición
  del endpoint, 15 especies con la foto principal de su artículo de
  Wikipedia): Haiku 4.5 acertó 8/15 a 0,0019 USD/foto; Haiku 5.5, 10/15 a
  0,00033 USD/foto (≈1.790 tokens de entrada y ≈300 de salida, máximo 515).
  Fallan los dos en dorada, faneca, rodaballo y chopa. El workflow que la
  lanzó se borró; el script se queda para repetirla a mano.
- **Foto**: a la IA se manda una copia de 1000 px en el lado largo
  (`redimensionarParaIdentificar()` en `diario.html`). La que se guarda con
  la captura sigue a 1600 px.
- **Límites en el servidor**: (1) suscripción, llamando a
  `mi_estado_suscripcion()` con el token del usuario, así que admin, accesos
  permanentes, prueba y `trialing`/`active` son la misma regla del paywall
  (`403 sin_suscripcion`; si la RPC falla, se deja pasar); (2) 30 llamadas
  en 24 h (`limite_diario`); (3) 100 identificaciones buenas (`ok = true`)
  por mes natural en hora de Madrid (`429 limite_mensual`). La respuesta
  buena trae `limite_mes` y `restantes_mes`; `diario.html` avisa desde 80
  usadas y al llegar a 100 dice que la captura se guarda a mano. Sin SQL
  nuevo: todo sale de `uso_claude` y de la RPC que ya existía.
- **Smoke test**: `limite_mensual` y `sin_suscripcion` cuentan como
  degradación (aviso, no rojo). Si sale `sin_suscripcion`, la cuenta de
  `SMOKE_TEST_EMAIL` no tiene acceso y conviene darle acceso permanente.

## Identificación por foto: breca y aprendizaje de correcciones (2026-12-13, Mikel: «No ha detectado la breca en ninguna de las dos fotos. Debe aprender»)

- **Qué pasó**: la foto sí acertó la especie, pero con otro nombre: dijo
  «Pandora» y «Pagel / Breca» (las dos son *Pagellus erythrinus*). El
  desplegable no las encontró (`buscarEspecie` no partía «A / B» y la breca
  solo tenía «Breca», «Bica», «Common pandora») y se quedó sin elegir. El
  2026-12-06 otra breca salió como «Pargo» (error de verdad).
- **Arreglo**: el modelo devuelve también `cientifico` y el diario busca
  primero por él (`especieDeIdentificacion` de `especies-captura.js`);
  `buscarEspecie` prueba cada parte de «A / B» y «A (B)»; `ALIAS_EXTRA` da a
  la breca «pandora», «pagel», «pagell». El prompt pide el nombre oficial de
  España (nunca «Pandora»/«Pagel») y lleva `RASGOS_ESPECIE` escritos a mano
  para breca, besugo, aligote, pargo y sargo; el de la breca incluye «el
  carmín de la branquia» (Mikel). ~350 tokens más por foto (≈0,00004 USD).
- **Aprende sin IA programada**: `capturas.especie_estimada` (lo que dijo
  la foto) frente a `especie` (lo que guardó el pescador) ya se guardaba. El
  aprendizaje semanal (`confusionesEspecie`, sin IA) ahora lleva los dos
  nombres a su especie de la lista (sinónimos no cuentan como error) y
  publica las correcciones del dueño (administradores) desde 2 casos; las de
  los demás siguen necesitando 5 casos de 3 personas (repo público). Van a
  `talla-foto-calibracion.js` y la función las añade al prompt, con los
  rasgos de `RASGOS_ESPECIE` de la especie correcta si están escritos.
- **Conjunto dorado**: `test/identificacion-especie.test.js`. Añade un caso
  por cada nombre real que la foto devuelva y el desplegable no reconozca.

## Token de Instagram: por qué murió en una hora y cómo regenerarlo (2026-09-25)

**Diagnóstico real, no "caducó a los 60 días".** El secret
`META_PAGE_ACCESS_TOKEN` se guardó el **2026-09-19 a las 17:47 UTC** y Meta
lo dio por caducado a las **19:00 UTC del mismo día** (`OAuthException`
código 190, subcódigo 463, "Session has expired on Saturday,
19-Sep-26 12:00:00 PDT"). Poco más de una hora de vida: es la firma de un
token de **corta duración** copiado del Graph API Explorer, no de un token
de larga duración. El robot publicó **un único post** ese día
(`18350295562221732`) y desde entonces falló el 21 y el 23 de septiembre.

**Por qué tardó 6 días en detectarse** — la parte que importa más que el
token en sí:
- El informe diario decía `Posts publicados (24h): 0`, indistinguible de un
  día tranquilo.
- `metricas-instagram.yml` salía en **verde** porque sale antes con "Nada
  nuevo que medir hoy" (no hay posts nuevos que medir), sin llegar a tocar
  la API.
- `medir-metricas-instagram.mjs` trataba el fallo con `console.warn` y
  guardaba `null`: un token muerto producía métricas vacías
  indistinguibles de "el post no tuvo alcance".

### Qué se cambió para que no se repita

- **`scripts/marketing/publicar-borrador-instagram.mjs` y
  `medir-metricas-instagram.mjs`**: detectan el error 190 /
  `OAuthException` y salen con **código 3** (`SALIDA_TOKEN_CADUCADO`) en vez
  de un fallo genérico o, peor, un `null` silencioso.
- **`robot-marketing-instagram.yml` y `metricas-instagram.yml`**: ante el
  código 3 emiten un `::warning::` nombrando la causa, lo dejan en el
  `$GITHUB_STEP_SUMMARY` y salen en verde. Cualquier otro fallo sigue en
  rojo.
- **`daily-report.yml`**: el bloque de Marketing empieza ahora por
  `Token de Instagram: <estado>`, calculado llamando de verdad a
  `/debug_token`. Tres estados: `✅ válido, no caduca`, `⚠️ válido pero
  CADUCA en N días` (avisa **antes** de romperse) y `❌ CADUCADO o
  inválido`. Probado con los 5 casos posibles, incluida una respuesta vacía
  (se trata como inválido: mejor una falsa alarma que un silencio).
- **Nuevo workflow `comprobar-token-instagram.yml`** (`workflow_dispatch`):
  valida el token guardado y dice si es válido, si caduca y cuándo, si
  tiene los 5 permisos necesarios, y si de verdad da acceso a la cuenta de
  Instagram `17841421445922598`. **Nunca imprime el token** (la respuesta se
  vuelca a un fichero y se interpreta con node). Es el paso que faltaba el
  19-sep: verificar antes de dar el token por bueno.

### Cómo regenerarlo (pasos para el usuario)

Datos ya configurados en el repo, no hay que volver a buscarlos:
`META_IG_BUSINESS_ACCOUNT_ID` = `17841421445922598`,
`META_PAGE_ID` = `1260025797202453` (los dos como *variables*, no secretas).

**Vía recomendada — Usuario del Sistema (no caduca nunca).** Es la pensada
para automatización:
1. `business.facebook.com` → *Configuración del negocio*.
2. *Usuarios → Usuarios del sistema → Añadir*. Nombre `Costaviva robot`,
   rol *Administrador*.
3. *Asignar activos*: la Página `1260025797202453` (control total) **y** la
   cuenta de Instagram. Si se olvida la cuenta de Instagram, el token sale
   válido pero sin acceso — el paso 2 de
   `comprobar-token-instagram.yml` existe justo para cazar eso.
4. *Generar nuevo token* → elegir la App → marcar `instagram_basic`,
   `instagram_content_publish`, `instagram_manage_insights`,
   `pages_show_list`, `pages_read_engagement` y, desde el 2026-10-09 (para
   publicar también en la Página de Facebook), `pages_manage_posts`.
5. Guardarlo: `gh secret set META_PAGE_ACCESS_TOKEN` (lo pide por stdin, así
   no pasa por ningún chat ni queda en el historial de comandos).
6. Actions → **Comprobar token de Instagram** → *Run workflow*. Tiene que
   decir `Caducidad: NO CADUCA ✅`. **Si sale una fecha, el token no sirve** —
   es el mismo error del 19-sep.

**Vía alternativa, si no hay Business Manager** (token de página derivado de
uno de usuario de larga duración; también deja de caducar, pero con más
pasos):
1. Graph API Explorer → generar token con los 5 permisos de arriba (sale de
   corta duración, ~1h — **este es el que NO hay que guardar**).
2. Canjearlo por uno de usuario de 60 días:
   `GET /oauth/access_token?grant_type=fb_exchange_token&client_id=<APP_ID>&client_secret=<APP_SECRET>&fb_exchange_token=<TOKEN_CORTO>`
3. Con ese: `GET /me/accounts?access_token=<TOKEN_LARGO>` → buscar la página
   `1260025797202453`; su campo `access_token` es un **Page token que ya no
   caduca**.
4. Guardarlo y verificarlo igual que en la vía recomendada (pasos 5 y 6).

**Los 2 borradores que había pendientes de aprobación están muertos**: un
contenedor de la Content Publishing API caduca solo a las 24h y eran del 21
y 23 de septiembre. Cuando el token funcione hay que regenerarlos
(`robot-marketing-instagram.yml` a mano), no intentar publicarlos.

## Exposición corregida: `/.github/` se servía en público (2026-09-25)

Encontrada aplicando la propia regla de este fichero ("revisar
`_middleware.js` cada vez que se cree un fichero interno nuevo"): al añadir
`comprobar-token-instagram.yml` se comprobó la ruta en producción y
**`https://costaviva.org/.github/workflows/daily-report.yml` respondía `200`
con el fichero completo**. Tercera vez que aparece el mismo hueco, después
de `/functions/` (2026-09-13) y `/scripts/` (2026-09-18).

Sin fuga de secretos —sus valores nunca están en el YAML, solo referencias
`${{ secrets.X }}`— pero sí quedaba público: los **nombres de todos los
secrets**, el email de la cuenta de servicio de Google Cloud, la **ruta
completa del Workload Identity Provider con su número de proyecto**, y los
prompts e instrucciones internas de todos los robots. Corregido añadiendo
`/.github/` a `PREFIJOS_BLOQUEADOS` en `functions/_middleware.js`.

**Nota para la próxima vez**: Cloudflare Pages **sí sirve directorios que
empiezan por punto**. No dar por hecho que un `.algo/` queda fuera del
despliegue por convención — hay que bloquearlo explícitamente, igual que
cualquier otro directorio interno.

## Rutas públicas por lista blanca + robot de mejores prácticas (2026-09-25)

Dos cambios del mismo día que se apoyan el uno en el otro.

### Lista blanca de rutas (`functions/_lib/rutas-publicas.js`)

`_middleware.js` decidía qué servir con una lista NEGRA. Ese diseño falló
**tres veces**, siempre igual — alguien añade un fichero y nadie se acuerda
de bloquearlo: `CLAUDE.md` y `functions/` (2026-09-13), `scripts/`
(2026-09-18) y `.github/workflows/` (2026-09-25, con los nombres de todos
los secrets, el email de la cuenta de servicio de Google Cloud y la ruta del
Workload Identity Provider).

Migrado al patrón de Pólizas.ai, que hizo lo mismo el 2026-09-10 tras servir
sin querer un JSON con datos reales de usuarios. **Lo que cambia no es
cuánto bloquea cada enfoque, sino cómo falla cuando se te olvida algo**: con
lista negra el olvido expone información en silencio y puede tardar meses en
descubrirse; con lista blanca rompe una página y se nota en la siguiente
prueba.

**Si añades una página, un endpoint o una carpeta de assets, tiene que
entrar en `rutas-publicas.js` o dará 404.** Es deliberado.

Dos detalles que solo se descubren probando contra un despliegue real:

- Cloudflare redirige (308) `/x.html` a `/x`, e `/index.html` a `/`. Hacen
  falta **las dos formas** en la lista: la `.html` para que el middleware no
  corte la petición antes del redirect, y la corta porque es la que el
  navegador acaba pidiendo. Dejarse una rompe la página de forma confusa.
- `/assets/` es público **entero** a propósito: incluye las imágenes del
  robot de marketing, que **Instagram descarga por URL** al crear el
  borrador. Bloquearlas rompería el robot.

Verificado en producción: 20 rutas que deben funcionar responden 200, y 12
internas dan 404. (Durante el despliegue, una comprobación dio un 200
espurio en `/package.json` — era propagación a medias; repetida tres veces
después, 404 consistente. **No dar por buena una única comprobación hecha
justo al desplegar.**)

### Robot de mejores prácticas → movido a `Mikel1972/comun` (2026-10-07)

Hasta el 2026-10-07 vivía aquí como `robot-mejores-practicas.yml` (semanal,
`claude -p` pagado con saldo de API, secret `GH_PAT_MULTIPROYECTO`). Ahora es
la rutina **"comun"** del plan de Claude (domingos), con sus instrucciones en
`rutina-comparativa.txt` del repo `Mikel1972/comun`, que no pertenece a
ninguna app: si Costaviva se abandona, no se pierde. `COMPARATIVA_PROYECTOS.md`
y `SALDO_API.md` también viven allí. El secret `GH_PAT_MULTIPROYECTO` de este
repo ya no lo usa nadie.

## Rayos: panel sencillo de un toque (2026-10-08)

Mikel: "la pestaña de rayos es poco ágil de manejar". Antes: panel lateral
que tapaba ~60 % del mapa en el móvil, frase "a 27 km del centro del mapa"
sin rumbo, botón "Ocultar este panel" y una vista grande aparte de la imagen
de AEMET con scroll y + / −. Ahora:
- Un toque en ⚡: se elige la referencia (spot abierto > GPS solo si ya hay
  permiso, nunca se pregunta > centro del mapa), se acerca ahí si el zoom
  era < 7, se consulta `/rayos-cerca` en ESE punto y, la primera vez que hay
  rayos, el mapa se encuadra con la referencia y la tormenta más cercana
  (punto de borde oscuro + línea discontinua hasta el rayo).
- Tarjeta abajo (`#rayosHoja`, la primera del dock de tarjetas del mapa,
  ver "Tarjetas del mapa en un dock"; no tapa la atribución): una frase
  ("⚡ Rayo más cercano: 12 km al NO de ti · hace 3 min" / "Sin rayos a menos
  de 100 km en los últimos 5 min"), color por distancia (≤15 km rojo, ≤40
  ámbar), leyenda de una línea y un ⓘ con el conteo, la hora del satélite,
  las fuentes y el enlace a la imagen de AEMET de 12 h (`/rayos-imagen`, en
  pestaña nueva: es lo único que añade, el histórico). Tocar la frase
  vuelve a encuadrar.
- Coste igual o menor: una consulta al abrir, una por minuto y otra solo si
  el centro se aleja > 40 km de la referencia (antes, en cada `moveend`).
- Lógica pura en `assets/js/rayos.js` (vía `window.Rayos`), tests en
  `test/rayos-resumen.test.js`. La frase dice "5 min" porque es lo que da
  Xweather: no prometer "la última hora".
- `#avisoRayos` (banner de riesgo por spot) no cambia.

## Rayos: tiempo real con Xweather + satélite EUMETSAT de fondo (2026-10-03)

El botón **Rayos** pinta dos capas sobre el propio mapa (la imagen nacional de AEMET de 12 h queda como enlace en el ⓘ, ver la sección de arriba):
- **Satélite (gratis, ~15 min de retraso)**: WMS de EUMETView `mtg_fd:li_afa` (Lightning Imager de MTG/EUMETSAT), últimos 6 tramos de 5 min. Sin tarifas ni restricciones, CC BY 4.0, CORS abierto. Color = intensidad (amarillo → rojo oscuro), no antigüedad. **TIME siempre explícito**: EUMETView manda `cache-control` de 7 días.
- **Tiempo real (Vaisala Xweather)**: `functions/rayos-cerca.js`, rayos de los últimos 5 min a menos de 100 km, en morado. Solo con el mapa acercado (zoom ≥ 7), al soltar el mapa y como mucho cada minuto. Exige sesión.
- **Coste**: cada consulta de rayos a Xweather cuesta 0,006 $ y solo hay 1.500 gratis al mes. El usuario eligió no pasar de lo gratuito: tope `LIMITE_MENSUAL = 1400` en `rayos-cerca.js`, contado de forma atómica en `rayos_xweather_uso` (`reservar_consulta_rayos`) **antes** de llamar, y caché compartida de 60 s por celda de 0,5° en `rayos_xweather_cache`. Al llegar al tope, o sin claves, el endpoint responde `fuente: limite|no_configurado|error` y el mapa se queda con el satélite. Para subir el tope: cambiar `LIMITE_MENSUAL` (y tener tarjeta en Xweather).
- **Descartado**: Blitzortung/LightningMaps prohíben el uso comercial (Costaviva es de pago). El endpoint `lightning/within` (consulta por caja, para toda la costa) exige el plan Enterprise de Xweather.
- Claves en Cloudflare Pages: `XWEATHER_CLIENT_ID`, `XWEATHER_CLIENT_SECRET` (nunca en el repo ni en el chat). Atribución obligatoria "Vaisala Xweather" (se añade al control de atribución del mapa al activar la capa).

## Invitaciones con descuento (2026-10-08, aprobado por Mikel)

**Sin sesión de admin (2026-11-26, Mikel: «hazlo tú» / «envía tú»):** Claude
crea la fila en `public.invitaciones` por SQL (código de `generarCodigo()`,
`validarNuevaInvitacion` para los datos, `creada_por` = id de Mikel; enseñar
el SQL y esperar su sí) y manda el email con el workflow manual
`enviar-invitacion.yml` (input `invitacion_id`; `scripts/avisos/enviar-invitacion.mjs`):
el mismo email y remitente que admin.html, solo si sigue «enviada», y marca
`email_enviado_en` tras el 2xx de Resend. Nunca desde el Gmail personal.

`admin.html` → "Invitar / dar descuento": email, descuento 0-100 %, duración
(1/3/6/12 meses, para siempre o hasta una fecha), caducidad (30 días por
defecto) y nota interna. Lista con estado y acciones reenviar/anular.

- **Tabla** `public.invitaciones` (migración `20261008170000_invitaciones.sql`):
  RLS sin policies, solo `service_role` y funciones definer. El estado
  (enviada/inscrito/caducada/terminada/anulada) no se guarda: lo deduce
  `estadoInvitacion()` de las fechas (`functions/_lib/invitaciones.js`).
- **Endpoints**: `/admin-invitaciones` (GET lista; POST crear/reenviar/anular)
  exige sesión + `es_admin()` en el servidor (`functions/_lib/admin.js`) antes
  de usar `service_role`. `/canjear-invitacion` lo llama `login.html` en cuanto
  hay sesión: el email sale del token, nunca del cuerpo; un solo uso con un
  UPDATE condicionado a `user_id is null`.
- **Código**: 12 caracteres sin I/O/0/1 (60 bits), en la URL del email
  (`/login?alta=1&invitacion=...`), recordado en `localStorage` y en el
  metadato del alta por si confirma el email en otro navegador.
- **100 %**: sin tarjeta. Al canjear se fija `acceso_hasta` (null = siempre) y
  `mi_estado_suscripcion()` devuelve `estado: 'invitacion'`. Queda fuera del
  ciclo de fin de prueba para siempre; 7 días antes del final le llega el
  aviso "suscríbete" (paso "fin de invitación" de `avisar-fin-prueba.js`, mismo
  cron sin IA de `notificar-altas.yml`, con `AUTOMATION_PAUSED`).
- **1-99 %**: al crear la invitación se crea un **cupón** de Stripe
  (`max_redemptions=1`, `redeem_by` = caducidad, `forever` o `repeating`; "hasta
  una fecha" = meses redondeados hacia arriba). No hay código de promoción: el
  cupón lo aplica `crear-checkout-stripe.js` solo si `mi_invitacion_descuento()`
  (con el token de quien paga) lo devuelve, así que no se puede usar desde otra
  cuenta. En anual solo se aplica si dura 12 meses o más (el año se cobra de
  una vez). El webhook marca `descuento_aplicado_en` con `metadata.invitacion_id`.
  Al acabar el descuento Stripe cobra el precio normal solo.
- **Ojo test/live (trampa 2)**: un cupón creado con la clave de test no existe
  en live. Las invitaciones con cupón creadas en preview con clave de test no
  valen en producción.

## Acceso permanente sin suscripción: tabla `accesos_permanentes` (2026-10-01)

Para dar acceso completo para siempre a una cuenta concreta sin hacerla admin (primer caso: el primer acceso permanente (2026-10-01), pedido del usuario). Por email, así que vale aunque la persona aún no se haya dado de alta. `mi_estado_suscripcion()` devuelve `estado: 'permanente'` y `con_acceso: true`, y `fin_prueba_fuera_de_ciclo()` la excluye de recordatorio y desactivación. Para añadir o quitar a alguien: migración nueva con `insert`/`delete` en `public.accesos_permanentes` (email en minúsculas). Sin políticas RLS: solo la leen funciones security definer. Al añadir a alguien le llega solo, una vez, el email "¡Tienes enchufe!" (paso "acceso permanente" de `avisar-fin-prueba.js`, columna `avisado_en`).

## Consejos durante la prueba (2026-12-02, Mikel: «haz todo»; APAGADO hasta que lo encienda)

4 altas en 30 días, 1 checkout y 0 pagos. Dos emails más en la prueba de 14
días, **solo a quien está en la prueba que empezó al darse de alta** (email
confirmado, sin suscripción ni acceso por otra vía: `fin_prueba_fuera_de_ciclo`,
sin pasar aún a gratis):

| Día | Email |
|---|---|
| 3 (hasta el 9 si se retrasa) | «Tu prueba de Costaviva: tres cosas que ya puedes usar»: índice de pesca, cámaras y diario, y la fecha de fin |
| 10 (hasta el 13) | «Tu prueba de Premium termina el X: qué pasa después»: te quedan N días, no se cobra nada (sin tarjeta, nada que cancelar), pasa solo al plan gratuito, qué sigue gratis, qué necesita Premium, los datos se quedan, y cómo se cancela una suscripción si la hace |

- **LSSI (regla de Mikel: nada comercial)**: emails de servicio sobre su propia
  prueba. Sin precios, descuentos, ofertas ni urgencia (el test lo comprueba
  en los tres idiomas). Dicen por qué los recibe y llevan **baja en un clic**:
  `/baja-consejos-prueba?t=<consejos_prueba_token>` (GET apaga y enseña una
  página; POST para `List-Unsubscribe-Post`, RFC 8058) + `List-Unsubscribe`.
  Quien se da de baja sigue recibiendo los avisos de siempre. es/en/pt por
  `user_metadata.idioma`.
- **El del día 10 hace de recordatorio**: `marcar_consejo_prueba` pone también
  `fin_prueba_recordatorio_en` y `desactivar_previsto_en` (la fecha que dice
  el email, misma regla que el del día 11), así que el del día 11 de
  `avisar-fin-prueba.js` ya no sale. Sin él (baja o interruptor apagado),
  todo sigue como antes. La bienvenida dice ahora «te avisaremos unos días
  antes» (era «3 días»).
- Se marca **después** de que Resend confirme (E8), nunca dos veces. Guarda de
  volumen: más de 15 de golpe, no envía ninguno (rojo).
- Reloj: `notificar-altas.yml` (pg_cron cada 30 min, trampa 15), después de
  `/avisar-fin-prueba`: `/avisar-consejos-prueba` con `X-Cron-Secret`.
- Código: `functions/_lib/consejos-prueba.js` (textos),
  `functions/avisar-consejos-prueba.js`, `functions/baja-consejos-prueba.js`.
  Migración **sin aplicar** `20261202201000_consejos_prueba.sql` (4 columnas
  en `perfiles` y 3 funciones solo service_role; sin tablas ni policies). Sin
  ella, el endpoint responde `migracion_pendiente`. `/privacidad` (es/en/pt)
  lo cuenta.
- **Encenderlo**: (1) sí de Mikel + `sql-aprobado` + aplicar la migración;
  (2) `CONSEJOS_PRUEBA_ACTIVO=true` en Cloudflare Pages Production y redeploy
  (trampa 1). Pruebas: `test/consejos-prueba.test.js` (la importa
  `test/mar-bueno.test.js`).

## Fin de prueba: o se suscribe o su cuenta queda desactivada (2026-09-28)

> **Sustituido el 2026-10-11**: la prueba dura 14 días y al acabar la cuenta
> pasa al plan gratuito (ver "Cobro"). El calendario es bienvenida, día 11 y
> día 14; las excepciones y las guardas de abajo siguen igual.

Pedido explícito del usuario: "hay un periodo de prueba de 7 días sin
cobrar. A ese vencimiento, o se da de alta o se le cancela". Sustituye al
aviso DESPUÉS de vencer que había desde el 2026-09-25: ahora se avisa antes.

Calendario, contado desde el alta (`perfiles.creado_en`, la misma referencia
que `mi_estado_suscripcion()`):

| Día | Paso | Qué pasa |
|---|---|---|
| alta | bienvenida | email con la fecha de fin de prueba (en cuanto confirma el email) |
| 5 | recordatorio | email "tu prueba termina el X" — guarda esa fecha en `desactivar_previsto_en` |
| 7 | desactivar | email de fin de prueba, `perfiles.desactivado_en` y aviso al admin |

**Desactivar NO bloquea el login ni borra nada — decisión del usuario, no lo
cambies sin preguntar.** Se llegó a montar un bloqueo de login + borrado a
los 14 días; se descartó el mismo día: con el login bloqueado no podrían ni
pagar para volver, y el usuario quiere conservar tanto la cuenta como los
datos generados ("pasan a nuestra base de conocimientos" — en la práctica,
sus capturas siguen alimentando `estadisticas_anonimas_capturas` si
`consiente_uso_datos_capturas` sigue a true: desde el 2026-10-22 es interés
legítimo con oposición, ver "Hoja de condiciones del alta"). El acceso lo
corta el paywall (`mi_estado_suscripcion()`), que ya lo hacía antes: al
suscribirse lo recuperan todo al instante. `desactivado_en` es la constancia
de que su prueba terminó y se le avisó.

Todo vive en `functions/avisar-fin-prueba.js` (mismo cron de
`notificar-altas.yml`) y en la migración `20260928120000`. Las listas de a
quién le toca cada email las decide Postgres (`usuarios_bienvenida_pendiente_email`,
`usuarios_fin_prueba_pendiente_*`). El popup de bienvenida de `index.html` y
el estado de `suscripcion.html` cuentan lo mismo.

- **Nunca entran en el ciclo** (`fin_prueba_fuera_de_ciclo()`): el admin, los
  alias de prueba del administrador (cuentas de `smoke-test.yml`/`auth-test.yml`) y quien
  haya tenido alguna vez una suscripción real (cualquier fila en
  `suscripciones` salvo `incomplete`/`incomplete_expired`). **Ex-suscriptor
  que cancela (decidido 2026-09-28): pierde el acceso y nada más** — lo hace
  ya el paywall: `stripe-webhook.js` guarda `canceled` al llegar
  `customer.subscription.deleted` (al final del periodo pagado) y
  `mi_estado_suscripcion()` solo da acceso con `trialing`/`active`.
- **Nunca se desactiva antes de lo que prometió el email**: sin recordatorio
  enviado (Resend confirmado) no hay fecha. Si el recordatorio sale tarde, la
  fecha es `greatest(día 7, recordatorio + 2 días)`. Quien nunca confirmó su
  email no recibe nada.
- **Guarda de volumen**: más de 10 recordatorios o desactivaciones en una
  pasada → ese paso no se ejecuta, workflow en rojo y email al admin.
- **Al aplicar la migración**, los usuarios de antes con la prueba ya vencida
  y sin suscripción reciben el recordatorio en la primera pasada y el email
  de fin de prueba 2 días después. El número sale en el log de "Aplicar
  migraciones" (`NOTICE`). Los perfiles existentes no reciben la bienvenida.

## Supervisor del saldo de API de las 4 apps (2026-09-28)

Pedido explícito del usuario: bajar el gasto de la API de Anthropic, que
comparten Costaviva, Pólizas.ai, Etxeapala y Lurnahi, a unos **20 €/semana
entre todas**, sin perjudicar ninguna funcionalidad. El saldo se agotó 6 veces
en 13 días; la auditoría de ese día estimó que los robots de Costaviva eran
la mayor parte del gasto (el buscador de fuentes solo, 32 sesiones/semana).

Desde el 2026-10-07 vive en `Mikel1972/comun`: el auditor sin IA
(`scripts/saldo/auditar-consumo-api.mjs`, reglas R1-R8) lo ejecuta la rutina
semanal "comun", que escribe allí `SALDO_API.md` y propone los recortes en
`COMPARATIVA_PROYECTOS.md`. **Nunca propone quitar funcionalidad**; aplicar
sigue siendo decisión humana.

**Recortes aplicados el mismo día** (estimado de robots: ~69 → ~6 €/semana,
sin quitar ningún robot):
- `robot-buscador-fuentes.yml`: de 32 a 6 pasadas/semana (una al día salvo
  lunes, área según el día). Mareas/oleaje fuera: los cubre la rutina nocturna
  de calibración. **Hecho (2026-10-02)**: corre como la rutina "Costaviva -
  Buscador de fuentes" del plan de Claude (creada por el usuario en
  claude.ai/code/routines con `scripts/saldo/rutina-buscador-fuentes.txt`;
  primera pasada buena el 2026-09-29, commit 426b3d8). El workflow se queda
  sin schedule, solo con `workflow_dispatch` de respaldo manual. Ojo: una
  rutina creada por un agente (`create_trigger`) nace sin repo y no puede
  hacer push; tiene que crearla el usuario.
- `robot-camaras-caidas.yml`, `robot-patrones-uso.yml`,
  `robot-experiencia-usuario.yml` (este además semanal): arrancan fuera del
  repo.
- `daily-report.yml`: la síntesis ya no llama a Claude si los robots no
  escribieron nada en 24 h; si lo hay, fuera del repo, Sonnet 5, 8 turnos.

**Para cualquier robot nuevo de CLI**: arrancarlo desde un directorio vacío
(`mkdir -p /tmp/sesion-X && cd /tmp/sesion-X`, repo por `$GITHUB_WORKSPACE`)
para no cargar este `CLAUDE.md` en cada turno, fijar `--model` y
`--max-turns`, y no leer enteros `ROBOT.md` (~470 KB) ni ficheros grandes.
El auditor lo marcará si no.

**Robots a rutinas, sin API en las pasadas programadas (2026-10-08, Mikel
aprobó las propuestas de `GASTO.md` de `comun`).** Ninguna pasada programada
llama ya a la API de Anthropic. El paso de Claude de los 5 workflows solo
corre a mano con el input `respaldo_api` marcado (por defecto, apagado);
`test/robots-sin-api.test.js` (en `tests.yml`) falla si un paso con
`ANTHROPIC_API_KEY` o el CLI de Claude pierde esa condición. Las rutinas las
crea Mikel en claude.ai/code/routines con el repo conectado (una creada por
un agente nace sin repo):

| Workflow (sin IA) | Qué deja en el repo | Rutina del plan (prompt) | Cron de la rutina |
|---|---|---|---|
| `robot-camaras-caidas.yml` (05:23 UTC, solo vigila y avisa) | lee `datos-robots/camaras-estado.json` de `camaras-salud.yml` | Cámaras caídas (`scripts/saldo/rutina-camaras-caidas.txt`) | la que ya tiene |
| `daily-report.yml` (sin síntesis si la rutina no la dejó) | usa `datos-robots/sintesis-informe.md` | Síntesis del informe diario (`scripts/saldo/rutina-sintesis-informe.txt`) | la que ya tiene |
| `robot-buscador-fuentes.yml` (sin schedule) | — | Buscador de fuentes (`scripts/saldo/rutina-buscador-fuentes.txt`) | la que ya tiene |
| `robot-experiencia-usuario.yml` (domingo 21:30 UTC) | `datos-robots/experiencia/ultima.json` (`scripts/experiencia/sondear.mjs`) | Experiencia de usuario (`scripts/saldo/rutina-experiencia-usuario.txt`) | `CRON_TZ=Europe/Madrid 28 7 * * 1` |
| `aprendizaje-semanal.yml` (lunes 04:41 UTC, pg_cron) | `aprendizaje/` y `datos-robots/aprendizaje/` (solo agregados) | Investigador semanal (`scripts/saldo/rutina-investigador-semanal.txt`) | `CRON_TZ=Europe/Madrid 47 8 * * 1` (pendiente de crear) |
| `robot-patrones-uso.yml` (viernes 22:12 UTC) | `kpis/costaviva/patrones-uso/ultima.json` de **comun (privado)** (`scripts/patrones-uso/agregar.mjs`, solo agregados; desde 2027-01-01 nunca en este repo) | Patrones de uso (`scripts/saldo/rutina-patrones-uso.txt`) | `CRON_TZ=Europe/Madrid 13 11 * * 6` |

El repo es público: lo que se vuelca a `datos-robots/` va sin tokens, sin
`user_id` ni emails, y los valores de menos de 2 usuarios se ocultan.
`datos-robots/` no se sirve en la web (lista blanca de
`functions/_lib/rutas-publicas.js`).

## Regla para futuros endpoints con `service_role` (2026-09-25)

Propuesta 5 de la comparativa entre proyectos. **Hoy no hay ningún hueco**:
los dos sitios que usan `service_role` (`notificar-altas.js`,
`stripe-webhook.js`, y desde hoy `avisar-fin-prueba.js`) no construyen
filtros de PostgREST a partir de input variable. Se anota antes de que haga
falta, que es cuando sirve.

Cuando se escriba un endpoint nuevo con `service_role` **y algún parámetro
dinámico** dentro de un filtro, copiar el patrón de Lurnahi
(`approve-delete.js`): **validar el formato del identificador** (que un UUID
sea un UUID) y **usar una lista blanca de nombres de tabla** antes de
interpolar nada en la query. Con `service_role` no hay RLS que pare un
filtro más amplio de lo previsto: lo único que protege es lo que valide el
propio endpoint.

Es exactamente el mismo criterio que la lista blanca de rutas — lo no
previsto se rechaza por defecto, en vez de confiar en haber pensado en todos
los casos malos.

## Pendiente conocido (no tocar sin confirmar)

- **Cuenta atrás para reintentar `/prevision`** (2026-09-14): la cuota
  diaria de Open-Meteo se agotó por el volumen de pruebas de esta
  sesión (ver más abajo, sección de la caché) — pendiente de confirmar
  que se recupera sola cuando reinicie (probablemente medianoche UTC) y
  que la caché nueva evita que vuelva a pasar con tráfico normal.
- **Cuentas de prueba recreadas y `auth-test.yml`/`smoke-test.yml`
  arreglados, 2026-09-14**: `fishnowtest2` y `fishnowavisotest` se
  recrearon desde Supabase → Authentication → Users ("Add user" +
  "Auto Confirm User", sin pasar por el alta pública) — más rápido que
  el flujo normal y sin CAPTCHA/confirmación de email de por medio. Ver
  la sección de arriba ("Test de autenticación") para el arreglo del
  CAPTCHA bloqueando el login de estos workflows.
- **`ANTHROPIC_API_KEY` añadido como secret de GitHub Actions y probado
  con `workflow_dispatch`** — ver el resultado de esa primera ejecución
  en `ROBOT.md` antes de fiarse del `schedule` en automático.
- **Grupos privados (Fase 5)**: la RLS y las funciones RPC se
  verificaron con `curl` + anon key (sin recursión, responden `200 []`
  sin sesión), pero **no se ha probado el flujo completo con dos
  cuentas reales** creando/uniéndose a un grupo — pendiente antes de dar
  la fase por cerrada del todo.
- `smoke-test.yml` nunca debe llamar a `/sos-alerta` (decisión explícita
  del 2026-09-12) — dispararía un email de socorro real. Si en el futuro
  se quiere cubrir también ese camino, hace falta antes un modo de
  prueba explícito en `sos-alerta.js` que nunca llame a Resend de verdad
  para una cuenta marcada como test — decidirlo aparte, no asumirlo.
- Códigos de invitación/descuento: existen desde el 2026-10-08 (ver
  "Invitaciones con descuento"). Cuentas compartidas tipo "tripulación":
  todavía no.

## Trampas compartidas y regla de coste (2026-10-07)

Lo común a los 4 proyectos (Costaviva, Pólizas.ai, Etxeapala, Lurnahi) vive en
el repo `Mikel1972/comun`, que no pertenece a ninguna app.

**Regla fundamental de Mikel: todo lo posible contra la suscripción; los
tokens de la API, al mínimo funcionalmente válido.** Un robot con IA va como
rutina del plan de Claude, no como `claude -p` en GitHub Actions. Lo que no
necesita IA va sin IA. Detalle en `CLAUDE.md` de `comun`.

En cada **sesión interactiva** de Claude Code:

0. **Seguir los estándares.** Antes de tocar login, alta, recuperación de
   contraseña o CAPTCHA, emails, Stripe, Supabase (RLS, funciones,
   migraciones), llamadas a Claude o robots, rutas públicas y cabeceras, o
   pruebas y alertas, lee `estandares/<tema>.md` de `comun` y sigue su "mejor
   implementación". `CONFORMIDAD.md` de `comun` dice qué incumple hoy este
   proyecto: si tocas algo de esa lista, arréglalo de paso.
1. **Usar `TRAMPAS_COMPARTIDAS.md`.** Antes de tocar Supabase (RLS, policies,
   funciones), secrets de Cloudflare, Stripe, llamadas a Claude o
   robots/crons, añade `comun` a la sesión (`add_repo`), clónalo, mira los
   títulos (`grep -n '^## '`) y lee solo la sección que aplique. Si otro
   proyecto ya lo tiene resuelto, lee cómo antes de escribir nada.
2. **Aportar.** Cuando algo falle aquí en producción y pueda pasar en los
   otros proyectos, añádelo allí con fecha, el caso real y qué proyecto lo
   tiene resuelto. Rama + PR + merge en `comun` (autorizado por Mikel).

## Lo de Fishbrain: comunidad de capturas en espera (2026-11-19)

Ya existe: diario de capturas, «Compartir de forma anónima»
(capturas_compartidas → capturas_comunidad, celda de ~5 km, k = 5 usuarios),
aprendizaje semanal del índice con las salidas reales y momentos de
actividad. Las funciones `comunidad_capturas_por_zona` y
`comunidad_capturas_por_condiciones` existen, pero solo para service_role, y
la app no las usa.

**Sustituida el 2026-12-23** por la «Comunidad» (muro global con revisión
previa, PR #1052; `aprendizaje/decisiones.json` lo marca). Lo de abajo queda
como historia del mapa anónimo por zonas.

Decisión de Mikel: **esperar** a tener unas 100 capturas compartidas antes de
enseñar en la app el mapa por zonas y «qué técnica funciona aquí». Con k = 5,
hoy saldrían vacíos (11 capturas de 2 personas). No construirlo antes sin
preguntar (`aprendizaje/decisiones.json`, decision-comunidad-esperar).
Comprobar con `select count(*) from capturas_comunidad`.

## Espejo de idiomas (2026-11-20)

Mikel: «todo lo que hagamos debe estar en todos los idiomas». Cada página
pública existe en español, inglés y portugués. `test/espejo-idiomas.test.js`
(sin IA) falla si aparece una página en un idioma y no en los otros; lo que
aún falta está en `datos-robots/seo/espejo-pendientes.json` y solo puede
encoger (`node scripts/seo/espejo.mjs --escribir` al cubrir huecos). Aprende
lleva sus traducciones en `assets/datos/formacion.en.json` y
`formacion.pt.json` (mismos id; glosario `i18n/glosario-pt.json`).
Cada lunes `espejo-semanal.yml` (sin IA) revisa la web publicada: % de
espejo, huecos que quedan y páginas que no responden 200.
«Vacía el mar» entra en el espejo desde el 2027-01-01 (tipo `vacia` de
`scripts/seo/espejo.mjs`: `vacia-el-mar`/`drain-the-sea`/`esvazia-o-mar`;
el lunes salía en rojo 4 de 5 semanas porque cada idioma tenía sus zonas).
`test/espejo-idiomas.test.js` está ahora en tests.yml: una página nueva en un
solo idioma sale en rojo en la PR, no el lunes.

## CPU de Cloudflare y vigía de páginas (2026-11-21)

**Estado el 2026-11-26** (`cpu-cloudflare.yml`, 24 h): 10.992 peticiones correctas y 2 cortadas por recursos (0,02 %); CPU p50 3,9 ms y p99 130 ms. En verde.

Plan gratis de Pages Functions: **10 ms de CPU por petición**; si se pasa, Cloudflare corta con `error code: 1102` (503). El 2026-11-21 cortaba 367 de las 1.702 URL del sitemap y 105 `/mareas/<slug>` daban 500 (61 excepciones/día), porque `/prevision` con Open-Meteo en 429 no se guardaba en caché y cada página la recalculaba (y seguía gastando la cuota de Open-Meteo). Arreglado en las PR 587 y 588. Reglas para no repetirlo:
- **Nada de leer y parsear JSON grandes en cada petición**: `cargarJson` (seo/base.js) y `leerAssetJson` (`_lib/assets-memo.js`) memorizan por isolate; `leerInstantanea` comparte la lectura en curso. Un fichero de 2,5 MB son ~14 ms solo de `JSON.parse`.
- **Las respuestas en error también se guardan** (poco tiempo: `/prevision` 15 min, `TTL_PREVISION_CON_ERROR_S`): no guardar nada convierte un fallo externo en un bucle de CPU y de llamadas.
- **Páginas públicas siempre con `conCache`** y tolerantes a spots en error (sin `bloques`/`marea`).
- Nada de `Intl.formatToParts` dentro de bucles: memorizar por minuto (`horaActualISO`).
- `vigia-paginas.yml` (diario, sin IA, `scripts/vigia/paginas.mjs`) recorre todo el sitemap y `/prevision`: en rojo si una página falla dos veces o si la mayoría de spots están en error. Se identifica como robot (`UA_VIGIA`, 2026-11-26): ve lo que ven Google y Bing; sin «bot» la portada sin sesión daba 302 al login y el vigía salía en rojo cada día (24-26/11). `cpu-cloudflare.yml` del repo polizas-ai mide la CPU de las cuatro webs (token de Cloudflare con Account Analytics Read).
- Lo que queda por encima de 10 ms en frío es `/prevision` (~100-150 ms) y las fichas de spot la primera vez: la solución de fondo es precalcular `/prevision` en un workflow y que la Function solo la sirva.

- **Copia vieja mientras se rehace (2026-12-03)**: `conCache` guarda cada página `ttl` + `vidaVieja(ttl)` (45 min las de datos de hoy, 23 h las fijas) con `x-cv-generado`/`x-cv-ttl`; pasado `ttl` sirve la copia (`x-cv-cache: vieja`, max-age 60) y la rehace con `waitUntil`, una vez por isolate. `/prevision?region=nz` igual (30 min fresca + 45 min vieja, como los 75 min de la precalculada de España). Antes, la primera visita tras caducar esperaba a /prevision y /meteo (2-4 s). Test `test/cache-vieja.test.js`. Medida `cache-vieja`.

- **Aviso de Cloudflare del 2026-12-12** («más de 100 veces en 24 h» por encima del límite de CPU del plan gratis; no se pasa a pago). Banco local (Node, `process.cpuUsage`, mismas URL que rastrean Bing y Google): `/prevision?region=nz` gastaba ~600 ms por cálculo (`coeficienteDia` de LINZ formateaba con `Intl` todas las pleamares de dos años en cada spot), `/spots/<slug>` y `/mareas/<slug>` 15-50 ms (reparsear los ~0,6 MB de `/prevision` en cada página y el índice hora a hora con todos los motivos de todas las especies). Ahora: NZ precalculada por el robot (`prevision/nz.json`) y, si falta, ~40 ms; `coeficienteDia` solo mira ±2 días; `eventosTabla`/`eventosDePuerto` y `reservasCercanas` memorizados por isolate; `pedirConLimite` memoriza `/prevision` 5 min (`MEMO_PREVISION_MS`, solo con `env.ASSETS`); `indiceSpotHoras` puntúa sin textos y solo escribe los motivos de la mejor especie de cada hora; `celdaCercana` lee primero solo su caja de `mar/celdas`. Mismo HTML byte a byte en las 125 URL del banco. Páginas de spot por la mañana: 20-50 ms → 10-14 ms. Lo que queda: la primera petición de cada isolate (JIT) y el índice de las fichas de spot a primera hora.

## Previsión precalculada (2026-11-22)

`prevision-precalculada.yml` (sin IA; la lanza pg_cron a las :22 y :52 de cada hora,
migración `20261122080000_programador_prevision_lonjas.sql`, que también lanza
`lonjas-historico.yml`; su `schedule:` de las :07 y :37 es respaldo) calcula
la previsión de España con el mismo código que la Function
(`calcularPrevisionEs` de `functions/prevision.js`, vía
`scripts/prevision/precalcular.mjs`) y la sube a Supabase Storage
`fuentes-gratuitas/prevision/es.json` (cache-control 300 s). `/prevision`
la sirve sin parsearla, con la cabecera `x-prevision: precalculada`, y solo
añade `estacionesAemet` (la clave de AEMET está solo en Cloudflare). Si falta
o tiene más de 75 min (`MAX_EDAD_PRECALCULADA_MIN`), la Function la calcula
como antes. `generado_en` tiene que ser la PRIMERA clave del JSON: la edad se
lee de los primeros caracteres. El robot usa las mismas fuentes que la web
(desde el 2026-12-05 MET Norway y Copernicus; `OPEN_METEO_API_KEY` y las
variables `FUENTE_*` del repo, que deben coincidir con las de Cloudflare) y sale en rojo sin subir nada si más de la mitad de
los spots vienen con error. Pruebas: `test/prevision-precalculada.test.js`.

## Preguntas frecuentes en las páginas de región (2026-11-23, pedido de Mikel)

`functions/_lib/seo/faq-region.js`: /mareas/region/<r> (próxima pleamar,
próxima bajamar y diferencia entre las dos, de la misma tabla) y
/spots/region/<r> (qué se pesca este mes), en es/en/pt con FAQPage. Sin texto
inventado: todo sale de los datos de la página (si la diferencia máxima es
menor de 0,5 m dice «marea pequeña», p. ej. el Mediterráneo). Motivo: el pico
de impresiones del 14/11 vino de las páginas de región. Prueba:
`test/faq-region.test.js`. Nueva Zelanda igual (mismo día): mareas de LINZ por zona (`/prevision?region=nz`), sin «tabla» en la respuesta porque esas páginas solo tienen la lista.

## Mareas de cada spot con contenido propio (2026-12-02, Mikel: «a la mayor velocidad»)

`functions/_lib/seo/valor-marea.js` (puro; carga en `cargarValorMarea` y
`valorMareaDe` de `seo/carga.js`) añade a /mareas/<spot>, /en/tides/<spot> y
/pt/mareas/<spot> de España y Portugal, debajo del h1 y sin tocar título,
descripción ni h1: párrafo con los datos de hoy (rango de la marea de hoy,
coeficiente, dirección del mar y si el spot es abierto/abrigado, agua,
cámara propia o la más cercana con enlace), «Mejor hora para pescar hoy»
(el índice de pesca desde costa de la app en las horas que quedan, con
`VA.indiceSpotHoras` = `indiceSpot` hora a hora en un solo paso, tramos de
`mejoresVentanas` y la especie y motivos de la mejor hora), «Sol y luna»
(`VA.solDelDia` y `lunaCalculada` de `luna.js`, sin red), curva SVG de hoy
(coseno entre las pleamares y bajamares de `marea.hoyManana`; antes del primer
extremo de hoy no se dibuja), «Especies de la zona» (de temporada y desde
costa, con talla y norma de especies.json) y «Cerca de aquí» (km).
**Regla de Mikel: nunca inventar y nunca esconder un bloque.** Dato que falla
hoy → «Temporalmente no disponible»; ausencia estructural → alternativa real
(sin especies de temporada: el mes en que vuelven y cuáles; sin talla con
fuente: enlace al RD 347/2011 o a la DGRM; sin cámara: la más cercana).
La serie horaria sale de las mismas consultas `/meteo/*` que /spots/<slug>
(caché del edge), pedidas a la vez que /prevision. CPU: `partes()` de
`regiones.js` memoriza `formatToParts` (era ~30 % del índice). Las páginas de
Nueva Zelanda aún no lo llevan. Prueba: `test/valor-marea.test.js`.

## Títulos sin « | Costaviva» (2026-11-23, Mikel: «quítalo»)

Bing Site Scan: 781 avisos «Title too long» (73-93 caracteres; recomienda
~70). `tituloBuscador()` de `functions/_lib/seo/base.js` quita « | Costaviva»
del final solo en `<title>` (documento() y las páginas de mareas escritas a
mano); og:title, twitter:title y JSON-LD conservan la marca. Los títulos se
siguen escribiendo con la marca: no hace falta tocarlos uno a uno.
Prueba: `test/titulos.test.js`.

**Recorte a 70 (2026-11-26):** sin la marca seguía pasando de 70 casi la
mitad (muestra de 160 URLs del sitemap: 76). `acortarTitulo()` (dentro de
`tituloBuscador`) recorta solo la cola: último elemento de la lista tras
«: », luego la cola entera, luego paréntesis del final y, en último caso,
por palabra. El principio («Pesca en X», «Mareas hoy en X») no se toca.
En Aprende, `SUFIJO_TEMA` da títulos con sentido a normas, apnea, fondeo y
material de submarina (antes «General rules in Spain: types, which to use
and uses from shore and boat»).

## Llamada propia de cada página, debajo del dato (2026-12-02, Mikel: «haz todo»)

En 30 días, ~150 visitas de buscadores y redes y 2 clics en la llamada. La
genérica («Prueba Costaviva 14 días gratis», «¿Cuándo pica hoy…?») no decía
qué gana esa persona en esa página. `functions/_lib/seo/cta-gancho.js`:

- **Mareas** de España y Portugal: «Mira la cámara en directo y el índice de
  pesca de hoy en Bakio» (cámara solo si el spot tiene webcam en la app,
  `WEBCAMS`), si no «Mira el índice de pesca de hoy y la mejor hora para salir
  en X». En /mareas/<spot> (español, estilo propio) es un `<h2 class="gancho">`
  encima del botón de siempre; en /pt/mareas es el bloque entero.
- **Especies** (es/en/pt de España y Portugal): «Lubina: mira hora a hora
  cuándo pica hoy en tu spot», en lugar de «¿Cuándo pica hoy…?».
- Botón «Pruébalo gratis 14 días →» / «Try it free for 14 days →» /
  «Experimente 14 dias grátis →». **Sin precio**: «Sin tarjeta. Al acabar
  sigues gratis con las mareas y las condiciones básicas». Mismo destino
  (`/login?alta=1`, el middleware añade la fuente) y misma medición
  (`paso_cta` de `visita.js`).
- **Medidas en curso** (`CONGELADAS` + `ganchoPermitido()`): no se cambia la
  llamada de una página mientras otra medida mide su llamada.
  `cta-arriba-y-embudo` y `nz-profundidad-camaras` (26/11) → fichas de spot
  (es/pt/en, también NZ y regiones), /en/tides y mareas de NZ **hasta el
  2026-12-10 incluido**. /en/tides de España y Portugal comparte función con
  /pt/mareas y se enciende sola el 11/12 (medida `cta-gancho-en-tides`). Las
  fichas de spot y las páginas de NZ (`paginas-en.js`, `paginas-nz.js`,
  `paginas-pt.js`) **no llevan el gancho**: desde el 11/12 se puede añadir con
  su PR y su medida. El test exige que cada `hasta` sea el día 14 de su
  medida.
- Medida `cta-gancho` en `medidas.json`. Prueba: `test/cta-gancho.test.js` (la
  importa `test/seo-paginas.test.js`).

## Cloudflare Web Analytics en las páginas públicas (2026-11-23, Mikel: «ponla»)

`BEACON_CF` de `functions/_lib/seo/base.js` (el mismo token que index.html y
login.html) va al final de `documento()` y de las páginas de mareas escritas a
mano. Sin cookies (no hace falta aviso), ~6 KB, gratis. Sustituye a la idea de
Google Analytics (descartada: cookies + aviso, 100 KB, PageSpeed). Se ve en
Cloudflare → Analytics & Logs → Web Analytics (filtro «Last 30 minutes»).
`test/seo-paginas.test.js` admite ese script y ninguno más.

## Efectividad de los cambios en el informe diario (2026-11-23, pedido de Mikel)

El email del informe diario (`daily-report.yml`) lleva todos los días el
bloque «Efectividad de los cambios y visitas» (`scripts/seo/efectividad.mjs`,
sin IA): visitas de ayer y de hoy por origen y tipo de página
(`visitas_publicas`), Google día a día (Search Console con `dataState: all`)
y, por cada cambio de `datos-robots/seo/medidas.json`, los 7 días antes
frente a los días desde el cambio (impresiones/día, clics/día, CTR y
posición). **Cada cambio nuevo que toque páginas públicas se apunta en
`medidas.json`** (fecha, título, PR y patrones de ruta) en la misma PR.
La captación (`metricas_captacion`) también sale a diario desde ese día.
Prueba: `test/efectividad.test.js`. Desde el mismo día (Mikel: «los temas en cuadros»), visitas, Google y efectividad salen como tablas Markdown (`tablaMd`) y el email las pinta como `<table>` (`functions/_lib/informe-html.js`); la captación lleva su tabla semana a semana.

## Visitas sin robots (2026-12-02, Mikel: ~3.800 «directo» en 30 días frente a ~150 de buscadores y redes)

Qué pasaba (análisis del código, sin datos personales):
- Del 2 al 20 de noviembre el contador aún sumaba **cada GET** en el servidor
  (`_middleware.js`): cualquier robot con user-agent de navegador, y los
  nuestros sin «bot» en el nombre (`CostaVivaApp/0.1`, el `node` por defecto
  de `fetch` en Node 22, que la lista no cogía), contaba como «directo». Son
  19 de los 30 días: la mayor parte de los ~3.800. Desde el 21/11
  (`CONTADOR_FIABLE_DESDE` del informe) solo cuenta la baliza de
  `assets/js/visita.js`, que necesita un navegador que ejecute JavaScript.
- Lo que aún se colaba desde el 21/11, y se cierra aquí:
  1. **Previews**: la baliza contaba en cualquier `*.pages.dev`, y las previews
     escriben en la base de datos de producción. Ahora solo
     `costaviva.org`/`www.costaviva.org` (`HOSTS_CONTADOS`).
  2. **Páginas precargadas**: Chrome «prerenderiza» páginas desde la barra de
     direcciones (sin referer = «directo») y ejecuta su JavaScript aunque la
     persona no llegue a abrirlas. `visita.js` espera a `prerenderingchange` y,
     en pestañas abiertas en segundo plano, a que se vean; el servidor descarta
     además `Sec-Purpose: prerender`.
  3. **Usuarios de la app**: cada vez que alguien con cuenta abría /login (o
     una página pública) contaba como visita «directo». Con la marca de
     sesión `cv_sesion=1` (la de `portada-sesion.js`) ya no cuenta como
     visita; sus pasos del embudo sí.
  4. **Robots que ejecutan JavaScript sin decir «bot»**: `NO_PERSONA` amplía
     la lista (GoogleOther, Google-InspectionTool, ChatGPT-User,
     Perplexity-User, Claude-User, meta-externalagent, YandexRenderResolver,
     ZAP, Lighthouse/PTST, monitores, librerías HTTP y todo lo que lleve
     «costaviva») y `esPersona()` exige que el user-agent empiece por
     `Mozilla/5.0 (` como todos los navegadores.
- No se guarda el user-agent: se decide en memoria y se descarta. No se
  reescriben los datos pasados. Los robots que imitan del todo a un navegador
  (Chrome real, sin `webdriver`) siguen siendo indistinguibles sin guardar
  nada de la persona: si «directo» vuelve a crecer sin que crezcan las altas,
  mirar primero qué tipo de página (`pagina`) lo sube.
- La tabla de visitas del informe diario ya no suma los pasos del embudo
  (`paso_*`) en el total. Prueba: `test/visitas-sin-robots.test.js` (la
  importa `test/captacion.test.js`).

## Pruebas de RLS (2026-12-01, comun seguridad.md ampliación 3)

`pruebas-rls.yml` (sin IA, gratis, los lunes y a mano; nunca en las PR
contra producción) copia **solo el esquema** de producción (`pg_dump
--schema-only`, sin datos; más la configuración de los buckets) a un
`supabase/postgres` local de la misma versión, como `copia-bd.yml`, y allí
crea tres usuarios de mentira (A, B, C) con una fila inventada en cada tabla.
Con `set local role authenticated`/`anon` y los claims del JWT comprueba que
A no ve, cambia, borra ni crea filas de B ni le pasa las suyas; que `anon`
no ve ni toca nada de nadie ni lee tablas sin dueño que no estén declaradas
públicas; que un usuario normal no escribe en las tablas sin dueño; storage
(un objeto por usuario en cada bucket) y que ninguna vista enseñe filas con
el id de otro. Rojo con un resumen en español: tabla, operación y quién
puede hacer qué. Nunca escribe en producción.

- Motor (igual en las cuatro apps): `.github/scripts/pruebas-rls/motor.sql`.
  Lo propio de esta app, en `config.sql`: lo compartido a propósito **con su
  motivo**, las tablas públicas, valores para sembrar y cómo se desactiva a
  alguien. Si sale en rojo, o se arregla la policy (flujo de SQL de arriba)
  o se declara en `config.sql` por qué es a propósito; nunca se quita una
  comprobación sin motivo.
- El job `autoprueba` (también en las PR que tocan esos ficheros, sin
  secrets) carga `autoprueba/esquema.sql`, un esquema de juguete con fallos
  plantados, y exige encontrar exactamente los de `autoprueba/esperado.txt`.
  En local: un Postgres 16/17 y `PRUEBA=postgresql://postgres@localhost:5432/x
  bash .github/scripts/pruebas-rls/ejecutar.sh autoprueba`.
- Costaviva: cada uno lo suyo; grupos con `es_miembro_de()`. Sin usuarios
  desactivados (no se prueba). Públicas a propósito: mareas, cámaras,
  flota, GFW, oleaje, presión, turbidez, ríos y sinónimos; compartido:
  `especies_comunidad` (lo ve cualquiera con sesión) y la propuesta de
  sinónimos de anon. Validado el 2026-12-01 con el esquema real (leído del
  catálogo): 0 fallos.

## Escaneo de secretos en CI (2026-12-01, ampliación 2 de comun/estandares/seguridad.md)

`.github/workflows/secretos.yml` pasa gitleaks (binario oficial a versión
fija con sha256 comprobado; sin IA, sin licencia) en cada PR y en cada push a
main, **solo sobre los commits nuevos**: una clave vieja ya rotada que siga
en el historial no lo deja en rojo para siempre. Si encuentra algo, rojo,
con regla, fichero, línea y commit en el resumen y nunca el valor
(`--redact`). Lanzado a mano (`workflow_dispatch`) escanea todo el
historial y solo informa, para auditorías. Repo público: sin límite de minutos.

- Excepciones en `.github/gitleaks.toml` (en `.github/` para que Pages no
  la sirva), cada una con su porqué: clave publicable de Supabase
  `sb_publishable_…` y JWT con `role=anon` (una `service_role` sigue
  saltando). Excepciones propias: el token de Cloudflare Web Analytics (`data-cf-beacon`), las lookup keys de Stripe y un UUID inventado de los tests. El historial completo da 0 hallazgos con estas excepciones (las JWT anon antiguas, ya desactivadas, son públicas por diseño).
- **Un secreto de verdad se rota, no se añade a las excepciones.** Los
  comentarios `gitleaks:allow` no valen (`--ignore-gitleaks-allow`).
- En local: descarga la misma versión y
  `gitleaks git . --config .github/gitleaks.toml --redact --log-opts="origin/main..HEAD"`.

## Semgrep en cada PR (2027-01-01, comun seguridad.md «En cada PR»)

`.github/workflows/seguridad-pr.yml` (sin IA, sin secrets, gratis por ser
repo público) pasa Semgrep 1.187.0 con las reglas públicas `p/javascript` y
`p/github-actions` en cada PR, **solo sobre lo nuevo** (`--baseline-commit`
con la base de la PR): lo que ya estaba en main no la pone en rojo. Los
secretos no se miran aquí (los cubre `secretos.yml`). Un falso positivo se
justifica en la línea con `// nosemgrep: <regla> — motivo`; nunca se apaga el
workflow para pasar una PR.

## Tiempo máximo en llamadas salientes (2026-12-02, W16 de comun/estandares/web-y-despliegue.md)

Toda llamada HTTP saliente de las Functions y de los robots de `scripts/` va por `fetchConTiempo(url, opts, ms)` de
`functions/_lib/fetch-con-tiempo.js` (`AbortSignal.timeout`, sin
reintentos; al agotarse lanza `TimeoutError` como un fallo de red). Tiempos
en `TIEMPO`: `usuario` 8 s (por defecto), `proveedor` 15 s (Stripe, Resend), `datos` 20 s (Open-Meteo, MET, AEMET, SAIH), `lote` 30 s (robots y Functions que llaman los workflows), `propia` 100 s (`/prevision`, `/webcam` de la propia web), `claude` 120 s, `descarga` 5 min. Nunca un `fetch(` a pelo ni
`fetchImpl = fetch` por defecto: `test/fetch-con-tiempo.test.js` falla en
CI. Si una llamada de verdad no debe tener tiempo, comentario
`// sin-timeout: motivo` en la misma línea.

## Visibilidad del agua en redes y turbidez al día (2026-12-02, Mikel: «es importante lo de la turbidez, destaquémoslo de vez en cuando»)

Origen: un comentario en redes («la visibilidad bajo el agua es importante
para mí»). Nunca se cita ni se nombra a quien lo escribió.

- **Fallo arreglado**: `datosTurbidezPorSpot()` (`functions/prevision.js`)
  pedía los 90 días de `turbidez_historico` de una vez y PostgREST corta en
  1000 filas: con ~39 cámaras al día solo llegaban las más antiguas y la
  turbidez de la app (globo del spot, índice de pesca, páginas públicas) se
  quedó congelada en la lectura del **2026-10-12** aunque `turbidez.yml`
  escribía a diario. Ahora va por páginas de 1000 (máx. 8) y la
  clasificación es pura (`clasificarTurbidez`), con un campo nuevo
  `percentil` (0-1: parte de los días del spot con el agua igual o más
  turbia que hoy).
- **Reel "¿Dónde está el agua más clara para bucear?"**
  (`scripts/marketing/reel-visibilidad.mjs`, sin IA, plantilla
  `reel-lista.html` y clip de peces como las demás series). Ocupa el hueco
  del **sábado de España** (el de peces) solo cuando toca: cada 14 días de
  mayo a octubre y cada 28 de noviembre a abril; antes (mín. 7/14 días) si
  la mitad o más de al menos 8 cámaras dan "no turbia"; nunca con menos de 3
  spots claros. Si no toca o falla, sale con código 10 y
  `robot-reel-instagram.yml` monta el de peces. A mano: `tipo:
  visibilidad`. Estado en `rotacion-reels-visibilidad.json` (fecha de la
  última, truco usado, spots).
- Contenido: hasta 4 spots "no turbia" con lectura de hoy o de ayer (una
  cámara caída no cuenta), de más a menos clara respecto a su propio
  histórico y separados 15 km ("Más clara que 70 de sus últimos 72 días"),
  un truco para leer la visibilidad (rotan 4, `TRUCOS`) y dónde verlo en la
  app (globo del spot, línea «💧 Agua»). Siempre avisa de que es el color
  del agua que ve la cámara, relativo al propio spot, **no metros de
  visibilidad** (no se miden). Solo España y en español: NZ no tiene
  turbidez. Mismo flujo con veto de 12 h.
- Test: `test/turbidez-visibilidad.test.js`.
- **Parado desde el 2027-01-02** (Mikel vetó #1213): la lectura no es fiable; ver «Guarda de frescura y plausibilidad de los reels de datos».
- **Línea «💧 Agua hoy» en las fichas públicas** (APAGADA desde el 2/1/2027, `AGUA_CAMARAS_VISIBLE`; propuesta
  `costaviva-visibilidad-visible`, aceptada por Mikel el 2026-12-02):
  `functions/_lib/seo/agua-hoy.js` (puro, `test/agua-hoy.test.js`), dentro
  del bloque «Condiciones de hoy» de `/spots/<slug>`, `/en/spots/<slug>` y
  `/pt/spots/<slug>` de España y Portugal. Sale solo si `/prevision` trae
  `turbidez[slug]` con lectura de hoy o de ayer (fecha local del spot); si
  no, nada. Texto: «más clara de lo normal / normal para este spot / más
  turbia de lo normal (más clara que 61 de sus 64 días anteriores)», la
  fecha de la lectura y que es el color del agua que ve la cámara frente a
  sus 90 días, no metros de visibilidad. Recuentos desde `percentil` y
  `lecturas`; sin ellos, solo la etiqueta. Sin llamada nueva: la ficha ya
  pedía `/prevision` (cacheado) en `datosPaginaSpot` (`carga.js`, campos
  `turbidez` y `hoy`). No toca título, descripción ni h1 (medidas de SEO
  en curso en las fichas). Medida `agua-hoy-spots` en `medidas.json`.

## Vigía de frescura de los datos (2026-12-02, Mikel: «que chequee que todos los campos que tenemos estén operativos todos los días con datos actuales»)

Origen: la turbidez de la app estuvo congelada en el 12/10 siete semanas
(límite de 1000 filas de PostgREST en `/prevision`) mientras `turbidez.yml`
escribía cada día; nadie lo vio. Sin IA ni API de pago.

- **Un solo sitio con los campos y umbrales**: `scripts/vigia/frescura-campos.mjs`
  (`CAMPOS`: id, de dónde se lee la fecha, `max_horas` = cadencia × ~2 +
  margen, productor, ficheros y cómo diagnosticar). Campo nuevo en la app =
  una entrada ahí. `CLAVES_PREVISION`/`CLAVES_SPOT`/`CLAVES_BLOQUE` dicen qué
  campo vigila cada clave de `/prevision`: `test/vigia-frescura.test.js` falla
  si `/prevision` devuelve una clave de primer nivel sin umbral, y el vigía
  avisa en vivo de claves nuevas de spot o de bloque.
- **No basta con que el robot escriba**: los campos `*_app` comparan lo que
  enseña `/prevision` con su fuente (`comparar`): turbidez con
  `turbidez_historico`, cámaras con `camara_estado`, monte con
  `euskalmet_rios`; el viento exige `fuenteViento: metno` en la mayoría de
  spots; la previsión, la cabecera `x-prevision: precalculada`.
- Lecturas (`scripts/vigia/frescura.mjs`, lógica pura en
  `frescura-logica.mjs`): GET de costaviva.org, HEAD del bucket público
  (Last-Modified), `max` de UNA columna de fecha por tabla (con
  `SUPABASE_SERVICE_ROLE_KEY`; sin ella, las no públicas salen «no
  comprobable»; nunca filas ni datos personales) y la fecha del último commit
  de los ficheros de `datos-robots/`.
- **`vigia-frescura.yml`**: rojo solo si un campo está viejo; tabla en el
  resumen de la ejecución; deja `datos-robots/frescura.json` (commit
  `[skip ci]` en main: `{generado, resumen, claves_sin_umbral, campos:[{id,
  nombre, fuente, edad_horas, max_horas, estado: ok|viejo|no_comprobable,
  detalle, workflow_productor, ficheros_relevantes, diagnostico}]}`) para la
  rutina del plan que repara la causa. Hora: pg_cron a las 05:17 UTC
  (`20261202190000_programador_vigia_frescura.sql`, **pendiente del sí de
  Mikel**, en su propia PR) y `schedule:` 04:23 UTC de respaldo; acaba antes
  de las 09:00 de Madrid.
- `daily-report.yml` ejecuta el mismo script (`--sin-rojo`) y añade
  «Frescura de los datos» al Issue y al email: «Todo al día» o la lista de
  campos viejos con su productor.
- A mano: `node scripts/vigia/frescura.mjs` (solo lectura de producción).

**Cómo diagnosticar cada campo** (el detalle está en `diagnostico` de cada
entrada de `frescura-campos.mjs`):

| Campo | Lo produce | Lo sirve / lee |
|---|---|---|
| prevision_precalculada | `prevision-precalculada.yml` (pg_cron :22/:52) → `scripts/prevision/precalcular.mjs` | `functions/prevision.js` (sin cabecera `x-prevision` = calculada en vivo) |
| viento_met, met_instantanea | paso MET de `prevision-precalculada.yml` (`scripts/fuentes/instantanea-met.mjs`) | `functions/_lib/viento-metno.js` (más de 6 h → Open-Meteo) |
| turbidez_app / turbidez_bd | `turbidez.yml` → `/registrar-turbidez` | `datosTurbidezPorSpot` en `prevision.js` |
| camaras_app / camaras_bd | `camaras-salud.yml` (pg_cron) → `/registrar-estado-camaras` | `datosCamarasPorSpot` |
| monte_rios_app / monte_rios_bd | `euskalmet-rios.yml` → `/actualizar-euskalmet-rios` | `datosMonteRios` |
| oleaje_camaras | `espuma-camaras.yml` (pg_cron, de día) | `datosOleajeCamaras` |
| presion_bd, coeficiente_marea | `presion-historico.yml` (solo `schedule:` horario) → `/registrar-presion` | tendencia de presión y coeficiente de `/prevision` |
| boyas_app / boyas_storage | `boyas-copernicus.yml` (pg_cron cada 2 h) | `datosBoyasCopernicus` |
| rayos, caudales, estaciones_aemet | en vivo (AEMET, SAIH, AEMET OpenData) | `metaRayos`, `datosCaudal*`, `estacionesAemetConRespaldo` |
| flota_ais, gfw_esfuerzo, lonjas | `flota-ais.yml`, `esfuerzo-gfw.yml`, `lonjas-galicia.yml` | capas del mapa y precios |
| mar_copernicus, capa_*, capas_nz, pasado_era5, comparativa_fuentes | `fuentes-gratuitas.yml` (partes mar, capas_nz, pasado, comparativa) | `functions/_lib/instantaneas.js` (36 h máx.), capas de `index.html`, diario |
| radar_lluvia, cielo_metar, viento_campo, luna | en vivo | `functions/lluvia/tomas.js`, `cielo.js`, `viento-campo.js`, `luna.js` |
| observaciones, mareas_nz | `observaciones.yml` (semanal), `linz-mareas.yml` (anual, a mano) | `/especies`, mareas de NZ |

**Estado el 2026-12-02 (primera pasada, 22:00 UTC)**: 4 viejos — turbidez de
la app (12/10, se arregla al desplegar #711), presión (13 h: el `schedule:`
horario sale 1-2 veces al día; la migración del vigía la pasa a pg_cron),
caudales (la web del SAIH del Júcar ya no trae el array de aforos) y radar de
lluvia (el bucket `openradar-24h` no tiene composiciones OPERA de hoy).

## Preguntas frecuentes por especie (2026-12-02, Mikel: «busca las preguntas típicas de cada especie»)

`datos/especies-preguntas.json`: 5-6 preguntas candidatas por especie (las
70 de `especies.json`, también las de NZ), en es/en/pt. La ficha enseña 3 y
las rota para probar cuáles funcionan (la plantilla es cosa de la rama de
las fichas, no de este fichero). Cada pregunta: `tipo` (cuando, como, donde,
cebo_senuelo, hora, talla_legal, comer, diferencia, otro), `demanda`
(alta/media/baja: fuerza de la evidencia de que la gente lo pregunta), `q` y
`a` por idioma y `fuentes` (dónde aparece la pregunta: URL o consulta real de
`datos-robots/seo/`; solo trazabilidad, no se enseña). Ordenadas de más a
menos demanda.

- **No se edita el JSON a mano.** Lo genera
  `node scripts/especies-preguntas/generar.mjs` a partir de:
  `manual-1/2/3.mjs` (escritas a mano tras buscar en la web; respuestas
  propias, nunca copiadas) y preguntas derivadas de `especies.json`
  (cuándo = `presencia`, talla mínima = remite a la tabla oficial de la
  ficha, cebo = `cebos`). Si una especie tiene una manual del mismo tipo, la
  derivada no se añade.
- **Reglas de las respuestas:** nada de tallas, cupos, pesos ni récords
  inventados (las de `talla_legal` no llevan ningún número y remiten a la
  norma; en NZ, solo MPI); comestibilidad conservadora (ciguatera en
  Canarias, espinas del cabracho/rascacio, salema, anisakis en crudo).
- `test/especies-preguntas.test.js` (en `tests.yml`): JSON al día con el
  generador, 5-6 por especie, ids de `especies.json`, textos completos en los
  tres idiomas, sin repetir las `preguntas` que ya tiene `especies.json`,
  ninguna cifra con unidad que no sea una talla de esa especie, fuentes
  válidas (las de `datos-robots/seo/` deben existir en ese fichero) y avisos
  de seguridad presentes.
- Especie nueva en `especies.json`: añade sus preguntas a un `manual-*.mjs`
  y regenera; el test falla hasta que tenga 5.

## Series históricas por spot (2026-12-04, Mikel: «series continuas de todo el año, y de años anteriores»)

Base de la matriz de momentos: cada momento de pesca apunta a una serie
continua de su spot y el «antes / durante / después» se calcula desde ella
con la ventana que haga falta. Sin IA, sin datos de usuarios.

- **Qué:** por cada spot público de `SPOTS` (173; nunca spots de usuarios: el
  bucket es público y una serie con nombre diría dónde pesca alguien), hora a
  hora: ola, periodo y dirección, mar de fondo (altura, periodo medio y, desde
  el 2026-12-04, periodo de pico y dirección), agua,
  nivel del mar, corriente (velocidad y dirección), presión, lluvia, aire,
  viento, dirección, rachas y nubes (Open-Meteo, CC BY 4.0; la ola sin
  `factorOleaje`, que va en el fichero). Día a día: saturación de la cámara
  (`turbidez_historico`, desde 2026-09) y de la capa 〰 Frentes de su día
  (distancia al frente y al de clorofila, nivel de clorofila, corriente de la
  capa; desde 2026-10-09). Sol, luna, coeficiente y pleamar/bajamar NO se
  guardan: se calculan al leer. Caudales: una instantánea diaria de
  `prevision/es.json` en `series/rios/<AAAA-MM>.json` (`dias[fecha][clave]`,
  solo los ríos de `assets/datos/rios.json` y con `rios`: clave → río y spot),
  solo desde que se guarda (no hay histórico de aforos).
- **Dónde y por qué:** Supabase Storage, bucket público `fuentes-gratuitas`,
  `series/<spot>/<AAAA-MM>.json` (el mes en gzip + base64 dentro de un JSON,
  porque el bucket solo admite `application/json` y PNG; como el histórico de
  frentes) e índice `series/indice.json` (cobertura por spot y mes). Hora a
  hora en Postgres serían ~1,5 M filas por año: no cabe en el plan gratuito.
  Tamaño medido con datos sintéticos: ~215 KB por spot y año → **~37 MB por
  año** para los 173 spots, ~185 MB con 2022-2026. Código puro en
  `scripts/series/series.mjs`; red en `scripts/series/actualizar.mjs`; test
  `test/series-spots.test.js`.
- **Desde cuándo:** 2022-01 (el histórico marino de Open-Meteo empieza ahí:
  MFWAM 10/2021, mareas/corrientes SMOC y agua 01/2022). La atmósfera sale de
  `historical-forecast` (los mismos modelos de la app) y, si falla, de
  `archive` (ERA5).
- **Workflow `series-spots.yml`** (pg_cron a las 01:03 UTC con
  `20261204230000_programador_series_matriz.sql`, **pendiente del sí de
  Mikel**; `schedule:` de las 03:37 UTC de respaldo, que no repite si pg_cron
  ya la lanzó ese día, para no gastar dos veces la cuota; solo main,
  `AUTOMATION_PAUSED`; si aun así se salta un día, el relleno y el «al día» de
  3 días se ponen al día solos): 1) al día, últimos 3
  días de todos los spots (todas las coordenadas de una zona en una petición)
  + turbidez + frentes de ayer + caudales; ~350 unidades de cuota por noche
  (~10.500 al mes, ~1 % del plan Standard); 2) relleno hacia atrás por tramos
  de 3 meses, primero los spots con salidas en el diario (se cuentan con la
  service_role solo para ordenar; no se escribe ni se imprime) y sus vecinos
  a ≤ 30 km, del tramo más reciente al más antiguo, hasta
  `max_unidades` (3000 por defecto, variable `SERIES_MAX_UNIDADES`). Todo el
  relleno 2022-01 → 2026-11 son ~44.400 unidades (3.460 tramos): ~15 noches.
  Cuota: unidades ≈ max(1, variables/10) × max(1, días/14) por ubicación
  (`unidadesOpenMeteo`). A mano, modo `capas-historicas`: vuelca una vez la
  turbidez y los frentes ya guardados.
- **Dirección y periodo de pico del mar de fondo (2026-12-04, para las
  flechas de la línea de tiempo):** `swell_wave_direction` y
  `swell_wave_peak_period`. La dirección no cuesta nada (10 variables marinas
  = 1 unidad, como 9); el pico pasa a 11 (×1,1 en la petición marina, +5 %
  del tramo): «al día» 346 → ~363 unidades por noche (~+520 al mes) y el
  relleno completo 44.360 → ~46.580 (menos de una noche más). Un mes sin
  `fondo_dir` donde hay mar de fondo no cuenta como hecho (`cobertura`): si
  se guardó alguno antes, el relleno lo vuelve a pedir solo (el día del
  cambio no había ninguno).
- **Sin `OPEN_METEO_API_KEY`** sale en rojo sin pedir nada (el plan gratuito
  es no comercial).

## Matriz de momentos (2026-12-04, Mikel: «un mapa de N variables, no reglas sacadas de un caso»)

Una fila por **momento** de pesca en la tabla privada `matriz_momentos`
(migración `20261204220000_matriz_momentos.sql`, **SIN APLICAR**): cada
captura, cada picada, cada salida sin nada (un momento a mitad de la salida)
y las observaciones de terceros de `CALIBRACION.jsonl` (`captura_observada`).
Sin IA. No hay reglas: solo puntos con todas sus variables, para que el
análisis (y la rutina, ver abajo) busque combinaciones por especie y fase.

- **Qué lleva cada fila** (`datos` jsonb): qué pasó (especie, cantidad,
  talla, peso, técnica); el objetivo de la salida; el momento (todas las
  variables de la serie de su spot, marea con horas a pleamar/bajamar, sol,
  luna, coeficiente, turbidez de la cámara con su etiqueta como /prevision,
  frentes y clorofila del día); «antes» y «después» con **ventanas
  configurables** (`aprendizaje/config.json` → `matriz`: 6 h, 24 h, 72 h, 5,
  10 y 30 días antes; 6, 24 y 48 h después), tendencias, anomalía frente a la
  media de ese mes en ese spot (todos los años guardados) y días desde el
  último temporal (ola sobre el percentil `percentil_temporal` de ese spot y
  mes, no un umbral fijo); el pronóstico que guardó la app al crear la salida
  (`salidas_pesca` + `indice_factores.real`) contra la serie; el índice de
  **cada** especie de temporada (motor `calcularVentana`, nivel y 5 factores);
  y la fase (mes, agua y su anomalía, cambio del agua en 5 días, talla, peso,
  horas de luz). No se inventan fases: se guardan los datos para verlas.
- **De dónde:** cada momento apunta a la serie del spot público más cercano a
  ≤ 15 km (`series/`, sección «Series históricas por spot»); si no hay, una
  petición propia a Open-Meteo en el punto (tope `max_llamadas_open_meteo`;
  nunca se guarda en Storage). **Caudal** (`momento.rio`, desde
  `VERSION_MATRIZ` 2): el río del spot de la serie (o del más cercano a
  ≤ 15 km) sale de `assets/datos/rios.json` y su caudal de la foto nocturna
  de `series/rios/` del día (si falta, la de la noche siguiente; queda en
  `fecha_lectura`): `caudal_m3s`, `nivel` (bajo/normal/alto frente al
  normal histórico del mes, `assets/js/caudal-nivel.js`), `cambio_3d_m3s` y `distancia_desembocadura_km`
  (`caudalDeSpot` de `scripts/series/series.mjs`). Ríos vascos (sin aforo
  real) y días anteriores a la primera foto: `caudal_m3s: null` con
  `sin_dato` y «caudal» en `faltan`; nunca se inventa. Spot sin río:
  `rio: null` (no aplica). En el mapa del admin, ejes «Caudal», «Cambio del
  caudal en 3 días» y «Distancia a la desembocadura»; en la exportación
  anónima, solo `caudal_nivel` (el número diría qué río es).
  `faltan` dice qué faltó en cada fila.
- **Objetivo de la salida** («¿Qué buscabas?», Mikel: «el que va al chipirón
  no pesca lubina»): columnas `salidas_pesca.especies_objetivo text[]` (ids
  de especies.json y/o `lo_que_salga`), `tecnicas_objetivo text[]` y
  `cebo_objetivo text` (la misma migración). En el formulario de la salida:
  casillas con las especies del spot (las de «En este spot» del desplegable
  de la captura), «Lo que salga», un desplegable con el resto, técnicas y
  cebo o señuelo. **Regla si se deja en blanco** (`assets/js/objetivo-salida.js`,
  tabla `assets/datos/objetivo-tecnica.json`, test `test/objetivo-salida.test.js`):
  1) se deduce de la técnica (eging → calamar, sepia y pulpo; surfcasting o
  fondo → las de fondo y orilla de temporada en el spot; spinning →
  depredadores costeros…) y del cebo o señuelo (potera → calamar), con
  `objetivo_origen: "deducido"`; 2) lo capturado cuenta como buscado en esa
  salida; 3) sin técnica, ni cebo, ni nada: `"desconocido"`: capturas y
  picadas cuentan como puntos positivos, pero un momento sin captura **no es
  un intento fallido de ninguna especie** (`buscoEspecie` → "desconocido"; en
  el mapa, otro gris; el análisis lo excluye de «con / sin captura»); 4)
  guardar en blanco nunca se bloquea; al concluir la jornada, un recordatorio
  suave en la confirmación («¿Qué buscabas hoy? (ayuda a que la app
  aprenda)»). Hasta que se aplique la migración, el diario guarda la salida
  sin esas columnas.
- **Privacidad:** la tabla es solo backend (RLS sin policies, sin permisos
  para anon ni authenticated; la lee el admin con `admin_matriz_momentos()`,
  security definer con `es_admin()`). FK con cascade a la cuenta, la salida,
  la captura y la picada; quien se opuso a las estadísticas no entra y sus
  filas se borran en cada pasada. El robot no imprime nada de nadie.
- **Workflow `matriz-momentos.yml`** (pg_cron a las 03:03 UTC, dos horas
  después de las series, con la misma migración; `schedule:` de las 05:23 UTC
  de respaldo que no repite; solo main, pausa): solo
  momentos nuevos, de versión vieja (`VERSION_MATRIZ`) o incompletos de antes
  de ayer (los recientes se completan cuando la serie cubre las 48 h de
  «después»; a los 40 días se dan por cerrados). Sin la tabla, termina en
  verde sin hacer nada. Tests: `test/matriz-momentos.test.js`.
- La propuesta `costaviva-calamar-oleaje-fondo-largo` (un solo caso) quedó
  `retirada` («sustituida por la matriz de momentos: un caso no basta»):
  estado nuevo de Costaviva en `propuestas.mjs`, con `motivo_retirada` y
  `fecha_retirada`.

### Mapa, exportación anónima y rutina de la matriz (2026-12-04)

- **El mapa es para nosotros y para el algoritmo, no para la gente**
  (Mikel). Solo en `admin.html` («🧭 Matriz de momentos»; página privada con
  `noindex`, `PAGINAS_PRIVADAS`): elige especie, eje X, eje Y, mes,
  modalidad y «solo cuando se buscaba esa especie». Capturas en color,
  picadas en naranja, «se buscaba y no salió» en gris, «lo que salga» en gris
  claro y «sin captura, no se sabe qué se buscaba» en otro gris, aparte. Al
  tocar un punto, su ficha con todas las variables; casilla de coordenadas
  paralelas. SVG propio (`assets/js/matriz-mapa.js`, test
  `test/matriz-mapa.test.js`). Los datos solo llegan por
  `admin_matriz_momentos()` (es_admin() en el servidor); ningún endpoint de
  `functions/` toca la matriz, ninguna página de usuarios ni pública la
  enlaza, no está en el sitemap ni en los textos de marketing (el test lo
  comprueba). Para los usuarios, lo único visible es «¿Qué buscabas?».
  `admin.html` sigue en la lista blanca de rutas porque la página tiene que
  servirse; su seguridad es la de Supabase, como el resto del admin.
- **Exportación anónima** (`scripts/aprendizaje/matriz-exportar.mjs`, los
  domingos en `matriz-momentos.yml`, a `aprendizaje/matriz-anonima.json` en
  main): sin usuario, sin lugar (solo región), sin fecha ni hora (mes y
  franja de 3 h), variables en rejillas gruesas, cantidad topada en 10, orden
  por huella del contenido. Filas de otros usuarios solo con 5 personas o más
  (`K_USUARIOS`); las del dueño y sus observaciones, sí
  (`matriz.publicar_filas_del_dueno`, a false para no publicarlas);
  agregados con 3 personas o más (`CONFIG_MOMENTOS`). `comprobarPublicable`
  aborta si ve algo personal. Incluye el **análisis sin IA**: por especie y
  estación, mediana de cada variable con captura, en el esfuerzo sin captura
  buscándola (nunca los «desconocido») y en **todas las horas** de las series
  de esos spots y meses (línea base). El RESUMEN.md semanal lo resume.
- **Rutina del plan «Costaviva - Matriz semanal»**: prompt en
  `rutinas/matriz-semanal.md` (lunes 09:17 Madrid, sin conectores). Lee la
  exportación y escribe **hipótesis** (no reglas) en
  `aprendizaje/hipotesis-matriz.json` con su evidencia; solo las que cumplen
  `matriz.hipotesis` de `aprendizaje/config.json` (los mínimos del ajuste:
  80 momentos, 15 con y 15 sin captura, 5 personas, z ≥ 3) pasan a
  `propuestas.json` con `requiere_si`. Rama `robot/aprendizaje-matriz-*`
  (la PR la abre `robot-diseno-pr.yml`). **Pendiente (Mikel): crearla en
  claude.ai/code/routines.**

### Línea de tiempo de la matriz (2026-12-04, Mikel: «que TODAS las variables, fases lunares, TODO, esté recogido ahí, y que se superpongan las capturas, por especialidad»)

Vista principal de «🧭 Matriz de momentos» en `admin.html` (la dispersión
queda como pestaña secundaria). Solo admin: el módulo
`assets/js/linea-tiempo.js` solo lo importa `admin.html` y no sale en i18n
(test `test/linea-tiempo.test.js`).

- **Controles:** spot de los que tienen serie (`series/indice.json`; arriba
  los que tienen momentos), «Capturas de» ese spot o toda su región, especie
  (todas, una o varias), modalidad y periodo (semana, mes, 3 meses,
  temporada, año) con flechas ← → y gesto de deslizar.
- **Franjas apiladas, mismo eje de tiempo:** sol (noche y crepúsculo náutico
  sombreados en todas), luna (% iluminada, fases, salida ↑ y puesta ↓ hasta
  un mes), marea (nivel, pleamares ● y bajamares ○, coeficiente), presión y
  barras de su cambio en 3 h, viento con rachas y flechas, oleaje con periodo
  y flechas, mar de fondo (altura gruesa, periodo discontinuo, flechas y
  sombra en los tramos de fondo largo, periodo de pico ≥ 11 s (`PERIODO_LARGO_S`, igualado con la app el 2026-12-04) o el medio si no
  hay pico), agua y aire, lluvia y nubes, turbidez y clorofila como **bandas
  de color por día** con la palabra dentro si cabe (clorofila baja / moderada
  / alta de la capa 〰; turbidez no turbia / turbia / muy turbia como
  /prevision: la lectura del día frente a los 90 días anteriores de la
  cámara, mínimo 14 lecturas, `nivelesTurbidez`, igual que `turbidezDelDia`
  de la matriz; admin.html baja los 3 meses anteriores solo si el spot tiene
  turbidez), frentes (km) en franja propia, corriente con flechas, caudal del río (foto diaria de
  `series/rios/`, solo ríos con aforo) y el índice de las especies elegidas
  (con «Todas», el de las 3 con más capturas del periodo; motor
  `calcularVentana`). Sin datos en el periodo → franja plegada «sin datos».
  Cabeceras en castellano llano («Mar de fondo: olas que vienen de lejos
  (altura, periodo y de dónde vienen)») con su leyenda, partidas en líneas
  para el móvil (`lineasCabecera`).
- **Encima:** línea vertical por captura (color = especie, forma = modalidad:
  ● costa, ▲ barco, ◆ submarina), picadas en pequeño, intentos sin captura
  como banda gris durante la salida (`datos.salida`, desde `VERSION_MATRIZ` 3;
  antes, ±2 h), observaciones de `CALIBRACION.jsonl` con borde discontinuo.
  Al tocar, la ficha de `matriz-mapa.js`.
- **Rendimiento:** el navegador baja solo los meses del periodo (caché en
  memoria) y los descomprime con `DecompressionStream("gzip")`; SVG propio,
  ~1 punto por píxel (`reducir`). Un año sintético se pinta en < 1 s.
- **Enlace filtrado:** `admin.html#linea?spot=…&especie=…&modalidad=…&periodo=…&fecha=…`
  (`enlaceLinea` / `leerEnlace`).
- **Prueba en Chromium móvil** con series y momentos INVENTADOS
  (`test/serie-sintetica.mjs`, `test/navegador/linea-tiempo.test.mjs`); con
  `CAPTURA_LINEA_TIEMPO=<png>` guarda una captura de pantalla.

### Lo que va encontrando el robot (2026-12-04, Mikel: «que un robot/agente busque permanentemente una relación»)

- **Cada noche, sin IA**, en `matriz-momentos.yml` justo después de
  `matriz.mjs`: `scripts/aprendizaje/matriz-relaciones.mjs` busca
  relaciones por especie, modalidad (o todas) y estación (o todo el año).
  Compara las capturas con (a) los intentos sin captura buscando esa especie
  (nunca los «desconocido» ni los que iban a otra especie; Fisher exacta) y
  (b) todas las horas de esos spots en esos meses, todos los años guardados
  (binomial exacta frente a la proporción de horas). Rasgos simples
  (`RASGOS`: marea subiendo/bajando, repunte, día/crepúsculo/noche, fase de
  la luna, coeficiente, presión bajando/estable/subiendo, tramos de ola y
  viento, lluvia de 72 h, nubes, agua frente a lo normal, turbidez, caudal,
  días tras un temporal; los cuatro últimos solo contra el esfuerzo) y pares
  de rasgos de variables distintas con ≥ 3 capturas. Todas las pruebas de la
  noche se corrigen juntas (Benjamini-Hochberg, `q_valor`). Mínimo 5
  capturas por grupo. Fiabilidad alta: q < 0,01, ≥ 30 capturas, ≥ 5 personas
  y ≥ 30 de referencia; media: q < 0,05, 15, 3 y 15; si no, baja. Se guardan
  las 500 más fuertes (|diferencia| × −log10 q) y se rehace todo cada noche.
- **Dónde:** tabla PRIVADA `matriz_relaciones` (migración
  `20261205090000_matriz_relaciones.sql`, **SIN APLICAR**): RLS sin
  policies, `revoke` a anon y authenticated; el admin la lee con
  `admin_matriz_relaciones()` (security definer, `search_path` fijo,
  `es_admin()`). No va al repo: una relación puede ser el caso de una sola
  persona y su filtro lleva spot y fecha. Sin la tabla, el paso termina en
  verde sin hacer nada.
- **En admin**, «🤖 Lo que va encontrando el robot» (bajo la matriz): frase
  en castellano llano («Calamar desde costa: 11 de 12 capturas con marea
  subiendo (92 %), frente al 50 % de todas las horas de noviembre en ese
  spot»), n, personas, fiabilidad, qué falta y enlace a la línea de tiempo
  filtrada (`#linea?...`).
- **A la rutina semanal** solo llega `relaciones_sin_ia` en
  `aprendizaje/matriz-anonima.json` (los domingos, `matriz-exportar.mjs`):
  solo las de 3 personas o más (o solo del dueño) y, contra el esfuerzo,
  con 3 personas o más también en la referencia; sin spot, fecha, frase ni
  enlace. Las propuestas siguen exigiendo los mínimos de `matriz.hipotesis`.
- Test: `test/matriz-relaciones.test.js` (en `tests.yml`).

## Lista de ríos en `assets/datos/rios.json` (2026-12-04)

La lista `RIOS` que vivía dentro de `index.html` es ahora
`assets/datos/rios.json` (`{ nota, rios: [{ rio, spotCosta?, puntos: [{ tramo,
lat, lon, caudal: null, slugCaudal? }] }] }`), con la misma información. La
leen:

- `index.html`: `riosCargados` (fetch al cargar). Hasta que llega, `RIOS` está
  vacío; el caudal que llegue antes de `/prevision` se guarda en
  `caudalesRecibidos` y se aplica al cargar, y la capa se repinta. El índice
  (`cargarEspeciesDatos`) espera a la lista junto con `especies.json`, así
  `rioDeSpot` y `caudalRioSpot` no ven una lista vacía.
- `scripts/series/actualizar.mjs` (`leerRios`, `fotoCaudales`): la foto diaria
  de `series/rios/` solo guarda ríos de la lista y avisa de claves nuevas.
- `scripts/aprendizaje/matriz.mjs` (`riosPorSpot` + `caudalDeSpot`): caudal
  de cada momento (sección «Matriz de momentos»).
- Copias a mano: `RIOS_SPOT` en `functions/_lib/seo/datos.js` (el test
  comprueba que no se desvía) y `RIO_SPOT` de
  `scripts/marketing/reel-peces.mjs` (subconjunto a propósito, los ríos del reel).

Río nuevo: se añade al JSON (con `spotCosta` si tiene spot y `slugCaudal` si
tiene aforo real) y a `RIOS_SPOT`. Test: `test/rios-datos.test.js` (en
`tests.yml`); el diario no usa la lista.

## Planificador de pesca (2026-12-04, Mikel: «el lunes voy a Getaria y el martes vuelvo, ¿dónde tendría que intentar pescar? ¿qué?»)

Fase 1, **sin IA ni API de pago**. Reúne lo que la app ya calcula; la nota
es SIEMPRE la del motor (`VA.calcularVentana`, la de la ficha del spot):
el planificador no puntúa nada por su cuenta.

- **Lógica pura** `assets/js/planificador.js`: puntos del radio (spots de
  `/prevision`; en embarcación, también veriles de 20/50/100 m de
  `isobatas.json` y celdas de `flota_zonas_dia` con 3 barcos o más), cada
  especie de temporada de la modalidad (`VA.especiesDeTemporada`, sin las
  que descarta `VA.topeHabitat`) y cada hora. **Ventana** = horas seguidas
  del mismo día en «bueno» (≥ 60) y a no más de `margen_dia` (8) puntos de
  la mejor hora de ese día (como `VA.mejoresVentanas`; sin esto, con mar
  en calma, todo el día salía «bueno»). De cada una: nota y nivel, porqué
  (motivos de `VA.paraUsuario` + condiciones llanas: marea, luna, agua, ola,
  viento), avisos (`seguridadHora`: ola sobre `max_seguro_m`, mar corta
  ≥ 1,5 m con < 7 s, mar de fondo ≥ 3 m, viento, rachas > 30/40 km/h; en
  barco los niveles kayak/embarcación pequeña de `especies.json`), zonas sin
  pesca a ≤ 2 km (dentro de una reserva: no se recomienda), técnica/cebo
  (`VA.cebosParaRegion` + `consejoProfundidad`), freza y **confianza**:
  capturas reales parecidas (ola ± 0,6 m, agua ± 1,5 °C, ± 1 mes) en la
  matriz de momentos — privada en el admin (`admin_matriz_momentos()`, por
  spot) o anónima en el CLI (`aprendizaje/matriz-anonima.json`, por
  región) —, si no «solo modelo». Con usuario (`perfilUsuario`: sus
  salidas, `especies_objetivo` y capturas) cambia el ORDEN, nunca la nota.
  Agrupado por día y franja («Lunes 7 al atardecer»). Umbrales propios en
  `CONFIG_PLAN` (criterio de diseño, sin norma oficial).
- **Serie** (`serieHoraria`): `/meteo/marine` + `/meteo/forecast` como
  `datosHorariosSpot` de index.html; en barco, la ola de MAR ABIERTO (con el
  factor de Gipuzkoa), no la de la orilla. Copias literales de
  `factorOleaje`, `coeficienteDesdeParametros` y `coefOrillaDesdeTabla`
  (el test las compara con las de `functions/`).
- **Ruta en barco** (Mikel sale de Armintza a Getaria el lunes y vuelve el
  martes): `puntosDePaso` (puertos de `assets/datos/puertos.json` —movido
  desde `scripts/flota/` para que el navegador lo lea— y spots a ≤ 12 km
  de la línea, desplazados 1,5 mn hacia el veril de 50 m; tramos de 5 mn
  como mucho; rumbo aproximado, no es cartografía náutica), `pasada` (hora
  de paso a la velocidad de tránsito, por defecto 11 nudos, con el rango a
  10-12; ola, periodo, mar de fondo, viento y rachas respecto al rumbo: de
  proa / popa / través; a ≥ 9 nudos con mar de proa ≥ 1 m, aviso de bajar a
  6-8; puertos de refugio), `mejorSalida` (sin hora: la de menos riesgo y
  con luz), `paradasEnRuta` (en orden; solo si la ventana buena empieza
  durante la parada, nota ≥ 75, a 3 mn de la anterior y llegando antes del
  anochecer; cada parada suma su tiempo, 1-1,5 h según la técnica o
  `--parada`, y las horas siguientes se recalculan), plan en destino hasta
  la vuelta, **plan B** (abrigos del mar dominante del día),
  `loQueSeComenta` (especies que «se comentan», sin comprobar: dónde, con
  qué técnica, mejor ventana y la normativa de `especies.json` sin inventar;
  `normativaEspecie`), `flotaEnRuta` (AIS sin identificar barcos) y el aviso
  de que en Euskadi no hay lonja diaria pública. Siempre: «NO sustituye a la
  previsión oficial de navegación (AEMET, aviso costero de Euskalmet,
  Salvamento Marítimo)».
- **Puntos de pesca del camino** (`assets/js/planificador-candidatos.js`):
  cantiles (veril de 50 m a ≤ 1 km del de 20 m), calas y puntas por la
  forma de la costa (16 rayos contra `assets/datos/tierra/es.geojson`, OSM
  simplificado a 0,003°: no ve calas pequeñas), bocas de ría (`rios.json`),
  fondo de `tipo-fondo.json` solo junto a un spot, frentes del día
  (`capas/frentes.json`). Nombres solo de datos (spots, puertos, ríos); si
  no, «cala sin nombre a 1,2 mn al E de Lekeitio». Coordenadas a 0,01°.
  Dentro de una reserva: excluido y avisado. Zonas pendientes sin
  coordenadas (`ZONAS_SIN_CARTOGRAFIAR`: Gaztelugatxe) solo avisan.
- **Orquestación compartida** `assets/js/planificador-datos.js` (red
  inyectada): la usan el CLI y la vista, sin copias.
- **CLI** `scripts/planificador/planificar.mjs` (sin secretos: `/prevision`
  y `/meteo/*` públicos de costaviva.org + `assets/datos/`): `--spot getaria
  --desde … --hasta … [--radio 25] [--modalidad costa,embarcacion]
  [--especie calamar]` o `--ruta armintza,getaria --ida 2026-12-07[THH:MM]
  [--vuelta …] [--velocidad 11] [--parada 1.5] [--paradas 4] [--comentadas
  jurel,besugo] [--geojson ruta.geojson]`; `--json`. `--usuario <uuid>`
  necesita `SUPABASE_SERVICE_ROLE_KEY` y no imprime nada de esa persona.
  Una ruta Armintza-Getaria ida y vuelta son ~58 consultas a `/meteo`
  (cuota de Open-Meteo de la app; caché en el edge por coordenada).
- **Admin** «🧭 Planificador» (`assets/js/planificador-vista.js`, solo lo
  importa `admin.html`, que solo se enseña con `es_admin()`): modo Ruta /
  Lugar, tarjetas, y en la ruta un **mapa Leaflet** (el de index.html, ya en
  la CSP; sin teselas: costa OSM del repo) con tramos por seguridad (verde,
  ámbar, rojo; vuelta discontinua), paradas numeradas con su ficha,
  candidatos tenues, plan B, zonas sin pesca en rojo suave y refugios ⚓.
  «Abrir JSON del CLI» pinta un resultado sin recalcular. Sin `on*=`.
  Abrirlo a usuarios de pago: más adelante, no ahora.
- El proxy `/meteo/` admite desde ahora `wind_gusts_10m` y
  `swell_wave_direction` (rachas y dirección del mar de fondo). Hasta que
  se despliegue, el planificador pide sin ellas y dice «rachas sin dato».
- Tests: `test/planificador.test.js` (tests.yml) y
  `test/navegador/planificador.test.mjs` (móvil, datos inventados; con
  `CAPTURA_PLANIFICADOR`, `PLAN_JSON` y `PREVISION_JSON` guarda capturas de
  un resultado real).

### Verificador de aciertos del índice (2026-12-04, fase 2 del planificador)

Sin IA. `predicciones-indice.yml` (pg_cron a las 17:41 UTC con
`20261205100000_predicciones_guardadas.sql`, **SIN APLICAR**; `schedule:`
de las 19:07 UTC de respaldo que no repite; solo main, pausa) lanza
`scripts/aprendizaje/predicciones.mjs`:

- **guardar**: en los spots con actividad (los públicos con alguna salida
  del último año u observación de `CALIBRACION.jsonl` a ≤ 15 km; 40 como
  mucho) y para MAÑANA, por modalidad (costa y barco) y especie de
  temporada, la nota de cada hora del motor y las ventanas buenas (≥ 60 y a
  ≤ 8 de la mejor hora del día, como el planificador). Solo lo que tiene
  ventana (lo que la app «afirma»). Previsión: `/prevision` y `/meteo/*`
  públicos. Retención: 400 días.
- **verificar** (últimos 10 días): momentos de `momentosDeDiario` y
  `momentosObservados` (matriz.mjs; fuera cuentas de prueba y quien se
  opuso) al spot público más cercano a ≤ 15 km. **Acierto**: captura (u
  observación) dentro de una ventana buena. **Fallo**: captura fuera de la
  ventana, captura de una especie sin ventana ese día (se apunta una fila
  sin ventanas, `version: "sin_ventana"`) o salida que buscaba esa especie
  (declarado o deducido; nunca «desconocido») durante una ventana buena sin
  sacarla. **Sin dato**: nadie fue. Capturas sin hora no cuentan.
- Tabla PRIVADA `predicciones_guardadas` (RLS sin policies, `revoke`, sin
  nada que identifique a nadie: solo horas, tipo y cantidad); el admin la
  lee con `admin_aciertos_indice()` (security definer, `es_admin()`).
  Sin la tabla, el robot termina en verde sin hacer nada. La migración
  redefine `lanzar_workflow_github()` con la lista de
  `20261204230000_programador_series_matriz.sql` más
  `predicciones-indice.yml`: **si aquella se aplica después de esta, hay
  que volver a añadirlo** (comprobar con `pg_get_functiondef`).
- **Admin «🎯 Aciertos del índice»**: % por especie y modalidad (90 días) y
  aciertos recientes. Es material para preparar A MANO un reel «Acertamos»
  (`scripts/marketing/aciertos/`, con permiso de quien pescó): nada se
  publica solo.
- Tests: `test/predicciones.test.js` (en `tests.yml`).

## Punto de cada captura y picada en barco (2026-12-06)

Mikel: «cuando es embarcación, el spot de salida es uno pero el de capturas irá
variando». En barco el spot de la salida es el **puerto de salida**; cada
captura y picada guarda su propio `lat/lon` (`capturas`, `picadas_pesca`;
migración `20261206150000_punto_captura_picada.sql`, aplicada el 2026-12-06).

- Captura: «¿Dónde?» con puerto, las marcas de la salida o **«📍 Estoy aquí»**
  (GPS al pulsar). Con la jornada en curso y sin elegir nada, el GPS lo pone
  solo (y deja la marca con el nombre del pez, como antes). Si luego se
  cambia el pez, la marca cambia de nombre con él (y, si la captura no tenía
  punto, toma el de la marca).
- Picada «+1» en directo: GPS sin hacer esperar; la pastilla enseña 📍.
- La marea, las condiciones del momento y la matriz (`matriz.mjs`) se calculan
  en ese punto. Sin punto, en el puerto. Lógica pura en
  `assets/js/punto-captura.js`; test `test/punto-captura.test.js`.
- Privado: `obtener_capturas_grupo()` quita `lat/lon` (los grupos no ven el
  punto). La comunidad sigue con la salida difuminada a 5 km.

## Avisos del agua: ola de calor marina y agua dulce de los ríos (2026-12-08, pedido de Mikel)

Idea sacada de un servicio irlandés de acuicultura (olas de calor marinas y
agua menos salada tras las crecidas). Sin IA, sin API de pago y **sin
Open-Meteo**. Lógica pura en `assets/js/avisos-agua.js` (tests
`test/avisos-agua.test.js`, `test/agua-diaria.test.js` y
`test/climatologia_agua_test.py`, en `tests.yml`).

- **Dónde:** tarjeta «AVISOS DEL AGUA» del panel del spot de `index.html`
  (debajo de la temperatura del agua), oculta si no hay nada que avisar. No
  sale en las páginas públicas (sin cambios de SEO ni medida nueva).
- **Ola de calor marina / agua más fría de lo normal** (Hobday et al. 2016;
  la fría, Schlegel 2017). **Encendido el 2026-12-09** (Mikel: «¿no puedes
  encenderlo?») **solo con Copernicus Marine** (uso comercial permitido con
  «Generated using E.U. Copernicus Marine Service Information» + DOI; la
  tarjeta lo cita en `panelAvisoTempFuente` con los DOIs enlazados). Antes
  comparaba con las series por spot, que son de Open-Meteo, y por eso estaba
  apagado; **las series ya no se usan para nada aquí**.
  - **Lo normal** = `fuentes-gratuitas/climatologia-agua/<spot>.json` (~7 kB
    por spot): media, p10 y p90 de cada día del año (calendario de 366
    días; índice 59 = 29-F, en años no bisiestos cae en el 1 de marzo) en la
    celda del spot, con los 10 años **2016-2025** del reanálisis, ventana de
    11 días y suavizado circular de 31 (Hobday). Sin 7 de los 10 años con
    ≥ 8 de los 11 días, ese día es null. Datasets (comprobados con
    `copernicusmarine describe` el 2026-12-09): España y Portugal
    `cmems_mod_ibi_phy-temp_my_0.027deg_P1D-m` (IBI_MULTIYEAR_PHY_005_002,
    DOI 10.48670/moi-00029, 1993-01-01..2026-09-08, 1/36°); NZ
    `cmems_mod_glo_phy_my_0.083deg_P1D-m` (GLOBAL_MULTIYEAR_PHY_001_030,
    DOI 10.48670/moi-00021, 1993-01-01..2026-10-27, 1/12°); `thetao` del
    primer nivel (0,494 m).
  - **Robot**: `scripts/fuentes/climatologia-agua.py` (como
    `descargar-ibi.py`: toolbox `copernicusmarine==2.5.0`, mismos secrets,
    arco-time-series, solo los bloques 16x16 con algún spot, celda de mar
    más cercana a ≤ 0,25° con un día de arco-geo-series), workflow
    **`climatologia-agua.yml`, solo a mano** (región es/nz/todas, años,
    `max_spots`, `rehacer`). Reanudable: salta lo que ya está en Storage con
    el mismo periodo, y lo escrito se sube aunque el job se corte.
    `--prueba` = datos sintéticos sin red. Medido sobre el Zarr público con
    3 spots: ~3 s por bloque en IBI (los 105 spots de España y Portugal son
    ~74 bloques: unos minutos) y ~20 s por bloque en GLOBAL. **Hay que
    lanzarlo una vez** tras el merge (desde main, región «todas») y luego
    cada enero subiendo los años de referencia.
  - **El agua de cada día** = `fuentes-gratuitas/agua-diaria/<es|nz>/<AAAA-MM>.json`
    (~20 kB por mes, todos los spots: `spots.<slug>[día-1]`, °C): media de
    cada día UTC ya pasado (≥ 20 h) de la columna `sst` que acaba de bajar
    `descargar-ibi.py` (IBI_ANALYSISFORECAST_PHY_005_001 en el job `mar`,
    GLOBAL_ANALYSISFORECAST_PHY_001_024 en `capas_nz`; trae 10 días atrás),
    con `scripts/fuentes/agua-diaria.mjs`. Se fusiona con el mes guardado
    (lo nuevo pisa, un null no borra; si Storage falla al leer, el paso sale
    en rojo en vez de pisar la historia) y se queda para siempre (la matriz
    lo usa para fechas pasadas). Solo acepta instantáneas `copernicus-*`.
  - **Regla**: aviso solo con ≥ 5 días seguidos por encima del p90 de su
    fecha (o por debajo del p10); tamaño = agua del día − media de esa fecha
    (°C, °F en imperial con `I18n.difTemp`). La racha se cuenta hacia atrás
    hasta 30 días o hasta el primer día sin dato: entonces sale «N+». Sin
    climatología, sin dato en los 3 últimos días o con un fichero que no sea
    de Copernicus (`fuenteAguaComercial`): nada, no se adivina. El panel
    pide primero la climatología; sin ella no pide más. La nota dice el día
    y el periodo («Copernicus Marine, 2016–2025») y que 10 años de
    referencia (la oficial usa 30) lo hacen orientativo.
  - **Al empezar**: el primer día tras el merge solo hay los 10 días que
    trae la instantánea, así que una racha larga sale como «10+» al
    principio. Las fechas anteriores a esos 10 días no tienen dato diario
    (la matriz las deja null). Climatología (reanálisis) y dato del día
    (análisis) son modelos distintos de Copernicus en la misma rejilla:
    puede haber un sesgo pequeño entre ellos.
- **Agua dulce de los ríos:** el río del spot (`assets/datos/rios.json`,
  `spotCosta`) con caudal real crecido frente a su normal histórico del mes
  (Anuario de Aforos del CEDEX) o por encima de su nivel oficial de aviso
  (`assets/js/caudal-nivel.js`; en NZ, sin normal: nada). Ríos sin aforo real (los vascos) o sin umbral (Segura,
  Lagares): nada.
- **Matriz de momentos** (`VERSION_MATRIZ` 4): `momento.ola_calor_marina`
  (calor / frio / normal / null), `momento.anomalia_temp_agua` (°C),
  `momento.dias_extremo_agua` y `momento.rio_crecido` (true / false / null).
  Desde el 2026-12-09 los tres de temperatura salen de la misma
  climatología y `agua-diaria/` (spot público a ≤ 15 km del momento), sin
  cambio de versión: antes eran siempre null y no hay dato diario de
  Copernicus anterior al primer día del robot. En la exportación anónima,
  `anomalia_temp_agua` (rejilla 0,5) y la categoría `ola_calor_marina`.
## Puerto de salida en barco: puertos de OSM y los más cercanos (2026-12-13)

Mikel: «En el diario, cuando le doy a puerto de salida no me aparece el menú
de puertos. Debiera sugerir los más cercanos al GPS del momento.» Causa: en
barco el desplegable solo ofrecía spots de tipo `embarcacion` (los ~90 fijos
son todos de costa), así que salía «Mi ubicación» y nada más.

- Datos: `assets/datos/puertos-salida.json` (~70 KB; `[id, nombre, lat, lon,
  pais]`), OpenStreetMap por Overpass (marinas, `harbour`, `landuse=harbour`,
  `seamark:type=harbour`; rampas `leisure=slipway` solo en NZ), **ODbL** (lo
  dice el JSON y la nota bajo el desplegable). Lo genera A MANO
  `scripts/puertos/generar-puertos-salida.mjs` (cajas de ES con islas, PT con
  Azores y Madeira, NZ; sin Francia ni Gibraltar; fuera lo que esté tierra
  adentro a > 3 km de la orilla, astilleros, ferris, etc.; nombres genéricos
  con el pueblo de `pueblos-costa.json`). La réplica de Overpass que
  respondía: `maps.mail.ru` (`--cache DIR` para reintentar por cajas). Los
  `puertos.json` de la flota y las lonxas son otra cosa (AIS), no se tocan.
- Desplegable en barco: «Mi ubicación», «📍 Cerca de ti» (8 puertos más
  cercanos a ≤ 80 km, con km; GPS de una vez con tope de 10 s, sin bloquear:
  se pinta ya y se repinta al llegar sin perder lo elegido; sin GPS, «Cerca
  de tu última salida»), favoritos y ubicaciones de barco propias, y el resto
  «Puertos · <región>» (la del punto primero, alfabético). En costa y
  submarinismo, si el permiso de ubicación ya está dado, los 5 spots más
  cercanos arriba.
- Valor `puerto:<id>` en `spot_slug` (nunca choca con un spot); `spot_nombre`,
  `lat` y `lon` los del puerto. Al editar, el sitio guardado se conserva
  aunque ya no esté en las listas (`sitioEditado`). Lógica pura en
  `assets/js/puertos-salida.js`; tests `test/puertos-salida.test.js` y
  `test/navegador/diario-puertos.test.mjs` (GPS simulado en Bermeo).

## Avistamientos del diario (2026-12-08)

Idea de las Ocean Sessions de Copernicus (previsión de medusas con lo que ve
la gente). En cada salida, fila «👀 Avistamientos» con un toque por cosa vista:
🪼 medusas, 🐦 pájaros comiendo, 🐟 banco de peces, 🐬 delfines, 👀 otro. En
directo, con la hora de ahora (y en barco el GPS, como las picadas); en una
salida pasada se pide la hora. Tocar la pastilla la borra.

- Tabla privada `avistamientos_pesca` (migración
  `20261208120000_avistamientos_pesca.sql`, **sin aplicar**): tipo cerrado,
  hora, punto y condiciones; sin texto libre. RLS como `picadas_pesca`;
  baseline y pruebas de RLS («estricta») al día.
- La matriz guarda en cada momento de la salida `datos.avistamientos`
  ([{tipo, hora}]). Sin la tabla, el diario y la matriz siguen igual.
- Test: `test/avistamientos.test.js`.

## 📋 Vista de tabla `/tabla` (2026-12-09, Mikel: «para los móviles sería más cómodo una "tabla" de ubicaciones cercanas»)

Prototipo, **sin SQL, sin IA, sin API de pago**. El mapa en filas: lista de
sitios y, al tocar uno, su tabla de horas.

- **Página** `tabla.html` (mismo armazón, sesión y Premium que el diario;
  en `CON_LOGIN`, `PAGINAS_I18N` y la lista blanca de `rutas-publicas.js`).
  Entrada: interruptor «🗺️ Mapa | 📋 Tabla» en su cabecera, botón 📋 en la
  cabecera del mapa y «📋 Tabla de sitios y horas» en el menú 👤 de mapa,
  diario, alarma y grupos. El menú inferior no cambia (5 píldoras no caben a
  360 px); en /tabla queda activa «Mapa».
- **Lógica pura** `assets/js/tabla.js` (test `test/tabla.test.js` en
  tests.yml): columnas de −4 h a +7 días (cada hora hasta el final de
  mañana, luego cada 3 h en punto; en las de 3 h la lluvia se suma y la
  racha es la máxima), colores (cortes en `tabla-escalas.js`, abajo),
  medido/estimado, **pasado: lo medido manda** (en negrita); sin medida, lo
  que daba el modelo, en gris y cursiva (Mikel, 2026-12-09: «hay muchas
  celdas vacías»). Nada de «menos fiable» en los días lejanos (Mikel:
  «suena mal»): la leyenda dice una vez «desde ahora: predicción». Mejor ventana del
  día (≥ 60 y a ≤ 8 de la mejor hora, como el planificador), lista «cerca de
  ti» (12 sitios a ≤ 60 km; un pueblo a < 1,5 km de un spot es ese spot) +
  favoritos + puntos propios. El índice de mar, de `assets/js/indice-mar.js`
  (sin copia). Copia literal con test: `factorCamara()` de
  `functions/_lib/oleaje-camaras.js`.
- **Pintado y red** `assets/js/tabla-vista.js`: `/prevision` (y
  `?region=nz` si el centro está en NZ), `/meteo/marine` + `/meteo/forecast`
  por sitio (≤ 10 variables cada una, con los respaldos de la ficha; caché
  30 min en memoria y `sessionStorage`; 3 sitios a la vez), boyas de
  `fuentes-gratuitas/boyas/copernicus.json` (serie de las últimas ~6 h),
  radares HF de `corrientes-radar/`, `especies.json` y el índice del motor
  (`VA.indiceSpotHoras`, o `VA.calcularVentana` con una especie elegida).
- **Medido** (lógica interna, ya no se rotula) = spot público con boya a
  ≤ 40 km y dato de ≤ 4 h, cámara del spot con lectura de ≤ 12 h, o radar
  HF a ≤ 6 km: la ola se corrige como en la ficha (cámara > boya, más el
  sesgo por plazo con orilla propia) y las horas pasadas enseñan lo medido
  (boya: ola de mar abierto, periodo, dirección y agua; cámara: ola; radar:
  corriente). **Estimado** = todo lo demás (spots sin medida cerca, pueblos,
  puntos del usuario): pueblos y puntos = el modelo en ese punto (mar
  abierto, sin abrigo).
- **Sellos (2026-12-09, Mikel: «en cuanto a medido o estimado, pon "cámara
  en vivo" o nada»)**: fuera «📡 medido», «≈ estimado», su leyenda y el
  borde discontinuo; todas las tarjetas iguales y sin sello de «pueblo».
  Solo **«📷 cámara en vivo»** (`tabla.camara_vivo`) en la tarjeta y en la
  cabecera del detalle de un spot con cámara que funciona:
  `T.camaraEnVivo(slug, camaras)` = la regla del punto verde del mapa
  (`estadoCamaraSpot` de `camaras-externas.js`) con el `camaras` de
  `/prevision`; como `SPOTS_CON_WEBCAM` vive en index.html, cuenta como
  propia la fila de `camara_estado` del spot comprobada hace ≤ 6 h (una fila
  vieja de una cámara retirada no la enciende). No abre la cámara (la
  tarjeta entera ya es un botón). En el buscador sí se dice el tipo
  («pueblo», «mi punto»): un spot y un pueblo pueden llamarse igual. La
  cabecera lleva la marca («Costaviva») y el interruptor «Mapa | Tabla», sin
  el título «📋 Tabla» repetido.
- **Pueblos de costa** `assets/datos/pueblos-costa.json` (3.073: ES 1.933,
  PT 587, NZ 553; 108 kB), generado una vez con
  `scripts/pueblos/generar-pueblos-costa.mjs` (cabecera: cómo rehacerlo y
  cada decisión). Lugares de **GeoNames** (CC BY 4.0; Overpass de OSM no
  respondía desde la sesión). **Solo mar abierto** (2026-12-09, Mikel: «Hay
  un fallo gordo. Tienen que ser pueblos con costa. Asua, Astrabudua… no
  tienen»: la primera versión, 3.552, contaba la orilla de la ría de Bilbao
  como costa porque la línea de costa de OSM sube por las rías). Regla en
  `scripts/pueblos/mar-abierto.mjs`, sobre la tierra de OSM del repo
  (`assets/datos/tierra/`) en rejilla de ~220 m: agua a ≥ 0,6 km de tierra,
  conectada con el mar del recorte por canales de ≥ 1,2 km, ensanchada otra
  vez 0,6 km (apertura), menos `ESTUARIOS_RIO` (hoy solo el Tajo interior,
  cuyo cuello de ~2 km no corta la regla). Un pueblo entra con agua de mar
  abierto a ≤ 2 km de su punto; un barrio (PPLX) a ≤ 1 km. Ciudades
  grandes con el punto de GeoNames tierra adentro pero con playa o puerto
  de mar abierto: lista corta `CIUDADES_FRENTE_MAR` del generador, cada una
  con un ANCLA en su frente de mar (Barcelona en la Barceloneta, Valencia en
  la Malvarrosa, Porto en la Foz, Gaia en Lavadores, Ferrol en Doniños,
  Viveiro en Covas, Auckland en Mechanics Bay, Dunedin en St Clair…), que es
  el punto de sus datos y su distancia; el generador falla si un ancla no
  pasa la regla. Las de ≥ 50.000 habitantes que siguen fuera, cada una con
  su motivo (ría/estuario como Barakaldo, Avilés, Irun, Lisboa; municipio
  cuya playa ya está con su nombre, como Calvià o Mijas; interior), en la
  cabecera del generador. No se afloja la regla para todos. Resultado:
  Bizkaia sin Barakaldo, Sestao, Asua, Astrabudua, Erandio, Leioa, Bilbao
  ni Portugalete (boca de la ría, 3,2 km); Rías Baixas dentro (Redondela,
  Mugardos, Pontevedra fuera); Tajo interior, Ria de Aveiro y Mar Menor
  fuera; Ria Formosa (Faro, Olhão) dentro porque la tierra simplificada no
  separa la laguna; Manukau y el Waitematā exterior dentro, lo de tras el
  Harbour Bridge fuera. Test fijo de Bizkaia en `test/tabla.test.js`.
  Azores queda fuera del recorte de `es.geojson`.
- **Puntos de usuario fuera del mar abierto** (2026-12-09, Mikel: «Debiera
  dejar marcar un spot en otro punto, como la ría de Bilbao hasta donde se
  pesca, pero a efectos de mostrar datos, el pueblo costero le debiera
  valer»): se guardan donde sea, sin bloquear. El generador deja también
  `assets/datos/mar-abierto.json` (la misma regla en celdas de 0,005°,
  tramos por fila, 145 kB; solo se pide si hay puntos de usuario) y
  `assets/js/mar-abierto.js` (`enMarAbierto`, `fuenteDeDatos`). Un punto
  propio o público de otro usuario fuera de esa franja
  (`T.conFuenteDeDatos`) toma los datos del pueblo de costa o spot público
  en mar abierto más cercano (≤ 60 km; un spot trae también su corrección
  por boya o cámara) y lo dice en la tarjeta, la cabecera del detalle y el
  buscador: «datos de Getxo (a 5,3 km)» (`tabla.datos_de`), y en el detalle
  `tabla.info_datos_de`. Dentro de la franja o sin máscara: el modelo en su
  sitio exacto.
- **+ Añadir punto**: solo con «📍 Estoy aquí» (GPS) o tocando el mapa
  (Leaflet + mapa base cargados al abrirlo); nombre opcional («Mi punto N»).
  Se guarda en `spots_usuario` (privado, `tipo` según la modalidad) y
  aparece también en el mapa. Favoritos con `spots_favoritos`.
- **Variables** (⚙️): cada fila se enciende o apaga; se recuerda en
  `localStorage` (`cv-tabla-variables`). Modalidad en `cv-tabla-modalidad`,
  último centro en `cv-tabla-centro` (GPS ya permitido > último centro >
  `perfiles.base_*` > elegir zona).
- **Huecos** (2026-12-09; recuento con datos reales: `scripts/tabla/rellenos.mjs`,
  sin secretos, pide a costaviva.org lo mismo que la página y cuenta las
  casillas con dato por fila): MET Norway va cada 6 h más allá de ~60 h y
  las rachas de ECMWF cada 3 h. La vista rellena en línea recta (dirección
  por el camino corto) huecos de menos de 6 h en viento, dirección,
  rachas, presión, aire y nubes (`T.interpolarHuecos`). La lluvia de esos
  pasos de 6 h la reparte el propio proxy (`serieDesdeMet` de
  `functions/_lib/met-norway.js`: `next_6_hours` / 6 en sus 6 horas, sin
  pisar horas con dato; afecta también al mapa). Lo del día (clorofila,
  frentes, cámara, río, agua frente a lo normal) se repite en todas las
  columnas de hoy; coeficiente (astronómico), luna y sol, en todas. Una
  fila sin ningún dato en ese sitio se esconde y se nombra debajo («Sin
  dato aquí: …»). Rachas más allá del horizonte de ECMWF (~144 h desde su
  pasada): vacías.
- **Límites conocidos**: marea del modelo (nivel del mar de Copernicus,
  sobre el mínimo de la serie; en NZ sin marea porque GLOBAL no la trae y
  LINZ no está por hora); sin estaciones de AEMET/Euskalmet en el pasado;
  el índice de un punto propio no usa tipo de fondo ni batimetría; MET da
  saltos de 6 h más allá de ~2,5 días (casillas vacías si el proxy no
  interpola). Prueba en el navegador: `test/navegador/tabla.test.mjs` (con
  `CAPTURA_TABLA=<carpeta>` guarda las capturas del móvil; `tabla-getxo.png`
  es la lista cerca de Getxo con un punto propio en la ría).

### Segunda tanda (2026-12-09, Mikel: «faltarían clorofilas, las temperaturas de agua, mar de fondo…», «en el móvil debiera aparecer primero la tabla», «un campo para buscar un spot», «todos los campos deben tener una graduación de color»)

- **Filas nuevas**: clorofila (`capas/clorofila.json`, satélite de
  Copernicus, `CapasMar.valorCercano`), frente más cercano (`capas/frentes.json`,
  `Frentes.contextoFrentes`; también entra en el índice de barco y submarina
  de las horas de hoy, como el mapa), agua de la cámara (`/prevision`
  turbidez, solo con lectura de hoy o ayer), río (`rios.json` + caudales de
  `/prevision`, desembocadura a ≤ 8 km), agua frente a lo normal
  (`avisos-agua.js` `avisoAguaDeSpot`, solo spots públicos, sin tocar ese
  módulo), coeficiente de marea (el del spot en `/prevision`; los demás días,
  `coeficienteMareaAstronomico`), luna con % iluminado y periodos solunares
  (`sol-luna.js`). Lo del día va UNA vez, en la columna de «ahora». Las
  capas (~0,4 MB cada una) solo se piden si alguna fila o campo las usa.
  **Sin rayos**: `/rayos-cerca` es Xweather de pago con cupo mensual.
- **Campos de la lista**: sección «En la lista» del panel ⚙️
  (`T.CAMPOS_LISTA`, `localStorage` `cv-tabla-lista`); por defecto índice
  ahora, mejor franja, ola, mar de fondo, viento y agua.
- **Colores**: TODOS los cortes en `assets/js/tabla-escalas.js` (`ESCALAS`,
  con la fuente de cada uno, y `claseCelda`): semáforo (verde/ámbar/rojo con
  el sentido de la app, según la modalidad) o secuencial (`--escala-1..3`,
  tres azules: solo cuánto). Donde hay un corte del motor (especies.json,
  nivel-indice.js, CONFIG_PLAN, PERIODO_LARGO_S) es el mismo, y
  `test/tabla.test.js` lo compara. Leyenda «ℹ️ Qué significan los colores»
  (claves `tabla.esc.*`). Si cambias un umbral del motor, cambia aquí.
- **Color en degradado** (2026-12-09, Mikel: «es mejor transiciones en
  degradados más que en celdas enteras»): cada casilla tiene una posición
  `t` de 0 a 1 en su rampa (`posicionCelda`, `posicionRampa`): en el corte
  a, 0,25; en el b, 0,75; en medio, el ámbar/azul medio puro; a media banda
  más allá, verde/rojo puros (con «nada», 0 mm o 0 %, ya en el extremo;
  clorofila en logaritmos). Por categorías (dirección, marea, presión, sol,
  luna, turbidez, río, frentes) tres escalones 0/0,5/1. `fondosFila` funde
  cada casilla con las de al lado por el punto medio (`--ti`, `--t`, `--td`
  en `style`, lo permite la CSP), solo desde «ahora»: el pasado sigue liso
  en `--pasada` y no se funde; tampoco con casillas sin color. El color lo
  calcula el CSS de tabla.html con `color-mix(in oklch, …)` de los tokens
  (`--bueno/medio/malo-fondo`, `--escala-1..3`): claro/oscuro sin repintar;
  sin `color-mix`, el color liso de la clase (`bueno`, `s2`…, que se sigue
  poniendo). OKLCH y no OKLab ni sRGB: verde → ámbar sin pasar por caqui.
  `claseDePosicion(t)` = `claseCelda` salvo justo en el corte, y
  `colorRampa` (la misma mezcla, comprobada contra Chromium) deja a
  `test/tokens.test.js` exigir ≥ 7:1 de `--tinta` en TODA la rampa (peor:
  secuencial claro 7,48). Leyenda: «bueno ▬ malo» y «poco ▬ mucho» con
  barras en degradado. Frente más cercano sin ninguno: «—» y «ninguno a
  30/50 km» en el `title` (y en `.solo-lector`), no repetido en cada hora.
- **Buscador** arriba de la lista: spots, pueblos, puntos propios y
  favoritos ya cargados, sin red, sin tildes ni mayúsculas
  (`T.buscarLugares`); flecha abajo/Enter con el teclado. Los pueblos
  incluyen ahora los municipios de costa sin núcleo de su nombre (GeoNames
  ADM3 en España, ADM2 en Portugal: Lemoiz y Santoña solo estaban así).
- **En el móvil, primero la tabla** (`assets/js/vista-inicio.js`): con
  sesión, la portada `/` sin parámetros ni `#` y pantalla ≤ 720 px va a
  `/tabla` (lo hace el primer `<script id="sin-sesion">` de index.html,
  después de mirar los robots; mira `screen.width` porque aún no se ha leído
  el `<meta viewport>`). Elegir «🗺️ Mapa» en el interruptor guarda
  `cv-vista-inicio = mapa` y ya no se le devuelve; «📋 Tabla» (interruptor,
  📋 del mapa o la píldora) lo vuelve a `tabla`. La primera píldora del menú
  inferior es «Tabla» en el móvil y «Mapa» en el ordenador (`.solo-movil` /
  `.solo-pc` de costaviva.css). `test/navegador/web.mjs` deja
  `cv-vista-inicio = mapa` por defecto para que las pruebas que abren `/` en
  el móvil sigan viendo el mapa (`vistaInicio: null` para probar la tabla).
### Tercera tanda (2026-12-09, Mikel: «respecto a la clorofila, agua y demás, debes estimar para los siguientes días» y «explicar (con una ⓘ…) qué es cada concepto»)

- **Días siguientes de las filas del día**: agua frente a lo normal
  (anomalía prevista + 🔥/🧊 de la racha prevista), clorofila, frente más
  cercano y agua (cámara) salen del fichero de **simulaciones por variable**
  (`simulaciones/<es|nz>/ultimo.json`, sección de abajo), leído con
  `cargarSimulacion` una vez por visita y solo si alguna de esas filas está
  encendida. Lógica pura: `T.diariosFuturos(sim, lugar, spots, { hoy })` y
  `T.celdas(..., { futuros })`. **Se enseña sea o no `publicable`** (Mikel
  quiere ver una estimación; todo lo futuro ya es «predicción»); la
  evaluación del robot no cambia y `valorSimulado()` sigue filtrando por
  defecto para quien lo use de otra forma. Hoy = lo observado de siempre.
  - Spot público: su simulación (por slug). Pueblo, punto propio o spot sin
    simulación: la del spot público más cercano **a ≤ 15 km**
    (`CONFIG_TABLA.sim_max_km`) que tenga esa variable, y la casilla lo dice
    en su título («Estimación del spot X a N km»). La **cámara** solo en su
    propio spot (la clase es relativa a esa cámara). **Río**: sin predicción
    (el robot aún no guarda histórico de caudales): vacío.
  - Horizonte (el del robot): agua/anomalía/racha/frente 9 días (la tabla
    llega a 7), clorofila 7, cámara 3. Fichero de más de 3 días
    (`sim_max_edad_dias`): no se usa. Frente `null` = «ninguno a 50 km»
    (sin color). Colores: los mismos cortes de `tabla-escalas.js`.
  - Atribución: debajo de la tabla, `#atribucionSim` con el texto de
    Copernicus Marine y los DOIs del fichero (`atribucionSimulacion`) y MET
    Norway si sale la cámara.
- **ⓘ en cada fila** (tabla de horas y lista ⚙️ Variables): botón
  `.info-var` (`aria-expanded`, `aria-controls`/`aria-describedby` =
  `#infoVariable`, `role="tooltip"`), un solo globo para todas. Se abre al
  pasar el ratón (solo `pointerType` mouse), al tocar (en el móvil no hay
  «hover») y con el teclado (Tab con `:focus-visible`, Enter); se cierra al
  salir el ratón, al tocar fuera, al volver a tocarlo y con **Escape (que no
  cierra la hoja ni la ventana de Variables)**. Sin `on*=` (CSP): eventos
  delegados en `engancharInfo()`. Textos `tabla.info.<id>` en es/en/pt
  (cortos, para pescadores; sin prometer: «orienta», «es experiencia, no una
  regla fija», «no está demostrado» en solunar). Variable nueva = su
  `tabla.info.<id>` (el test lo exige).
- Tests: `test/tabla.test.js` (predicción desde un fichero inventado,
  celdas y colores, explicaciones en los tres idiomas) y
  `test/navegador/tabla.test.mjs` (clorofila de mañana desde un
  `ultimo.json` inventado; la ⓘ se abre al tocar, se cierra con Escape y al
  tocar fuera, teclado, y la de ⚙️ Variables no marca la casilla; con
  `CAPTURA_TABLA` guarda `tabla-info.png`).

### Ficha del sitio encima de la tabla de horas (2026-12-09, Mikel: «Cuando entramos por el mapa tenemos la visualización del spot con la cámara, las especies que se pueden pescar y demás. En cambio, en tabla no podemos ver ni los sitios, ni las cámaras, ni qué especies pescar o qué no pescar»)

Sin SQL, sin IA, sin API de pago. Lo puro en `assets/js/ficha-lugar.js`
(test `test/ficha-lugar.test.js` en tests.yml); el pintado en
`tabla-vista.js`; marcado en `tabla.html` (`#detalleFicha`).

- **Sitio en la hoja**: la hoja de detalle baja entera (`#hojaScroll`):
  info, ficha, tabla de horas (con su propio desplazamiento y cabeceras
  fijas; al llegar a ella ocupa la pantalla bajo la cabecera, `max-height`),
  leyenda y pie. Arriba, «⬇️ Tabla de horas» (baja hasta ella) y
  «🗺️ Ver en el mapa». Cada bloque es un `<details>` (`data-bloque`
  camara/especies/avisos); abierto o cerrado se recuerda en `localStorage`
  `cv-tabla-ficha` (`FL.bloquesAbiertos`, try/catch). Por defecto, abiertos.
- **📷 Cámara en vivo**: solo si la tarjeta lleva «📷 cámara en vivo»
  (`T.camaraEnVivo`, la regla del punto verde del mapa). Propia viva
  (`T.camaraPropiaViva`: fila de `camara_estado` de ≤ 6 h con señal):
  vídeo HLS (hls.js 1.6.15 de cdnjs, el mismo del mapa, cargado solo
  entonces) o la imagen de `/webcam/<slug>` refrescada cada minuto; si no
  carga, se quita. `FL.WEBCAMS_HLS`/`WEBCAMS_HLS_FUENTE` son **copia** de
  las de index.html (las leen también `daily-report.yml` y
  `buscar-camaras.mjs`, por eso no se mueven): el test falla si no son
  iguales; si el robot cambia una URL, en los dos. Las de terceros, con
  las MISMAS funciones que el mapa, que ahora viven en
  `camaras-externas.js`: `camarasExternasVisibles(slug, camaras)` (antes en
  index.html) y `htmlCamarasTerceros(lista, idioma, t)` (embebidas con
  atribución, fotograma de Skyline con su dueño, botones «Ver cámara»);
  Windy con `htmlCamarasWindy`. Tocar la imagen o el vídeo la amplía
  (`#zoomCam`, `zoom-foto.js` como el mapa); Escape cierra el visor y no
  la hoja.
- **🐟 Qué se pesca aquí ahora** (`FL.especiesAqui`): especies de
  `especies.json` con presencia ESTE mes en la región del sitio
  (`VA.regionPorCoordenadas` de sus coordenadas: vale para pueblos y
  puntos) y la modalidad elegida (`VA.especiesParaModalidad`), con talla
  mínima (`VA.tallasParaRegion`, la de Euskadi solo en su costa; en NZ solo
  el enlace de MPI del área) y sello rojo `veda` / `prohibida` / `solo
  captura y suelta` (`VA.vedaActiva`, `tipo` de la veda). Orden del mapa:
  nota de ahora de cada especie (`VA.calcularVentana` en la hora actual,
  mismo contexto que la fila del índice, `contextoIndice`) de mayor a
  menor; las vedadas al final. Se ven las 6 mejores y TODAS las vedadas;
  el resto con «Ver N más». Tocar una = elegirla en `#selEspecie` (si no
  está en el desplegable, se añade): la fila del índice se repinta sin
  pedir nada (`pintarTablaDetalle`) y la lista se recalcula; tocarla otra
  vez vuelve a «Todas». Pie: «manda siempre la norma publicada».
- **⚠️ Avisos y normas**: agua frente a lo normal (ola de calor / más fría,
  `avisos-agua.js`, los textos `mapa.avisos_agua.*` del mapa; del sitio que
  da los datos) y río crecido (`T.rioDeLugar` con `umbralAlto`, nivel
  «alto»); zonas sin pesca o con limitaciones DENTRO o a ≤ 3 km del punto
  (`zonasCercaDe`/`distanciaZonaKm`/`regionZonasDe`, nuevas en
  `zonas-sin-pesca.js`, sobre el mismo geojson del mapa; regla en el
  idioma, norma con enlace y «contorno aproximado»; nunca dice «fuera»);
  licencia (`FL.licenciaDe`: España, Portugal continental con la DGRM,
  Azores/Madeira su licencia regional; enlace a `/spots/fishing-licence`
  en es/en/pt, como la ficha pública; NZ nada).
- **«🗺️ Ver en el mapa»** (`FL.enlaceMapa`): `/?spot=<slug o id>&lat=&lon=`
  (un pueblo, solo `lat`/`lon`). index.html lo lee con `leerEnlaceMapa`
  (**copia literal** de la de ficha-lugar.js, el test las compara):
  `DESTINO_URL` fija la región de arranque, centra a zoom 12, no deja que
  la base del usuario mueva el mapa (`centrarEnZonaUsuario`) y
  `abrirDestinoUrl()` abre la ficha del spot o del punto en cuanto su
  marcador está (spots de España, región NZ al cargar, puntos de Supabase)
  y **después del `load`** (antes, abrir la ficha bloqueaba la carga en
  Chromium). Con parámetros el móvil no salta a /tabla (`debeIrATabla`).
- Textos `tabla.ficha.*` en es/en/pt (glosario: veda→defeso, talla
  mínima→tamanho mínimo). Sin `on*=`.
- Prueba en el navegador (`test/navegador/tabla.test.mjs`): especies.json
  con una veda INVENTADA del sargo para que el sello salga cualquier mes y
  `/webcam/bakio` con una foto del repo; cámara solo en el spot con cámara
  viva, sello «veda» al final, talla, tocar una especie cambia
  `#selEspecie` y la fila del índice (la vedada: «veda»), plegado
  recordado, visor con Escape, avisos (ola de calor, licencia), axe, y
  `/?spot=bakio&lat=…` abre el mapa con la ficha de Bakio en el móvil. Con
  `CAPTURA_FICHA=<ruta.png>` guarda la captura (y `-avisos.png`).

## Simulaciones por variable (2026-12-09, Mikel: «tenemos que hacer simulaciones. Aprende a hacerlas por variable»)

Para los campos que solo tenían el valor de hoy (agua más cálida o más fría
de lo normal, clorofila, frentes, claridad del agua, río): previsión de los
próximos días con **un método por variable, elegido y validado contra el
pasado**. Sin IA, sin API de pago, **sin Open-Meteo**, sin SQL. Los días
simulados se llaman **«predicción»**, nunca «poco fiable» (Mikel).

- **Robot** `.github/workflows/simulaciones.yml` (sin IA): `simular` cada
  noche tras la bajada de Copernicus (06:23 UTC España y Portugal, tras `mar`;
  18:13 UTC NZ, tras `capas_nz`) y a mano (`parte` = es | nz); `entrenar` los
  domingos y a mano. `FUENTES_GRATUITAS=true` para el `schedule`, respeta
  `AUTOMATION_PAUSED`, sin `pull_request` (Dependabot no lo lanza). Secrets
  que ya había (Copernicus y `SUPABASE_SERVICE_ROLE_KEY`). Dependencias: las
  de `scripts/fuentes/requirements.txt`.
- **Salida** (bucket `fuentes-gratuitas`): `simulaciones/<es|nz>/<fecha>.json`
  (el archivo, ~440 kB España y ~300 kB NZ), `ultimo.json` (lo que lee la
  app), `evaluacion.json`; `simulaciones/rios/<region>/<AAAA-MM>.json` (foto
  diaria de los caudales). Por spot y día: `dias[fecha][variable] = { valor,
  banda, metodo, publicable }` + `observado` (para evaluar). En el repo:
  `datos-robots/simulaciones/EVALUACION.md` (commit nocturno [skip ci]) y
  `modelo-claridad.json` (commit de los domingos).
- **Lector para la app** `assets/js/simulaciones.js` (puro; lo usa `/tabla`
  para los días siguientes, sin filtrar por `publicable`: ver «Tercera
  tanda» de la sección de la tabla): `cargarSimulacion`,
  `valorSimulado` (null si no es publicable), `simulacionDelDia`,
  `etiquetaDia` (siempre «predicción»), `atribucionSimulacion` (texto de
  Copernicus + DOIs; MET Norway en la claridad), `variablesPublicables`.
- **Métodos** (detalle y números en `EVALUACION.md`):
  - **Agua / anomalía / racha**: la temperatura que ya prevé Copernicus
    (columna `sst` de `mar/spots.json` y `mar/nz/spots.json`, 9-10 días)
    menos `climatologia-agua/`; racha de Hobday (`estadoAgua` de
    `avisos-agua.js`) con los días observados seguidos de los previstos.
  - **Clorofila**: persistencia amortiguada del satélite (AR(1) en log10 hacia
    la media de 30 días del spot, `rho^h` ajustado cada noche). El modelo
    biogeoquímico (IBI_ANALYSISFORECAST_BGC_005_004) se probó
    (`estudio-clorofila-bgc.py`) y perdía contra la persistencia incluso con
    su análisis. Satélite a ≥ 5 km de la costa (8 en NZ); **sin datos en el
    Mediterráneo** (el producto atlántico no lo cubre, como la capa 🌿).
  - **Frente**: el frente térmico de la capa 〰 Frentes (funciones de
    `descargar-capas.py`, importadas) sobre la temperatura prevista de cada
    día; distancia al spot (`null` = ninguno a menos de 50 km).
  - **Claridad** (cámaras de España): regresión logística ordinal escrita a
    mano con la última clase, oleaje, lluvia, viento hacia tierra y nubes
    (`entrenar-claridad.mjs`; oleaje pasado con `historico-claridad.py`).
  - **Río**: omitido (sin histórico de caudales); empieza a guardarse.
- **Validación** (`logica.mjs`): cada noche, con los ficheros de los 60 días
  anteriores, error del método frente a la persistencia y a lo normal por
  días de antelación. **`publicable: true` solo con ≥ 100 pares, ≥ 10 días de
  emisión, error menor que la persistencia con t ≥ 1,645 (mejora media por
  día entre su error típico) y no mayor que lo normal.** Banda = cuantiles 10
  y 90 del error de ese día de antelación (solo con evaluación suficiente).
  Mientras no haya pares de verdad vale la retrospectiva (clorofila: origen
  rodante con el satélite visto; claridad: la del entrenamiento).
- **Estado al crear (9-12)**: se publica solo la clorofila de NZ (días 0-2,
  12-16 % mejor que la persistencia). Agua, anomalía, racha y frente: Copernicus
  no guarda previsiones pasadas, así que se miden desde la primera noche
  (día 1 de antelación evaluable a partir de ~12 noches). Clorofila de
  España: gana a la persistencia pero aún no con claridad. Claridad: como
  clase no gana a la persistencia (sí como probabilidad): no se publica.
- **Atribución**: «Generated using E.U. Copernicus Marine Service
  Information» + los DOIs del fichero (`dois`): física 10.48670/moi-00027 /
  moi-00016, climatología moi-00029 / moi-00021, oleaje moi-00025, satélite
  de clorofila moi-00288 / moi-00279 (los dos ya citados por la capa 🌿).
  Ningún producto nuevo de Copernicus en lo publicado (el BGC, moi-00026,
  solo en el estudio). MET Norway (CC BY 4.0) en la claridad.
- **Primera vez**: tras el merge, lanzar a mano `Simulaciones por variable`
  con `es` y con `nz` (desde main). Hasta entonces no hay `ultimo.json`.
- Tests: `test/simulaciones.test.js` y `test/simulaciones_test.py` (en
  `tests.yml`).

## Reel «¿Qué hay bajo la costa...?» (2026-12-09)

`scripts/marketing/reel-fondo.mjs` (sin IA, gratis, no publica nada): bloque
3D del relieve real, el mar se vacía de 0 a −3.500 m, contador «NIVEL DEL
MAR», etiquetas que salen al quedar al aire y cierre con CTA; 1080x1920,
13 s, 30 fps, H.264 + AAC mudo, faststart, ≤ 8 MB (`--max-mb`), y hoja de
contactos de 8 fotogramas. **Norte arriba** (Mikel, 2026-12-10): cámara
desde el sur mirando al norte, costa de izquierda a derecha abajo y el mar
encima; nada de vistas giradas. Etiquetas con texto prudente («zona de
pesca», no «aquí se pesca»). Aspecto «Azulejo atlántico» (cobalto, ocre, crema; Fraunces y
Atkinson de `assets/fonts`). Piezas en `scripts/marketing/reel-fondo/`:
`preparar_datos.py` (+ `requirements.txt`) descarga EMODnet DTM 2024 por WCS
(o GEBCO_2026 por OPeNDAP fuera de Europa) y Copernicus DEM GLO-90 (AWS Open
Data) para la tierra, y **imprime la profundidad real de cada etiqueta**: el
texto de una etiqueta se cambia si no cuadra con esa cifra; `plantilla.html`
(three.js + HTML, WebGL por SwiftShader, sin GPU); `regiones/<id>.json` (caja,
fuentes, textos, créditos, etiquetas y su `ajuste`, `render` para cámara).
Región nueva = copiar `regiones/vasco.json`; ejemplos `nazare.json` (EMODnet)
y `hauraki.json` (GEBCO), con datos comprobados pero sin encuadre afinado.
Afinar: `--cuadros 0,3,6,12 --posiciones 1` saca PNG sueltos y dónde cae cada
etiqueta. Uso y opciones en la cabecera del script (~5 min por vídeo en
CPU). Créditos en pantalla obligatorios (EMODnet CC BY 4.0, Copernicus DEM,
GEBCO).

## Reel del agua que se enfría: datos de temperatura (2026-12-11)

`datos-reel-sst.yml` (sin IA, gratis, solo a mano) + 
`scripts/marketing/descargar-sst-reel.py`: temperatura del agua diaria
observada (L4 sin huecos, `SST_ATL_SST_L4_NRT_OBSERVATIONS_010_025`, dataset
`IFREMER-ATL-SST-L4-NRT-OBS_FULL_TIME_SERIE`, 0,02°, DOI 10.48670/moi-00152)
en una caja del golfo de Bizkaia → NetCDF compacto como artefacto `sst-reel`
(5 días). No escribe en Storage ni publica; el vídeo se monta fuera.
Crédito en pantalla: «Datos: Copernicus Marine Service (E.U.)».

## Guarda de frescura y plausibilidad de los reels de datos (2027-01-02, Mikel vetó #1030 y #1213)

- **#1030** (SST del Algarve «del 28/9 al 21/12» fechado el sábado 2/1): el
  robot preparó la pieza el 22/12 y la puso en el primer día libre de los tres
  mercados (`diaComun`/`fechaComun`, hasta 30 días después); los datos se
  congelan al preparar y nadie miraba su edad frente al día de publicación.
- **#1213** (agua clara para bucear en Cangas, Mundaka, Baiona, Vinaròs): la
  lectura del color del agua de las cámaras **no es fiable** (datos oct-dic):
  Mundaka congelada desde el 25/10 (misma lectura 61 días seguidos; salió
  2.ª); `medir-turbidez.mjs` promedia la saturación del 65 % de abajo del
  encuadre (arena, rocas, edificios) en un solo fotograma: el tono medio cae
  en azules/verdes de agua solo en el 3 % de los días en Baiona y el 11 % en
  Vinaròs; de un día a otro cambia casi tanto como en 90 días (ruido); Cangas
  salió «más clara que el 95 % de sus días» el 21/12, en pleno temporal. El
  texto decía «lectura del viernes 1/1» con lecturas del 31/12.
- `scripts/marketing/frescura-datos.mjs` (puro, `test/frescura-datos.test.js`):
  `FRESCURA` por formato (satélite —SST, frentes, bonito, pluma,
  afloramiento— 96 h desde el mediodía del último día con dato; previsiones
  72 h desde que se emiten; visibilidad 36 h; vacía y faros, perennes). La
  ventana de `elegirFranja` (y la de `diaComun`) se recorta con
  `diasVentana` a los días que aguantan los datos (con datos de ayer, solo
  pasado mañana), en vez de la mejor franja de 7 días. `robot.mjs`
  descarta la zona (sin borrador) si al publicar los datos superarían el
  umbral (en un ensayo solo avisa), apunta `datosHasta`/`datosTipo`/
  `datosMaxHoras` en la PIEZA y mete «📅 Datos hasta el D/M/AAAA» (o
  «Previsión emitida el…»; EN/PT traducidos) antes de los créditos.
  **Al publicar** (`publicar-pieza.mjs`, también a mano, y `veto.mjs`, aviso
  `datos-viejos`) vuelve a mirarlo: un reel de datos caducado o sin
  `datosHasta` (todos los anteriores al 2/1) no sale; hay que regenerarlo.
  Umbral nuevo = una entrada en `FRESCURA`; formato nuevo sin ella, test rojo.
- **Visibilidad parada**: `reel-visibilidad.mjs` exige que una segunda fuente
  independiente (satélite: Kd490/SPM de Copernicus junto al spot) confirme
  cada spot (`plausibilidadVisibilidad`, `SEGUNDA_FUENTE = null`): hoy no
  sale nunca, ni forzado, y `frescuraAlPublicar` la rechaza sin
  `validadaDosFuentes`. Además quita las cámaras sin señal o congeladas
  (`camaras` de `/prevision`) y el texto lleva la fecha real de la lectura.
  La línea «💧 Agua» de la app y «💧 Agua hoy» de las fichas usaban la misma
  lectura: **apagadas el 2/1/2027** (Mikel), ver «Color del agua de las
  cámaras: apagado».

## Color del agua de las cámaras: apagado (2027-01-02, Mikel, tras la auditoría de #1226)

Interruptor único `AGUA_CAMARAS_VISIBLE` en `assets/js/agua-camaras.js` (hoy
`false`) + `turbidezDeUsuario(mapa)` (apagado, `{}`). Motivo: ver #1213 arriba
(Mundaka congelada desde el 25/10 y se seguía guardando, saturación media del
65 % de abajo de un fotograma, ruido ≈ todo el rango, contradijo el temporal).
Toda la turbidez que veía un usuario salía de esa lectura (no hay turbidez de
satélite ni de ríos en la app; los avisos de «agua dulce del río» y la
clorofila «posible floración, agua turbia» son otras fuentes y siguen).

- **Apagado**: «💧 Agua» del globo/panel del spot (`index.html`: `TURBIDEZ`
  solo se llena con `window.AguaCamaras.AGUA_CAMARAS_VISIBLE === true`, y
  `lineaTurbidezHtml` devuelve ""); «💧 Agua hoy» de `/spots`, `/en/spots`,
  `/pt/spots` (`lineaAguaHoy`, ni «temporalmente no disponible»); la fila
  «Agua (cámara)» de /tabla y de la lista, y su predicción (`VARIABLES`,
  `CAMPOS_LISTA`, `FILAS_SIMULADAS` de `tabla.js`); el índice de pesca deja de
  usarla (app, /tabla, planificador, fichas, mareas, emails de finde y dato del
  spot: todos pasan por `turbidezDeUsuario`, así no sale «agua clara/turbia» en
  el porqué); «agua turbia» de los emails de ciclo de vida y novedades 2027
  (detrás del interruptor). Textos de publicidad quitados a mano (vuelven a
  mano): `login.f_condiciones`, `empieza.f2`, `prec.premium_incluye`,
  `guia.mod_submarina_1.texto` (es/en/pt) y `clubes.html`. El reel de
  visibilidad ya estaba parado.
- **Sigue recogiendo**: `turbidez.yml` (`medir-turbidez.mjs` →
  `turbidez_historico`), `/prevision` sigue sirviendo `turbidez` (vigía de
  frescura, aprendizaje, simulaciones de claridad, series) y la línea de tiempo
  del admin la enseña. Nada de eso lo ve un usuario.
- **Volver a encenderla**: cuando el CAD valide una métrica nueva, `true` en
  `agua-camaras.js` y devolver los textos de publicidad.
- Test `test/agua-camaras.test.js` (tests.yml): con el interruptor apagado
  falla si vuelve cualquiera de esas superficies o si un fichero de
  `functions/` o `assets/js/` lee `….turbidez` de /prevision sin
  `turbidezDeUsuario`. `test/navegador/tabla.test.mjs` comprueba que no hay
  fila «Agua (cámara)» aunque /prevision la traiga.

## Robot de reels de datos: borradores sin IA que aprenden de las métricas (2026-12-12)

Mikel: «hay que hacer de otras zonas también. Pon un robot a generar cosas de
estas constantemente, sobre todo las ideas que vemos que funcionan».
`reels-datos-robot.yml` (sin IA ni APIs de pago; ~6-8 min por pasada) +
`scripts/marketing/reels-datos/`. **Solo prepara borradores, nunca publica**:
cada pieza lleva `soloManual: true` y `publicar-con-veto.mjs` la salta aunque
se active `PUBLICACION_AUTOMATICA`; se publica con «Publicar post de Instagram»
(`issue_number`) cuando Mikel dice sí.

- **Calendario**: domingo 20:41 y jueves 19:52 UTC (España), martes 09:23 UTC
  (NZ); vigía diario de temporales 05:17 UTC (España) y 21:43 UTC (NZ), que
  solo deja borrador si la previsión trae uno. A mano: `mercado`, `zona`,
  `formato`, `gancho`, `ensayo` (artefacto, sin comitear ni abrir Issue). Las PR
  que tocan el robot hacen un ensayo (Rías Baixas, Hauraki, Estrecho).
- **Cada pasada**: `metricas.mjs` mide los reels publicados (Graph API, mismo
  token; views, reach, saved, shares, total_interactions,
  ig_reels_avg_watch_time, follows; de 24 h a 7 días, con hitos a 24 y 72 h y
  la franja de publicación: «Lecciones de los reels») →
  `datos-robots/marketing/reels-metricas.json` → `robot.mjs preparar` elige →
  baja los datos de Copernicus Marine → guion (JS puro) → MP4 1080x1920 de
  16,5 s con música propia y hoja de contactos JPEG en
  `assets/marketing/reels/datos/` (commit del bot a main, como
  `robot-reel-instagram.yml`; quedan los 6 últimos y los de Issues abiertos) →
  Issue `marketing` con el formato de #849 (vídeo, hoja, texto, «por qué esta
  pieza» y `<!-- PIEZA -->`). Registro de borradores:
  `datos-robots/marketing/reels-datos-piezas.json`.
- **Formatos = módulos** (`formatos/<id>.mjs` + `<id>/descargar|analizar|render.py`;
  montaje común en `video.py`: pregunta 0-3 s con el mapa ya en movimiento,
  cifra que cambia, respuesta con números, cierre «Mándaselo a quien pesca
  contigo» + costaviva.org): `sst` (temperatura del agua L4, el reel que
  funcionó: ganchos cambio en 6/8/12 semanas, anomalía frente al año
  anterior, punto más templado/más frío junto a un pueblo), `temporal`
  (PREVISIÓN de oleaje IBI/global con estelas; solo por disparador: ola en la
  franja de costa ≥ 4 m, ≥ 3 m en el Mediterráneo, a < 20 km de un pueblo
  rotulado y con el pico después de publicar) y `corrientes` (corriente con
  marea del día de publicación, partículas; zonas con `lectura`: Estrecho y
  Cook Strait). Sin umbral superado no hay reel: prueba otra zona.
- **Zonas** (`zonas.json`, 21): las regiones de España/Portugal y 5 de NZ (en
  inglés). Máscaras de tierra de GEBCO en `mascaras/` (`preparar_mascaras.py`,
  una vez; `--hoja` para ver encuadres). Solo pueblos y regiones, nunca
  puntos de pesca. Créditos en pantalla y en el texto: «Generated using E.U.
  Copernicus Marine Service Information» + DOI y GEBCO.
- **Aprendizaje** (`aprendizaje.mjs`): cada reel se puntúa contra la mediana
  de su mercado (log2 de reproducciones, + visionado medio, + compartidos,
  guardados y seguidores); por formato, formato×zona×idioma y gancho, con
  encogimiento hacia 0. 70 % lo que mejor puntúa, 30 % lo menos probado;
  nunca la misma zona dos borradores seguidos; un formato con ≥ 3 reels y
  media ≤ −1,5 deja de proponerse (el «archivo» de los reels de peces cae ahí
  en cuanto haya 3 medidos). Tests: `test/reels-datos.test.js`,
  `test/reels_datos_test.py`.

## Reels de datos: seis formatos nuevos (2026-12-13, ideas de mapped.earth elegidas por Mikel)

Mikel eligió 6 ideas (#3, #5, #6, #8, #9 y #10 de la lista inspirada en
mapped.earth: solo la técnica —fondo oscuro, el dato brillando, reloj o fecha
siempre a la vista—, nada de su arte ni su marca). Son módulos del robot de
arriba (`formatos/<id>.mjs` + `<id>/descargar|analizar|render.py`), con lo
común en `oscuro.py` (estilo), `geo.py` (puro, solo numpy), `sst_corta.py`,
`formatos/textos.mjs` y lo de cada zona en `formatos-zonas.json`. Siempre
borradores (`soloManual`), nunca publica.

- **`frentes`** «¿Dónde se juntan dos aguas hoy?»: frentes térmicos (Sobel
  sobre la SST L4 adelgazado a una celda, ≥ 0,08 °C/km; 0,10 en OSTIA para NZ;
  manchas ≥ 4 celdas) de
  la última semana; al final el más largo, el pueblo y los °C a cada lado.
  **Desde el 2026-12-13 (Mikel descartó el de Asturias, #874: «El de frentes
  no dice nada»)** solo sale un frente obvio: ≥ 1,5 °C de salto, ≥ 30 km,
  ≥ 300 px en el vídeo, con su punto a la vista y a ≤ 15 km de un pueblo
  rotulado; si no, esa semana no hay frentes. Uno por semana y
  mercado (`cadaDias: 7`), todas las zonas de `sst`.
- **`bonito`** «¿Cuándo llega el agua del bonito al Cantábrico?»: zona nueva
  `golfo-bizkaia`; brilla el agua de 16-18 °C, la «ventana preferente» de
  Sagarminaga y Arrizabalaga 2010 (Fish. Oceanogr. 19:121-134, AZTI; se cita
  el dato). Siempre «agua del bonito», nunca «hay bonito». Junio-octubre, uno
  por semana. **Sin variante de NZ**: la evaluación oficial del curricán de la
  costa oeste (Kendrick 2021, FAR 2021/35) no encontró relación con la SST y no
  hay un rango comprobable.
- **`afloramiento`** (disparador): índice de Bakun con la tensión del viento
  observada (Copernicus Marine `WIND_GLO_PHY_L4_NRT_012_004`) ≥ 500 m³/s/km de
  media 5 días Y costa ≥ 1 °C más fría que el mar a 40-80 km, abril-octubre;
  Rías Baixas, norte de Portugal y Lisboa. Termina con la clorofila L4
  (`OCEANCOLOUR_ATL_BGC_L4_NRT_009_116`). Uno por zona y mes.
- **`pluma`** (disparador) «¿Hasta dónde llega el Miño en el mar?»: SPM del
  `OCEANCOLOUR_ATL_BGC_L3_NRT_009_111` (sí trae SPM), compuesto con lo último
  sin nubes ≤ 4 días, pluma ≥ 4 g/m³ unida a la boca. Salta con ≥ 15 km y el
  doble de la mediana de 4 semanas (el NRT guarda ~30 días: no hay p95 de
  años). Miño (zona nueva `mino`), Duero y Tajo; el Nervión y el Ebro caen en
  el borde del encuadre. Una por riada (semana ISO).
- **`viento`** (disparador de los jueves, sale el viernes): partículas de la
  previsión de ECMWF Open Data (10u/10v, HTTP Range, funciones de
  `descargar-rachas-ecmwf.py`) de viernes a domingo: «¿Levante o poniente
  este finde?» (Tarifa), «¿Viene galerna?» (Bermeo, mayo-octubre, solo si el
  modelo ve el giro brusco al NW) y «Northerly or southerly?» (Cook Strait).
- **`faros`** «Así bailan los faros de la Costa da Morte» (título de Mikel
  del 17/12, Issue #873; subtítulo «¿Sabrías reconocerlos de noche?»; por zona
  en `formatos-zonas.json` `faros.<zona>.titulo/subtitulo`, si no «Así bailan
  los faros de <lugar>»; primera línea del texto = título + 💡; cierre de 2 s
  con `cierreSegundos` → 16,5 s): luces de OSM
  (`seamark:light:*`, ODbL; copia por zona en `faros/osm/`, Overpass y, si se
  cae, la API de OSM por teselas de costa) destellando a su ritmo real (el
  vídeo va a tiempo real) sobre el relieve GEBCO, con la luna de esa noche
  (`lunaCalculada`). Una vez por zona (Costa da Morte, Algarve, Cantabria),
  como mucho cada 3 semanas. Zona nueva `costa-da-morte`.
- **Calendario** (`calendario.mjs`, pegado en `elegir`): `temporada`,
  `cadaDias`, `unaVezPorZona`, `cuota {max, ventana}` (sirve para la regla
  de «vacía»: 1 de cada 3) y `activo` (día en que mira un disparador). Nunca
  dos borradores seguidos del mismo formato en el mismo mercado (el elector
  cae en lo que haya si no queda otro; los disparadores se saltan). Los
  formatos nuevos empiezan con puntuación 0 y el aprendizaje los puntúa como
  al resto. Disparadores en el vigía diario, en este orden: temporal, pluma,
  afloramiento, viento; `clave`/`fuerza` de cada formato para no repetir un
  suceso.
- **Licencias resueltas**: Copernicus Marine (todo lo de arriba) comercial con
  cita; ECMWF Open Data CC BY 4.0; OSM ODbL; GEBCO libre con cita.
  **GloFAS (CEMS)**: la licencia CEMS-FLOODS permite reproducir, distribuir y
  adaptar con la cita «Generated using Copernicus Emergency Management Service
  information [año]» (no es un aviso de inundación), pero la descarga pide una
  cuenta y un token del EWDS: no se usa; el disparador de la pluma mira el
  propio satélite. **Puertos del Estado**: no se usa (su aviso legal de datos
  abiertos da 404; sin confirmar). **HydroRIVERS**: no hace falta (no se
  dibujan ríos). FishBase, eBird y Open-Meteo: nunca.
- **Borradores descartados a mano** (2026-12-13): `metricas.mjs` mira con
  `GH_TOKEN` los Issues del registro; cerrado como «not planned» =
  `rechazada` en `reels-datos-piezas.json`. Cuenta como un reel de −3 en su
  formato y formato×zona (tres descartes vetan el formato) y esa combinación
  no se propone en 60 días (`rechazadoReciente`). Para descartar: cerrar el
  Issue como «not planned» («Close as not planned»).
- `--hasta AAAA-MM-DD` (ensayos con un verano pasado) e `--ignorar-disparador`
  (solo con `--ensayo`) en `robot.mjs`; el lanzamiento a mano con «ensayo» los
  pasa. Las PR del robot hacen un ensayo de cada formato en paralelo
  (artefactos `reel-datos-ensayo-<formato>`). Tests:
  `test/reels-formatos.test.js` y `test/reels_datos_test.py`.

### Temporal de costa: «Así creemos que va a llegar el temporal» (2026-12-17, Mikel: «muy visual, impactante y que enganche»)

Variante del formato `temporal` para la zona `costa-norte` (de Galicia a
Gipuzkoa; `soloAMano`: ni el elector ni el vigía la cogen solos, se pide con
`zona=costa-norte formato=temporal`). Lo suyo en `formatos-zonas.json`
`temporal.costa-norte` (ciudades con su etiqueta, boyas, encuadre del golfo).

- Datos: la ola de IBI de siempre y, además, el nivel del mar con la marea
  (`zos` de `cmems_mod_ibi_phy_anfc_0.027deg-2D_PT1H-m`, producto
  `nivel-ibi`) en la franja de las ciudades (`temporal/descargar.py`). Por
  ciudad, la ola más alta a ≤ 5 km en el mar y el nivel en la celda de mar
  más cercana (`temporal/analizar.py`, `costa()`).
- **Hora peligrosa** (`horaPeligrosa` de `formatos/temporal.mjs`): las horas
  alrededor de una pleamar (máximo local ±3 h) con el nivel a ≤ 0,35 m de
  ella, si la ola pasa del umbral (4 m). Ventana del vídeo: desde la hora de
  publicación, 32 h. Sin ninguna ciudad en peligro no hay reel.
- Vídeo (`temporal/costa.py`, 19,5 s): gancho con «Olas de hasta X m» desde el
  fotograma 0 → «Olas mar adentro» con la ola más alta a la vista en cada
  hora (crece con el temporal) y las boyas de aguas profundas de Puertos del
  Estado como chinchetas con su nombre (Villano-Sisargas, Estaca de Bares,
  Cabo Peñas, Bilbao-Vizcaya; solo su sitio: sus datos no se usan) → «HORA
  PELIGROSA» con las ciudades de Galicia a Cantabria → acercamiento de cámara
  al golfo de Bizkaia (máscara fina `costa-norte-x4.png` de GEBCO,
  `preparar_mascaras.py`) → las ciudades vascas → cierre de 2 s «Así creemos
  que va a llegar el temporal» / «Este fin de semana, disfruta de la belleza
  del mar… desde lejos.» (`CIERRE_COSTA`, también en el texto antes de
  «Mándaselo a quien pesca contigo»). **Mikel (2026-12-18): nada de «el lunes
  te enseñamos si acertamos» ni «aquí lo mediremos»: parece un juego.** Escala de 0 a 10 m de azul a rojo y
  morado (paleta `temporal`). Las ciudades brillan en rojo mientras el reloj
  (siempre hacia delante) pasa por su hora peligrosa.
- Sin viento ni corrientes en el vídeo (se descartaron para no tapar las
  olas). Test: `test/reels-datos.test.js` («temporal de costa»); ensayo en
  las PR (`temporal-costa`).

### «El miércoles es día de lubina»: después del temporal (2026-12-20)

Variante del formato `temporal` para la zona `costa-norte-lubina` (mismo
encuadre y máscaras que `costa-norte`, copiadas; `soloAMano`): se pide con
`zona=costa-norte-lubina formato=temporal`. Config en `formatos-zonas.json`
`temporal.costa-norte-lubina` (`modo: "lubina"`).

- Datos: ola y periodo de pico (VTPK) de IBI y la turbidez MEDIDA por
  satélite (SPM del L3 de la pluma, últimos `spm.dias` días, último dato sin
  nubes de cada celda) en la vista del golfo (`temporal/descargar.py`,
  `analizar.py` `lubina()`). Sin nivel del mar.
- Guion (`guionLubina` de `formatos/temporal.mjs`, puro): solo si venía de un
  temporal (ola a la vista ≥ `olaTemporal` al publicar) y el satélite ve ≥ la
  mitad del golfo. Día bueno = el primero tras publicar en que ≥ 60 % de las
  ciudades tienen el amanecer o el atardecer (±1 h de la salida/puesta del
  sol, `sol()`) con la ola a ≤ 5 km **por debajo de** `calma` (3 m, con el
  decimal que se enseña) y más baja que 6 h antes. El gancho y el cierre
  dicen ese día («el miércoles es día de lubina», «¿Sales el miércoles?
  Luego dinos si hemos acertado»). Si la imagen del satélite es de antes del
  pico del temporal, el vídeo y el texto lo dicen. El texto avisa del mar de
  fondo del día siguiente (`retorno()`: periodo de pico típico y ola máxima).
- **v2 (2026-12-20, Mikel tras ver la v1: «no dice nada», «no da tiempo a ver
  los datos», «de agua turbia, haría zoom en alguno», «no sé si el mensaje
  queda claro»)**: UN mensaje y tiempo para leer (≥ 0,3 s por palabra; lo
  comprueba el test). Vídeo (`temporal/lubina.py`, 22,8 s): 0-2 s vídeo propio
  de Plentzia (`clip` en la config, `temporal/clips/`, sin sello, «Vídeo:
  Plentzia, 20 dic») con la frase ENTERA desde el fotograma 0 «Después de la
  tormenta, el miércoles es día de lubina» (Mikel: «ese mensaje de una, para
  que enganche»; sigue en la banda hasta los 3 s y no se repite) → 3-7 s «La
  mar baja y el agua sale turbia: / la lubina entra a comer» mientras la
  cámara se acerca a UNA boca de río → hasta 13,2 s la boca quieta, «DATOS
  REALES», con «AGUA TURBIA», «agua limpia», «Río X, en pueblo» y «Ahí busca
  la lubina» → tarjetas de una en una (2,6 + 2,5 + 2,5 s, letra grande,
  «PREVISIÓN OFICIAL», mapa quieto en una hora: solo se mueven las estelas):
  «Gijón / 1,7 m mar adentro / al atardecer · 17:49»; en la banda,
  «MIÉRCOLES 23 / ¡Es el momento, aprovéchalo!» (Mikel, 2026-12-20) → cierre
  de 2 s. Portada 1000 ms (gancho sobre el vídeo). «Agua turbia», nunca
  «agua tomada» (Mikel: «tomada» confunde).
- **v4 (2026-12-20, lo que le dijo a Mikel un amigo pescador)**: 25 s. Tras
  el gancho, la costa norte ENTERA (de Galicia a Euskadi) con la turbidez de
  UNA imagen del satélite (`costa_turbia`: el día con más bocas turbias
  ≥ `spm.umbral` o algo turbias ≥ `spm.umbralAlgo`; caja `spm.caja` de toda
  la costa) y cada boca (oro turbia, ámbar algo turbia, blanco limpia, gris
  nubes; fuera de la imagen, azul oscuro) → la cámara baja a una boca del
  MISMO día (`zoomRio.preferir`: el río del spot del índice) → cartel «Ni
  limpia ni chocolate: algo turbia es el agua de la lubina» con el índice de
  pesca de Costaviva en un spot real, agua limpia → algo turbia, por especie
  (lubina y sargo ⬆, dorada = —sin regla de turbidez— y caballa ⬇; v5, Mikel: «no pongas calamar y sepia», «pon dorada en vez de jurel»; «Muy turbia: …» dice las que bajan, `textoMuyTurbia`), sin sello
  y con «no es una garantía de captura» → «MIÉRCOLES 23 / ¡Es el momento,
  aprovéchalo!» con dos pueblos en una tarjeta → cierre. El índice sale de
  `temporal/indice-turbidez.mjs` (la misma cuenta que la ficha del spot:
  /prevision y /meteo de costaviva.org, `serieHorariaSpot`,
  `contextoIndiceSpot`, `calcularVentana`; solo cambia `contexto.turbidez`)
  y se apunta a mano en `indiceTurbidez` de la config (con `calculado`); el
  guion no sale si no es del día bueno o si la lubina no sube. La turbidez de
  la app (cámaras, por percentil) y la del satélite (g/m³) no son la misma
  escala: el cartel usa las categorías de la app. Música `musica: "pesca"`
  (musica.py, `generar_pesca`: 124-128 bpm, mayor, bombo en cada tiempo).
- Boca del río (`zoom_rio` de `temporal/analizar.py`, config `zoomRio`): la
  de la pluma más clara en UNA imagen del satélite (más celdas ≥ umbral a
  ≤ 10 km, con ≥ 60 % del mar del encuadre sin nubes), con su fecha; nunca
  mezcla días. Si es de antes del pico del temporal, lo dice («Satélite · 19
  dic, antes del pico del temporal»). Nubes en gris (no parecen tierra).
  Tarjetas: `tarjetas` de la config (grupos; de cada uno, el primero con
  ventana buena; como mucho 3). Sin boca de río o sin vídeo, no hay reel.
- **Rótulo de compartir** (2026-12-20, Mikel: visionado medio ~12 s, casi
  nadie ve el cierre; compartidos 0,3-0,4 %): `compartir: {texto, desde,
  hasta}` en el guion (genérico) → `video.dibujar_compartir` (pastilla pequeña
  con un móvil dibujado, bajo los sellos; `sellos.alfa_compartir`). Aquí,
  «Mándaselo a quien pesca contigo» de 3,8 a 6,4 s (v2); el cierre queda solo
  para la llamada al alta.
- Test: `test/reels-datos.test.js` («lubina»); ensayo en las PR
  (`temporal-lubina`). Borrador: lunes 21/12 19:00 (Issue #1005, rehecho en v2).

### «La ola de la previsión no es la que rompe en tu orilla»: mar de fondo (2026-12-20)

Variante `modo: "fondo"` del formato `temporal`, zona `costa-norte-fondo`
(`soloAMano`; máscaras copiadas de `costa-norte`): `zona=costa-norte-fondo
formato=temporal`. Config en `formatos-zonas.json` `temporal.costa-norte-fondo`.

- **Vídeos propios** (`observacion.clips`, en `temporal/clips/`): de Mikel,
  autorizados el 20/12 (Plentzia para el gancho y Armintza, Lemoiz, para
  «En Armintza rompían…», en pleno temporal; `inicio` y `recorte` por clip).
  Se comitean recortados y **sin metadatos** (`ffmpeg -map_metadata -1`, sin audio, sin
  GPS; el test lo comprueba) y sin personas a la vista. Es una
  **observación, no una medida**: no lleva sello, solo «Vídeo: lugar,
  fecha»; lo que rompía va como estimación a ojo (`estimacion`).
- La cifra del modelo de ese momento (IBI, la ola más alta a ≤ kmOla km de
  `observacion.punto` (a ≤ `observacion.km` km) a `observacion.hora` UTC; si los datos ya no llegan a
  esa hora, `observacion.modelo` apuntado de /prevision) va en un panel bajo
  el vídeo con su «PREVISIÓN OFICIAL»: `selloTramos` admite `y` (px) para
  poner un sello fuera de su esquina (`sellos()` de `textos.mjs` →
  `video.dibujar_sellos`).
- Guion (`guionFondo`, puro): solo si el día de publicación (7-21 h) hay mar
  de fondo de periodo largo (periodo de pico ≥ `periodoLargo` con ola ≥
  `olaMin` en al menos la mitad de las ciudades; `marDeFondo`). Vídeo
  (`temporal/fondo.py`, 21 s): gancho «Mar adentro: X m / En Plentzia,
  esto:» sobre su vídeo → «En Armintza rompían unos 2–3 m» → fundido al mapa desde
  el mediodía de la víspera → el periodo de pico grande y la ola y el
  periodo por ciudad → «Con periodo largo llegan series mucho más grandes /
  Ni rocas ni espigones expuestos» → cierre de 2 s con `CIERRE_CTA` y
  «mira los avisos de AEMET». Compartir de 5 a 7,5 s.
- Test: `test/reels-datos.test.js` («mar de fondo») y
  `test/reels_datos_test.py`; ensayo en las PR (`temporal-fondo`). Primer
  borrador: jueves 24/12 09:00.

## «Vacía el mar»: relieve 3D público y compartible (2026-12-12, PROTOTIPO, PR #836)

Una página por zona e idioma (Mikel, 2026-12-12): `/vacia-el-mar/costa-vasca`
(es) y `/en/drain-the-sea/hauraki-gulf` (en). Bloque 3D del relieve real con
un deslizador «Nivel del mar» de 0 al fondo (cuadrático), «▶ Vaciar», giro y
zoom con el dedo (zoom hacia el dedo, doble toque para ir a un punto, «Ver
todo»), etiquetas que salen al quedar al aire (solo pueblos y rasgos del
fondo, nada de puntos de pesca), compartir (`?m=<metros>`), créditos y aviso
«no sirve para navegar». Para prensa local y foros. Contador y llamada al
alta desde el 2026-12-18 (sección «Embudo de los reels de “Vacía el mar”»).

- **Páginas GENERADAS**: `functions/_lib/vacia-el-mar.js` (`PAGINAS_VACIA`:
  textos, créditos, OG; `htmlVaciaElMar`) → `node scripts/vacia-el-mar/generar-paginas.mjs`
  escribe `vacia-el-mar/<zona>.html` y `en/drain-the-sea/<zona>.html` (el test
  falla si están desfasadas). El sitemap sale de `PAGINAS_VACIA`.
  `/vacia-el-mar` y `/vacia-el-mar?zona=<id>&m=` (prototipo) → 301 a la página
  (`functions/vacia-el-mar/index.js`). Lista blanca: `/vacia-el-mar` y el
  prefijo `/vacia-el-mar/`; las inglesas entran por `/en/`.
- **Zonas = datos**: `assets/vacia-el-mar/zonas/<id>.json` (+ `.bin` y fotos).
  La página dice su zona en `<main data-zona>` (lista cerrada `ZONAS` de
  `assets/js/vacia-el-mar-calculo.js`) y sus textos de botones en
  `<script type="application/json" id="textos">`. Zona nueva = entrada en
  `ZONAS` de `scripts/vacia-el-mar/preparar.mjs` + id en `ZONAS` del cálculo +
  página en `PAGINAS_VACIA`.
- **Datos** (`preparar.mjs`, desde la carpeta de trabajo del reel
  `scripts/marketing/reel-fondo/preparar_datos.py`): vista general (vasco
  300 m, Hauraki 150 m), teselas de 100 m al acercarse (vasco) y teselas de
  25 m donde hay fuente fina:
  - cabecera del cañón de Capbreton: SHOM, DTM 1/64' (2018) vía EMODnet
    Bathymetry HRSM (`540_DTM_1-64_Canyon`), CC BY 4.0;
  - Bermeo–Getaria (−2,93…−2,07, 43,30…43,58): isóbatas cada 5 m (−5 a
    −295) de la «Batimetría de la Plataforma Continental» del MAPA, CC BY 4.0,
    pedidas solo para esa caja por OGC API Features
    (`wmts.mapama.gob.es/sig-api/ogc/features/v1`, colección
    `pesca:ccmm_batimetria_plataforma`; la descarga entera de 871 MB lleva
    reCAPTCHA y no hace falta) y pasadas a rejilla de 25 m con
    `scripts/vacia-el-mar/mapa_plataforma.py` (Delaunay lineal; scipy).
  Todo en Uint16; la malla gruesa se descarta bajo la fina, faldones contra
  rendijas, lectura bicúbica, isóbatas cada 10 m de cerca.
- **Fotos de la tierra** (`scripts/vacia-el-mar/fotos.py`, después de
  `preparar.mjs`): se bajan UNA vez y van como webp propios (2048 px la
  general, 512 px por tesela con tierra); la página no pide nada a terceros.
  España PNOA (© IGN, CC BY 4.0, WMS `www.ign.es/wms-inspire/pnoa-ma`),
  Francia IGN BD ORTHO (Licence Ouverte 2.0, WMS `data.geopf.fr/wms-r`),
  Nueva Zelanda LINZ Basemaps aerial (CC BY 4.0). **Nunca** EOX s2cloudless
  (no comercial). En el shader, foto solo en tierra (altura > 0), retocada
  (menos saturación, punto ocre) y un hilo de arena en la orilla.
  **Fotos finas** (~1,6 m/px, webp RGBA de 1,6 km a 1024 px: con 2048 px el
  iPhone iba justo de memoria): solo la franja de tierra a menos de 1,5 km
  del mar y los pueblos de Bakio a Hondarribia (PNOA); transparentes fuera.
  Se cargan con la cámara a menos de 7 km, las 8 más cercanas
  (`LOD_FINAS`), hasta 6 por malla (un sampler por hueco). Si crecen mucho
  (más costa), mejor un bucket R2 que el repo. En tierra la cámara no se
  acerca más de lo que da la foto del sitio (`distanciaMinimaFoto`, 1,5 px
  de pantalla por px de foto) y fuera de la franja avisa «acércate a la costa».
- **Mandos de mapa** (Mikel: «se gira cuando quiero ir en alguna dirección»):
  MapControls (vendor, misma versión). Un dedo mueve el mapa sobre el suelo,
  dos pellizcan, giran (giro de los dedos) e inclinan (los dos en vertical;
  gestos propios en captura antes que los de MapControls). Ratón: izquierdo
  mueve, derecho o Ctrl gira. Brújula (▲N) para volver a norte arriba.
- Cada URL de datos lleva `?v=<huella>` de la zona (`<main data-version>`,
  generar-paginas.mjs): sin ella, un iPhone siguió un día con el JSON viejo.
- **Pantalla completa** (botón ⛶): API de pantalla completa donde existe y,
  en el iPhone, «pseudo» con la clase `.pantalla-completa` en `<html>`
  (escena fija a 100dvh, mandos flotando abajo con safe-area); se sale con el
  botón, Esc o atrás. `?debug=1`: recuadro de diagnóstico encima de la escena.
- Vista inicial calculada con las esquinas del bloque y el aspecto real del
  lienzo (55° en vertical, 48° en horizontal); se recalcula al girar mientras
  nadie haya movido la cámara. Nunca se guarda la cámara entre visitas.
- three.js 0.170.0 **alojado aquí** (`assets/vendor/three-0.170.0/`, MIT, con
  `LICENSE.txt`). Solo se importa con WebGL 2; sin él, mensaje e imagen OG.
  Se dibuja solo cuando algo cambia; densidad de píxeles con tope 2 que baja
  sola. `prefers-reduced-motion`: sin vuelos y «Vaciar» por paradas.
- OG: `scripts/vacia-el-mar/captura-og.mjs`. Caché: `/assets/vendor/*` un año,
  `/assets/vacia-el-mar/*` un día (versión en los nombres).
- Tests: `test/vacia-el-mar.test.js` (en tests.yml) y las dos páginas en
  `SIN_LOGIN` de las pruebas del navegador. Medida `vacia-el-mar`.
- **Tres idiomas por zona (2027-01-01)**: cada zona tiene página en es, en y
  pt con el mismo slug (`/vacia-el-mar/<slug>`, `/en/drain-the-sea/<slug>`,
  `/pt/esvazia-o-mar/<slug>`), hreflang de las tres y enlaces de idioma en
  los créditos. Las originales van en `ORIGINALES`; las traducciones en
  `ESPEJOS` (textos y créditos) y `ETIQUETAS` (etiquetas del relieve y texto
  de compartir, que vacia-el-mar.js cambia al pintar: `T.etiquetas`,
  `T.compartirTexto`; el JSON de la zona no se toca). Zona nueva = sus tres
  idiomas en la misma PR (el test lo exige). Campaña: las inglesas de zonas
  que no son de NZ llevan `vacia-en-<slug>` (no `nz-`: /empieza les daría
  precios en NZD; `SLUGS_VACIA_NZ` de visitas.js). OG propia por idioma
  (`ogPie`; `SOLO=<ruta>` en captura-og.mjs).

## Lecciones de los reels (2026-12-12, decididas con Mikel)

Caso real: «¿Por qué el pescado cambia de sitio en invierno?» (SST de Copernicus
animada día a día) hizo ~1.700 reproducciones el primer día, 16,8 % de omisión,
11 s de media y 4 seguidores, frente a ~110-134 de los anteriores (55-63 % de
omisión). Los reels de stock del robot antiguo se quedaron en 5.

- Datos reales que se mueven desde el primer fotograma; nada de stock ni IA.
- Pregunta grande arriba en el primer segundo; cifras y fechas reales.
- 15-20 s; un sitio con nombre que la gente reconozca.
- Cierre en pantalla con «Mándaselo a quien pesca contigo» (EN «Send this to
  your fishing buddy») + costaviva.org: los compartidos son lo que más empuja.
- En el texto, una pregunta concreta para comentar sobre el tema del reel
  (p. ej. «¿Hasta qué profundidad has pescado tú?»). Mikel no quiere la de
  «¿A cuántos grados sales a pescar?».
- No se puede cambiar el vídeo de un reel publicado sin perder el contador:
  los cambios van en el texto o en reels nuevos.
- Nada se publica sin el «sí» de Mikel (PUBLICACION_AUTOMATICA=false).
- Público real del reel de temperatura (12/12): 99,9 % no seguidores, 95 %
  España, 94 % hombres, 54 % de 45 a 64 años (85 % con más de 35). Letras
  grandes y ritmo tranquilo; compartir pensando en WhatsApp; cuidar también
  Facebook, donde está mucho de ese público.
- **Movimiento y cifra en los 3 primeros segundos** (curva de retención del
  «Vacía el mar» vasco, 13/12, aplicado con el sí de Mikel): con 3 s de mar
  quieto al principio se fue la mitad en los 5 primeros segundos; luego la
  retención quedó casi plana (40-50 %) hasta el cierre, donde cayó. Desde
  el primer fotograma algo se mueve (el mar ya baja, la cámara ya va) y la
  cifra real más llamativa sale con la pregunta (`cifraGancho` o la
  respuesta debajo de la pregunta en `reels-datos/video.py`; el gancho de
  `guiones.mjs` en «Vacía el mar»). Reels de 22-25 s con el centro apretado
  y cierre de 2 s como mucho.
- **Gancho entero desde el fotograma 0, primer fotograma con fondo y
  portada elegida** (17/12, Cantabria v4: el fotograma 0, que Instagram usó
  de portada, era mar azul, un poco de costa y «0 m», sin texto porque el
  gancho entraba con fundido; 8 espectadores y 8 s de media en 30 min, Mikel
  lo borró). En «Vacía el mar» (`montar-reel.mjs` + `rotulosMontados`,
  `recorteDe` y `portadaMs` de `guiones.mjs`): se recorta 1 s del principio
  de la grabación (`RECORTE_INICIO`, `recorteInicio` por zona) para que el
  primer fotograma ya enseñe el fondo con el contador bajando; la pregunta y
  la cifra salen sin fundido y enteras de 0 a 3 s como mínimo; y la portada
  es un fotograma con el fondo vacío y las etiquetas (`portadaMs` del PIEZA →
  `thumb_offset` de Instagram en `publicar-pieza.mjs`; `portadaUrl` →
  `cover_url`). Lo comprueba `test/vacia-el-mar.test.js`. En cualquier reel:
  nunca un primer fotograma vacío ni sin texto, y siempre portada elegida.

### Ahora las aplica y las aprende el robot (2026-12-17, Mikel: «Que el robot aprenda»)

Las lecciones de arriba ya no se aplican a mano: el robot de reels de datos
las **comprueba** en cada borrador y **aprende** de los resultados reales
cuándo publicar. Sin IA ni APIs de pago.

- **Métricas comparables** (`metricas.mjs`): se mide desde las 24 h (antes
  48 h) y se guardan dos medidas a edad fija, `hitos.h24` (24-48 h) y
  `hitos.h72` (72-120 h). Cada reel de `reels-metricas.json` lleva su franja
  (`publicacion`: día y hora LOCAL de su mercado y banda madrugada/mañana/
  mediodía/tarde/noche), `cuenta`, `duracionS` (la del registro, que el robot
  apunta al montar; si no, ffprobe del MP4 o la típica del formato) y
  `derivadas` (compartidos y guardados por alcance en %, retención = visionado
  medio / duración). Clave por `postId`: la misma campaña puede tener dos
  publicaciones (Cantabria v1 y v5). Un reel que ya no existe en Instagram
  (error 100 de la Graph API) queda `borrado: true`; solo se marca en reels
  de la cuenta de España o ya medidos (con el token de España no se ven los
  de otra cuenta). Cantabria v1 (17/12 08:40, `18134022748862364`) está
  apuntado a mano como borrado.
- **Lo aprendido** (`franjas.mjs` → `datos-robots/marketing/reels-aprendizaje.json`,
  lo escribe `metricas.mjs` en cada pasada del robot): puntuación de cada reel
  contra la mediana de su mercado con el alcance a 72 h (log2, entre −3 y +3),
  la retención y ½ de la tasa de compartidos; borrado antes de 72 h = −3.
  Medias bayesianas con K = 3 reels «fantasma» en la media global, por franja
  (`mercado|día|banda`), por formato y por formato × finde/entre semana ×
  banda. Los borradores descartados (Issue «not planned») siguen contando −3
  en su formato (`aprendizaje.mjs`) pero no en ninguna franja: no llegaron a
  publicarse.
- **Día y hora** (`elegirFranja`): desde el primer día posible (antelación,
  `cadaDias`, Issues abiertos del mercado), la mejor de los 7 días siguientes
  × mañana 09:00 / mediodía 12:00 / tarde 18:30 (NZ 19:30) / noche 21:00, con
  valor = a priori + franja aprendida + formato en esa banda − 0,15 por día de
  espera. A priori: «vacía» el fin de semana a las 12:00 (el vasco, domingo
  13/12 12:01 —no sábado—, fue el mejor con mucho; Cantabria un jueves por la
  mañana, el peor); el resto, la tarde. Los disparadores, el primer día libre
  (antes del pico), a la mejor hora. Secuencia común (`diaComun`): el día lo
  elige el mercado guía (España) libre en los tres; cada mercado su mejor hora
  ese día. **Una fecha (y hora) pedida a mano manda** (inputs `fecha`/`hora`
  del workflow o `--fecha`/`--hora`). Las reglas de siempre no cambian (nunca
  dos «vacía» seguidas, 7 días entre «vacía» por mercado, una cuenta por
  país). El Issue lo dice arriba: «🕒 Hora elegida: domingo 12:00 — mejor
  franja aprendida para vacía el mar (franja n=…)». No cambia nada ya
  programado.
- **Revisión** (`revision.mjs`, en cada borrador, con ffmpeg sobre el MP4):
  (1) gancho visible en el fotograma 0 (letras claras sobre la banda oscura
  de arriba); (2) el primer fotograma no es un mar de un solo color; (3) cierre
  ≤ 2 s (cola quieta; `video.py` pasa de 2,5 a 2 s, reels de 16,5 s); (4)
  portada elegida (los de `video.py`, a 1,5 s); (5) en «vacía», nunca más de
  3 s seguidos de fotogramas casi de un solo color (≥ 95 % de una familia de
  color y luminancia lisa): la cámara metida en el cañón por debajo de los
  bordes, todo azul (Cantabria v5 perdía a la gente ahí; mejor la cámara por
  encima, viendo costa y cañón). Umbrales comprobados con los MP4 reales del
  14-29/12. Si falla: no hay Issue, la ejecución queda en rojo con el motivo y
  la combinación formato|zona entra en `reels-revision-fallida.json`, que la
  saca del elector 60 días (salvo a mano; se quita la línea al arreglar el
  guion). En un ensayo, solo avisa (y lo pone en `issue.md`).
- **Informe diario, los lunes**: una línea con la mejor y la peor franja y el
  mejor y el peor formato, con números (`lineaSemanal`).
- Tests: `test/reels-franjas.test.js`.

## «Vacía el mar» en más zonas y prioridad del robot de reels (2026-12-13, Mikel)

Caso real: el reel «Vacía el mar» de la costa vasca (13/12 12:00) hizo 2.864
reproducciones en 4 h 40, 15 s de visionado medio, 15 guardados, 26 visitas
al perfil, 7 clics al enlace de la bio y las 2 primeras altas orgánicas desde
Instagram; el del mapa de temperatura, ~2.300 en total y 0 clics. Mikel: que
sea lo primero del robot, pero «lo de vaciar, no todas seguidas».

- **Zonas nuevas** (PR #870; 1,6-3,2 MB cada una, la vasca pesa 33: sin
  batimetría fina; foto fina solo alrededor del puerto del reel, `FINAS` de
  `fotos.py` con `caja`): `/vacia-el-mar/asturias` (cañón de Avilés −3.279 m y
  llanura abisal −4.723 m en sus etiquetas; foto fina en Cudillero),
  `/vacia-el-mar/tenerife` (la isla entera, del canal de Gran Canaria −2.681 m
  al Teide; Los Cristianos), `/vacia-el-mar/rias-baixas` (talud −2.229 m;
  puerto de Vigo), todas EMODnet + PNOA, y `/en/drain-the-sea/cook-strait`
  (GEBCO suavizado con `suavizar_mar_km`, sin terrazas; LINZ: satélite de
  10 m, rurales de Wellington y Marlborough y la urbana de 7,5 cm solo para
  las fotos de cerca, `max_res_m` en `CAPAS_FOTO_ZONA` de `linz_nz.py`; puerto
  de Wellington). Regiones de datos en `scripts/marketing/reel-fondo/regiones/`.
  `/en/drain-the-sea/kaikoura` (14/12, Mikel tras las 16.400 reproducciones
  del vasco: «exactamente el mismo, todo lo espectacular que puedas, en zonas
  con cañones»): GEBCO suavizado (300 m); el fondo pasa de −1.000 m a menos
  de 5 km de la costa (4,7 km en la rejilla) y el cañón de −2.200 m. La
  orilla de GEBCO + Copernicus a 150 m salía en escalones de cerca: rejilla
  fina de 25 m con el LiDAR de LINZ alrededor del pueblo y la península
  (`scripts/vacia-el-mar/costa_fina_nz.py`, `finos` tipo rejilla). Foto solo
  de la rural de Canterbury 2025 (la urbana de 5 cm daba otro color y salían
  cuadros). Reel con `rumboEje` (vuelo bajo por el eje, del fondo a la
  cabecera, como el vasco) y `ganchoEtiqueta` (la cifra del gancho sale de la
  cabecera, no del fondo). Cook Strait pasa al mismo vuelo (antes lo veía de
  lejos a 36 km). Storyboard de Mikel (14/12): Kaikōura usa el patrón
  «ciudad-cañón» (bajo sobre el pueblo, alto hasta el final del cañón, entra
  por el fondo, lo recorre hasta la cabecera, sube al cielo y gira ~180°).
  Mirando mar adentro con el mar ya lleno sale todo azul: el final mira mar
  adentro desde detrás del pueblo (`rumboFinal: -165`, `dFinal: 40`,
  `elevFinal: 26`), con el pueblo y la península en primer plano.
, Mikel a un seguidor: «¡Cantabria va en la
  siguiente!»): talud a −3.317 m a menos de 40 km de la costa (sin nombre de
  cañón: los datos no dicen cuál es); el reel llega a Santander con el mar a
  −10 m, que en la rejilla de EMODnet deja la bahía casi sin agua; foto fina
  en la bahía y Puerto Chico. La página centra siempre el bloque (en vertical
  recorta los lados); el reel corrige el primer encuadre con `inicio`.
  Zona nueva = región + entrada en `ZONAS` de `preparar.mjs` + `FUENTES`/`FINAS`
  de `fotos.py` + id en `ZONAS` del cálculo + página en `PAGINAS_VACIA` (con
  `fecha` para el sitemap) + OG (`SOLO=<zona> captura-og.mjs`) + navegador.
- **Guion común** (`scripts/vacia-el-mar/guiones.mjs`, `ZONAS_REEL`): la
  receta del vasco corregida con su curva de retención (22 s: el mar baja
  desde el primer fotograma, 0-7 s, con la pregunta y la cifra del rasgo
  en los 3 primeros; rasgo 7-12 s; puerto con el mar a `nivelPuerto`
  12-18 s; el mar vuelve 18-21 s; cierre de 2 s), norte
  arriba siempre, contador «NIVEL DEL MAR» abajo. Las cifras de los rótulos
  salen de los datos: la profundidad de la etiqueta del rasgo redondeada hacia
  abajo («más de 3.200 m») y la cota del guion en el puerto; lo comprueba
  `test/vacia-el-mar.test.js`. De cerca, el fondo de −3.000 a −4.800 m es un
  azul casi liso: el rasgo se recorre de lejos (`dEje` ~30 km).
- **Montaje** (`scripts/vacia-el-mar/montar-reel.mjs`): rótulos (Playwright,
  Fraunces/Atkinson), cierre de 2 s «Ahora tú · Vacía el mar en 3D ·
  costaviva.org/<página>» + «Mándaselo a quien pesca contigo», música propia
  (`reels-datos/musica.py`) y hoja de contactos.
- **Formato `vacia` del robot** (`formatos/vacia.mjs`): sin descargas; graba
  en Actions con el Chrome del runner y WebGL por SwiftShader (comprobado en
  la PR #871: ~0,65 fotogramas/s, unos 25 min los 870; `timeout-minutes: 75`).
  Solo zonas con `revisado: true` en `ZONAS_REEL` (alguien ha mirado los
  fotogramas): hoy Asturias, Tenerife y Cook Strait; Rías Baixas tiene guion
  pero falta afinarlo (en el ensayo el puerto de Vigo quedaba bajo el rótulo). Pie con enlace a la página de la zona
  y UTM. Zonas del robot con `vacia` en `zonas.json`; las ya publicadas a mano
  (vasco, Hauraki) están en `HECHAS` y cada zona sale una sola vez.
  **Prioridad con cadencia**: `prior` 1,5 en `aprendizaje.mjs` (la
  puntuación del formato se encoge hacia él, no hacia 0) y, con
  `calendario.mjs`, `cuota { max: 1, ventana: 3 }` + `cadaDias: 7` +
  `unaVezPorZona`: nunca dos `vacia` seguidos en un mercado, como mucho 1 de
  cada 3 y uno por semana; a mano no cuenta. Las campañas
  `reel-vacia-el-mar`/`reel-drain-hauraki` se clasifican como `vacia`, así
  que sus métricas de Instagram lo mantienen
  arriba (o lo bajan) como a los demás. La fecha propuesta de un formato con `cadaDias`
  respeta esos días desde su última pieza en el mercado aunque se pida a mano
  (`robot.mjs`, `hueco`). Ensayo de las PR a 6 fotogramas/s
  (`VACIA_FPS`).

## Embudo de Nueva Zelanda y Portugal (2026-12-13, Mikel: «mejorar al máximo lo de NZ para que de allí también nos lleguen altas. Como de Portugal»)

Datos del 13/12 (GSC + `visitas_publicas` + `auth.users`): en las dos últimas
semanas NZ hizo 23 clics de Google (3.700 impresiones, posición ~18) y
Portugal 19 (860, posición ~12); en 30 días las páginas /en/ recibieron ~70
visitas de buscadores y solo 2 clics en «Start free» (`paso_cta` con campaña
`en_spots`). Altas: **una** en inglés (8/11) y **ninguna** en portugués. Fugas
encontradas y arregladas (PR «Embudo NZ y Portugal»):

- **/empieza solo estaba en español**, y ahí llevan los reels de NZ
  (`20261206-reel-acierto-nz-b-calamar`: 11 visitas de Facebook) y el robot de
  reels. Ahora va en es/en/pt con el i18n de la app (claves `empieza.*`, en
  `PAGINAS_I18N` del test) y, en inglés desde NZ (zona horaria o
  `utm_campaign=bio-nz`), con los precios en NZD (`empieza.letra_nz`). Pasa el
  idioma al alta (`/login?alta=1&lang=xx`). Sin la cinta de Black Friday.
- **`?lang=en|pt|es`** en cualquier página con i18n (`deUrl()` de
  `assets/js/i18n.js`): elegido a mano > `?lang=` > perfil > región >
  navegador. No se guarda.
- **Bios de Instagram por país**: `/nz` (functions/nz.js) → `/empieza?lang=en`
  con `utm_campaign=bio-nz`; `/pt` (functions/pt/index.js) →
  `/empieza?lang=pt` con `bio-pt` (antes, 301 a los pesqueiros de Portugal).
  Como `/ig` (bio de España).
- **Emails en su idioma**: el alta (email y Google) guarda
  `user_metadata.idioma`; antes solo `condiciones_alta_idioma`, y los emails
  de bienvenida y de la prueba (que leen `idioma`) salían en español al alta
  de NZ. El portugués de esos emails falta: las funciones SQL de
  `avisar-fin-prueba` solo distinguen `en`/`es` (propuesta aparte, con SQL).
- **Portugal abre el mapa en Portugal** (`vistaInicial` de index.html; antes
  Bizkaia). Las vistas guardadas «Portugal» y «Canarias» del selector ahora
  encuadran su zona al arrancar (antes solo NZ).
- **Portada del login**: en inglés y portugués, las mareas y pesqueiros
  enlazan a /en/ y /pt/; desde NZ, las regiones de NZ; en portugués, Portugal
  la primera.
- Las visitas a /pt/ **no se cuentan** (`paginaContada` solo conoce /en/):
  necesita SQL (`pt_spots`, `pt_mareas`, `pt_especies` en
  `contar_visita_publica`), en PR aparte pendiente del sí de Mikel.

### «Esvazie o mar» na Nazaré y mercado `pt` del robot de reels (2026-12-13)

- **Página** `/pt/esvazia-o-mar/nazare` (primera de «Vacía el mar» en
  portugués; `TEXTOS_PT` en `functions/_lib/vacia-el-mar.js`): EMODnet +
  Copernicus DEM, de Peniche a São Martinho y mar adentro hasta la boca del
  cañón (caja −10,25/−8,95 × 39,36/39,78; ×3 en vertical). Cifras de los
  datos: cabeza del cañón a −272 m a 3,4 km de la costa (−200 m a 1,6 km),
  «Canhão da Nazaré» a −4.172 m (rótulo «mais de 4.100 m»). Región de datos:
  `scripts/marketing/reel-fondo/regiones/canhao-nazare.json` (`nazare.json`
  es la del reel antiguo «¿Qué hay bajo…?», no tocarla).
- **Fotos de Portugal**: `dgt-pt-2018` de `fotos.py` = Ortofotos 2018 de la
  DGT (CC BY 4.0, dados.gov.pt), WMS solo en EPSG:3857/3763 y PNG, pedido
  como teselas WebMercator y con nivel ≥ 12 (por debajo sale blanco). Las de
  2021 (`dgt-pt`) solo cubren el norte (hasta ~39,58° N) y la costura en la
  Nazaré se veía: no mezclarlas. El servidor corta conexiones (curl 35):
  repetir `fotos.py` hasta 0 fallos (la caché salta lo ya bajado).
- **Reel**: guion `nazare` de `guiones.mjs` con **`rumboEje`** (Mikel: «como el
  vuelo de Capbreton»): el mar se vacía desde el primer fotograma, la cámara
  vuela a lo largo del eje del cañón del fondo hacia la costa mirando hacia
  donde va, vuelve a norte arriba al llegar y acaba en la Nazaré con el mar a
  −30 m (el cañón sigue con agua junto a la playa); rótulos en portugués
  (`rotulos()` admite `pt`). El resto de zonas siguen siempre norte arriba.
- **Mercado `pt`** del robot (`--mercado pt`, solo a mano: no hay cron hasta
  que exista la cuenta de Instagram de Portugal): zona `pt-nazare` con
  `formatos: ["vacia"]` (solo formatos con textos en portugués), hora 18:30
  de Lisboa, campañas con `-pt-` (`aprendizaje.mjs` las separa). Las piezas
  del robot son siempre `soloManual`. Las zonas `portugal-norte`, `lisboa` y
  `algarve` siguen en el mercado `es` (en español) hasta que sst/temporal
  tengan textos en portugués.
- Las páginas en inglés de «Drain the sea» llevan a `/empieza?lang=en` (antes
  a /en/spots, sin alta).

### Una cuenta de Instagram por país y la misma secuencia en los tres (2026-12-13, Mikel)

- **Los reels de NZ y Portugal NO salen de la cuenta de España**
  (@costavivaapp). `scripts/marketing/cuentas.mjs`: cada pieza lleva `cuenta`
  (`es`/`nz`/`pt`; en las antiguas se deduce del mercado o de «-nz-»/«-pt-»
  en la campaña) y se publica SOLO con las credenciales de esa cuenta:
  `META_PAGE_ACCESS_TOKEN_NZ` (secret), `META_IG_BUSINESS_ACCOUNT_ID_NZ` y
  `META_PAGE_ID_NZ` (variables; NZ = @costaviva.nz, Página «Costaviva New
  Zealand», id 1421740947699164); igual con `_PT`. Sin ellas,
  `publicar-pieza.mjs` sale con código 5 («pendiente de la cuenta…») y la
  publicación automática avisa en el Issue y espera. Para activar NZ o
  Portugal: crear esas variables y el secret (los workflows ya los pasan).
  `publicar-borrador-instagram.mjs` ya no crea borradores de NZ en la cuenta
  de España.
- **Misma secuencia** (`secuencia.mjs`, test `test/reels-secuencia.test.js`):
  las 3 pasadas semanales del robot de reels de datos (job `plan` de
  `reels-datos-robot.yml`, o «todos» a mano) eligen un formato con el
  aprendizaje de España y preparan su pieza en España, NZ y Portugal, cada
  una con su zona, idioma y cuenta, el mismo día a la hora fuerte local
  (18:30 Madrid y Lisboa, 19:30 Auckland). Cada mercado con sus reglas
  (cuota, cadaDias, unaVezPorZona, nunca dos seguidos); sin zona posible, se
  salta. Los borradores se graban uno detrás de otro (`max-parallel: 1`: el
  mismo registro). El vigía diario de disparadores sigue siendo por mercado.

### Patrón de reel «ciudad-cañón» (2026-12-13, storyboard de Mikel para la Nazaré)

Mikel: «Debiera empezar sobrevolando la ciudad y mientras el agua desaparece…»
y, corregido, «al revés, entra al cañón por el final». `guionCiudadCanon` de
`scripts/vacia-el-mar/guiones.mjs` (zona con `patron: "ciudad-cañon"`, o
`grabar-reel.mjs <zona> x.mp4 --patron ciudad-cañon`), tiempos en
`TIEMPOS_CC`: 0-4 s bajo sobre el pueblo (`puerto`, con foto fina) y el mar ya
baja; 4-7,5 s mar adentro por encima del cañón vacío hasta su final; 7,5-9 s
baja y entra por el final girando hacia la costa; 9-15,5 s recorre el `eje`
(se da de la cabecera al fondo; se vuela al revés) entre las paredes;
15,5-18,5 s sale por la pared de la cabecera y sube al cielo; 18,5-21,5 s gira
y el mar vuelve a 0 m; cierre de 2 s. El encuadre final se ajusta con
`kFinal`, `dFinal`, `elevFinal` y `rumboFinal` (mirando solo mar adentro el
final es todo azul: en la Nazaré, `rumboFinal: -15` con la costa a la
derecha). Rótulos propios (`rotulos()`), test en `test/vacia-el-mar.test.js`.
Para otros cañones junto a un pueblo (Kaikōura, Setúbal…): mismo patrón.

**Variante «trepar la pared final»** (2026-12-14, Mikel tras ver la v2 de la
Nazaré y Kaikōura: «más lento por el cañón», «subir la pared final como
quien la escala», «salir al cielo viendo lo cerca que está la cabeza del
faro»). Solo en las zonas con `trepar` (hoy `nazare`, `kaikoura` y `setubal`): `tiempos` propios (22,5 s + 2 de cierre); alto mirando el cañón
vacío (`altoHasta`); entra en `entrada` y no por el fondo (menos cañón y más
despacio: ~4 km/s de pico, antes más de 30); el punto mirado va por el fondo
(`zEje`, metros por vértice, sacados de los datos: el test lo comprueba; la
página acepta la altura del punto mirado en `vista` solo con `?grabar=1`),
`dEjeFin`/`elevEjeFin` acercan la cámara al llegar; `trepar.ruta` ([x, y, z])
sube del pie de la pared a la orilla con la cámara baja (`d`, `elev`) mirando
pendiente arriba; sale al cielo retrocediendo hasta `centroFinal` con la
cabecera y la costa juntas, y el mar vuelve. `farol` = etiqueta solo del reel
(grabar-reel.mjs la añade al JSON de la zona en la grabación; la página
pública no cambia) desde `desde` s, más su rótulo (cifra sacada de los datos
y comprobada en el test): «Farol da Nazaré» (el canhão pasa de −150 m a
0,93 km) y «Kaikōura Peninsula» (más de 1.000 m a menos de 5 km de la
orilla). Kaikōura: su eje empieza en el pie de la pared (x −22); su fondo de
GEBCO suavizado, con la luz de la página, salía azul plano por dentro del
cañón (también a 40 km). Desde el 17/12 lleva `luzCanon` (luz baja del norte,
de lado al vuelo) y `realceCanon` (relieve ×4 de la sombra fijo) desde que
entra hasta que sube al cielo, con `dEje` 20 → 14: paredes y borde de la
plataforma legibles. Son ganchos solo de la grabación
(`__vaciaElMar.luz`/`realce` con `?grabar=1`); la página no cambia.

### Patrón «costa-cañón»: Cantabria v2 (2026-12-17, Mikel)

Mikel rechazó la v1 de Cantabria (8-14 s de azul oscuro liso, sin vuelo por
un cañón): «haz como el otro [el vasco]. Vete al cañón a un punto más al
norte y vuelve por él para salir en Santander. La visual aérea del principio
debe mostrar la costa y el cañón en su totalidad y pon algunos letreros con
la profundidad y algún punto». `guionCostaCanon` de `guiones.mjs` (zona con
`patron: "costa-cañon"`, tiempos en `TIEMPOS_COSTA`). La v3 (más alto, subida
en vertical) le pareció «igual que el otro». **v4** (mismo día, Mikel: «cuando
va por el cañón, más lento y que se vean los bordes superiores para tener
perspectiva, menos recorrido de cañón (similar al de costa vasca) y de ahí
subir para llegar a Santander, darse la vuelta, y ver el llenado, en
velocidad normal y completo, de principio a fin»): 0-3,5 s aérea de toda la
costa y los cañones, norte arriba (`aerea`: [x, y, d, elev]), el mar vacío
en 3,5 s; 3,5-6 baja al tramo; 6-13 recorre solo 22 km del cañón (el surco
encajado que serpentea por la llanura de −3.500 m; en el talud no se ve un
cañón sino un campo de cárcavas) a ~3 km/s, mirando hacia la costa a 11 km
y 16° con el punto mirado 150 m por encima del fondo (`sobreFondo`): el
surco delante con sus dos bordes y el talud al fondo; carteles de
profundidad («−3.520 m»…, «fondo del cañón», a la decena, de los datos) y,
solo en la grabación, luz rasante (`luzCanon`), relieve realzado
(`realceCanon`) y rampa más clara (`colorCanon`; `luz()`, `realce()` y
`color()` de `window.__vaciaElMar` con `?grabar=1`); 13-17,5 sube (`cielo`)
y vuela a Santander mirando al sur; 17,5-19,5 se da la vuelta (mira al
norte, al fondo vacío); 19,5-24,5 vuelve el mar entero, de −4.191 m a 0
(`fondo·(1−k)²`: más tiempo en lo somero), separándose hasta
`finalLlenado`. 25 s + 2 de cierre.

- **Zona `cantabria` v2** (`version: 2` en `ZONAS` de `preparar.mjs`: los
  ficheros pasan a `cantabria-v2*`): toda la costa, de San Vicente de la
  Barquera a Castro Urdiales, y mar adentro hasta 44,22° N, con teselas de
  100 m también en lo hondo (`corte_detalle: -4300`; con la rejilla de 300 m
  el cañón era un azul liso). 4,8 MB.
- **Nombres de los cañones**: gacetero de Marine Regions (nombres de GEBCO/
  SCUFN): «Santander Canyon» (MRGID 4714, 44,0 N −3,633) y «Torrelavega
  Canyon» (MRGID 4717, 44,283 N −4,0); el eje sale de EMODnet (camino más
  hondo). Cifras de las etiquetas (EMODnet): cañón de Santander −3.602 m,
  cabecera −706 m a 24,9 km de Santander, cañón de Torrelavega −4.124 m.

### Kaikōura v4: costa-cañón (2026-12-18, Mikel: «Kaikōura, sigue la estética del de costa vasca que funcionó bien»)

La v3 (ciudad-cañón, PR #925) no pasaba la revisión: 9,5 s seguidos de azul
de un solo color dentro del cañón (#941). Mikel: «un recorrido corto y lento
por el cañón, viendo bien sus paredes, pero sin cometer el error de
Cantabria». La zona `kaikoura` pasa al patrón «costa-cañón» (Cantabria v4)
con tiempos propios (21,5 s; montado 22,5 s con el cierre):

- 0-3,5 s aérea con norte arriba: costa, península y el cañón entero hasta la
  llanura de −2.200 m; el mar vacío en 3,5 s.
- 5,5-10 s: solo los últimos 12,6 km del cañón (−1.440 m a la cabecera,
  −1.210 m), ALTO (`dEje` 22 km, 26°, punto mirado 150 m sobre el fondo),
  mirando a la costa: las dos paredes, la plataforma y la costa siempre en el
  encuadre; luz rasante del este y rampa más clara (`colorCanon` 0,55).
- 10-12,5 s sube la pared de la cabecera (`cielo` en la plataforma) y vuela
  a Kaikōura (12,5-14); 14-16 se da la vuelta hacia mar adentro
  (`rumboPuerto: -150`) separándose a 16 km (`dGiro`, opción nueva de
  `guionCostaCanon`: sin ella, como Cantabria) para que el cañón se vea desde
  el principio del llenado; 16-21 vuelve el mar entero con el pueblo, la
  península y la costa en primer plano (mirando solo mar adentro con el mar
  lleno sale todo azul).
- `marcas` (grabar-reel.mjs): etiquetas solo del reel con `sub` y
  `desde`/`hasta`, como `farol`: «−1,420 m / −1,300 m / −1,210 m · canyon
  floor», de los datos a la decena (el test lo comprueba).
- El rótulo «Nos damos la vuelta…» ya sale en el idioma de la zona («We turn
  around…», «Damos a volta…»).
- Vídeo `assets/marketing/reels/datos/2026-12-19-vacia-nz-kaikoura.mp4`
  (borrador aparte, cuenta `nz`, `soloManual`); el de la v3 (#894) sigue en
  su ruta.

### Asturias v2: dos cañones (2026-12-20, Mikel: «Cuando se vacía el mar, tiene que ir por un cañón y volver por el otro, siempre desde una altura superior al cañón para que no se vea todo azul»)

La v1 (guion tipo) tenía ~6 s de un solo color con la cámara metida en el
cañón, no se veía volver el mar y llevaba el cierre viejo. La zona `asturias`
pasa al patrón «costa-cañón» con dos opciones nuevas de `guionCostaCanon`
(sin ellas, Cantabria y Kaikōura no cambian):

- `vuelta` (`en`, `texto`, `sub`, `d`, `elev`, `ancho`): `eje` es un solo
  vuelo en U, cañón abajo hasta la junta y el otro cañón arriba. En la junta
  la cámara sube y sale el rótulo de la vuelta en `tiempos.volver`, que
  calcula `tiemposCostaCanon` (el momento en que el vuelo pasa por la junta).
- `rumbosEje` ([[k, rumbo], …]): la cámara gira alrededor del punto mirado.
  Mirar adelante bajando mar adentro es todo fondo abisal azul, y mirar a la
  costa desde el norte saca la cámara del bloque (se ven el borde y el
  vacío). Por eso va siempre del lado de la costa, mirando al norte-noroeste,
  alta (`dEje` 44 km, 58°), con la plataforma, las paredes y los dos cañones
  en el encuadre. El test comprueba que la cámara queda dentro del bloque.
- Los dos cañones, de la rejilla (lo más hondo de cada franja de 1 km):
  - el de **Avilés** baja de −1.100 m frente a Cudillero hacia el noroeste y
    luego al norte. Es el del gacetero de Marine Regions (MRGID 36126),
    junto a su eje;
  - el **de al lado**, al este, nace en un collado a −500 m y baja al norte.
  - Se juntan a −4.552 m (x −23, y 30,3).
  - La literatura (Gómez-Ballesteros et al. 2014) cita El Corbiro y La
    Gaviera al este del de Avilés, pero no se pueden ubicar aquí con
    seguridad: el segundo va sin nombre.
- `ocultar` (grabar-reel.mjs): etiquetas de la página que no salen en el
  reel. «Cañón de Avilés» de la página cae lejos del eje del gacetero; en el
  reel va como marca, en su sitio. `salida.sub: null`: el rótulo de salida
  sin etiqueta de los datos.
- 23,6 s de grabación, 24,6 s montados con el cierre nuevo. Al llenarse,
  la cámara se separa hasta ver los dos cañones: el agua sube por ellos y
  luego por la plataforma. Vídeo
  `assets/marketing/reels/datos/2026-12-20-vacia-asturias.mp4` (Issue #877).

### «Esvazie o mar» em Sesimbra: o canhão de Setúbal (2026-12-14)

- **Página** `/pt/esvazia-o-mar/sesimbra` (zona `setubal`): EMODnet +
  Copernicus DEM + DGT 2018, do Cabo Espichel a Tróia e mar adentro até ao
  fim do canhão (caja −10,05/−8,72 × 37,98/38,58; ×3 en vertical; 7 MB).
  Cifras de los datos: «Canhão de Setúbal» a −4.272 m (rótulo «mais de
  4.200 m»), cabeza del cañón a −349 m a ~10 km de la costa de Tróia; el eje
  pasa a ~17 km al sur de Sesimbra (−980 m). Región:
  `regiones/canhao-setubal.json`. Sesimbra y no Cascais: Cascais está sobre
  el cañón de Lisboa, no el de Setúbal.
- **Reel** (`setubal` en `ZONAS_REEL`, patrón ciudad-cañón): la cabecera está a
  25 km de Sesimbra y la plataforma de delante es lisa, así que el guion tiene
  tres opciones nuevas de `guionCiudadCanon` (sin ellas, igual que antes):
  `haciaInicio`/`rumboInicio`/`dSalida` (0-4 s mirando al sur, al cañón
  que aparece delante de la villa, subiendo más deprisa) y `centroFinal` (el
  punto mirado al final, fuera del eje: la bahía, la Arrábida, Setúbal y
  Tróia llenándose, `rumboFinal: -10`).
- **Reel v3** (14/12, Mikel: lo mismo que en la Nazaré): `trepar` también
  aquí. Entra en el eje a −1.000 m (x 25: 17 km de cañón en 6 s), trepa la
  pared de la cabeza hacia el este (de −346 m a la plataforma a −50 m en
  ~5 km; la pared no llega a la orilla: el test lo admite con
  `orilla: false`) y sale al cielo mirando a tierra desde el mar
  (`centroFinal [46,5, 2,6]`, `rumboFinal: -78`) con la cabeza y la costa en
  el encuadre. Etiqueta y rótulo del reel: «Praia do Carvalhal» (Grândola,
  38,3056 N −8,7805 O), la tierra más cercana a la cabeza según los datos
  (Sesimbra a 24 km, Cabo Espichel a 30, la punta de Tróia a 21): «Em frente
  à Praia do Carvalhal · mais de 300 m a menos de 10 km» (−300 m a 9,3 km;
  el test lo comprueba).
- Robot: zona `pt-setubal` (mercado `pt`, solo `vacia`, máscara en
  `mascaras/`). Borrador del 29/12 en Issue aparte (`soloManual`, cuenta `pt`).

## Egress de Supabase: nada lee el bucket sin copia (2026-12-14, aviso de restricción para el 21 dic)

Ciclo 3 dic - 3 ene, a los 11 días: 8,77 GB de "cached egress" (límite 5 GB
del plan gratis) y 3,81 GB de egress. Si sigue por encima, Supabase restringe
el proyecto (la API contesta 402 y la app se rompe). Medido en los
edge_logs de 24 h (`query_logs` del MCP de Supabase, solo lectura):

- **Functions de Cloudflare, ~65 %** (~1,3 GB/día sin comprimir): la Cache
  API es **por centro de datos**; ~55 centros (buscadores desde ORD, IAD,
  ATL, SEA...) volvían a bajar ENTERO cada fichero cuando caducaba su copia:
  `mar/celdas/*` (cada 6 h), `prevision/es.json` (0,56 MB cada 10-15 min),
  `atmosfera/pasado/<región>/<día>` (que ya no cambia, cada 15 min),
  `prevision/nz.json`. El `cf.cacheTtl` del fetch no sirve (supabase.co es
  otra zona de Cloudflare: su caché, que Supabase cobra).
- **Robots de Actions, ~27 %**: `prevision-precalculada.yml` (cada 30 min)
  bajaba en cada pasada `mar/spots.json` (3,4 MB), `mar/nz/spots.json`
  (1,7 MB), `atmosfera/todos.json` y `nz.json`.
- Sesiones de Claude en la nube (AWS/GCP, UA `node`), ~7 %; navegador directo
  al bucket, ~1,5 %.

Arreglo (sin coste, sin SQL):

- `leerConCache` en `functions/_lib/instantaneas.js`: la copia se guarda
  7 días (`RETENER_S`) con su ETag y su hora; pasada la frescura de siempre
  (`ttlEdge`) se pregunta con `If-None-Match` y, si no cambió, Supabase
  contesta **304 sin cuerpo** (0 bytes). Si Supabase falla o da 402, se sirve
  la copia (la edad máxima la siguen vigilando `comprobarEdad` y
  `MAX_EDAD_PRECALCULADA_MIN`). La usan `leerInstantanea` y
  `leerPrevisionPrecalculada`.
- **Segundo nivel global, Workers KV (`env.FUENTES_KV`, opcional)**: aun con
  304, cada centro tiene que bajar UNA vez cada versión nueva (~1.600 pares
  centro-celda al día solo en `mar/celdas/*`, ~450 MB/día). Con el binding, el
  primer centro que baja una versión la deja en KV y los demás la leen de ahí
  (gratis); solo se escribe en KV con un 200 (versión nueva, ~500/día como
  mucho, límite gratis 1.000). Sin el binding todo funciona igual. **Pendiente
  de Mikel**: Cloudflare → Storage & Databases → KV → crear `costaviva-fuentes`;
  Pages → costaviva → Settings → Bindings → KV namespace, nombre
  `FUENTES_KV`, en Production (y Preview); "Retry deployment".
- Pasados de MET de antes de ayer (`atmosfera/pasado/<r>/<día>-*`): frescura
  7 días (ya no cambian).
- `/fg/<ruta>` (`functions/fg/[[ruta]].js`): el navegador pide los ficheros
  del bucket a la propia web, que los sirve con `leerConCache`. En el código
  del navegador la URL del bucket solo está en `assets/js/fuentes-url.js`
  (`URL_FG`: `/fg/` en el navegador, el bucket en Node).
- Robots: `scripts/fuentes/cache-disco.mjs` (con `CV_CACHE_INSTANTANEAS`)
  guarda la copia en disco y revalida SIEMPRE (304); `actions/cache` la pasa
  de una pasada a otra en `prevision-precalculada.yml`. Otro robot que lea
  mucho del bucket: importa ese módulo y añade el mismo paso de caché.
- `test/egress-supabase.test.js` falla si el navegador vuelve a leer el
  bucket directamente o una Function lo lee sin `leerConCache`.

Sesiones de Claude: si ejecutas a mano scripts que leen instantáneas, pon
`CV_CACHE_INSTANTANEAS=/tmp/cv-cache` para no bajar lo mismo cada vez.

**Segundo paso (2026-12-17): celdas por punto y ficheros comprimidos.**
Medido 24 h tras el despliegue anterior (16-17 dic, sin KV): ~1,2 GB/día,
ya no por revalidar sino por versiones nuevas en ~55 centros:
`mar/celdas/*` 554 MB (1.691 pares centro-caja; 0,28 MB por lectura para
servir UNA celda a /meteo/marine de un punto, sobre todo buscadores en las
páginas de spots), `prevision/es.json` 231 MB y `prevision/nz.json` 71 MB
(cambian cada 30 min: el 304 no ayuda), robots de Actions ~160 MB
(`mar/spots.json`, `mar/nz/spots.json`, `atmosfera/todos.json`, `nz.json`).
Supabase cuenta el tamaño del objeto (los `content_length` del log son sin
comprimir aunque el fetch pida br), así que:

- `descargar-ibi.py` escribe además, por caja, `mar/celdas-i/<k>.json`
  (solo coordenadas, sin fecha: igual cada día, 304) y una celda por fichero
  `mar/punto/<lat>_<lon>.json` (nombre como lo escribe JS: `44`, no `44.0`,
  `num_js`). `celdaCercana` lee índice(s) + UNA celda (~6 KB comprimida)
  en vez de 1-4 cajas; sin índice o sin la celda, la caja como antes.
- `PREFIJOS_GZ` (`functions/_lib/instantaneas.js`): `subir-storage.mjs`
  (`subidas-gz.mjs`) sube también `<ruta>.gz` (gzip -9, application/gzip;
  `mar/punto/` SOLO en .gz) y `leerConCache(url, { gz: true })` lee el .gz,
  lo descomprime una vez (DecompressionStream, nativo) y guarda el texto en
  la copia y en KV; si el .gz no existe, el normal. `/fg/` sigue leyendo el
  normal. prevision/es.json: 564 KB -> 36 KB.
- Esperado sin KV: celdas ~30 MB/día (pares centro-celda x ~6 KB),
  previsiones ~25 MB, robots ~20 MB, resto ~60 MB: ~0,15 GB/día
  (~4,5 GB/mes, bajo los 5 GB). Con `FUENTES_KV`: ~0,05 GB/día.
- Un fichero grande nuevo que lean las Functions o los robots: añádelo a
  `PREFIJOS_GZ` (y súbelo con `subir-storage.mjs`). Lo vigila
  `test/egress-supabase.test.js`.

## Editar el JSON PIEZA de un Issue desde una sesión de Claude (2026-12-17)

Al guardar el cuerpo de un Issue desde una sesión en la nube (`gh api -X PATCH`),
si el JSON de `<!-- PIEZA … -->` va **compacto** (`"clave":"valor"`), en el
Issue aparece un "`` " colado al principio de `publicUrl` y tras la primera
palabra de `captionInstagram` (pasó en #873, #905 y #889). Con separadores
con espacio (`json.dumps(p, ensure_ascii=False)`, es decir `"clave": "valor"`)
se guarda limpio. Después de editar, vuelve a leer el Issue y comprueba que
el JSON PIEZA no tiene ningún `` ` ``. Los robots de Actions no están afectados.

## Ola que rompe: modelo físico para cualquier punto de la costa (2027-01-01, etapa 1)

Mikel: «el objetivo único es que el algoritmo fuera capaz de acertar, solamente
con boyas, modelos, corrientes, etc., la ola que hay en cada punto de la costa.
Las cámaras deberían ser un double check… y todo sin intervención humana».
Primera etapa de tres (2: bucle autónomo de discrepancias y cierre
bidireccional costa↔boyas; 3: validador con avisos como indicios, «Estoy
aquí» y previsión por plazo).

- **Modelo** (`functions/_lib/ola-rompiente.js`, puro, sin IA): exposición
  del punto (36 rumbos, `exposicion-costa-datos.js`) × reparto direccional del
  oleaje y refracción → Komar-Gaughan (rotura desde aguas profundas, el periodo
  cuenta) → saturación por el fondo `Hsat·tanh(K·Hb/Hsat)`, `Hsat = 0,78·(hb +
  marea)`. Parámetros por tramo (cámara) `K`, `hb`, `sigma`, `fiabilidad` y
  `usar`; los puntos sin cámara usan los globales y su propia exposición.
- **Exposición** (`scripts/oleaje-reglas/exposicion.mjs`, GEBCO_2026 por
  OPeNDAP, público y sin clave): para cada spot y cámara, rayos cada 10° hasta
  25 km; «abertura» = cuánto mar hay antes de tocar tierra. Se regenera a mano
  al añadir spots (~3 min). Resolución ~460 m: un espigón o un cabo pequeño
  (Urgull en la Zurriola) no se ven; lo corrige el `K`/`hb` del tramo.
- **Robot** `aprender-ola-rompiente.yml` (domingo 04:17 UTC y a mano; sin IA;
  ~6 min de Actions a la semana, gratis en repo público; respeta
  `AUTOMATION_PAUSED` y se salta Dependabot): `scripts/oleaje-reglas/aprender.mjs`
  junta espuma.jsonl + etiquetas de Claude + de Supabase (Mikel ×5, «Ola real
  que veo» ×3; sin la clave no reescribe nada), ajusta por rejilla con pérdida
  robusta |log| y atracción al global, mide fuera de muestra (validación
  cruzada por días; «sin su cámara» = el tramo no aprende de su cámara) y
  escribe `datos-robots/oleaje-reglas/BENCHMARK.md`,
  `historial-benchmark.jsonl` y `functions/_lib/ola-rompiente-datos.js`.
  Guarda de seguridad (no de valor): si el error fuera de muestra de hoy es
  > 10 % peor que el de la última pasada que subió parámetros
  (`historial-benchmark.jsonl`), se quedan los vigentes. Pérdida con bandas:
  una etiqueta «más de 3 m» no castiga lo que pasa de 3 m (su centro, 3,5 m,
  no es un techo) y «menos de 0,5 m» lo que queda por debajo.
- **/prevision**: física en los spots SIN cámara (`orillaEstimada: true`,
  antes enseñaban el mar abierto como si rompiera eso; desde la etapa 2
  también bahías y puertos) y en los de cámara cuyo tramo gana en el
  benchmark (`usar: "fisico"`).
  Bloque: `fuenteOrilla: "fisica"`, `orillaBanda` (log-normal, se abre
  0,004/h con el plazo) y `fiabilidad` (% de aciertos ±0,5 m fuera de
  muestra por tamaño de mar). La app dice «🏖 orilla estimada» y
  «fiabilidad N %». Las lecturas de cámara en vivo siguen mandando (etapa 2
  las convierte en el contraste).
- **Benchmark** (verdad = etiquetas): MAE 0,29 m frente a 1,19 m del modelo
  tal cual (lo que enseñan las apps) y 1,54 m de la boya; «sin su cámara»
  0,46 m. Tabla completa en BENCHMARK.md.
- **Cuadro de mando** (los escribe el robot cada domingo, desde el primer día
  con datos): `fiabilidad-diaria.json` (% de estimaciones con error ≤ 0,5 m
  ese día, nuestra fuera de muestra y la tradicional = Hs del modelo; ventana
  de 7 días con < 5 puntos; objetivo 90 %) y `tamano-diario.json` (variables
  de `VARIABLES_MODELO`, fuentes vivas ese día, puntos cubiertos,
  observaciones acumuladas, parámetros aprendidos y `reglas_fijas`, que se
  detectan en el código con `scripts/oleaje-reglas/tamano.mjs` REGLAS_FIJAS:
  al quitar una regla, baja sola; objetivo 0; y señales de aprendizaje:
  `correcciones_aplicadas`/`_descartadas` (pasadas del robot que subieron o
  no parámetros), `error_medio_m` y `acierto_temporal_pct` (±0,5 m con ≥ 3 m
  fuera), fuera de muestra; `discrepancias_*` y `cierre_pct` quedan en null
  hasta la etapa 2). La fiabilidad de un tramo en
  la app necesita ≥ 10 puntos de ese tamaño de mar; si no, la del global.
- **Marco del algoritmo** (`functions/_lib/algoritmo/modulos.js`): el dueño
  del algoritmo lleva olas, viento, corrientes, marea, temperatura, turbidez
  e índice de pesca. Cada variable es un módulo con el mismo contrato
  (`variables`, `predecir` = pata A de fuera a la costa, `invertir` = pata B
  de la costa a fuera, `verdad`, `benchmark`, `aprendizaje`) sobre un estado
  compartido por punto y hora (`estadoPunto`: mar, marea, viento, corriente,
  agua, río). `RESIDUOS_CRUZADOS` lista los contrastes entre variables que se
  medirán al enchufar cada módulo. Hoy solo está `ola_rompiente`; su
  `invertir` (bisección) es la base del cierre bidireccional de la etapa 2.
- **Comité de módulos** (`resolverDesacuerdo` en el mismo fichero): si un
  residuo cruzado pasa de la incertidumbre, los módulos implicados proponen
  hipótesis (qué entrada, parámetro o fuente falla) y se prueban fuera de
  muestra. Acuerdo = la que no empeora a ninguno y mejora la suma; se aplica
  como campeón/aspirante. Sin acuerdo, el caso va a
  `datos-robots/algoritmo/desacuerdos.json` (`{fecha, modulos, tema, nivel:
  "módulos"|"vicepresidente"|"comité", acuerdo, estado}`) con el nivel
  siguiente. Con un solo módulo aún no hay casos (fichero `[]`).
- Test: `test/ola-rompiente.test.js`.

## Ola que rompe, etapa 2: cierre bidireccional y bucle autónomo (2027-01-01)

Mikel: «ambas dos patas (costa y boyas) deben atacarse mutuamente… una
propiedad conmutativa»; «no quiero reglas sino secuencias lógicas»; «la visión
de la ola debe ser un double check»; «quita todas las reglas fijas».

- **Cierre** (`scripts/oleaje-reglas/cierre.mjs`, sin IA): por cada
  observación de la orilla, pata A (la física predice la orilla) y pata B
  (`MODULO_OLA.invertir`: qué Hs de fuera haría falta para ver lo visto).
  Cierra si A→B→A vuelve a lo medido fuera (boya y modelo) y B→A→B a lo visto,
  dentro de su incertidumbre (`SIGMA_OBS`, `SIGMA_FUERA`, sigma del tramo;
  la de B se divide por la elasticidad orilla/fuera). Si no cierra, se
  comparan hipótesis por inconsistencia total (suma de z²) + coste previo
  (`PREVIO`): modelo de fuera, boya, observación (barata para una cámara,
  cara para una etiqueta de Mikel), parámetro del tramo en ese sector (solo si
  el error se repite con el mismo signo ≥ 70 % en ≥ 8 casos) o el fondo.
  «Explicada» si gana con margen; si no, «abierta». Traza en palabras
  (`traza`) en `datos-robots/oleaje-reglas/razonamiento.jsonl` (14 días; solo
  números y cámaras) y en RESUMEN.md.
- **Corrección autónoma**: factor por tramo y sector de dirección
  (`correccionesSector`), encogido hacia 1 con n/(n+10), acotado 0,6–1,6 y
  aceptado solo si mejora en las dos mitades de días (pares/impares). Va en
  `tramos[c].sectores` de `ola-rompiente-datos.js` (multiplica K). Con las
  correcciones se vuelve a decidir `usar` (física o coeficiente) y la
  fiabilidad de cada tramo.
- **Comité**: cámaras cuyas lecturas no cierran y apuntan a la imagen (≥ 50 %
  de ≥ 8) → `resolverDesacuerdo` entre «vision» y «ola_rompiente»; sin
  hipótesis que se pueda probar aquí, escala a «vicepresidente» en
  `datos-robots/algoritmo/desacuerdos.json`.
- **Cámara = contraste**: en los bloques con física, la lectura de la cámara
  ya NO sustituye a la orilla (`oleaje-camaras.js`): queda en
  `contrasteCamara {visto, previsto, dentroDeBanda, pocoSegura}` y entra en
  el cierre. Los cocientes 0,25–3 y 0,6–1,6 solo actúan en el camino del
  coeficiente.
- **Reglas fijas quitadas del camino de la física**: abrigo escrito a mano
  (bahías y puertos van con la exposición de GEBCO: Pasaia, Hondarribia,
  Getaria…), cocientes de cámara (contraste), techos y guardas del
  coeficiente de costa (solo los recorre un tramo con `usar: "coef"`).
  `reglas_fijas` de tamano-diario.json cuenta las que siguen en el código Y
  en el camino de algún spot (`reglasFijasVigentes`, `camino: "coef"`); el
  estrechado del rango a 0,3 m es presentación (el centro no cambia; la
  incertidumbre va en `orillaBanda`) y no cuenta. Cámaras sin tramo (pocas
  etiquetas) usan la física global.
- `fiabilidad-diaria.json`: ventana de 7 días si el día tiene < 20 puntos.
- Meteoalarm (aviso costero Severe el 1/1 en Gipuzkoa, Bizkaia y Cantabria)
  entrará en la etapa 3 como indicio, nunca como regla.

## Ola que rompe, etapa 3: indicios, previsión por plazo y «Estoy aquí» (2027-01-01)

- **Indicios** (`functions/_lib/indicios-costa.js`, puro): avisos costeros
  oficiales de Meteoalarm (EUMETNET con AEMET e IPMA; Atom público sin clave,
  atribución obligatoria `ATRIBUCION_METEOALARM`). `aviso-temporal.yml` los
  deja cada 3 h en fuentes-gratuitas `avisos/costeros.json`
  (`scripts/oleaje-reglas/indicios.mjs`, paso con `continue-on-error`).
  `/prevision` pone `indicioAviso {zona, nivel, z, sospecha}` en cada bloque:
  verosimilitud log-normal de nuestro mar de fuera con ese nivel de aviso
  (`PRIOR_AVISO`, punto de partida que se re-estimará con el histórico). Un
  indicio **nunca cambia la ola**: si no cuadra (|z| > 2), baja la fiabilidad
  y lo marca para el cierre. El 1/1 hubo aviso costero Severe en Gipuzkoa,
  Bizkaia y Cantabria: con 4,3–4,7 m fuera cuadra (no es sospecha).
- **Vecinos**: los bloques con física ya no se recortan por la regla de
  vecinos (su coherencia sale de la exposición y del cierre); sí sirven de
  vecino. `recorte_vecinos` cuenta como regla fija del camino del coeficiente.
- **Previsión por plazo**: el archivo diario de `pronosticos/` guarda desde el
  1/1 también `hs`, `periodo` y `dir` previstos; `puntuarPrevision`
  (modelo.mjs) cruza cada etiqueta con lo que se dijo a +6/+24/+48/+72 h:
  modelo tal cual, coeficiente de antes y física. Tabla en BENCHMARK.md y en
  `historial-benchmark.jsonl` (`prevision`); se llena sola con los días.
- **«📍 Estoy aquí»** (`assets/js/estoy-aqui.js`, botón en «¿Salgo?», también
  `/?aqui`): GPS (o lo escrito: spots, pueblos de costa y, si no,
  `/geocodificar?q=`) → el punto de costa más cercano de /prevision, su ficha
  y una línea que explica cuánto mar llega a la orilla, si es estimación y si
  hay aviso. La posición se redondea a ~100 m y no sale del móvil ni se
  guarda. Plan: el de la ficha del spot (plan.js); ola y marea, para todos.

## Módulo del viento: benchmark contra las boyas (2027-01-01, CAD)

- **Módulo** `functions/_lib/algoritmo/viento.js` (puro, en `MODULOS` de
  `modulos.js`): viento a ras de mar = `max(0, a + b·v_MET)·f(sector)`;
  recta por boya encogida hacia la global n/(n+300), factor por sector de 45°
  encogido hacia 1 n/(n+60), acotado 0,6-1,6; sin boya, la global. `invertir`
  = qué viento del modelo haría falta para lo medido.
- **Verdad**: anemómetros de las boyas de Puertos del Estado (marca 1) con la
  misma lectura de `comparar-boyas.mjs` (`observaciones`, ahora exportada).
  Uso interno: en el repo solo errores agregados y parámetros
  (`test/viento-modulo.test.js` lo comprueba).
- **Robot**: paso «Módulo del viento (domingos)» del job `comparativa` de
  `fuentes-gratuitas.yml` (o a mano con `parte=comparativa`;
  `continue-on-error`). `scripts/viento/benchmark.mjs` usa los pronósticos
  de MET archivados (`datos-robots/fuentes/pronosticos/`) y escribe en
  `datos-robots/viento/`: `BENCHMARK.md`, `fiabilidad-diaria.json` (mismo
  formato que la ola; acierto = error ≤ 2 m/s; cada día predicho con lo
  aprendido hasta D−2), `historial-benchmark.jsonl` y `parametros.json`
  (campeón; el aspirante se entrena sin los últimos 7 días y solo entra si no
  es peor en ellos; `anterior` = vuelta atrás).
- **Todo a 10 m** (desde el 2/1): la medida de la boya (~3 m) se sube a 10 m
  con el perfil logarítmico (`FACTOR_ALTURA_3M`) antes de aprender y medir,
  para compararse con lo que dan todas las previsiones y que el índice lea lo
  mismo. Primera pasada (16 boyas, 35 días fuera de muestra): **76 % frente a
  64 %** de MET Norway tal cual junto a una boya (MAE 1,43 frente a 1,81
  m/s); sin su boya 67 %. (La cifra del 1/1, 80 % frente a 59 %, comparaba a
  3 m: regalaba la corrección de altura.)
- **En /prevision** (`procesarSpot`, solo `SLUGS_ES`: España y Portugal):
  `bloque.viento` = corregido (km/h), `vientoModelo` = MET tal cual,
  `fiabilidadViento` (% ±2 m/s) y `vientoBoya` si se usan los parámetros de
  una boya (spot a ≤ `RADIO_BOYA_KM` = 10 km y ≥ 500 pares; con la boya
  vecina a 57 km o más ya acierta menos que la recta global). Si no, la
  recta global y la fiabilidad «sin su boya». Sin `viento-datos.js`, MET tal
  cual. Rachas, sin tocar. La tarjeta «¿Salgo?» dice «fiabilidad N %» bajo
  el viento (misma clave i18n que la ola). NZ y Florida, MET tal cual.
- `functions/_lib/viento-datos.js` lo escribe el robot (campeón +
  fiabilidad) en un commit aparte SIN `[skip ci]` (tiene que desplegar).
- Inventario de módulos: `datos-robots/algoritmo/MODULOS.md`; diseño de la
  capa de integración: `datos-robots/algoritmo/INTEGRACION.md`.

## Ola que rompe: acierto a ±0,3 m, ruido de la verdad y «lo que ves en Windy» (2027-01-01)

- **±0,3 m** (Mikel: «0,3 es suficiente») al lado de ±0,5 m en todo:
  `metricas` (`ok03`), tablas de BENCHMARK.md (cada celda: error · sesgo ·
  % ≤ 0,5 m · % ≤ 0,3 m), previsión por plazo, `fiabilidad-diaria.json`
  (`fiabilidad_03`, `fiabilidad_tradicional_03`, misma ventana de 7 días) y
  RESUMEN.md. `MARGEN_ESTRICTO_M` en modelo.mjs.
- **Ruido de la verdad** (`ruidoVerdad`): pares de medidas de la misma cámara
  con ≤ 1 h entre ellas (cámara-cámara separadas ≥ 10 min, cámara-etiqueta,
  etiquetas de origen distinto). Una lectura que repite exactamente la
  anterior no cuenta (Riverton repetía la cifra horas). Tabla en BENCHMARK.md:
  ningún modelo puede coincidir con la verdad más que ella consigo misma.
- **Modelos de Windy/Windguru como indicio**: `modelos-externos.yml` (diario,
  sin IA ni clave) guarda la Hs de NOAA WaveWatch III («GFS Wave») por el
  ERDDAP de PacIOOS en la celda de mar de cada cámara y su previsión a 72 h
  (`scripts/modelos-externos/ww3.mjs` → `datos-robots/modelos-externos/`).
  Columna «Lo que ves en Windy/Windguru» en BENCHMARK.md y su previsión por
  plazo. Nunca entra en la física. Open-Meteo, nunca; ECMWF WAM y DWD
  EWAM/GWAM (CC BY 4.0) pendientes de un lector de GRIB2. Licencias:
  `datos-robots/fuentes/LICENCIAS.md` (registro: fuente nueva = fila nueva).

## Módulo de la temperatura del agua: benchmark contra las boyas (2027-01-01, CAD)

- `functions/_lib/algoritmo/agua.js` (puro, en `MODULOS`): IBI + sesgo por
  boya (últimos 10 días encogido hacia todo el archivo de la boya con
  n/(n+50), y este hacia el global con n/(n+100)); sin boya, el global.
- `scripts/agua/benchmark.mjs`, mismo paso de los domingos que el viento
  (job `comparativa` de `fuentes-gratuitas.yml`): verdad = WaterTemp de las
  boyas (marca 1, uso interno), previsión = la `sst` de IBI archivada por la
  comparativa. Escribe `datos-robots/agua/` (BENCHMARK.md,
  fiabilidad-diaria.json con acierto = ±0,5 °C, historial, parametros.json
  con campeón/aspirante y `anterior`). La app aún no lo usa.
- Primera pasada (26 boyas, 35 días fuera de muestra): **72 % frente a 59 %**
  de IBI tal cual (MAE 0,40 frente a 0,56 °C); **sin su boya 56 %, peor que
  IBI**: el sesgo es de cada sitio, no se traslada a la costa sin boya.

## Encuadres que no se reconocen con temporal (2027-01-01, Mikel: «he visto las olas de Donostia en nuestras cámaras y la app dice 4,5 metros. No creo que es así»)

Mikel, mirando la cámara: «rompe entre 1 y 2» (4,3-4,4 m fuera, boya Pasaia
II 4,05-4,39 m del 311°). /prevision daba 4,34 m en la orilla de Donostia.

**Por qué el robot no lo veía (causa raíz, todas las cámaras):**
- La huella del encuadre (`huella()` en `espuma.mjs`) es la mitad INFERIOR
  del fotograma, que en casi todas las cámaras es MAR. Con temporal el mar se
  vuelve blanco y la huella deja de parecerse a la referencia (dibujada con mar
  tranquilo y sol): justo con mar grande salía `otro_encuadre`. Además las
  sombras del sol en la referencia (Mutriku) la hacían fallar con nublado.
- Las rondas de la Diputación cambiaron: Donostia pasa por ~8 planos cada
  ~5 min (la referencia `playa` ya no existe; `principal` sale con otro zoom);
  el dique de Mutriku llega ahora a x≈0,72 (el ROI antiguo caería en su muro);
  Orio repite el monte con varios zooms; Sopela alterna un plano cerrado. El
  robot miraba 6 segmentos (~2 min): a Donostia no le daba la vuelta.
- Donostia: `otro_encuadre` en 305 de 324 lecturas desde el 10/12 (85 % desde
  octubre); sus 18 «ok» eran del plano `principal` entre las 12 y las 14 UTC
  con sol (el de la referencia). Sin lectura, el coeficiente de costa de mar
  grande (5 etiquetas, 0,179) queda «fuera de calibración» (N_MIN 10) y, sin
  techo (`CAMARAS_SIN_TECHO`), se enseñaba el mar abierto.
- Con el plano bien reconocido la espuma tampoco servía: el umbral de espuma es
  RELATIVO al recorte (mediana o cuartil bajo + margen) y con la zona entera
  blanca contaba 0,001-0,04, o sea «ola pequeña».

**Qué se cambió (sin IA):**
- `zonaHuella` por encuadre (`espuma.mjs`, `huellaEncuadre`): la huella solo
  mira lo que no cambia con el mar (monte, edificios, dique, horizonte), en una
  rejilla de 64×36, con su propio umbral `similitudMinima`; `elegirEncuadre`
  elige el que más supera su umbral (con el mismo umbral para todos es la regla
  de antes). Sin `zonaHuella`, la huella de siempre: las demás cámaras igual.
  La zona nunca puede pisar el ROI (test).
- Encuadres nuevos, con referencia del 1/1/2027 11:40-12:06 UTC:
  `donostia/kiosko` (hacia Ulia con el acristalado; 0,99 entre sus
  fotogramas, 0,70 el siguiente plano; umbral 0,95), `mutriku/paseo` (0,93),
  `orio/monte` (0,97: solo el zoom de la referencia), `sopelana/cerrado`
  (0,9). Calibración propia por encuadre: empiezan con las muestras automáticas
  y las etiquetas.
- Donostia mira hasta 16 segmentos (`intentos`, ~5,5 min) y para en cuanto
  mide un plano (`bastaUnEncuadre`); `espuma-camaras.yml` pasa a 15 min de
  tiempo máximo (con luz tardaba ~2 min).
- Estado `saturada` (`medirEspuma(..., { guardaSaturada })`, solo cámaras de
  España con encuadre fijo; nunca la zona dinámica ni Bakio, que tiene la imagen
  velada y su referencia ya saldría saturada): ≥ 85 % del recorte claro y sin
  color, con textura (desviación ≥ 0,06, no es niebla) y menos de un 20 % de
  espuma contada. No da altura (el spot sigue con el coeficiente de costa) y no
  calibra la escala de espuma.
- Las etiquetas de Claude de fotogramas `saturada` cuentan para el
  **coeficiente de costa** (`etiquetasClaudeSoloCoefCosta` en
  `calibracion.mjs`, las usa `escribirCalibracion`): la banda que se ve en la
  orilla vale aunque la espuma no. Es la etiqueta de mar grande que le faltaba
  a la guarda de calibración. Primeras: Donostia `kiosko` del 1/1, banda 1-2
  (lo que vio Mikel), en `etiquetas-claude.jsonl`.
- No se puso techo a Donostia (Mikel: «no creo que la solución sea poner un
  tope sino medirlo bien»): se mide y se etiqueta.
- Vigía `vigia-encuadre-camaras.yml` (diario 16:41 UTC, sin IA ni secretos,
  `scripts/oleaje-camaras/vigia-encuadre.mjs`): cámara con más de un 80 %
  `otro_encuadre`/`dudosa` en 48 h (mínimo 12 lecturas), o sin ninguna lectura
  mientras las demás sí tienen → Issue «Cámaras de oleaje sin encuadre» (email a
  Mikel), comentario diario, se cierra solo. El primer día habría avisado de
  Donostia, Mutriku, Getaria (stream con 404 desde el 28/12), Mundaka (la foto
  de KOSTASystem está parada desde el 25/10: `imagen_vieja`) y Napier.
- Tests: `test/oleaje-camaras-encuadre.test.js` (con fotogramas reales del
  temporal en `test/fixtures/oleaje-camaras/*.rgb.gz`, RGB 320×180 en gzip
  porque CI no tiene ffmpeg).

**Sin arreglar (mirado el 1/1):** Zumaia barre sin repetir plano (la
referencia `a` ya no sale; con temporal todo el plano es espuma); Deba
cambia entre planos que la huella apenas separa (53 % «ok»); Berria (zona
dinámica) falla cuando el zoom no deja orilla; Castro sale `dudosa` con
nublado porque el agua gris de la bahía es clara y uniforme como una niebla
(regla de `FRACCION_BRILLANTE_DUDOSA`); Getaria y Mundaka, caídas. Para añadir
un plano: fotogramas de la ronda cada ~20 s durante ~5 min, elegir uno
repetible, referencia + `zonaHuella` sin mar + `similitudMinima` por encima
del siguiente plano.

## Guarda de calibración de la orilla (2026-12-19, temporal del 19/12)

/prevision daba en Donostia «0,5–0,6 m en la orilla» con 3–3,5 m y 13 s
fuera: el coeficiente de mar grande de Zurriola salía de 5 etiquetas y la
cámara estaba en otro encuadre. Regla (`coefCostaDe` en
`functions/_lib/coef-costa.js`, igual para todas las cámaras y vecinas):
el tamaño de mar de ahora necesita `N_MIN_CALIBRACION` (10) etiquetas en esa
cámara; el sub-bin de periodo solo se usa con 10 o más (si no, el del
tamaño); y si el modelo trae `hsMax` por tamaño (lo guarda
`aprenderCoefCosta` desde hoy), el mar no puede pasar de hsMax × 1,2. Si no
se cumple, `fiable: false`: /prevision usa el camino de los spots sin cámara
(mar abierto o abrigo estático, también para la mar de fondo) y marca el
bloque `orillaFiable: false, motivoOrilla: "fuera_de_calibracion"`; no se le
aplica la corrección por cámara ni el recorte por vecinos; la tabla del
navegador (`tablaOrillaSpot`) deja `null` en esos huecos. El panel y la
tarjeta de /empieza enseñan el mar abierto y «Con este mar, la orilla puede
ser mucho mayor: no tenemos datos fiables». Nunca bajar el mínimo para
«recuperar» una orilla pequeña: se arregla etiquetando fotos de mar grande.
Desde el 2026-12-23, con techo (sección siguiente).

## Índice de mar 0-100 y techo de la orilla (2026-12-23, Mikel: «Si. 80 o más»)

Comparado con el temporal del 20/12 y días normales (Bakio 7,5 m y 57 km/h
daba «agitado 76», casi como un día de 2 m): nuevo índice, más alto = MEJOR.

- **Fórmula, una sola copia**: `assets/js/indice-mar.js` (script clásico,
  `window.IndiceMar`; los módulos lo importan por efecto, como
  nivel-indice.js). La usan `index.html` (mapa y ficha), `assets/js/tabla.js`,
  `assets/js/hoy-zona.js` y `functions/_lib/mar-bueno.js`. Test:
  `test/indice-mar.test.js`. `nota = 100 × fOla × fViento`: fOla = 1 hasta
  0,5 m de ola efectiva y 0 a 4 m (lineal); ola efectiva = ola × √(T/10) con
  T > 10 s, T = periodo de pico de la mar de fondo si esa mar de fondo es al
  menos la mitad de la ola (si no, el de la ola). fViento = 1 hasta 10 km/h y
  0 a 50 km/h; el viento contra la ola cuenta hasta ×1,2 ((1 − cos Δ)/2).
  Ola de la orilla solo con `orillaFiable`; si no, la de mar abierto.
- **Niveles** (`nivel-indice.js`, `CORTES_MAR` [20, 50, 80]): 80-100
  perfecta (verde), 50-79 con ojo (amarillo), 20-49 mala (coral), 0-19 no
  salgas (violeta, `--nota-nosalgas`, nivel `nosalgas`). Leyenda del mapa
  con 4 filas; la tabla, escala `semaforo4` (4 colores, `--nosalgas-fondo`).
- **Aviso de mar bueno**: 2 bloques de día seguidos con índice ≥ 80
  (`UMBRAL_INDICE_MAR`, elección de Mikel).
- **Techo de la orilla** (`techoOrillaSpot`/`tablaOrillaSpot().techo` en
  `coef-costa.js`): fuera de calibración, la orilla no pasa de mar abierto ×
  el coeficiente de mar MEDIANO de la cámara (sin partir por periodo). El
  bloque sigue `orillaFiable: false` y lleva `orillaTecho: true, coefTecho`;
  la ficha dice «~2,7 m en la orilla (estimación, fuera de calibración) · mar
  abierto 7,3–7,6 m». El índice usa el mar abierto, y la regla de vecinos y
  la corrección por cámara no lo tocan (se saltan `orillaFiable: false`).
  **Donostia (y Pasaia, con su cámara) se quedan como estaban**:
  `CAMARAS_SIN_TECHO`.
  2027-01-01: tampoco se le pone techo con el temporal del 1/1 (4,34 m en la
  orilla; Mikel: «no creo que la solución sea poner un tope sino medirlo
  bien»): se arregló el reconocimiento de encuadres y se etiqueta el mar grande
  (sección «Encuadres que no se reconocen con temporal»).
- Casos de regresión (tests): Bakio 20/12 índice 0 y orilla ~2,7 m;
  Plentzia ~2,5; Castro ~1,1; Donostia sin cambios; Sopelana 0,6 m y 7 km/h
  → más de 90; A Coruña 17/12 (2,2 m, 28 km/h contra la ola) → ~18.
- Nunca Open-Meteo: los datos son los de /prevision (Copernicus + MET Norway).

## Música con ACE-Step: una pista propia por reel (2026-12-23; estilo B desde el 2026-12-24)

**B suave (2026-12-24, Mikel sobre la B en la lubina y el agua turbia: «muy
estridente»)**: ánimo `suave` de `ace.py` con caption propio («gentle
cinematic instrumental, warm soft strings and piano, light acoustic guitar,
subtle soft percussion… no brass, no cymbals, no synthesizer, 90 bpm») y
−18 LUFS con pico −2 dBFS (`VOLUMEN`). Con `musica-reel.yml` (ánimo
`suave`) se sacan 3 pistas por reel (id con sufijo -s1/-s2/-s3, otra semilla)
y se elige la de menos agudos por encima de 4 kHz y sin saltos de volumen;
se pone en el MP4 con `-c:v copy` (vídeo igual). Así van #1058 (lubina,
-s3), #1074 (agua turbia, -s3) y #1070 (Rías Baixas, -s1).

Cada reel con música lleva su **propia** pista instrumental, generada en local
con **ACE-Step 1.5** (github.com/ACE-Step/ACE-Step-1.5, licencia **MIT**; la
ficha del modelo en Hugging Face dice que lo generado se puede usar
comercialmente; en la UE lo generado por una máquina no tiene autor, así que
no hay derechos de nadie). Corre en la CPU del runner: sin API de pago.

- **Dónde:** `scripts/marketing/musica-ace/` (`ace.py` caption, semilla,
  registro y posproceso; `ejecutar_ace.py` corre dentro del entorno de
  ACE-Step; `aviso.mjs` el aviso del texto). Lo llama `musica.guardar(...,
  reel=, animo=, cierre=)` de `reels-datos/musica.py`: video.py (todos los
  formatos de datos), `vacia-el-mar/montar-reel.mjs`, `montarVideo` de
  `reel-comun.mjs` (reel del acierto) y `reel-especie-es/sargo.py` /
  `reel-especie-nz/kahawai.py`. Los reels ya publicados no se tocan.
- **Caption: estilo suave** (Mikel, 2026-12-24: la pista 1 sonaba «metálica,
  artificial» y la B, cinematográfica con metales, «muy estridente»):
  «gentle cinematic instrumental, warm soft strings and piano, light acoustic
  guitar, subtle soft percussion, calm and evocative, mellow, no brass, no
  cymbals, no synthesizer, 90 bpm, major key» + «no vocals», con un retoque
  suave por ánimo: `base` (90 bpm), `vacia` («slowly evolving, sense of
  wonder», 90), `temporal` («a little more movement, steady soft pulse»,
  100). **Nunca** nombres de artistas, canciones ni «al estilo de» nadie;
  siempre instrumental. A mano se puede probar otro caption (`ACE_CAPTION`,
  `ACE_BPM`; inputs `caption`, `bpm` e `intentos` de musica-reel.yml).
- **Un reel ya montado, en Actions:** `.github/workflows/musica-reel.yml` (a
  mano: reel, segundos, ánimo, cierre) deja la pista como artefacto; luego
  se remezcla con `montar-reel-pesca.mjs … --musica pista.wav` sin regrabar.
  En la sesión de Claude ACE-Step se queda sin memoria (~14,5 GB en el VAE).
- **Una pista distinta por reel:** semilla = hash(id del reel + intento);
  `datos-robots/marketing/musica-usada.json` (reel, semilla, caption, ánimo,
  duración, fecha; sin datos personales) impide repetir semilla + caption: un
  reel que se vuelve a montar saca otra pista. Los ensayos apuntan aparte.
- **Sonido:** recorte a la duración del reel, −18 LUFS con pico a −2 dBFS (desde el 24/12, «muy estridente»; antes −16 y −1)
  (la sintetizada queda entre −15 y −19 LUFS) y fundido bajo la tarjeta de
  cierre.
- **El modelo de lenguaje (5Hz LM) siempre apagado** (`thinking` y CoT en
  false; ni se descarga): en CPU se va a 15 GB y revienta. Solo DiT turbo,
  VAE y Qwen3-Embedding (~6 GB). `ACESTEP_VAE_DECODE_CHUNK_SIZE=32` (si no,
  el VAE también revienta). ~70 s por pista de 20 s en 4 CPU.
- **Respaldo:** sin `ACE_STEP_DIR`, con `MUSICA_ACE=0` o si ACE-Step falla,
  sale la sintetizada de musica.py de siempre y se avisa (`::warning::`).
- **Aviso en el texto:** solo si la pista salió de ACE-Step, línea final
  discreta «Música generada con IA (ACE-Step)» (en: «Music generated with AI
  (ACE-Step)»; pt: «Música gerada com IA (ACE-Step)»), dejando 240
  caracteres de margen para lo que se añade al publicar (≤ 2.200 UTF-16).
- **Actions:** `.github/actions/ace-step` (commit de ACE-Step y revisión de
  Hugging Face fijos, torch 2.10.0 CPU, modelos en `actions/cache`) en el
  `borrador` de `reels-datos-robot.yml`, en un solo ensayo de PR (`sst-es`)
  y en `robot-reel-instagram.yml` solo para el acierto. Nunca falla el job:
  si no se instala, la sintetizada. ~4-5 min de instalación (1-2 más sin
  caché) + ~1,5 min por pista.
- **En local:** clon de ACE-Step con `.venv` (torch CPU, requirements sin
  torch/triton/flash-attn, `uv pip install --no-deps -e .`) y
  `ACE_STEP_DIR=<clon> python3 scripts/marketing/reels-datos/musica.py
  m.wav 20 0 --reel prueba --animo temporal`.
- Pruebas: `test/musica_ace_test.py` y `test/musica-ace.test.js` (sin modelo).

## «¿Me la puedo quedar?» tras la foto (2027-01-03, Mikel: «Sí, hazlo»)

Tras «Identificar con una foto» (Premium, la misma y única llamada de IA de
`functions/identificar-captura.js`), el formulario de captura de
`diario.html` enseña la tarjeta `#meLoQuedo`: especie + talla (la de la foto
con su `margen_cm`, o la que escriba el usuario) + talla mínima de la zona
(`especies.json → talla_minima` con `tallasParaRegion`, Euskadi incluido) +
veda del mes de la salida (`vedaActiva`). Lógica pura en
`assets/js/me-lo-quedo.js` (`normaDe`, `decidir`, `finVeda`, `margenFoto`);
test `test/me-lo-quedo.test.js` y `test/navegador/me-lo-quedo.test.mjs`.

- Estados: `quedar` ✅, `devolver` ↩️, `comprobar` (el límite cae dentro de
  talla ± margen de la foto: «compruébalo con la regla», nunca ✅), `veda` ⛔
  (con «hasta el DD/MM» o sin fecha si es todo el año), `sin_minima` y
  `sin_talla`. Sin margen de la foto se supone un 10 % (mínimo 2 cm).
- Nunca se inventa un límite: sin cifra para la zona (Nueva Zelanda, especies
  sin dato) dice «Sin talla mínima registrada». Siempre con «Orientativo:
  revisa la normativa de tu zona» y el enlace a la norma.
- Con la tarjeta visible no se repite el aviso rojo de talla mínima.

## Recuentos de usuarios fuera del repo público (2027-01-01, Mikel, a propuesta del CTO)

El repo, sus Issues, los logs de Actions y **sus artefactos** (los descarga
cualquiera con cuenta de GitHub) son públicos. Ningún robot publica cuántos
usuarios, perfiles, altas, activos o suscriptores hay, ni lo que lo deja
deducir (cuántas personas usan una función, porcentajes sobre usuarios).

- `robot-patrones-uso.yml`: `agregar.mjs` escribe en `$RUNNER_TEMP`; se guarda
  en `Mikel1972/comun` (privado) `kpis/costaviva/patrones-uso/ultima.json`
  (APRENDIZAJE_TOKEN, como `kpis.yml`) y como artefacto **cifrado** con
  `COPIA_BD_CLAVE` (gpg AES256, 90 días). `datos-robots/patrones-uso/` ya no
  existe. La rutina `scripts/saldo/rutina-patrones-uso.txt` lo lee de comun
  (necesita comun añadido en claude.ai/code/routines y el prompt vuelto a
  pegar) y escribe en ROBOT.md **sin cifras de personas**; lo mismo la síntesis
  del informe (`rutina-sintesis-informe.txt`) y el respaldo de `daily-report.yml`.
- `daily-report.yml`: «Captación» y «Tarjetas de otra zona» ya no van al Issue
  ni al log: artefacto cifrado `informe-privado` (90 días; `gpg -d … | tar -xz`).
- `scripts/kpis/recoger.mjs` y `agregar.mjs` no imprimen recuentos en el log.
- Las entradas antiguas del robot de patrones en ROBOT.md se retiraron; el
  historial de git conserva los valores viejos (no se reescribe).
- `test/sin-recuentos-publicos.test.js` falla si un fichero versionado fuera de
  `kpis/` lleva claves de recuento de usuarios (`usuarios_activos`,
  `usuarios_total`, `perfiles_con_mas_de_7_dias`, `altas_7d`…) o si vuelve la
  ruta `datos-robots/patrones-uso`. Sin excepciones: el embudo horario de
  `reels-serie.yml` ya no lleva `altas_dia` ni `usuarios_total` (van a comun,
  `kpis/costaviva/embudo-horario/`), y el test lo comprueba.


## Mareas de NZ: «Best fishing times today», Premium y aviso gratis (2027-01-02, medida `mareas-nz-pesca-hoy`)

Las visitas de Auckland a `/en/tides/nz-*` no pasaban a la app.
`functions/_lib/seo/pesca-hoy-nz.js` (puro; carga en `pescaDeMareaNZ` de
`carga-en.js`; lo inserta `insertarPescaNZ` dentro de `conExtraMareasNZ`, en
en/es/pt, spots y pueblos):

- **Mejores ratos de hoy** (encima de la llamada de arriba): cada media hora
  del día de NZ con las pleamares/bajamares de LINZ del mismo puerto que la
  tabla y el amanecer/atardecer (`solDelDia`), puntuadas con los factores
  GENERALES «marea» y «luz» de `especies.json` (`reglas_por_defecto`, los del
  índice de pesca; el test los compara); hasta 3 tramos a ≤ 0,15 del mejor.
  Viento de los bloques de `/prevision?region=nz` solo como dato (⚠ por
  encima de `viento.max_kmh`); los pueblos no lo tienen. Luna solo
  informativa (peso 0 en el índice). La página dice que es una regla
  práctica. Sin eventos de LINZ o sin `especies.json`: sin bloque.
- **Premium** debajo (7 días, índice por especie con las especies de NZ de
  temporada en la región, webcams; NZ$ solo en inglés) →
  `/empieza?lang=xx&utm_campaign=seo-nz-fish-<lugar>`.
- **Aviso gratis de mar bueno** tras la tabla de 7 días →
  `utm_campaign=seo-nz-alert-<lugar>`. Pueblos: «guarda <spot cercano>».
  Las campañas llevan `-nz-` (precios NZD en /empieza) y pasan
  `campanaValida`: el embudo por página sale de `visitas_publicas` (/empieza
  con esa campaña) y del origen del alta.
- **`avisar-mar-bueno.js` lee también `prevision/nz.json`**
  (`unirPrevisiones`): antes solo la de España y un favorito de NZ nunca
  recibía el aviso. Sin la de NZ, como antes.
- Sin horas en la descripción (no se toca). Test: `test/pesca-hoy-nz.test.js`.

## Pāua y Otago (2027-01-02, medidas `especie-nz-paua` y `mareas-nz-otago`)

- **Pāua** (`/en/species/nz-paua`, `/especies/nz-paua`, `/pt/especies/nz-paua`;
  `functions/_lib/seo/paua-nz.js`, lo monta `conFichaPauaNZ` de `carga-en.js`):
  título/descripción/h1 con «NZ abalone», respuesta arriba (pāua = abalón de
  NZ, blackfoot *Haliotis iris*, yellowfoot *Haliotis australis*), «Pāua rules
  at a glance» con fuente y **sin cifras** (regla de `normativa-nz.js`): reg. 48
  de las Fisheries (Amateur Fishing) Regulations 2013 (sin equipo de
  respiración), cómo se mide, tallas distintas por tipo y área, cupo por
  persona y área, Kaikōura solo con su temporada corta de MPI; enlaces a las 7
  áreas. Bajamares de hoy de LINZ en `SPOTS_BAJAMAR_PAUA` (ttl de 30 min),
  Premium `seo-nz-species-paua` y aviso `seo-nz-species-paua-alert`.
  mpi.govt.nz bloquea las descargas (Incapsula): se revisó por el buscador el
  2/1/2027. Si MPI cambia algo de lo que dice el bloque, se cambia el texto.
- **Kaikōura**: `presencia.nz_kaikoura.meses` del pāua vacío (cerrado salvo una
  temporada corta que fija MPI cada año; sin fechas fijas con fuente).
- Moluscos sin guías de surfcasting/spinning (`busquedas-especie.js`).
- **Otago**: Karitane, Kaka Point, Moeraki y el pueblo nuevo Waikawa (Catlins,
  `nz-waikawa-catlins`, LINZ Waikawa Harbour) en `MAREAS_NZ_PROPIAS`
  (`matiz` opcional: Karitane usa Spit Wharf, dentro del puerto). Ficha de
  spot de Karitane («karitane fishing») con Premium y aviso
  (`SPOTS_CONVERSION_NZ` de `pesca-hoy-nz.js`, campañas
  `seo-nz-spot-<lugar>`). Kaiapoi sigue sin página (sin puerto de LINZ).
- Test: `test/paua-nz.test.js` (en tests.yml).

## Tablón de señales del comité (2027-01-02, aprobado por Mikel)

Cada rol publica lo que aprende su algoritmo y lee lo de los otros, como la
capa de integración del algoritmo del mar. Sin IA, gratis:
`tablon-senales.yml` (lunes 10:37 UTC, tras el mapa de robots; familia
«Tablón de señales» del Vicepresidente, que coordina) corre
`scripts/senales/tablon.mjs` (lógica pura en `logica.mjs`,
`test/tablon-senales.test.js`) y escribe `datos-robots/senales/`:
`tablon.json` (esquema `version: 1`; cada señal con `de`, `para`, `fuente`,
`fecha` de la fuente, `caduca` y `valores`), `prioridad-precision.json` y
`TABLON.md`. Una fuente que falta se salta; una señal caducada se ignora y
todo sigue como sin tablón.

- **CBD → CAD, `prioridad_precision`** (14 días): impresiones de Search
  Console por página de spot (`/spots`, `/mareas`, `/en/tides`…) + alcance de
  los reels por zona (70/30), zonas de `reels-datos/zonas.json` (franja o,
  sin ella, 100 km alrededor del `centro`); qué variables se buscan (mareas,
  especies…) en %. Nunca el texto de las búsquedas. Lee
  `aprendizaje-reels.json` si existe (otro robot): solo informa.
- **CAD → CBD, `promocionables`** (14 días): fiabilidad por zona de los
  BENCHMARK.md de ola (cámaras, ≥ 10 fotos etiquetadas, columna física),
  agua y viento (boyas, ≥ 100 horas). Cuenta **lo que enseña hoy la app**:
  si el BENCHMARK dice «La app aún no usa» (el agua), la fuente tal cual, no
  la corrección. Promocionable: media ≥ 75 % y ningún módulo < 60 %; evitar:
  media < 60 % o uno < 45 %; sin estaciones dentro, `sin_medida` (neutra).
- **Diario → CAD, `diario_variables`** (21 días): solo el reparto en % de
  `momentos-actividad.json` (ya público, grupos de 3 personas o más); ni
  recuentos ni personas. Lo privado va a comun (`kpis/costaviva/`).
- **Todos → CFO, `costes_robots`** (14 días): minutos de reloj de 30 días por
  familia del `mapa.json` de vigia-robots (no facturados: repo público).
- **Consumidores (priores suaves):** el elector de reels (`elegir` de
  `reels-datos/aprendizaje.mjs`, `ajusteZona`) suma +0,25 a las
  promocionables y −0,25 a las de evitar; «explorar» (30 %) sigue por
  novedad y a mano no cuenta. El aprendizaje semanal (`etiquetarCamaras`)
  ordena qué cámara etiquetar primero con `ganancia × (1 + 0,3 · peso)` de
  `prioridad-precision.json` (la ganancia no cambia). Ningún cálculo del
  algoritmo cambia por el tablón.
- **Privacidad:** `problemasPrivacidad` para la escritura si aparece un email,
  un UUID, un número de 7+ cifras o una clave de personas/usuarios/altas.
