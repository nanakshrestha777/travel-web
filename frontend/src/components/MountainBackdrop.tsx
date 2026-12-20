"use client";

import { useEffect, useRef } from "react";

// A slow, low-poly mountain range drawn with three.js behind the page banner.
// It is only decoration: hidden from screen readers, and the banner looks fine without it
// (when WebGL is missing, while the script loads, or when it fails).
export function MountainBackdrop() {
  const holderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) {
      return;
    }

    let stop = () => {};
    let cancelled = false;

    // three.js is loaded only in the browser and only on pages that use it.
    import("three")
      .then((THREE) => {
        if (cancelled) {
          return;
        }
        stop = startScene(THREE, holder);
      })
      .catch((error) => console.warn("Mountain animation is off:", error));

    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  return <div className="mountain-backdrop" ref={holderRef} aria-hidden="true" />;
}

type Three = typeof import("three");

// Same shape every time, so the mountains don't jump between visits.
function ridgeHeight(x: number, z: number): number {
  const ridge = Math.sin(x * 0.35) * 1.6 + Math.sin(x * 0.9 + 1.3) * 0.8 + Math.sin(x * 2.1 + z) * 0.25;
  const distance = Math.max(0, -z - 2); // mountains grow taller further back
  const peaks = Math.max(0, ridge + 1.2) * (0.4 + distance * 0.22);
  return peaks + Math.sin(x * 3.7 + z * 2.3) * 0.12;
}

function startScene(THREE: Three, holder: HTMLDivElement): () => void {
  let renderer: InstanceType<Three["WebGLRenderer"]>;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  } catch {
    return () => {}; // no WebGL on this device: keep the plain background
  }

  const prefersLessMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  holder.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0b2a63, 8, 26);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 60);
  camera.position.set(0, 2.4, 7);
  camera.lookAt(0, 1.6, -6);

  // Mountains: a flat sheet with its points lifted into peaks, then shaded in flat facets.
  const ground = new THREE.PlaneGeometry(40, 22, 80, 44);
  ground.rotateX(-Math.PI / 2);
  const points = ground.attributes.position;
  for (let i = 0; i < points.count; i++) {
    points.setY(i, ridgeHeight(points.getX(i), points.getZ(i)));
  }
  ground.computeVertexNormals();

  const rock = new THREE.MeshStandardMaterial({ color: 0x2f5fae, flatShading: true, roughness: 0.9 });
  const mountains = new THREE.Mesh(ground, rock);
  mountains.position.z = -6;
  scene.add(mountains);

  const outline = new THREE.LineSegments(
    new THREE.WireframeGeometry(ground),
    new THREE.LineBasicMaterial({ color: 0x9fc3ff, transparent: true, opacity: 0.12 }),
  );
  outline.position.copy(mountains.position);
  scene.add(outline);

  // Light snow drifting down.
  const flakeCount = prefersLessMotion ? 0 : 260;
  const flakePositions = new Float32Array(flakeCount * 3);
  for (let i = 0; i < flakeCount; i++) {
    flakePositions[i * 3] = (Math.random() - 0.5) * 24;
    flakePositions[i * 3 + 1] = Math.random() * 8;
    flakePositions[i * 3 + 2] = (Math.random() - 0.5) * 16 - 2;
  }
  const flakes = new THREE.BufferGeometry();
  flakes.setAttribute("position", new THREE.BufferAttribute(flakePositions, 3));
  const flakeLook = new THREE.PointsMaterial({ color: 0xffffff, size: 0.05, transparent: true, opacity: 0.7 });
  const snow = new THREE.Points(flakes, flakeLook);
  scene.add(snow);

  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x0b2a63, 1.1));
  const sun = new THREE.DirectionalLight(0xffd9a0, 2.2); // warm light from the side, like early morning
  sun.position.set(-6, 5, 2);
  scene.add(sun);

  function fitToHolder() {
    const width = holder.clientWidth;
    const height = holder.clientHeight;
    if (width === 0 || height === 0) {
      return;
    }
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }

  const resizeWatcher = new ResizeObserver(fitToHolder);
  resizeWatcher.observe(holder);
  fitToHolder();

  // Animate only while the banner is on screen and the tab is open, to save battery.
  let isVisible = true;
  const visibilityWatcher = new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting;
  });
  visibilityWatcher.observe(holder);

  const clock = new THREE.Clock();
  function drawFrame() {
    if (!isVisible || document.hidden) {
      clock.getDelta(); // don't jump forward after a pause
      return;
    }
    const seconds = clock.getElapsedTime();
    const step = Math.min(clock.getDelta(), 0.1);

    camera.position.x = Math.sin(seconds * 0.08) * 1.5;
    camera.lookAt(0, 1.6, -6);

    for (let i = 0; i < flakeCount; i++) {
      let y = flakePositions[i * 3 + 1] - step * 0.4;
      if (y < 0) {
        y = 8;
      }
      flakePositions[i * 3 + 1] = y;
      flakePositions[i * 3] += Math.sin(seconds + i) * step * 0.1;
    }
    flakes.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);
  }

  if (!prefersLessMotion) {
    renderer.setAnimationLoop(drawFrame); // visitors who ask for less motion get one still picture
  }

  return () => {
    renderer.setAnimationLoop(null);
    resizeWatcher.disconnect();
    visibilityWatcher.disconnect();
    ground.dispose();
    outline.geometry.dispose();
    outline.material.dispose();
    rock.dispose();
    flakes.dispose();
    flakeLook.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
