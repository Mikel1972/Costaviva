// assets/js/normas-fwc.js
// Normas de pesca de la FWC (Florida Fish and Wildlife Conservation
// Commission) de las especies de Florida (EE. UU., fase 1, 2026-12-24;
// región OCULTA). La ÚNICA copia de la lógica: la usan la ficha del spot
// (index.html), la tabla y la ficha de especie (/us/species). Script
// clásico, como indice-mar.js: deja window.NormasFWC; los tests lo cargan
// con `import "../assets/js/normas-fwc.js"` (globalThis.NormasFWC).
//
// Los datos (datos/us/especies-us.json, `normas_fwc`) son un resumen a mano
// de myfwc.com con su fecha de revisión: la app siempre enlaza la página
// oficial y avisa de que las normas cambian. Las tallas van en pulgadas
// (como las da la FWC) y se pintan con I18n.centimetros (pulgadas en
// imperial, el defecto de EE. UU.; cm si el usuario elige métrico).
(function (raiz) {
  var CM = 2.54;

  // Regla de la especie que aplica en un área de la FWC (us_fl_*), o null.
  function reglaDe(especie, area) {
    var r = (especie && especie.normas_fwc) || [];
    for (var i = 0; i < r.length; i++) if (r[i].areas && r[i].areas.indexOf(area) >= 0) return r[i];
    return null;
  }

  // ¿Cae (mes, día) entre desde y hasta? Rangos que cruzan el año (dic-feb) incluidos.
  function enRango(m, d, desde, hasta) {
    var x = m * 100 + d, a = desde[0] * 100 + desde[1], b = hasta[0] * 100 + hasta[1];
    return a <= b ? x >= a && x <= b : x >= a || x <= b;
  }

  // Estado de la regla en una fecha local "AAAA-MM-DD": "suelta" (solo
  // captura y suelta), "cerrado" o "abierto". `hasta_fecha` (gag del Golfo:
  // cerrado hasta el 2027-09-01) cierra hasta ese día sea cual sea el mes.
  function estado(regla, fechaISO) {
    if (!regla) return null;
    if (regla.captura_suelta) return "suelta";
    var m = Number(String(fechaISO).slice(5, 7)), d = Number(String(fechaISO).slice(8, 10));
    var cerr = regla.cerrado || [];
    for (var i = 0; i < cerr.length; i++) {
      var c = cerr[i];
      if (c.hasta_fecha) { if (String(fechaISO) < c.hasta_fecha) return "cerrado"; continue; }
      if (enRango(m, d, c.desde, c.hasta)) return "cerrado";
    }
    var ab = regla.abierto || [];
    if (ab.length) {
      for (var j = 0; j < ab.length; j++) if (enRango(m, d, ab[j].desde, ab[j].hasta)) return "abierto";
      return "cerrado";
    }
    return "abierto";
  }

  function I() { return raiz.I18n; }
  function diaMes(md) {
    // Fecha "1 dic" / "Dec 1" en el idioma de la app (año cualquiera no bisiesto salvo el 29 de febrero).
    var anio = md[0] === 2 && md[1] === 29 ? 2028 : 2027;
    return I().fecha(Date.UTC(anio, md[0] - 1, md[1], 12), { month: "short", day: "numeric", timeZone: "UTC" });
  }
  // [2, 29] es «end of February» en la FWC: fin de febrero, también en los
  // años no bisiestos.
  function finDe(md) { return md[0] === 2 && md[1] === 29 ? I().t("fwc.fin_febrero") : diaMes(md); }
  function rangos(lista) {
    return (lista || []).filter(function (c) { return !c.hasta_fecha; })
      .map(function (c) { return diaMes(c.desde) + "–" + finDe(c.hasta); }).join(", ");
  }
  function talla(t) {
    if (!t || t.min_in == null) return "";
    var u = function (pulg) { return I().centimetros(pulg * CM, 0); };
    var medida = t.medida === "FL" ? I().t("fwc.medida_fl") : I().t("fwc.medida_tl");
    return t.max_in != null
      ? I().t("fwc.slot", { min: u(t.min_in), max: u(t.max_in), medida: medida })
      : I().t("fwc.minimo", { min: u(t.min_in), medida: medida });
  }
  function cupo(c) {
    if (!c) return "";
    var p = [];
    if (c.persona != null) p.push(I().t("fwc.cupo_persona", { n: c.persona }));
    if (c.barco != null) p.push(I().t("fwc.cupo_barco", { n: c.barco }));
    if (c.barco_marzo_abril != null) p.push(I().t("fwc.cupo_barco_marzo_abril", { n: c.barco_marzo_abril }));
    return p.join(" · ");
  }

  // Líneas de texto de una regla (sin HTML): temporada, talla, cupo, nota.
  function lineas(regla, fechaISO) {
    if (!regla) return [];
    var e = estado(regla, fechaISO);
    var out = [I().t("fwc.estado_" + e)];
    var cerr = rangos(regla.cerrado);
    var hasta = (regla.cerrado || []).filter(function (c) { return c.hasta_fecha; })[0];
    if (hasta) out.push(I().t("fwc.cerrado_hasta", { fecha: I().fecha(Date.parse(hasta.hasta_fecha + "T12:00:00Z"), { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }) }));
    if (cerr) out.push(I().t("fwc.temporada_cerrada", { rangos: cerr }));
    var ab = rangos(regla.abierto);
    if (ab) out.push(I().t("fwc.temporada_abierta", { rangos: ab }));
    if (!regla.captura_suelta) {
      var t = talla(regla.talla), c = cupo(regla.cupo);
      if (t) out.push(t);
      if (c) out.push(c);
    }
    var nota = regla.nota && (I().idioma() === "es" ? regla.nota.es : regla.nota.en);
    if (nota) out.push(nota);
    return out;
  }

  raiz.NormasFWC = { reglaDe: reglaDe, estado: estado, enRango: enRango, lineas: lineas, talla: talla, cupo: cupo };
})(typeof window !== "undefined" ? window : globalThis);
