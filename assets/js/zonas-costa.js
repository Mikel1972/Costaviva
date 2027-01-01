// assets/js/zonas-costa.js
// Zonas de costa con su centro aproximado (es/en/pt). Las eligen a mano en
// la bienvenida («¿Dónde pescas?», assets/js/bienvenida.js) y la Comunidad
// las usa para enseñar solo la zona de una captura, nunca el punto exacto
// (assets/js/comunidad-logica.js). Módulo puro: también lo importa
// functions/_lib/comunidad.js.

// Zonas para elegir a mano (centros aproximados en la costa).
export const ZONAS = [
  { id: "pais-vasco", lat: 43.38, lon: -2.6, es: "País Vasco", en: "Basque Country", pt: "País Basco" },
  { id: "cantabria", lat: 43.46, lon: -3.8, es: "Cantabria", en: "Cantabria", pt: "Cantábria" },
  { id: "asturias", lat: 43.55, lon: -5.9, es: "Asturias", en: "Asturias", pt: "Astúrias" },
  { id: "galicia", lat: 43.37, lon: -8.4, es: "Galicia", en: "Galicia", pt: "Galiza" },
  { id: "rias-baixas", lat: 42.3, lon: -8.8, es: "Rías Baixas", en: "Rías Baixas", pt: "Rías Baixas" },
  { id: "porto", lat: 41.15, lon: -8.68, es: "Portugal norte", en: "Northern Portugal", pt: "Norte de Portugal" },
  { id: "lisboa", lat: 38.7, lon: -9.3, es: "Lisboa", en: "Lisbon", pt: "Lisboa" },
  { id: "algarve", lat: 37.05, lon: -8.2, es: "Algarve", en: "Algarve", pt: "Algarve" },
  { id: "cadiz", lat: 36.5, lon: -6.3, es: "Golfo de Cádiz", en: "Gulf of Cádiz", pt: "Golfo de Cádis" },
  { id: "malaga", lat: 36.7, lon: -4.4, es: "Málaga", en: "Málaga", pt: "Málaga" },
  { id: "almeria", lat: 36.8, lon: -2.4, es: "Almería", en: "Almería", pt: "Almería" },
  { id: "murcia", lat: 38.0, lon: -0.7, es: "Murcia y Alicante", en: "Murcia and Alicante", pt: "Múrcia e Alicante" },
  { id: "valencia", lat: 39.45, lon: -0.32, es: "Valencia", en: "Valencia", pt: "Valência" },
  { id: "cataluna", lat: 41.38, lon: 2.19, es: "Cataluña", en: "Catalonia", pt: "Catalunha" },
  { id: "baleares", lat: 39.57, lon: 2.65, es: "Baleares", en: "Balearic Islands", pt: "Baleares" },
  { id: "canarias", lat: 28.3, lon: -15.6, es: "Canarias", en: "Canary Islands", pt: "Canárias" },
  { id: "madeira", lat: 32.65, lon: -16.9, es: "Madeira", en: "Madeira", pt: "Madeira" },
  { id: "auckland", lat: -36.85, lon: 174.76, es: "Auckland (NZ)", en: "Auckland (NZ)", pt: "Auckland (NZ)", nz: true },
  { id: "wellington", lat: -41.29, lon: 174.78, es: "Wellington (NZ)", en: "Wellington (NZ)", pt: "Wellington (NZ)", nz: true },
  { id: "christchurch", lat: -43.53, lon: 172.64, es: "Christchurch (NZ)", en: "Christchurch (NZ)", pt: "Christchurch (NZ)", nz: true },
];
export const nombreZona = (z, idioma) => z?.[idioma] || z?.es || "";
