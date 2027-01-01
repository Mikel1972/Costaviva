// /ig/<especie> o /ig/<zona> — enlace corto de un reel de especie, o de una
// zona con varias especies (/ig/costa-brava, 2026-12-24): ver
// functions/_lib/enlace-reel.js.
import { redirigirReel } from "../_lib/enlace-reel.js";

export const onRequest = (ctx) => redirigirReel(ctx, ctx.params.especie, null);
