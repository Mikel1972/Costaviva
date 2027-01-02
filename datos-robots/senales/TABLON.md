# Tablón de señales (2027-01-02)

Cada rol del comité publica aquí lo que aprende su algoritmo y lee lo de los otros. Sin IA; lo escribe `scripts/senales/tablon.mjs` los lunes (`tablon-senales.yml`). Una señal caducada se ignora.

## Prioridad de precisión (dónde y qué interesa)

CBD → CAD · fuente `datos-robots/seo/gsc-consultas.json + datos-robots/marketing/reels-metricas.json + datos-robots/marketing/reels-aprendizaje.json` · del 2026-12-29 · caduca 2027-01-12

Zonas: nz-hauraki 0,403 · euskadi 0,091 · nz-bay-of-plenty 0,077 · nz-northland 0,074 · galicia-rias-baixas 0,07

Spots: nz-kawakawa-bay 18,6 % · nz-kaka-point 7 % · nz-waihi-beach 4,7 % · nz-half-moon-bay 4,5 % · nz-karitane 4,5 %

Variables buscadas: mareas 78,5 % · especies 13,7 % · sitios 4,4 % · otras 3 % · tiempo 0,2 %

## Promocionables (dónde el algoritmo es fiable)

CAD → CBD · fuente `datos-robots/oleaje-reglas/BENCHMARK.md + datos-robots/agua/BENCHMARK.md + datos-robots/viento/BENCHMARK.md` · del 2027-01-01 · caduca 2027-01-15

Promocionables: canarias, euskadi. Evitar: estrecho, galicia-rias-baixas, costa-da-morte, malaga-almeria, mino, portugal-norte, murcia-alicante. Sin medida propia: 14 zonas.

- canarias: 85,8 % (agua 96 % (la app aún da la fuente tal cual; con la corrección, 89,5 %), viento 75,5 %)
- euskadi: 78 % (ola 78,1 %, agua 72 % (la app aún da la fuente tal cual; con la corrección, 82 %), viento 84 %)
- asturias: 74,4 % (agua 64,8 % (la app aún da la fuente tal cual; con la corrección, 78,6 %), viento 84 %)
- baleares: 74 % (agua 68 % (la app aún da la fuente tal cual; con la corrección, 82 %), viento 80 %)
- cantabria: 68,9 % (ola 68,9 %)
- cadiz-estrecho: 66,9 % (agua 52,7 % (la app aún da la fuente tal cual; con la corrección, 73,7 %), viento 81 %)
- cataluna: 62,2 % (agua 58,3 % (la app aún da la fuente tal cual; con la corrección, 65 %), viento 66 %)
- galicia-coruna: 61,4 % (agua 47,7 % (la app aún da la fuente tal cual; con la corrección, 84,9 %), viento 75 %)

## Diario de capturas (qué acompaña a las picadas)

Vicepresidente → CAD · fuente `datos-robots/aprendizaje/momentos-actividad.json` · del 2026-12-28 · caduca 2027-01-18

luna: Menguante 100 % · presion: estable 100 % · solunar: ninguno 100 %

## Coste de los robots (minutos de Actions, 30 días)

todos → CFO · fuente `datos-robots/robots/mapa.json` · del 2027-01-01 · caduca 2027-01-15

32946 min de reloj en 71 workflows (repo público: Actions gratis). Más caras: Datos del mar y del tiempo 17399 min · Previsiones 7118 min · Cámaras 5021 min · Instagram y reels 1339 min.
