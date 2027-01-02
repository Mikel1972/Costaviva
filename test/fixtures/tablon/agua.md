# Módulo de la temperatura del agua: benchmark

Generado sin IA por `scripts/agua/benchmark.mjs` el 2027-01-01T17:21Z.

| Método | Fiabilidad · MAE · sesgo |
|---|---|
| **Costaviva** (sesgo de su boya) | 72 % · 0.40 · -0.05 |
| Costaviva sin su boya (lo que tiene un punto de costa) | 56 % · 0.58 · -0.12 |

## Por boya (hacia delante)

| Boya | n | Costaviva | IBI tal cual |
|---|---:|---|---|
| 1101 Pasaia II | 817 | 90 % · 0.47 · -0.10 | 80 % · 0.47 · -0.11 |
| 1514 Málaga | 796 | 57 % · 0.56 · -0.44 | 10 % · 1.16 · +0.94 |
| 9999 Inventada | 50 | 10 % · 3 · 0 | 10 % · 3 · 0 |

## Campeón y aspirante

La app aún no usa la corrección (`parametros.json`).
