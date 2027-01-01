"""Datos del formato «afloramiento» (Galicia y Portugal): las últimas 2
semanas de
  - temperatura del agua L4 (producto de la zona, sst_corta.py);
  - viento y tensión del viento observados (satélite + modelo) de Copernicus
    Marine WIND_GLO_PHY_L4_NRT_012_004 (0,125°, horario; DOI 10.48670/moi-00305),
    media de cada día, en la caja de la zona;
  - clorofila L4 sin huecos de Copernicus Marine
    OCEANCOLOUR_ATL_BGC_L4_NRT_009_116 (1 km, diaria; DOI 10.48670/moi-00288).
Todo con la licencia de Copernicus Marine (gratis, uso comercial con cita).

Uso: python descargar.py --zona id --salida x.npz [--hasta AAAA-MM-DD]
"""
import argparse
import datetime as dt
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402
import sst_corta  # noqa: E402

DIAS = 16
VIENTO = {"dataset": "cmems_obs-wind_glo_phy_nrt_l4_0.125deg_PT1H", "doi": "10.48670/moi-00305",
          "variables": ["eastward_wind", "northward_wind", "eastward_stress", "northward_stress"]}
CLOROFILA = {"dataset": "cmems_obs-oc_atl_bgc-plankton_nrt_l4-gapfree-multi-1km_P1D", "doi": "10.48670/moi-00288", "variables": ["CHL"]}
MARGEN = 0.15


def abrir(prod, c, desde, hasta):
    import copernicusmarine
    lon0, lat0, lon1, lat1 = c
    ds = copernicusmarine.open_dataset(
        dataset_id=prod["dataset"], variables=prod["variables"],
        minimum_longitude=lon0 - MARGEN, maximum_longitude=lon1 + MARGEN,
        minimum_latitude=lat0 - MARGEN, maximum_latitude=lat1 + MARGEN,
        start_datetime=f"{desde}T00:00:00", end_datetime=f"{hasta}T23:59:59")
    ds = ds.load()
    lats = ds["latitude"].values
    al_reves = lats[0] < lats[-1]
    out = {"lats": lats[::-1] if al_reves else lats, "lons": ds["longitude"].values,
           "fechas": np.array([str(t)[:10] for t in ds["time"].values])}
    for v in prod["variables"]:
        a = ds[v].values.astype(np.float32)
        a[~np.isfinite(a)] = np.nan
        out[v] = a[:, ::-1] if al_reves else a
    return out


def diario(d, variables):
    """Medias de cada día (los datos de viento son horarios)."""
    dias = sorted(set(d["fechas"].tolist()))
    out = {v: np.stack([np.nanmean(d[v][d["fechas"] == f], axis=0) for f in dias]) for v in variables}
    out["fechas"] = np.array(dias)
    return out


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--zona", required=True)
    p.add_argument("--salida", required=True)
    p.add_argument("--hasta", default="")
    a = p.parse_args()
    z, _ = comun.zona(a.zona)
    c = comun.caja(z)
    s = sst_corta.bajar(a.zona, DIAS, a.hasta, minimo=10)
    desde, hasta = str(s["fechas"][0]), str(s["fechas"][-1])
    w = abrir(VIENTO, c, desde, hasta)
    wd = diario(w, VIENTO["variables"])
    # La clorofila llega con 1-2 días de retraso: se pide hasta hoy.
    fin_chl = (dt.date.fromisoformat(hasta) + dt.timedelta(days=3)).isoformat()
    ch = abrir(CLOROFILA, c, desde, min(fin_chl, a.hasta or fin_chl))
    np.savez_compressed(
        a.salida, sst=s["sst"], lats=s["lats"], lons=s["lons"], fechas=s["fechas"], dataset=s["dataset"], doi=s["doi"], producto=s["producto"],
        u=wd["eastward_wind"], v=wd["northward_wind"], tx=wd["eastward_stress"], ty=wd["northward_stress"],
        v_lats=w["lats"], v_lons=w["lons"], v_fechas=wd["fechas"], v_doi=VIENTO["doi"],
        chl=ch["CHL"], c_lats=ch["lats"], c_lons=ch["lons"], c_fechas=ch["fechas"], c_doi=CLOROFILA["doi"])
    print(f"{a.zona}: SST {desde} → {hasta}; viento {len(wd['fechas'])} días; clorofila {len(ch['fechas'])} días ({ch['fechas'][0]} → {ch['fechas'][-1]})", flush=True)


if __name__ == "__main__":
    main()
