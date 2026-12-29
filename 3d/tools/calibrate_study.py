"""Where the notebook painting's camera stands in the study.

The study is two paintings projected onto one simple room (camera mapping):
  R  the room painting (01-observatory-room.webp): the view in through the doorway
  D  the notebook painting (desktop/origins.webp): the view down at the desk
R is chosen by hand (below); the room's planes are where R's own pixels land. This script then
finds the camera D from which the notebook painting's landmarks fall on those same places, by
least squares. Prints the constants used in src/world3d/study.js.

  python3 3d/tools/calibrate_study.py
"""
import json
import numpy as np

W, H = 1672, 941
# ── R: at the top of the steps, 1.8 m outside the door plane (the stone jambs at the painting's
# edges are the 2 m doorway). Its horizon is put on row 250, well above the frame's middle: only
# then is the desk top, which the painting shows from above, a level surface. ──
import sys
Y0 = float(sys.argv[1]) if len(sys.argv) > 1 else 250.0
EYE = float(sys.argv[2]) if len(sys.argv) > 2 else 1.35
R = dict(f=1500.0, y0=Y0, eye=EYE, z=3.45 + 1.8)        # focal (px), horizon row, eye above the floor, z
# desk: its front top edge is row 562 and its feet meet the floor on row 800, at one depth
h_front = h_back = R["eye"] * (1 - (562 - R["y0"]) / (800 - R["y0"]))
ZF = R["f"] * (R["eye"] - h_front) / (562 - R["y0"])      # depth of the desk's front edge
ZB = R["f"] * (R["eye"] - h_front) / (455 - R["y0"])      # and of its back edge, where the wall is
WALL_Z = R["z"] - ZB
DESK_FRONT_Z = R["z"] - ZF
slope = 0.0
print("desk height", round(h_front, 3), "front depth", round(ZF, 2), "back/wall depth", round(ZB, 2),
      "half room width", round((1400 - 836) / R["f"] * ZB, 2))


def ray(px, py):
    return np.array([(px - W / 2) / R["f"], -(py - R["y0"]) / R["f"], -1.0])


def on_desk(px, py):
    d = ray(px, py)
    # eye + d.y Z = h_front + (Z - 4.7) slope
    Z = (h_front - R["eye"]) / d[1]
    return np.array([d[0] * Z, R["eye"] + d[1] * Z, R["z"] - Z])


def on_wall(px, py):
    Z = R["z"] - WALL_Z
    d = ray(px, py)
    return np.array([d[0] * Z, R["eye"] + d[1] * Z, WALL_Z])


# landmark: (where, room painting px, notebook painting px)
MARKS = [
    ("book BL", on_desk, (640, 550), (320, 830)),
    ("book BR", on_desk, (1063, 550), (1368, 828)),
    ("book TL", on_desk, (690, 470), (450, 535)),
    ("book TR", on_desk, (1012, 467), (1215, 535)),
    ("mug", on_desk, (596, 482), (398, 522)),
    ("pencil cup", on_desk, (1193, 490), (1403, 540)),
    ("lamp base", on_desk, (1255, 505), (1505, 570)),
    ("eraser", on_desk, (1095, 521), (1398, 700)),
    ("glass BL", on_wall, (588, 392), (465, 380)),
    ("glass BR", on_wall, (1152, 392), (1233, 380)),
    ("mullion", on_wall, (868, 392), (940, 380)),
]
P3 = np.array([fn(*a) for _, fn, a, _ in MARKS])
UV = np.array([b for *_, b in MARKS], float)


def project(p, X):
    pos, yaw, pitch, f = p[:3], p[3], p[4], p[5]
    fwd = np.array([np.sin(yaw) * np.cos(pitch), np.sin(pitch), -np.cos(yaw) * np.cos(pitch)])
    right = np.cross(fwd, [0, 1, 0]); right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    v = X - pos
    z = v @ fwd
    return np.stack([W / 2 + f * (v @ right) / z, H / 2 - f * (v @ up) / z], 1)


def resid(p):
    return (project(p, P3) - UV).ravel()


# only the notebook must agree: it is what the eye is on when the two paintings change places.
# (The paintings are not one consistent perspective; fitting every landmark at once leaves the
# book 130 px out. Fitting the book alone puts it right and lets the rim of the frame differ.)
BOOK = slice(0, 4)


def book(p):
    return (project(p, P3[BOOK]) - UV[BOOK]).ravel()


best = None
for seed in ([0.0, 1.6, 1.4, 0.0, -0.6, 1200.0], [0.0, 2.2, 0.9, 0.0, -1.0, 1500.0], [0.0, 1.4, 2.0, 0.0, -0.3, 1800.0]):
    p = np.array(seed)
    lam = 1e-3
    for it in range(2000):
        r = book(p)
        J = np.stack([(book(p + np.eye(6)[k] * 1e-5) - r) / 1e-5 for k in range(6)], 1)
        step = np.linalg.solve(J.T @ J + lam * np.diag(np.diag(J.T @ J) + 1e-9), -J.T @ r)
        if np.sum(book(p + step) ** 2) < np.sum(r ** 2):
            p, lam = p + step, max(lam * 0.5, 1e-9)
        else:
            lam = min(lam * 4, 1e9)
    e = np.sum(book(p) ** 2)
    print("seed", seed, "->", np.round(p, 3), "book rms", round(float(np.sqrt(e / 4)), 2))
    if best is None or e < best[0]:
        best = (e, p)
p = best[1]
err = np.linalg.norm(resid(p).reshape(-1, 2), axis=1)
for (name, *_), e in zip(MARKS, err):
    print(f"  {name:11s} {e:6.1f} px")
print("rms", round(float(np.sqrt(np.mean(err ** 2))), 1), "px")
fwd = [np.sin(p[3]) * np.cos(p[4]), np.sin(p[4]), -np.cos(p[3]) * np.cos(p[4])]
out = {
    "R": {"f": R["f"], "y0": R["y0"], "eye": R["eye"], "z": R["z"]},
    "wallZ": round(WALL_Z, 3), "deskFrontZ": round(DESK_FRONT_Z, 3),
    "deskFront": round(h_front, 3), "deskBack": round(h_back, 3),
    "D": {"pos": [round(float(v), 3) for v in p[:3]], "dir": [round(float(v), 4) for v in fwd], "f": round(float(p[5]), 1)},
}
print(json.dumps(out))
