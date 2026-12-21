"""April 2026 English ICB boundaries. Reuse the NHS Pilot Atlas projection and simplify shared borders together."""

import json

from collect import CACHE


def geography(practices):
    import shapely as sh
    from pyproj import Transformer

    f = json.loads((CACHE / "area.json").read_bytes())["features"]
    ids = [v["properties"]["ICB26CD"] for v in f]
    boards = {p["ONS_ICB_CODE"]: p["ICB_CODE"] for p in practices}
    assert sorted(ids) == sorted(boards)
    # Project into metres and simplify all shared borders together.
    trans = Transformer.from_crs(4326, 27700, always_xy=True)
    shapes = [
        sh.transform(
            sh.geometry.shape(v["geometry"]), trans.transform, interleaved=False
        )
        for v in f
    ]
    assert sh.coverage_is_valid(shapes)
    shapes = sh.coverage_simplify(shapes, 240)
    points = {}
    for i, g in zip(ids, shapes):
        rings = []
        for part in sh.get_parts(g):
            if part.area < 1000000:
                continue
            for r in sh.get_rings(part):
                rings.append(
                    "M"
                    + " ".join(
                        f"{round(x / 100)},{round((660000 - y) / 100)}"
                        for x, y in r.coords[:-1]
                    )
                    + "Z"
                )
        cen = max(sh.get_parts(g), key=lambda v: v.area).representative_point()
        points[boards[i]] = [
            "".join(rings),
            round(cen.x / 100),
            round((660000 - cen.y) / 100),
        ]
    return points
