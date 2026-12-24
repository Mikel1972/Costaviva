// /ig/<especie>/<zona> — enlace corto de un reel de especie y zona
// (2026-12-24, p. ej. /ig/lubina/costa-vasca): ver functions/_lib/enlace-reel.js.
import { redirigirReel } from "../../_lib/enlace-reel.js";

export const onRequest = (ctx) => redirigirReel(ctx, ctx.params.especie, ctx.params.zona);
