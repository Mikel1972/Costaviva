// assets/js/idioma-sugerido.js — aviso «¿Prefieres verlo en …?» en las
// páginas públicas (2026-11-28, Mikel: «según… que te salga en uno u otro y
// que te deje seleccionar»). NO redirige: Google rastrea desde EE. UU. y,
// con una redirección, dejaría de ver las páginas en español y portugués.
// Si el idioma del navegador (es, en o pt) no es el de la página y la página
// existe en ese idioma (<link rel="alternate" hreflang>), enseña un aviso
// arriba con el enlace. Se puede cerrar; se recuerda en este navegador.
// Sin cookies; nada sale del navegador. El selector fijo está en la cabecera
// (selectorIdioma de functions/_lib/seo/base.js).
(() => {
  try {
    if (navigator.webdriver) return;
    const CLAVE = "costaviva.idiomaSugerido";
    const pagina = (document.documentElement.lang || "es").slice(0, 2).toLowerCase();
    const lista = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    const preferido = lista.map((l) => String(l).slice(0, 2).toLowerCase()).find((l) => ["es", "en", "pt"].includes(l));
    if (!preferido || preferido === pagina) return;
    let cerrado = null;
    try { cerrado = localStorage.getItem(CLAVE); } catch (e) { /* sin almacenamiento */ }
    if (cerrado === `${pagina}>${preferido}`) return;
    const alt = [...document.querySelectorAll('link[rel="alternate"][hreflang]')].find((l) => l.hreflang.slice(0, 2).toLowerCase() === preferido);
    if (!alt) return;
    const TXT = {
      es: { q: "¿Prefieres ver esta página en español?", si: "Ver en español", no: "Cerrar" },
      en: { q: "Prefer this page in English?", si: "View in English", no: "Close" },
      pt: { q: "Prefere ver esta página em português?", si: "Ver em português", no: "Fechar" },
    }[preferido];
    const barra = document.createElement("div");
    barra.setAttribute("role", "region");
    barra.setAttribute("aria-label", TXT.q);
    barra.lang = preferido;
    Object.assign(barra.style, { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: "6px 8px", padding: "6px 10px", background: "#13305E", color: "#fff", fontSize: "13px", fontWeight: "700", lineHeight: "1.3" });
    const texto = document.createElement("span");
    texto.textContent = TXT.q;
    const ir = document.createElement("a");
    ir.href = new URL(alt.href).pathname + location.search;
    ir.textContent = TXT.si;
    Object.assign(ir.style, { color: "#fff", background: "#1636B0", borderRadius: "999px", padding: "4px 10px", textDecoration: "none" });
    const cerrar = document.createElement("button");
    cerrar.type = "button";
    cerrar.textContent = "✕";
    cerrar.setAttribute("aria-label", TXT.no);
    Object.assign(cerrar.style, { background: "transparent", color: "#A9B4D0", border: "1px solid #A9B4D0", borderRadius: "999px", padding: "3px 8px", cursor: "pointer", font: "inherit" });
    cerrar.addEventListener("click", () => {
      barra.remove();
      try { localStorage.setItem(CLAVE, `${pagina}>${preferido}`); } catch (e) { /* nada */ }
    });
    barra.append(texto, ir, cerrar);
    document.body.prepend(barra);
  } catch (e) {
    // El aviso nunca rompe la página.
  }
})();
