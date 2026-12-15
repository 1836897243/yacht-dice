import { Vector3 } from "three";
// Project the same rigid bodies with the orthographic camera, without a GPU.
export function canvasRenderer() {
  const domElement = document.createElement("canvas"),
    g = domElement.getContext("2d");
  let ratio = 1;
  return {
    domElement,
    setPixelRatio(n) {
      ratio = n;
    },
    setSize(w, h) {
      domElement.width = w * ratio;
      domElement.height = h * ratio;
    },
    render(scene, cam, dice, cup, normals, paintFace, flags) {
      scene.updateMatrixWorld(true);
      cam.updateMatrixWorld(true);
      const w = domElement.width,
        h = domElement.height,
        k = w / (2 * cam.right);
      const project = (p) => {
        p.project(cam);
        return new Vector3(((p.x + 1) * w) / 2, ((1 - p.y) * h) / 2, p.z);
      };
      const point = (m, x, y, z) =>
        project(new Vector3(x, y, z).applyMatrix4(m.matrixWorld));
      g.clearRect(0, 0, w, h);
      function rim(y, r, color) {
        g.beginPath();
        for (let i = 0; i <= 64; i++) {
          const a = (i * Math.PI) / 32,
            p = point(cup, r * Math.cos(a), y, r * Math.sin(a));
          g.lineTo(p.x, p.y);
        }
        g.closePath();
        g.strokeStyle = color;
        g.lineWidth = 0.065 * k;
        g.stroke();
      }
      if (cup.visible) rim(0.06, 2.23, "#ffe098");
      const order = dice
        .map(({ mesh, shade }, i) => {
          const p = point(shade, 0, 0, 0);
          const gradient = g.createRadialGradient(
            p.x,
            p.y,
            0,
            p.x,
            p.y,
            0.84 * k,
          );
          gradient.addColorStop(0, "#001512bb");
          gradient.addColorStop(1, "#00151200");
          g.fillStyle = gradient;
          g.fillRect(p.x - k, p.y - k, 2 * k, 2 * k);
          return { mesh, i, z: point(mesh, 0, 0, 0).z };
        })
        .sort((a, b) => b.z - a.z);
      for (const { mesh, i } of order) {
        const center = point(mesh, 0, 0, 0);
        normals.forEach((normal, j) => {
          const n = normal.clone().multiplyScalar(0.42);
          const at = (v) => point(mesh, v.x, v.y, v.z);
          const face = at(n);
          if (face.z >= center.z) return;
          const u = new Vector3().setComponent(((j >> 1) + 1) % 3, 0.84);
          const v = new Vector3().setComponent(((j >> 1) + 2) % 3, 0.84);
          const x = at(u.add(n)).sub(face),
            y = at(v.add(n)).sub(face);
          g.save();
          g.setTransform(
            x.x / 256,
            x.y / 256,
            y.x / 256,
            y.y / 256,
            face.x,
            face.y,
          );
          g.save();
          g.translate(-128, -128);
          paintFace(g, j);
          g.restore();
          if (flags[i]) {
            g.fillStyle = "#ffae0099";
            g.fillRect(-128, -128, 256, 256);
          }
          g.fillStyle =
            "rgba(24,14,6," +
            Math.max(
              0,
              0.35 * (1 - Math.abs(x.x * y.y - x.y * y.x) / (0.84 * k) ** 2),
            ) +
            ")";
          g.fillRect(-128, -128, 256, 256);
          g.restore();
        });
      }
      if (cup.visible) {
        rim(2.45, 2.19, "#defaffcc");
        g.fillStyle = "#ccfaff22";
        g.fill();
        for (const x of [-2.18, 2.18]) {
          const a = point(cup, x, 0, 0),
            b = point(cup, x, 2.45, 0);
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
          g.stroke();
        }
      }
    },
  };
}
