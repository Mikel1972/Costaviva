// supabase-publica.js — URL y clave pública de Supabase, en un solo sitio
// (2026-12-01).
//
// La clave es la "publishable" nueva (sb_publishable_...), que sustituye a
// la anon key antigua (un JWT). Es pública por diseño: va en el navegador y
// la seguridad la da la RLS, no ocultarla. La importan las páginas
// (createClient), las Functions de Cloudflare, los scripts de robots y los
// tests; los workflows la leen de aquí con grep "sb_publishable_".
//
// Diferencia con la anon key: NO es un JWT. Va en la cabecera `apikey`.
// En peticiones anónimas no se manda `Authorization: Bearer <clave>`; con
// sesión, `Authorization: Bearer <token del usuario>` como siempre.
// supabase-js 2.x ya lo gestiona solo.
//
// Volver atrás: cambiar el valor de SUPABASE_PUBLISHABLE_KEY por la anon
// key (sigue funcionando mientras las claves legacy estén activas).

export const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_lejW5ahh4yJ581PsI4ES4g_blUIkhLG";
