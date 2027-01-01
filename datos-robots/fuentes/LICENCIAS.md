# Registro de fuentes de datos y sus licencias

Una línea por fuente que usan el algoritmo de la ola y sus robots: qué es, para
qué, licencia comprobada y atribución. Fuente nueva = fila nueva en la misma PR.
Las fuentes marcadas «indicio» solo se comparan: nunca entran en la física.

| Fuente | Qué da | Uso | Licencia (comprobada) | Atribución | Límite que respetamos |
|---|---|---|---|---|---|
| NOAA WaveWatch III global 0,5° vía ERDDAP de PacIOOS (`pae-paha.pacioos.hawaii.edu/erddap/griddap/ww3_global`) | Hs, periodo y dirección horarios, análisis desde 2017 y previsión a 7 días | Indicio: columna «lo que ves en Windy/Windguru (GFS Wave)» y su previsión por plazo | Metadatos del dataset (2027-01-01): «may be used and redistributed for free»; sin garantía | «NOAA WaveWatch III (PacIOOS ERDDAP)» | Una petición por celda y día, 1,5 s entre peticiones |
| Meteoalarm (EUMETNET), feeds Atom ES y PT | Avisos costeros oficiales de AEMET e IPMA | Indicio: verosimilitud del mar de fuera (`indicios-costa.js`) | Feeds públicos, reutilización con atribución | «Meteoalarm (EUMETNET) con AEMET e IPMA» | Cada 3 h |
| Copernicus Marine (MFWAM de Météo-France, boyas de Puertos del Estado) | Mar de fuera y boyas | Entrada del modelo («modelo tal cual» en el benchmark) | Licencia de servicio de Copernicus Marine (uso comercial permitido, con atribución) | «Copernicus Marine Service» | Lo de siempre |
| GEBCO_2026 | Batimetría | Exposición de cada punto | Dominio público con atribución | «GEBCO Compilation Group (2026)» | Una vez |

## Descartadas o pendientes

- **Windy (API de puntos)**: de pago; raspar su web, no. Se usan los mismos modelos de su fuente abierta.
- **Open-Meteo**: nunca (regla de Mikel 2026-12-14: su API gratuita es no comercial).
- **ECMWF WAM (open data, CC BY 4.0)** y **DWD EWAM/GWAM (opendata.dwd.de, CC BY 4.0)**: licencia válida, pero solo en GRIB2; falta un lector de GRIB2 sin dependencias de pago. Pendiente.
