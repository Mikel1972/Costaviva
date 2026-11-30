<!-- SINTESIS fecha=2026-11-30 hasta_commit=c01f9bc148050592cc3223537ba05b02bc5e71a8 -->

## 🛠 Trabajo interno (calibración y datos)
Desde la última síntesis (que salió vacía) hay entradas del 28 y 29/11. El robot de cámaras caídas (28 y 29/11) vio en rojo Sopelana (el dueño tiene apagado el stream de IPCamLive, sin cambios posibles), Pasaia (`frame_plano` = imagen negra de noche; la fuente se actualiza, revisar de día), Rincón de la Victoria (YouTube, no pudo confirmar si sigue en directo) y Cambrils (Windy inactiva, sin alternativa buscada). Bakio y Mundaka salen congeladas de noche: no es avería. No se tocó código.
**Cámaras nuevas encontradas:** 0
**Términos de búsqueda:** el 28/11 (Portugal sur) portugalwebcams.pt no sirvió: Lisboa carga con JavaScript y Algarve da 404; los 11 spots de la zona ya tienen cámara de enlace. Ningún término funcionó por primera vez ni apareció un tipo de dueño nuevo. Siguen pendientes de verse de día las 7 candidatas de Windy de Portugal centro/norte.

## 🧪 Experiencia de usuario y patrones de uso
**Robot de experiencia de usuario:** corre los lunes; todavía no hay entrada suya de hoy.
**Robot de patrones de uso** (28/11, muestra muy pequeña, solo indicios): 14 perfiles; 5 usuarios activos en 7 días (eran 7 el 14/11); de 13 perfiles con más de 7 días, 3 nunca hicieron nada y 6 llevan una semana inactivos (antes 3). Todos abren el mapa, pero solo 1 toca alguna capa y 0 usan el diario en 7 días; pago: 0 pasos nuevos. Propuestas (requieren sí/no de Mikel): (1) centrarse en retención antes que en funciones (qué recibe una cuenta que se enfría; p. ej. aviso de mar bueno); (2) no invertir más en el diario hasta saber si es falta de visibilidad (enlace desde la ficha del spot); (3) las capas de mar se prueban por curiosidad, no por hábito; (4) seguir observando el embudo. Puntos ciegos: eventos que nunca aparecen (`elegir_pais_residencia`, `contactos_agenda`, `compartir_enlace_amigo`, `sos_whatsapp_grupo`) y funciones sin evento (modalidad, flota AIS, ventana de actividad); propone instrumentar `cambiar_modalidad`, `ver_capa_flota`, `ver_ventana_actividad`.

## 🔎 Trabajo externo (investigación de contenido)
El 29/11 (corrientes marinas) revisó el catálogo HF radar de EMODnet: solo las 9 redes ya calibradas en España/Portugal; nada nuevo útil. Sin entradas de buenas prácticas de otras apps ni de estudios institucionales en este periodo.
**Robot de especies:** no le tocaba pasar hoy (corre los jueves).

## 🆕 Nuevas fuentes encontradas, pendientes de validar
Ninguna fuente nueva desde la última síntesis. Único candidato visto y descartado: `HFR-EUSKOOS-MIMZ` (Mimizan, Francia), velocidades radiales de una sola antena y parado desde febrero de 2026; no es sólido para Costaviva.
