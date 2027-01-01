# The people and their suits

These scripts make everything in `src/scans/people`: the suit everybody wears and the three sets of armor. You only need them to change a shape; the game itself reads the finished files.

1. Get a copy of the MakeHuman base body (CC0): `git clone https://github.com/makehumancommunity/mpfb2`, and set `MPFB` to that folder.
2. `pip install numpy scipy numba pillow bpy trimesh embreex xatlas scikit-image fast-simplification fonttools brotli`
3. Run `tools/people/all.sh` in an empty folder. It takes a few minutes.

| File | What it does |
| --- | --- |
| `human.py`, `pose.py` | the body: build, height, how it stands, and the joints |
| `cloth2.py` (with `cloth.py`) | lets the fabric hang on the body until it has real folds |
| `kit.py`, `cover.py`, `sdf.py` | helmet, gloves, boots, pack, belt and straps |
| `sets.py` | the armor plates of Guard, Bulwark and Meridian |
| `suitpaint.py` | colours, stripes, badges and lettering |
| `base.py`, `setbake.py`, `bake.py`, `pack.py` | make the near and the far shape, the pictures and the small files |
| `view.py` | a quick picture of a shape while working on it |

Armor plates are added on top of the suit, and the parts of the suit they replace are left out (`slot` in `base.py`).
