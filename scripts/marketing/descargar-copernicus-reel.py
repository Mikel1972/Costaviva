"""Datos de Copernicus Marine para reels (oleaje, corrientes, temperatura).

Sin IA y gratis. Lo lanza a mano datos-reel-copernicus.yml: recorta uno de
los conjuntos de la lista cerrada CONJUNTOS en una caja y unas fechas, y lo
guarda en un NetCDF compacto (int16 con escala, zlib) que el workflow sube
como artefacto. El vídeo se monta fuera; esto no publica nada.

Crédito obligatorio en el vídeo: «Datos: Copernicus Marine Service (E.U.)»
(«Generated using E.U. Copernicus Marine Service Information» + DOI).

Credenciales: COPERNICUSMARINE_SERVICE_USERNAME / _PASSWORD en el entorno
(las lee el toolbox; este script nunca las imprime).
"""
import argparse
import sys

import numpy as np

# clave -> (dataset, variables, escala int16, producto, DOI)
CONJUNTOS = {
    # Oleaje IBI horario (instantáneo): altura significativa y dirección de donde viene.
    "olas-ibi": ("cmems_mod_ibi_wav_anfc_0.027deg_PT1H-i", ["VHM0", "VMDR"],
                 {"VHM0": 0.01, "VMDR": 0.1}, "IBI_ANALYSISFORECAST_WAV_005_005", "10.48670/moi-00025"),
    # Corriente de superficie IBI horaria (medias, CON marea).
    "corrientes-ibi": ("cmems_mod_ibi_phy_anfc_0.027deg-2D_PT1H-m", ["uo", "vo"],
                       {"uo": 0.001, "vo": 0.001}, "IBI_ANALYSISFORECAST_PHY_005_001", "10.48670/moi-00027"),
    # Temperatura del agua observada L4 diaria, global (OSTIA, 0,05°).
    "sst-global": ("METOFFICE-GLO-SST-L4-NRT-OBS-SST-V2", ["analysed_sst"],
                   {"analysed_sst": 0.01}, "SST_GLO_SST_L4_NRT_OBSERVATIONS_010_001", "10.48670/moi-00165"),
    # Temperatura del agua observada L4 diaria, Atlántico NE (ODYSSEA, 0,02°).
    "sst-atl": ("IFREMER-ATL-SST-L4-NRT-OBS_FULL_TIME_SERIE", ["analysed_sst"],
                {"analysed_sst": 0.01}, "SST_ATL_SST_L4_NRT_OBSERVATIONS_010_025", "10.48670/moi-00152"),
}


def fecha(s, fin):
    if not s:
        return None
    if "T" in s:
        return s + ":00:00" if len(s) == 13 else s
    return s + ("T23:59:59" if fin else "T00:00:00")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--conjunto", required=True, choices=sorted(CONJUNTOS))
    p.add_argument("--desde", required=True, help="AAAA-MM-DD o AAAA-MM-DDTHH")
    p.add_argument("--hasta", default="", help="igual; vacío = el último disponible")
    p.add_argument("--caja", required=True, help="lon_min,lat_min,lon_max,lat_max")
    p.add_argument("--paso", type=int, default=1, help="quedarse con 1 de cada N celdas")
    p.add_argument("--salida", required=True)
    a = p.parse_args()

    import copernicusmarine
    import xarray as xr

    dataset, variables, escala, producto, doi = CONJUNTOS[a.conjunto]
    lon0, lat0, lon1, lat1 = (float(x) for x in a.caja.split(","))
    ds = copernicusmarine.open_dataset(
        dataset_id=dataset, variables=variables,
        minimum_longitude=lon0, maximum_longitude=lon1,
        minimum_latitude=lat0, maximum_latitude=lat1,
        start_datetime=fecha(a.desde, False), end_datetime=fecha(a.hasta, True),
    )
    if "depth" in ds.dims:
        ds = ds.isel(depth=0)
    paso = max(1, min(8, a.paso))
    ds = ds[variables].isel(latitude=slice(None, None, paso), longitude=slice(None, None, paso)).load()
    if "analysed_sst" in ds:
        ds["analysed_sst"] = ds["analysed_sst"] - 273.15
        ds["analysed_sst"].attrs["units"] = "degC"
    t = ds["time"].values
    if len(t) == 0:
        sys.exit("sin datos en el rango")
    print(f"conjunto={a.conjunto} dataset={dataset} pasos={len(t)} desde={str(t[0])[:16]} "
          f"hasta={str(t[-1])[:16]} rejilla={ds.sizes['latitude']}x{ds.sizes['longitude']}")

    # Resumen diario en el log para elegir la ventana del vídeo.
    v0 = variables[0]
    if a.conjunto == "corrientes-ibi":
        serie = np.hypot(ds["uo"], ds["vo"])
        nombre = "velocidad m/s"
    else:
        serie = ds[v0]
        nombre = v0
    dia = serie.resample(time="1D")
    mx, md = dia.max(dim=["time", "latitude", "longitude"]), dia.mean(dim=["time", "latitude", "longitude"])
    for d, x, m in zip(mx["time"].values, mx.values, md.values):
        print(f"{str(d)[:10]} {nombre} max={x:.2f} media={m:.2f}")

    enc = {}
    for v in variables:
        ds[v] = ds[v].astype("float32")
        enc[v] = {"dtype": "int16", "scale_factor": escala[v], "_FillValue": -32768,
                  "zlib": True, "complevel": 5}
    ds.attrs = {"source": f"Copernicus Marine {producto} / {dataset}", "doi": doi,
                "credit": "Generated using E.U. Copernicus Marine Service Information"}
    ds.to_netcdf(a.salida, encoding=enc)


if __name__ == "__main__":
    main()
