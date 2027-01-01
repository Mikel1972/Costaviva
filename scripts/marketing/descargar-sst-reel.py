"""Temperatura del agua diaria (L4, observada) para el reel del agua que se enfría.

Sin IA y gratis. Lo lanza a mano datos-reel-sst.yml: descarga la SST diaria
sin huecos de Copernicus Marine en una caja del golfo de Bizkaia y la guarda
en un NetCDF compacto (int16 en centésimas de °C, zlib) que el workflow sube
como artefacto. El vídeo se monta fuera (no publica nada).

Producto: SST_ATL_SST_L4_NRT_OBSERVATIONS_010_025 (ODYSSEA L4 NWS/IBI, DOI 10.48670/moi-00152),
dataset IFREMER-ATL-SST-L4-NRT-OBS_FULL_TIME_SERIE, analysed_sst (K), 0,02°.
Crédito obligatorio: «Generated using E.U. Copernicus Marine Service
Information» + DOI.

Credenciales: COPERNICUSMARINE_SERVICE_USERNAME / _PASSWORD en el entorno
(las lee el toolbox; este script nunca las imprime).
"""
import argparse
import sys

import numpy as np

DATASET = "IFREMER-ATL-SST-L4-NRT-OBS_FULL_TIME_SERIE"
DOI = "10.48670/moi-00152"


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--desde", required=True, help="AAAA-MM-DD")
    p.add_argument("--hasta", default="", help="AAAA-MM-DD (vacío = último día disponible)")
    p.add_argument("--caja", default="-10.5,41,-1,49", help="lon_min,lat_min,lon_max,lat_max")
    p.add_argument("--salida", required=True)
    a = p.parse_args()

    import copernicusmarine
    import xarray as xr

    lon0, lat0, lon1, lat1 = (float(x) for x in a.caja.split(","))
    ds = copernicusmarine.open_dataset(
        dataset_id=DATASET,
        variables=["analysed_sst"],
        minimum_longitude=lon0, maximum_longitude=lon1,
        minimum_latitude=lat0, maximum_latitude=lat1,
        start_datetime=f"{a.desde}T00:00:00",
        end_datetime=f"{a.hasta}T23:59:59" if a.hasta else None,
    )
    sst = ds["analysed_sst"].load() - 273.15
    sst = sst.where(np.isfinite(sst))
    if sst.sizes.get("time", 0) == 0:
        sys.exit("sin días en el rango")
    t = sst["time"].values
    print(f"dias={len(t)} desde={str(t[0])[:10]} hasta={str(t[-1])[:10]} "
          f"rejilla={sst.sizes['latitude']}x{sst.sizes['longitude']}")
    v = sst.values
    print(f"min={np.nanmin(v):.2f} max={np.nanmax(v):.2f} "
          f"media_primer_dia={np.nanmean(v[0]):.2f} media_ultimo_dia={np.nanmean(v[-1]):.2f}")
    out = xr.Dataset({"sst": sst.astype("float32")})
    out["sst"].attrs = {"units": "degC", "long_name": "sea surface temperature (L4 analysis)"}
    out.attrs = {
        "source": f"Copernicus Marine {DATASET}",
        "doi": DOI,
        "credit": "Generated using E.U. Copernicus Marine Service Information",
    }
    enc = {"sst": {"dtype": "int16", "scale_factor": 0.01, "_FillValue": -32768,
                   "zlib": True, "complevel": 5}}
    out.to_netcdf(a.salida, encoding=enc)


if __name__ == "__main__":
    main()
