# Capa de integración: que los módulos cuadren entre sí

Nota de diseño del CAD (2027-01-01). Aún no hay código de esta capa salvo el
contrato (`functions/_lib/algoritmo/modulos.js`: `estadoPunto`,
`RESIDUOS_CRUZADOS`, `resolverDesacuerdo`). Sin IA y sin reglas fijas: solo
residuos medidos y su incertidumbre.

## 1. Estado compartido por punto y hora

Un registro por (punto, hora UTC). Cada campo guarda **valor, incertidumbre
(σ) y de dónde sale** (`modelo`, `medido`, `modulo:<id>`), para que un
contraste sepa a quién culpar:

```
{ punto, hora,
  mar:      { hs, periodo, dir, hs_viento, hs_fondo },   // fuera (IBI) y su partición
  orilla:   { ola },                                      // módulo ola_rompiente
  viento:   { velocidad, dir, racha },                    // 10 m del modelo y a ras de mar (módulo viento)
  corriente:{ u, v },                                     // IBI y radar HF
  marea:    { nivel, fase, velocidad_nivel },
  agua:     { temperatura, claridad },
  rio:      { caudal, anomalia } }
```

Se construye en el robot (no en `/prevision`, por la CPU de Cloudflare) para
los puntos con verdad: 26 boyas, celdas de radar HF, tramos de cámara. Cada
módulo lee lo que necesita y escribe su salida con σ fuera de muestra (la de
su BENCHMARK). Los residuos se guardan agregados (nunca datos de las boyas).

## 2. Los dos primeros cierres que hay que montar

### Cierre 1: viento ↔ mar de viento (en las boyas)

- **Qué se compara**: la altura del mar de viento que explica el viento local
  (crecimiento limitado por fetch y duración, p. ej. JONSWAP con el fetch de
  la exposición GEBCO del punto) frente a la parte corta del espectro que
  miden la boya y el modelo (`VHM0_WW` de IBI; en la boya, Hm0 con Tp corto).
- **Por qué primero**: los dos lados tienen verdad independiente en el mismo
  punto (anemómetro y olímetro de la misma boya) y el viento ya tiene módulo
  medido (80 % ±2 m/s).
- **Residuo**: `r = (Hs_ww_predicha − Hs_ww_observada) / sqrt(σ_viento_propagada² + σ_ola²)`.

### Cierre 2: marea ↔ corriente (en las celdas del radar HF)

- **Qué se compara**: la corriente de marea que implica el nivel (su derivada
  `dη/dt` y la fase: llenante/vaciante) frente a la corriente medida por el
  radar HF, quitando antes la parte que arrastra el viento (≈ 3 % del viento
  a ras de mar, girado: aquí entra el módulo del viento, así que es un cierre
  a tres).
- **Por qué segundo**: el radar HF ya se baja cada 6 h y no se usa como
  verdad; la marea es la variable más «segura» (astronómica), así que un
  residuo grande apunta casi siempre al modelo de corriente o al viento.

## 3. Cómo un residuo señala al módulo que falla

1. **Umbral con incertidumbre**: un residuo cuenta si |r| > 2 (z), nunca por
   un corte fijo en metros o m/s.
2. **Atribución por hipótesis**: cada módulo implicado propone qué puede estar
   mal (su entrada, un parámetro, la fuente). Cada hipótesis se aplica y se
   vuelve a medir **fuera de muestra** el error de todos los módulos
   implicados contra SU verdad propia. Ejemplo del cierre 1: si corregir el
   viento (el módulo viento ya está por debajo del modelo en esa boya)
   arregla el residuo sin empeorar la ola → el culpable era la entrada de
   viento; si hay que tocar el fetch → el parámetro de exposición de la ola.
3. **Repetición y signo**: una sola hora no culpa a nadie; hace falta el
   mismo signo en ≥ 70 % de ≥ 8 casos del mismo sector/tramo (como el cierre
   de la ola).
4. **Acuerdo o escalado**: `resolverDesacuerdo` (ya hecho): la hipótesis que
   no empeora a ningún módulo y mejora la suma gana y entra como aspirante
   (campeón/aspirante con vuelta atrás). Si ninguna, el caso va a
   `desacuerdos.json` con el nivel siguiente (vicepresidente, comité).
5. **Fuentes externas solo como indicios**: un aviso de Meteoalarm o una
   cámara de terceros nunca cambian un valor; solo suben o bajan la σ y marcan
   el caso para revisar (como `indicioAviso` de la ola).

## 4. Qué mide el cuadro de mando de esta capa

- `cierre_pct`: % de horas-punto en que todos los cierres dan |r| ≤ 2.
- Casos explicados / abiertos por cierre y por módulo culpable.
- Por módulo, cuántas correcciones entraron por un cierre (no por su propio
  benchmark).
