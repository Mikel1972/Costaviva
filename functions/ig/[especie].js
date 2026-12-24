// /ig/<especie> — enlace corto de un reel de especie (2026-12-24): ver
// functions/_lib/enlace-reel.js.
import { redirigirReel } from "../_lib/enlace-reel.js";

export const onRequest = (ctx) => redirigirReel(ctx, ctx.params.especie, null);
