# scripts/us/especies-us.py
# Genera datos/us/especies-us.json: las 10 especies de Florida (EE. UU.,
# fase 1, 2026-12-24) con sus normas de la FWC. Sin IA, sin red.
#
# Normas copiadas a mano de las páginas oficiales de la Florida Fish and
# Wildlife Conservation Commission (myfwc.com/fishing/saltwater/recreational/
# <especie>/), revisadas el 2026-12-24 (FECHA). Cada regla lleva su `url`.
# Nunca FishBase, FAO ni webs de competidores. Hábitat, meses de presencia
# y rango de temperatura del agua son heurística experta (tipo_fuente
# "heuristica_experta", verificado false), escrita por Costaviva.
#
# Uso: python3 -I scripts/us/especies-us.py   (escribe datos/us/especies-us.json)
# test/us-especies.test.js comprueba la forma y las cifras clave.
import json, os

FECHA = "2026-12-24"
BASE = "https://myfwc.com/fishing/saltwater/recreational/"
TODAS = ["us_fl_panhandle", "us_fl_big_bend", "us_fl_tampa_bay", "us_fl_sarasota_bay", "us_fl_charlotte_harbor",
         "us_fl_southwest", "us_fl_keys", "us_fl_southeast", "us_fl_indian_river_lagoon", "us_fl_northeast"]
GOLFO = ["us_fl_panhandle", "us_fl_big_bend", "us_fl_tampa_bay", "us_fl_sarasota_bay", "us_fl_charlotte_harbor", "us_fl_southwest"]
ATLANTICO = ["us_fl_keys", "us_fl_southeast", "us_fl_indian_river_lagoon", "us_fl_northeast"]
SUR = ["us_fl_charlotte_harbor", "us_fl_southwest", "us_fl_keys", "us_fl_southeast"]
ANIO = list(range(1, 13))
FIN_FEB = [2, 29]  # "end of February" (el 29 cubre los bisiestos)


def meses(a, b):
    return [((a - 1 + i) % 12) + 1 for i in range((b - a) % 12 + 1)]


def presencia(por_area, criterio_en, criterio_es):
    return {a: {"meses": m, "tipo_fuente": "heuristica_experta", "verificado": False,
                "criterio_en": criterio_en, "criterio": criterio_es} for a, m in por_area.items()}


def regla(areas, url, **k):
    r = {"areas": areas, "url": url, "fecha_revision": FECHA}
    r.update(k)
    return r


def cm(pulgadas):
    return round(pulgadas * 2.54, 1)


def especie(id_, en, es, cientifico, emoji, habitat_en, habitat_es, modalidades, pres, temp, reglas, pagina,
            freza=None, notas=None):
    tallas = []
    for r in reglas:
        t = r.get("talla") or {}
        if t.get("min_in") is not None:
            for a in r["areas"]:
                tallas.append({"jurisdiccion": "US-FL-" + a, "valor_cm": cm(t["min_in"]), "valor_in": t["min_in"],
                               "medida": t.get("medida", "TL"), "fuente": "fwc", "url": r["url"],
                               "fecha_revision": FECHA, "ambito": "Florida (FWC)", "ambito_en": "Florida (FWC)"})
    return {
        "id": id_, "pais": "us", "grupo": "pez", "emoji": emoji,
        "nombres": {"en": en, "es": es},
        "nombres_nota": "Nombre en español orientativo (traducción de Costaviva); el oficial es el inglés de la FWC.",
        "cientifico": cientifico,
        "habitat": {"valor_en": habitat_en, "valor": habitat_es, "tipo_fuente": "heuristica_experta", "verificado": False},
        "modalidades": {m: {"aplica": True, "tipo_fuente": "heuristica_experta"} for m in modalidades},
        "presencia": pres,
        "freza": {"por_region": freza or {}},
        "temperatura_agua": {"rango": temp, "tipo_fuente": "heuristica_experta", "verificado": False,
                             "nota": "Rango orientativo de Costaviva (no es de la FWC)."},
        "talla_minima": tallas,
        "normas_fwc": reglas,
        "notas_fwc": notas or [],
        "url_fwc": pagina,
        "fecha_revision": FECHA,
        "cebos": [],
    }


U = lambda s: BASE + s + "/"
ESP = []

# --- Snook (robalo) --------------------------------------------------------
u = U("snook")
nota_snook = {"en": "Snook permit plus a recreational saltwater fishing license. Hook and line only. Must remain whole until landed ashore.",
              "es": "Permiso de snook además de la licencia de pesca recreativa en agua salada. Solo caña y anzuelo. Entero hasta tierra."}
ESP.append(especie(
    "us-snook", "Common snook", "Róbalo (snook)", "Centropomus undecimalis", "🐟",
    "Inshore: mangrove shorelines, inlets, passes, bridges, piers and beaches; very sensitive to cold water.",
    "Costero: manglares, bocanas, pasos, puentes, muelles y playas; muy sensible al agua fría.",
    ["costa", "embarcacion"],
    presencia({**{a: ANIO for a in SUR + ["us_fl_tampa_bay", "us_fl_sarasota_bay", "us_fl_indian_river_lagoon"]},
               "us_fl_northeast": meses(4, 11), "us_fl_big_bend": meses(4, 11), "us_fl_panhandle": meses(5, 10)},
              "Subtropical; scarce in winter north of Tampa Bay and Cape Canaveral (expert heuristic).",
              "Subtropical; escaso en invierno al norte de Tampa Bay y de Cabo Cañaveral (heurística experta)."),
    [22, 30],
    [regla(["us_fl_panhandle", "us_fl_big_bend", "us_fl_tampa_bay", "us_fl_sarasota_bay"], u,
           cerrado=[{"desde": [12, 1], "hasta": FIN_FEB}, {"desde": [5, 1], "hasta": [8, 31]}],
           talla={"min_in": 28, "max_in": 33, "medida": "TL", "slot": True}, cupo={"persona": 1}, nota=nota_snook),
     regla(["us_fl_charlotte_harbor", "us_fl_southwest", "us_fl_keys"], u,
           cerrado=[{"desde": [12, 1], "hasta": FIN_FEB}, {"desde": [5, 1], "hasta": [9, 30]}],
           talla={"min_in": 28, "max_in": 33, "medida": "TL", "slot": True}, cupo={"persona": 1}, nota=nota_snook),
     regla(["us_fl_southeast", "us_fl_indian_river_lagoon", "us_fl_northeast"], u,
           cerrado=[{"desde": [12, 15], "hasta": [1, 31]}, {"desde": [6, 1], "hasta": [8, 31]}],
           talla={"min_in": 28, "max_in": 32, "medida": "TL", "slot": True}, cupo={"persona": 1}, nota=nota_snook)],
    u))

# --- Red drum (corvina roja) ------------------------------------------------
u = U("red-drum")
nota_rd = {"en": "Hook and line or cast net. No spearing, gigging or snatch hooking. Must remain whole until landed ashore.",
           "es": "Caña o atarraya. Prohibido arpón, fisga y enganchar a tirón. Entera hasta tierra."}
ESP.append(especie(
    "us-red-drum", "Red drum (redfish)", "Corvina roja (redfish)", "Sciaenops ocellatus", "🐟",
    "Shallow flats, oyster bars, marsh edges, docks, inlets and the surf.",
    "Bajos, bancos de ostras, orillas de marisma, muelles, bocanas y rompiente.",
    ["costa", "embarcacion"],
    presencia({a: ANIO for a in TODAS}, "Resident all year statewide (expert heuristic).", "Residente todo el año en todo el estado (heurística experta)."),
    [15, 30],
    [regla(["us_fl_panhandle", "us_fl_big_bend", "us_fl_northeast"], u, talla={"min_in": 18, "max_in": 27, "medida": "TL", "slot": True},
           cupo={"persona": 1, "barco": 4}, nota=nota_rd),
     regla(["us_fl_tampa_bay", "us_fl_sarasota_bay", "us_fl_charlotte_harbor", "us_fl_southwest", "us_fl_keys", "us_fl_southeast"], u,
           talla={"min_in": 18, "max_in": 27, "medida": "TL", "slot": True}, cupo={"persona": 1, "barco": 2}, nota=nota_rd),
     regla(["us_fl_indian_river_lagoon"], u, captura_suelta=True,
           nota={"en": "Indian River Lagoon region: catch-and-release only.", "es": "Región de Indian River Lagoon: solo captura y suelta."})],
    u, notas=[{"en": "4 fish per person transport limit on land, away from the fishing site.",
               "es": "En tierra, lejos del pesquero, como mucho 4 por persona en el transporte."}]))

# --- Spotted seatrout (corvinata) --------------------------------------------
u = U("spotted-seatrout")
uno_mas = {"en": "One fish over 19\" allowed per vessel (or per person from shore), within the bag limit.",
           "es": "Se puede quedar uno de más de 19\" por barco (o por persona desde tierra), dentro del cupo."}
ninguno = {"en": "No fish over 19\" may be kept.", "es": "No se puede quedar ninguno de más de 19\"."}
T = {"min_in": 15, "max_in": 19, "medida": "TL", "slot": True}
ESP.append(especie(
    "us-spotted-seatrout", "Spotted seatrout", "Corvinata pintada (seatrout)", "Cynoscion nebulosus", "🐟",
    "Seagrass flats, channel edges and docks in every major estuary; also around piers and in the surf.",
    "Praderas marinas, bordes de canal y muelles de todos los estuarios grandes; también muelles y rompiente.",
    ["costa", "embarcacion"],
    presencia({a: ANIO for a in TODAS}, "Resident all year statewide (expert heuristic).", "Residente todo el año en todo el estado (heurística experta)."),
    [15, 28],
    [regla(["us_fl_panhandle"], u, cerrado=[{"desde": [2, 1], "hasta": FIN_FEB}], talla=T, cupo={"persona": 3}, nota=uno_mas),
     regla(["us_fl_big_bend"], u, talla=T, cupo={"persona": 5}, nota=uno_mas),
     regla(["us_fl_tampa_bay", "us_fl_sarasota_bay", "us_fl_charlotte_harbor", "us_fl_southwest", "us_fl_keys", "us_fl_southeast"], u,
           talla=T, cupo={"persona": 3}, nota=uno_mas),
     regla(["us_fl_indian_river_lagoon"], u, cerrado=[{"desde": [11, 1], "hasta": [12, 31]}], talla=T, cupo={"persona": 2}, nota=ninguno),
     regla(["us_fl_northeast"], u, talla=T, cupo={"persona": 3}, nota=ninguno)],
    u))

# --- Tarpon (sábalo) -----------------------------------------------------------
u = U("tarpon")
ESP.append(especie(
    "us-tarpon", "Tarpon", "Sábalo real (tarpón)", "Megalops atlanticus", "🐟",
    "Passes, inlets, bridges, beaches and rivers; migrates along both coasts in late spring and summer.",
    "Pasos, bocanas, puentes, playas y ríos; migra por las dos costas a final de primavera y en verano.",
    ["costa", "embarcacion"],
    presencia({**{a: ANIO for a in ["us_fl_keys", "us_fl_southeast", "us_fl_southwest", "us_fl_charlotte_harbor"]},
               "us_fl_tampa_bay": meses(4, 10), "us_fl_sarasota_bay": meses(4, 10), "us_fl_big_bend": meses(5, 9),
               "us_fl_panhandle": meses(6, 9), "us_fl_indian_river_lagoon": meses(5, 10), "us_fl_northeast": meses(6, 10)},
              "Year-round in the south; spring-summer run further north (expert heuristic).",
              "Todo el año en el sur; más al norte, con la migración de primavera y verano (heurística experta)."),
    [24, 32],
    [regla(TODAS, u, captura_suelta=True,
           nota={"en": "Catch-and-release only. Tarpon over 40\" must stay in the water (one tarpon tag per person per year only for a state or world record). Hook and line only.",
                 "es": "Solo captura y suelta. Los de más de 40\" no se sacan del agua (una etiqueta por persona y año, solo para un récord). Solo caña y anzuelo."})],
    u, notas=[{"en": "Boca Grande Pass: no gear with the weight hanging below the hook, all year; April to June, at most 3 lines per vessel and no breakaway gear.",
               "es": "Paso de Boca Grande: prohibido el aparejo con el peso por debajo del anzuelo todo el año; de abril a junio, como mucho 3 líneas por barco y sin aparejo de desprendimiento."}]))

# --- Gray (mangrove) snapper -------------------------------------------------------
u = U("snappers")
ESP.append(especie(
    "us-gray-snapper", "Gray snapper (mangrove snapper)", "Pargo prieto (mangrove snapper)", "Lutjanus griseus", "🐟",
    "Mangroves, docks, bridges, piers and jetties inshore; reefs and wrecks offshore.",
    "Manglares, muelles, puentes y espigones en la costa; arrecifes y pecios mar adentro.",
    ["costa", "embarcacion"],
    presencia({**{a: ANIO for a in SUR + ["us_fl_tampa_bay", "us_fl_sarasota_bay", "us_fl_indian_river_lagoon"]},
               "us_fl_northeast": meses(4, 11), "us_fl_big_bend": meses(4, 11), "us_fl_panhandle": meses(5, 11)},
              "Year-round in the south; warm months in the north (expert heuristic).",
              "Todo el año en el sur; meses cálidos en el norte (heurística experta)."),
    [20, 30],
    [regla(TODAS, u, talla={"min_in": 10, "medida": "TL"}, cupo={"persona": 5},
           nota={"en": "State waters: 10\" TL, 5 per person within the 10-snapper aggregate. Federal waters: 12\" TL, 10 per person. Open year-round.",
                 "es": "Aguas estatales: 10\" TL, 5 por persona dentro del cupo conjunto de 10 pargos. Aguas federales: 12\" TL, 10 por persona. Abierto todo el año."})],
    u, notas=[{"en": "State Reef Fish Survey sign-up is required to fish for snappers from a boat.",
               "es": "Para pescar pargos desde barco hay que apuntarse a la State Reef Fish Survey."}]))

# --- Sheepshead ---------------------------------------------------------------
u = U("sheepshead")
ESP.append(especie(
    "us-sheepshead", "Sheepshead", "Sargo chopa (sheepshead)", "Archosargus probatocephalus", "🐟",
    "Pilings, bridges, piers, jetties and oyster bars; feeds on barnacles, crabs and shellfish.",
    "Pilotes, puentes, muelles, espigones y bancos de ostras; come percebes, cangrejos y marisco.",
    ["costa", "embarcacion"],
    presencia({a: ANIO for a in TODAS}, "Year-round; best in late winter and early spring (expert heuristic).",
              "Todo el año; lo mejor a final de invierno y principio de primavera (heurística experta)."),
    [12, 26],
    [regla(TODAS, u, talla={"min_in": 12, "medida": "TL"}, cupo={"persona": 8, "barco_marzo_abril": 50},
           nota={"en": "Open year-round. Vessel limit of 50 per trip in March and April.",
                 "es": "Abierto todo el año. En marzo y abril, como mucho 50 por barco y salida."})],
    u, freza={a: {"meses": [2, 3, 4], "tipo_fuente": "heuristica_experta", "verificado": False} for a in TODAS}))

# --- Florida pompano -------------------------------------------------------------
u = U("permit")
ESP.append(especie(
    "us-florida-pompano", "Florida pompano", "Pámpano de Florida", "Trachinotus carolinus", "🐟",
    "The surf zone of sandy beaches, troughs and passes; a classic surf-fishing target.",
    "Rompiente de playas de arena, canales y pasos; clásico del surfcasting.",
    ["costa", "embarcacion"],
    presencia({**{a: ANIO for a in TODAS}, "us_fl_panhandle": meses(3, 11), "us_fl_northeast": meses(3, 12)},
              "Moves along the beaches with water temperature (expert heuristic).",
              "Se mueve por las playas según la temperatura del agua (heurística experta)."),
    [18, 28],
    [regla(TODAS, u, talla={"min_in": 11, "medida": "FL"}, cupo={"persona": 6},
           nota={"en": "Open year-round. Hook and line, cast net and beach or haul seine only; no snatching.",
                 "es": "Abierto todo el año. Solo caña, atarraya y red de playa; prohibido enganchar a tirón."})],
    u))

# --- Cobia ------------------------------------------------------------------
u = U("cobia")
ESP.append(especie(
    "us-cobia", "Cobia", "Cobia", "Rachycentron canadum", "🐟",
    "Follows rays, turtles and buoys near the coast; spring run along the Panhandle beaches and piers.",
    "Sigue a rayas, tortugas y boyas cerca de la costa; pasa en primavera por las playas y muelles del Panhandle.",
    ["costa", "embarcacion"],
    presencia({**{a: meses(11, 4) for a in ["us_fl_keys", "us_fl_southeast", "us_fl_southwest"]},
               **{a: meses(3, 10) for a in ["us_fl_panhandle", "us_fl_big_bend", "us_fl_northeast"]},
               **{a: meses(2, 11) for a in ["us_fl_tampa_bay", "us_fl_sarasota_bay", "us_fl_charlotte_harbor", "us_fl_indian_river_lagoon"]}},
              "Migratory: winter in the south, spring-summer in the north (expert heuristic).",
              "Migratoria: invierno en el sur, primavera y verano en el norte (heurística experta)."),
    [20, 29],
    [regla(TODAS, u, talla={"min_in": 36, "medida": "FL"}, cupo={"persona": 1, "barco": 2},
           nota={"en": "1 per person or 2 per vessel, whichever is less (state and federal waters).",
                 "es": "1 por persona o 2 por barco, lo que sea menos (aguas estatales y federales)."})],
    u))

# --- Spanish mackerel ------------------------------------------------------------
u = U("spanish-mackerel")
ESP.append(especie(
    "us-spanish-mackerel", "Spanish mackerel", "Carite pintado (Spanish mackerel)", "Scomberomorus maculatus", "🐟",
    "Fast schools off beaches, piers and passes, following baitfish.",
    "Bancos rápidos frente a playas, muelles y pasos, detrás del pescado pasto.",
    ["costa", "embarcacion"],
    presencia({**{a: meses(11, 4) for a in ["us_fl_keys", "us_fl_southeast", "us_fl_southwest"]},
               **{a: meses(3, 11) for a in ["us_fl_panhandle", "us_fl_big_bend", "us_fl_northeast", "us_fl_tampa_bay",
                                            "us_fl_sarasota_bay", "us_fl_charlotte_harbor", "us_fl_indian_river_lagoon"]}},
              "Migratory: winter in the south, spring to fall in the north (expert heuristic).",
              "Migratoria: invierno en el sur, de primavera a otoño en el norte (heurística experta)."),
    [21, 29],
    [regla(TODAS, u, talla={"min_in": 12, "medida": "FL"}, cupo={"persona": 15},
           nota={"en": "Open year-round. 15 per harvester.", "es": "Abierto todo el año. 15 por pescador."})],
    u))

# --- Gag grouper -------------------------------------------------------------
u = U("groupers")
ESP.append(especie(
    "us-gag", "Gag grouper", "Abadejo (gag grouper)", "Mycteroperca microlepis", "🐟",
    "Ledges, reefs and wrecks offshore; juveniles in seagrass beds and nearshore rocks.",
    "Escalones, arrecifes y pecios mar adentro; los jóvenes en praderas y piedras cerca de la costa.",
    ["embarcacion"],
    presencia({a: ANIO for a in TODAS}, "Resident offshore all year (expert heuristic).", "Residente mar adentro todo el año (heurística experta)."),
    [16, 27],
    [regla(GOLFO, u, cerrado=[{"desde": [1, 1], "hasta": [12, 31], "hasta_fecha": "2027-09-01"}], talla={"min_in": 24, "medida": "TL"},
           cupo={"persona": 2},
           nota={"en": "Gulf (excluding Monroe County state waters): closed until September 1, 2027. When open: 24\" TL, 2 per person within the 4-grouper aggregate; captain and crew 0.",
                 "es": "Golfo (sin las aguas estatales de Monroe): cerrado hasta el 1 de septiembre de 2027. Cuando abra: 24\" TL, 2 por persona dentro del cupo conjunto de 4 meros; patrón y tripulación, 0."}),
     regla(ATLANTICO, u, abierto=[{"desde": [5, 1], "hasta": [8, 1]}], talla={"min_in": 24, "medida": "TL"}, cupo={"persona": 1, "barco": 2},
           nota={"en": "Atlantic (including Monroe County state waters): open May 1 – August 1. 1 gag or black grouper within the 3-grouper aggregate; 2 gag/black per vessel per day; for-hire captain and crew may not keep any.",
                 "es": "Atlántico (con las aguas estatales de Monroe): abierto del 1 de mayo al 1 de agosto. 1 gag o mero negro dentro del cupo conjunto de 3 meros; 2 gag/negro por barco y día; patrón y tripulación de barcos de alquiler, ninguno."})],
    u, notas=[{"en": "State Reef Fish Survey sign-up is required to fish for grouper in Florida waters.",
               "es": "Para pescar meros en aguas de Florida hay que apuntarse a la State Reef Fish Survey."}]))

salida = {
    "version": FECHA,
    "pais": "us",
    "fuente": {"id": "fwc", "nombre": "Florida Fish and Wildlife Conservation Commission (FWC)", "url": BASE,
               "fecha_revision": FECHA,
               "aviso_en": "Rules summarized from the FWC on " + FECHA + ". Regulations change: always check myfwc.com before you keep a fish.",
               "aviso": "Normas resumidas de la FWC el " + FECHA + ". Cambian: compruébalas siempre en myfwc.com antes de quedarte un pez."},
    "areas": TODAS,
    "especies": ESP,
}
ruta = os.path.join(os.path.dirname(__file__), "..", "..", "datos", "us", "especies-us.json")
with open(ruta, "w", encoding="utf-8") as f:
    json.dump(salida, f, ensure_ascii=False, indent=1)
    f.write("\n")
print(len(ESP), "especies ->", os.path.normpath(ruta))
