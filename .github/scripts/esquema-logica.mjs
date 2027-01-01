// Lógica pura del vigía de esquema (sin red ni ficheros), para poder
// probarla en test/vigia-esquema.test.js. La usa comprobar-esquema.mjs.
//
// PRINCIPIO: el vigía NO juzga si un cambio es bueno o malo, solo si está
// documentado en supabase/baseline-seguridad.json. La única excepción son
// los `requisitos` de comun (D5/D7/D9/D10/D19/D20): esos sí son reglas, y lo
// aceptado a propósito va en supabase/excepciones-seguridad.json con motivo.

const porNombre = (arr, k) => new Map((arr || []).map((x) => [x[k], x]));
const tiene = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);

function normalizarPolitica(p) {
  const n = { name: p.name, cmd: p.cmd, roles: [...(p.roles || [])].sort() };
  // El baseline antiguo no guardaba las expresiones: se conserva "sin
  // clave" para distinguir "no se sabe" de "null" (sin using/with check).
  if (tiene(p, "using")) n.using = p.using ?? null;
  if (tiene(p, "check")) n.check = p.check ?? null;
  return n;
}

export function normalizarTablas(tablas) {
  // Orden estable: que Postgres devuelva las políticas en otro orden interno
  // no es un cambio real (un vigía que grita sin motivo deja de mirarse).
  return [...(tablas || [])]
    .sort((a, b) => a.tablename.localeCompare(b.tablename))
    .map((t) => ({
      tablename: t.tablename,
      rls_enabled: t.rls_enabled,
      policies: [...(t.policies || [])].sort((a, b) => a.name.localeCompare(b.name)).map(normalizarPolitica),
    }));
}

export function normalizarFunciones(fs) {
  return [...(fs || [])]
    .sort((a, b) => a.firma.localeCompare(b.firma))
    .map((f) => ({ firma: f.firma, search_path: f.search_path || "", anon: !!f.anon, authenticated: !!f.authenticated }));
}

export function normalizarStorage(s) {
  if (!s) return s;
  return {
    buckets: [...(s.buckets || [])].sort((a, b) => a.id.localeCompare(b.id)).map((b) => ({ id: b.id, public: !!b.public })),
    policies: [...(s.policies || [])].sort((a, b) => a.name.localeCompare(b.name)).map(normalizarPolitica),
  };
}

const rolesTxt = (r) => (r.length ? r.join(", ") : "ninguno");

// Compara las políticas de un mismo objeto (tabla o storage.objects).
function diferenciasPoliticas(donde, vivas, conocidas, avisos, notas) {
  const v = porNombre(vivas, "name");
  const c = porNombre(conocidas, "name");
  for (const [nombre, p] of v) {
    const previa = c.get(nombre);
    if (!previa) {
      avisos.push(`${donde}: política NUEVA sin revisar: "${nombre}" (${p.cmd}, roles: ${rolesTxt(p.roles)}).`);
      continue;
    }
    if (previa.cmd !== p.cmd || previa.roles.join(",") !== p.roles.join(",")) {
      avisos.push(`${donde}: la política "${nombre}" CAMBIÓ de alcance: ${previa.cmd}/[${previa.roles.join(", ")}] -> ${p.cmd}/[${p.roles.join(", ")}].`);
    }
    // Mismo nombre y alcance pero otra condición: el cambio más fácil de
    // pasar por alto (p. ej. `auth.uid() = user_id` -> `true`).
    for (const k of ["using", "check"]) {
      if (!tiene(previa, k)) { notas.add(`${donde}: "${nombre}" no tiene aún su ${k === "using" ? "using" : "with check"} en el baseline.`); continue; }
      if (tiene(p, k) && (previa[k] ?? null) !== (p[k] ?? null)) {
        avisos.push(`${donde}: la política "${nombre}" CAMBIÓ su ${k === "using" ? "using" : "with check"}: ${previa[k] ?? "(nada)"} -> ${p[k] ?? "(nada)"}.`);
      }
    }
  }
  for (const nombre of c.keys()) {
    if (!v.has(nombre)) avisos.push(`${donde}: política DESAPARECIDA: "${nombre}". Si no fue deliberado, alguien ha quitado una protección.`);
  }
}

export function diferenciasDeTablas(live, base, notas = new Set()) {
  const avisos = [];
  const vivas = porNombre(live, "tablename");
  const conocidas = porNombre(base, "tablename");
  for (const [nombre, t] of vivas) {
    const c = conocidas.get(nombre);
    if (!c) {
      avisos.push(`Tabla NUEVA en producción, no está en el baseline: "${nombre}" (RLS ${t.rls_enabled ? "activada" : "DESACTIVADA"}, ${t.policies.length} políticas).`);
      continue;
    }
    if (t.rls_enabled !== c.rls_enabled) {
      avisos.push(`"${nombre}": RLS pasó de ${c.rls_enabled ? "activada" : "desactivada"} a ${t.rls_enabled ? "activada" : "DESACTIVADA"}.`);
    }
    diferenciasPoliticas(`"${nombre}"`, t.policies, c.policies, avisos, notas);
  }
  for (const nombre of conocidas.keys()) {
    if (!vivas.has(nombre)) avisos.push(`Tabla del baseline que YA NO EXISTE en producción: "${nombre}".`);
  }
  return avisos;
}

export function diferenciasDeFunciones(live, base) {
  const avisos = [];
  const v = porNombre(live, "firma");
  const c = porNombre(base, "firma");
  for (const [firma, f] of v) {
    const p = c.get(firma);
    const quien = `anon ${f.anon ? "SÍ" : "no"}, authenticated ${f.authenticated ? "sí" : "no"}`;
    if (!p) { avisos.push(`Función SECURITY DEFINER NUEVA sin revisar: ${firma} (${quien}, ${f.search_path || "SIN search_path"}).`); continue; }
    if (p.search_path !== f.search_path) avisos.push(`${firma}: search_path cambió: "${p.search_path}" -> "${f.search_path || "(ninguno)"}".`);
    if (p.anon !== f.anon) avisos.push(`${firma}: EXECUTE para anon ${f.anon ? "AÑADIDO" : "quitado"}.`);
    if (p.authenticated !== f.authenticated) avisos.push(`${firma}: EXECUTE para authenticated ${f.authenticated ? "AÑADIDO" : "quitado"}.`);
  }
  for (const firma of c.keys()) {
    if (!v.has(firma)) avisos.push(`Función SECURITY DEFINER del baseline que ya no existe (o dejó de ser definer): ${firma}.`);
  }
  return avisos;
}

export function diferenciasDeStorage(live, base, notas = new Set()) {
  const avisos = [];
  const v = porNombre(live.buckets, "id");
  const c = porNombre(base.buckets, "id");
  for (const [id, b] of v) {
    const p = c.get(id);
    if (!p) avisos.push(`Bucket NUEVO sin revisar: "${id}" (${b.public ? "PÚBLICO" : "privado"}).`);
    else if (p.public !== b.public) avisos.push(`Bucket "${id}" pasó de ${p.public ? "público" : "privado"} a ${b.public ? "PÚBLICO" : "privado"}.`);
  }
  for (const id of c.keys()) if (!v.has(id)) avisos.push(`Bucket del baseline que ya no existe: "${id}".`);
  diferenciasPoliticas("storage.objects", live.policies, base.policies, avisos, notas);
  return avisos;
}

const claveReq = (r) => `${r.requisito}|${r.objeto}|${r.detalle}`;

// Incumplimientos de los requisitos de comun menos las excepciones con
// motivo. Una excepción sin motivo no vale (se avisa como si no existiera).
export function requisitosIncumplidos(requisitos, excepciones) {
  const validas = new Set((excepciones || []).filter((e) => String(e.motivo || "").trim().length >= 10).map(claveReq));
  const vivos = new Set((requisitos || []).map(claveReq));
  const avisos = (requisitos || [])
    .filter((r) => !validas.has(claveReq(r)))
    .map((r) => `${r.requisito} ${r.objeto}: ${r.detalle} (si es a propósito, va en supabase/excepciones-seguridad.json con su motivo; si no, migración que lo arregle).`);
  const sobran = (excepciones || []).filter((e) => !vivos.has(claveReq(e))).map((e) => `Excepción que ya no hace falta (quitarla de supabase/excepciones-seguridad.json): ${e.requisito} ${e.objeto}.`);
  return { avisos, sobran };
}

export function diferenciasDeMigraciones(aplicadas, ficheros) {
  const avisos = [];
  const enProduccion = new Set(aplicadas || []);
  const enRepo = new Set((ficheros || []).filter((f) => f.endsWith(".sql")).map((f) => f.split("_")[0]));
  for (const v of enProduccion) {
    if (!enRepo.has(v)) avisos.push(`Migración ${v} aplicada en producción pero SIN fichero en supabase/migrations/ — alguien tocó la base de datos sin dejar rastro revisable.`);
  }
  for (const v of enRepo) {
    if (!enProduccion.has(v)) avisos.push(`Migración ${v} existe como fichero pero NO consta aplicada en producción — o falta aplicarla (sí de Mikel pendiente), o se aplicó a mano y la CLI no se enteró (CLAUDE.md, 2026-09-20: 'supabase migration repair').`);
  }
  return avisos;
}

// Baseline propuesto con el estado vivo: lo que se copiaría a
// supabase/baseline-seguridad.json en la PR que explique el cambio. El
// vigía NUNCA lo escribe solo (dejaría de vigilar nada).
export function propuestaBaseline(live) {
  return {
    tablas: normalizarTablas(live.tablas),
    funciones: normalizarFunciones(live.funciones),
    storage: normalizarStorage(live.storage),
    migraciones: live.migraciones || [],
  };
}

export function comparar(live, baseline, { ficherosMigraciones = [], excepciones = [] } = {}) {
  const notas = new Set();
  const faltan = [];
  const avisos = [
    ...diferenciasDeTablas(normalizarTablas(live.tablas), normalizarTablas(baseline.tablas), notas),
  ];
  if (tiene(live, "funciones")) {
    if (tiene(baseline, "funciones")) avisos.push(...diferenciasDeFunciones(normalizarFunciones(live.funciones), normalizarFunciones(baseline.funciones)));
    else faltan.push("funciones");
  }
  if (tiene(live, "storage")) {
    if (tiene(baseline, "storage")) avisos.push(...diferenciasDeStorage(normalizarStorage(live.storage), normalizarStorage(baseline.storage), notas));
    else faltan.push("storage");
  }
  let sobran = [];
  if (tiene(live, "requisitos")) {
    const r = requisitosIncumplidos(live.requisitos, excepciones);
    avisos.push(...r.avisos);
    sobran = r.sobran;
  }
  avisos.push(...diferenciasDeMigraciones(live.migraciones, ficherosMigraciones));
  return { avisos, faltan, notas: [...notas], sobran };
}
