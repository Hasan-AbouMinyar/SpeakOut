# Ava's 3D render

`public/robot/<colour>.webp` are renders of one procedural three.js model (rounded head, black glass screen,
ear disc and fin, lathe body, capsule arms and legs; studio key + rim light, RoomEnvironment reflections).
The face is **not** in the render: `src/companion/MimoBall.tsx` draws it in light on the screen, so it can
blink, look around and talk. three.js is only needed to re-render, so it is not a dependency of the app.

## Re-render

```sh
T="$TMPDIR/robot"; mkdir -p "$T/out" && cp scripts/robot/* "$T/" && cd "$T"
npm i three@0.170.0
python3 -m http.server 8765 &          # ES modules need http://, not file://
for pair in blue:#1b3254 pink:#8a3553 yellow:#9a7322 mint:#25705a orange:#a24d26 lilac:#4f4390; do
  node shot.cjs "${pair#*:}" "out/${pair%%:*}.png"   # prints the screen corners (0–100 units)
done
```

Then resize each PNG to 512×512 WebP (quality 88) into `public/robot/`.
If you move the camera or the head, update `FACE_ON_SCREEN` in `MimoBall.tsx`: a least-squares affine fit
from the face space (screen = x 16…80, y 16…57) to the four corners `shot.cjs` prints.
