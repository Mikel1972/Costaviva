"""Descarga común de Copernicus Marine para los formatos con previsión (sin IA).

`abrir(producto, caja, desde, hasta)` devuelve un dict con las variables del
producto (horas, lat, lon; N arriba, NaN en tierra), lats, lons y horas
('AAAA-MM-DDTHH:MM' UTC). Credenciales: COPERNICUSMARINE_SERVICE_USERNAME /
_PASSWORD en el entorno.
"""
import numpy as np

MARGEN = 0.12


def abrir(prod, caja, desde, hasta):
    import copernicusmarine
    lon0, lat0, lon1, lat1 = caja
    ds = copernicusmarine.open_dataset(
        dataset_id=prod["dataset"], variables=prod["variables"],
        minimum_longitude=lon0 - MARGEN, maximum_longitude=lon1 + MARGEN,
        minimum_latitude=lat0 - MARGEN, maximum_latitude=lat1 + MARGEN,
        start_datetime=desde, end_datetime=hasta,
    )
    if "depth" in ds.dims:
        ds = ds.isel(depth=0)
    ds = ds[prod["variables"]].load()
    lats = ds["latitude"].values
    out = {}
    for v in prod["variables"]:
        a = ds[v].values.astype(np.float32)
        a[~np.isfinite(a)] = np.nan
        out[v] = a[:, ::-1] if lats[0] < lats[-1] else a
    out["lats"] = lats[::-1] if lats[0] < lats[-1] else lats
    out["lons"] = ds["longitude"].values
    out["horas"] = np.array([str(t)[:16] for t in ds["time"].values])
    return out
