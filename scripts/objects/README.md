# Scene objects (public/objects/*.webp)

Each screen's big picture is one real object, cut out on a transparent ground with a soft studio shadow.
They are rendered from free **Poly Haven** 3D models (CC0) in the same light as Ava.

1. `python3 -I get.py` (run from a scratch folder): downloads the glTF models listed in `PICK` into `m/`.
2. Link three.js next to them (`ln -s <repo>/node_modules/three three`), serve the folder (`python3 -m http.server 8766`),
   then `node shoot.cjs '[["think","lightbulb_01"], …]'` renders `out/<scene>.png`
   (options per job: `keep=<regex>` keeps only matching parts, `noglass=1`, `yaw=`, `pitch=`).
3. `python3 post.py <repo>/public/objects` trims each render to its object and pads it to 16:10 WebP with alpha.

The job list used for the app is in the commit that added this folder (and `docs/licenses.md` lists the models).
