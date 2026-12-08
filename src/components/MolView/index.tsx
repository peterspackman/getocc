import React, { useEffect, useRef, useState } from "react";
import BrowserOnly from "@docusaurus/BrowserOnly";
import * as THREE from "three";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import { ViewerStage } from "@site/src/lib/molview/Stage";
import { StructureObject } from "@site/src/lib/molview/StructureObject";
import { createUnitCellGroup } from "@site/src/lib/molview/UnitCell";
import { buildPointCloud, disposePointCloud } from "@site/src/lib/molview/pointCloud";
import { parseCube, type CubeData } from "@site/src/lib/chem/cube";
import { marchingCubes } from "@site/src/lib/chem/marchingCubes";
import type { StructureData } from "@site/src/lib/molview/data/types";
import type { RepresentationType } from "@site/src/lib/molview/representations/types";
import type { MaterialStyleType } from "@site/src/lib/molview/materialStyles";
import { parseXyz, parseCif, parsePdb } from "@site/src/lib/chem/parsers";
import styles from "./styles.module.css";

export interface SurfaceMeshSpec {
  /** PLY data — string or ArrayBuffer / Uint8Array */
  ply: string | ArrayBuffer | Uint8Array;
  color?: string;
  opacity?: number;
  /** Override vertex colors from PLY when true */
  forceColor?: boolean;
  flatShading?: boolean;
  /** Optional rigid offset / rotation applied to the mesh */
  scale?: number;
  position?: [number, number, number];
  /** Euler angles (radians, XYZ order) */
  rotation?: [number, number, number];
}

export interface PointCloudSpec {
  /** Either a flat Float32Array of [x,y,z,...] or a tuple [xs, ys, zs] */
  positions: Float32Array | [number[], number[], number[]];
  /** Optional scalar values used for colormap modes */
  values?: number[];
  /** "uniform" → baseColor for all points; "energy" → viridis from values; "neighbor" → qualitative palette indexed by values */
  mode?: "uniform" | "energy" | "neighbor";
  baseColor?: [number, number, number];
  pointSize?: number;
}

export interface CubeSpec {
  /** Cube file text */
  data: string;
  isovalue?: number;
  color?: string;
  opacity?: number;
  /** Show an interactive isovalue slider */
  showSlider?: boolean;
}

export interface MolViewProps {
  // Structure data — pick one
  xyz?: string;
  cif?: string;
  pdb?: string;
  structure?: StructureData;

  representation?: RepresentationType;
  materialStyle?: MaterialStyleType;
  showUnitCell?: boolean;
  hydrogens?: boolean;

  surfaceMeshes?: SurfaceMeshSpec[];
  pointClouds?: PointCloudSpec[];
  cube?: CubeSpec;

  width?: number | string;
  height?: number | string;
  /** "auto" (default) follows the Docusaurus colour mode */
  background?: string | "auto";
  /** Show the container's border/rounded corners. Set false when MolView is
   *  nested inside a wrapper that already provides its own card chrome
   *  (avoids double borders). Default true. */
  chrome?: boolean;
  /** View width as a multiple of the content's size when fitting (default 1.4; smaller fills more) */
  fitPadding?: number;
  /** Turn slowly about the screen's vertical axis, in radians per second. Pauses while
   *  the pointer is over the view, while it is off screen or the tab is hidden, and never
   *  runs for readers who prefer reduced motion. */
  autoRotate?: number;
  /** With autoRotate: rock back and forth by this many radians either side instead of
   *  turning all the way round. Good for flat molecules, which read badly edge-on. */
  autoRotateRock?: number;
  className?: string;
}

const LIGHT_BG_FALLBACK = 0xffffff;
const DARK_BG_FALLBACK = 0x1b1b1d;

/** Read the current page background colour straight off the documentElement
 *  rather than relying on `useColorMode` — that hook lags on cross-page
 *  navigation, but the `data-theme` attribute updates synchronously and the
 *  `--ifm-background-color` CSS variable is the authoritative source. */
function resolveThemeBackground(): number {
  if (typeof window === "undefined") return LIGHT_BG_FALLBACK;
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--ifm-background-color").trim();
  if (raw) {
    try { return new THREE.Color(raw).getHex(); } catch { /* fall through */ }
  }
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  return dark ? DARK_BG_FALLBACK : LIGHT_BG_FALLBACK;
}

/** Practical isosurface bounds — fixed chemistry-friendly window regardless
 *  of what the cube's actual extrema are. Densities peak at >100 near nuclei
 *  but visually-useful isosurfaces sit in [0.001, 0.3]; ESP-style signed
 *  cubes get a symmetric ±0.3 window. */
function isosurfaceRange(min: number, max: number): { lo: number; hi: number; log: boolean } {
  if (min >= 0) {
    return { lo: 0.001, hi: 0.3, log: true };
  }
  return { lo: -0.3, hi: 0.3, log: false };
}

function buildStructure(props: MolViewProps): StructureData | null {
  try {
    if (props.structure) return props.structure;
    if (props.xyz) return parseXyz(props.xyz);
    if (props.cif) return parseCif(props.cif);
    if (props.pdb) return parsePdb(props.pdb);
  } catch (e) {
    console.error("MolView: failed to parse structure:", e);
    return null;
  }
  return null;
}

function MolViewInner(props: MolViewProps): React.ReactElement {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<ViewerStage | null>(null);
  const structureRef = useRef<StructureObject | null>(null);
  const unitCellRef = useRef<THREE.Group | null>(null);
  const surfaceRootRef = useRef<THREE.Group | null>(null);
  const pointCloudRootRef = useRef<THREE.Group | null>(null);
  const cubeMeshRef = useRef<THREE.Mesh | null>(null);
  const cubeDataRef = useRef<CubeData | null>(null);
  const cubeFittedRef = useRef<boolean>(false);
  const pointCloudFittedRef = useRef<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [liveIsovalue, setLiveIsovalue] = useState<number | null>(null);

  // Mount / unmount the stage
  useEffect(() => {
    if (!canvasRef.current) return;
    try {
      const stage = new ViewerStage(canvasRef.current);
      if (props.fitPadding) stage.fitPadding = props.fitPadding;
      const surfaceRoot = new THREE.Group();
      const pointCloudRoot = new THREE.Group();
      stage.add(surfaceRoot);
      stage.add(pointCloudRoot);
      stageRef.current = stage;
      surfaceRootRef.current = surfaceRoot;
      pointCloudRootRef.current = pointCloudRoot;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    return () => {
      structureRef.current?.dispose();
      structureRef.current = null;
      stageRef.current?.dispose();
      stageRef.current = null;
      surfaceRootRef.current = null;
      pointCloudRootRef.current = null;
      unitCellRef.current = null;
      cubeMeshRef.current = null;
      cubeDataRef.current = null;
    };
    // Stage construction is one-shot; subsequent prop changes update content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Gentle auto-rotation (see the autoRotate prop)
  useEffect(() => {
    const speed = props.autoRotate;
    const rock = props.autoRotateRock ?? 0;
    const container = containerRef.current;
    if (!speed || !container) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches) return;

    const RESUME_AFTER_MS = 3000;
    let visible = false;
    let hovering = false;
    let resumeAt = 0;
    let last = 0;
    let frame = 0;
    let t = 0; // seconds of motion so far, for the rocking phase

    // ~30 updates a second is smooth at these speeds and halves the GPU work.
    const STEP_MS = 1000 / 30;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (!last) last = now;
      if (now - last < STEP_MS) return;
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (visible && !hovering && !document.hidden && now >= resumeAt) {
        // Rocking: angle = A sin(ωt) with ω = speed / A, so the peak speed is still `speed`.
        const step = rock > 0 ? rock * (Math.sin((speed / rock) * (t + dt)) - Math.sin((speed / rock) * t)) : speed * dt;
        t += dt;
        stageRef.current?.rotateCameraAroundTarget(step);
      }
    };
    const start = () => {
      if (!frame) {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    const io = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      if (visible) start();
      else stop();
    });
    io.observe(container);

    const enter = () => {
      hovering = true;
    };
    const leave = () => {
      hovering = false;
      resumeAt = performance.now() + RESUME_AFTER_MS;
    };
    // Mouse hover pauses; touch never sets hover, so a tap or scroll doesn't stall it.
    const pointerEnter = (e: PointerEvent) => e.pointerType === 'mouse' && enter();
    const pointerLeave = (e: PointerEvent) => e.pointerType === 'mouse' && leave();
    container.addEventListener('pointerenter', pointerEnter);
    container.addEventListener('pointerleave', pointerLeave);

    return () => {
      stop();
      io.disconnect();
      container.removeEventListener('pointerenter', pointerEnter);
      container.removeEventListener('pointerleave', pointerLeave);
    };
  }, [props.autoRotate, props.autoRotateRock]);

  // Keep the stage's fog colour in sync with the surrounding background.
  // The canvas itself is transparent (see ViewerStage constructor) — we
  // colour the container via CSS instead, which avoids ACES tone-mapping
  // shifting the displayed colour away from the page background.
  useEffect(() => {
    const apply = () => {
      const stage = stageRef.current;
      if (!stage) return;
      const explicit = props.background && props.background !== "auto";
      const bg = explicit
        ? new THREE.Color(props.background as string).getHex()
        : resolveThemeBackground();
      stage.setBackground(bg);
    };
    apply();

    if (props.background && props.background !== "auto") return;
    if (typeof window === "undefined") return;
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, [props.background]);

  // Update structure
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (structureRef.current) {
      stage.remove(structureRef.current.group);
      structureRef.current.dispose();
      structureRef.current = null;
    }
    if (unitCellRef.current) {
      stage.remove(unitCellRef.current);
      unitCellRef.current = null;
    }

    const structure = buildStructure(props);
    if (!structure) {
      stage.invalidateBounds();
      stage.requestRender();
      return;
    }

    const obj = new StructureObject(
      structure,
      props.representation ?? "ball+stick",
      props.hydrogens === false ? new Set([1]) : undefined,
      props.materialStyle ?? "standard",
    );
    stage.add(obj.group);
    structureRef.current = obj;

    if (props.showUnitCell && structure.unitCell) {
      const cellGroup = createUnitCellGroup(structure.unitCell);
      stage.add(cellGroup);
      unitCellRef.current = cellGroup;
    }

    stage.fitToContent();
    stage.requestRender();
  }, [
    props.xyz,
    props.cif,
    props.pdb,
    props.structure,
    props.representation,
    props.materialStyle,
    props.hydrogens,
    props.showUnitCell,
  ]);

  // Update PLY surface meshes
  useEffect(() => {
    const root = surfaceRootRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;

    while (root.children.length > 0) {
      const child = root.children[0];
      root.remove(child);
      const mesh = child as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    }

    if (!props.surfaceMeshes?.length) {
      stage.invalidateBounds();
      stage.requestRender();
      return;
    }

    const loader = new PLYLoader();
    for (const spec of props.surfaceMeshes) {
      try {
        let geometry: THREE.BufferGeometry;
        if (typeof spec.ply === "string") {
          geometry = loader.parse(spec.ply);
        } else if (spec.ply instanceof Uint8Array) {
          geometry = loader.parse(spec.ply.buffer.slice(spec.ply.byteOffset, spec.ply.byteOffset + spec.ply.byteLength));
        } else {
          geometry = loader.parse(spec.ply);
        }
        if (!geometry.attributes.normal) geometry.computeVertexNormals();
        geometry.computeBoundingSphere();

        const hasVertexColors = !!geometry.attributes.color && !spec.forceColor;
        const material = new THREE.MeshStandardMaterial({
          color: hasVertexColors ? 0xffffff : new THREE.Color(spec.color ?? "#7aa6ff"),
          vertexColors: hasVertexColors,
          opacity: spec.opacity ?? 0.85,
          transparent: (spec.opacity ?? 0.85) < 1,
          side: THREE.DoubleSide,
          flatShading: spec.flatShading ?? false,
          metalness: 0.05,
          roughness: 0.55,
        });
        const mesh = new THREE.Mesh(geometry, material);
        if (spec.scale) mesh.scale.setScalar(spec.scale);
        if (spec.position) mesh.position.set(...spec.position);
        if (spec.rotation) mesh.rotation.set(...spec.rotation);
        root.add(mesh);
      } catch (e) {
        console.error("MolView: failed to parse PLY surface", e);
      }
    }
    stage.invalidateBounds();
    stage.fitToContent();
    stage.requestRender();
  }, [props.surfaceMeshes]);

  // Update point cloud surfaces
  useEffect(() => {
    const root = pointCloudRootRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;

    while (root.children.length > 0) {
      const child = root.children[0] as THREE.Points;
      root.remove(child);
      disposePointCloud(child);
    }

    if (props.pointClouds?.length) {
      for (const spec of props.pointClouds) {
        const pts = buildPointCloud(spec);
        root.add(pts);
      }
      stage.invalidateBounds();
      // Only fit camera the first time clouds appear — re-fitting on every
      // colour-mode / point-size change is jarring during slider drags.
      if (!pointCloudFittedRef.current) {
        stage.fitToContent();
        pointCloudFittedRef.current = true;
      }
    } else {
      pointCloudFittedRef.current = false;
    }
    stage.requestRender();
  }, [props.pointClouds]);

  // Parse cube (or clear) when prop changes
  useEffect(() => {
    if (!props.cube) {
      cubeDataRef.current = null;
      cubeFittedRef.current = false;
      setLiveIsovalue(null);
      return;
    }
    try {
      cubeDataRef.current = parseCube(props.cube.data);
      cubeFittedRef.current = false; // refit camera on the first mesh for this cube
      setLiveIsovalue(props.cube.isovalue ?? 0.002);
    } catch (e) {
      console.error("MolView: failed to parse cube", e);
      cubeDataRef.current = null;
    }
  }, [props.cube?.data, props.cube?.isovalue]);

  // Re-mesh cube isosurface when isovalue / colour / opacity changes
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const cube = cubeDataRef.current;

    if (cubeMeshRef.current) {
      stage.remove(cubeMeshRef.current);
      cubeMeshRef.current.geometry.dispose();
      (cubeMeshRef.current.material as THREE.Material).dispose();
      cubeMeshRef.current = null;
    }

    if (!cube || !props.cube || liveIsovalue === null) {
      stage.requestRender();
      return;
    }

    const geom = marchingCubes(cube, liveIsovalue);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(props.cube.color ?? "#4169e1"),
      opacity: props.cube.opacity ?? 0.7,
      transparent: (props.cube.opacity ?? 0.7) < 1,
      side: THREE.DoubleSide,
      metalness: 0.05,
      roughness: 0.5,
    });
    const mesh = new THREE.Mesh(geom, mat);
    stage.add(mesh);
    cubeMeshRef.current = mesh;
    stage.invalidateBounds();
    // Only auto-fit the first time we see this cube — re-fitting on every
    // isovalue tick is jarring as the user drags the slider.
    if (!cubeFittedRef.current) {
      stage.fitToContent();
      cubeFittedRef.current = true;
    }
    stage.requestRender();
  }, [liveIsovalue, props.cube?.color, props.cube?.opacity]);

  const cube = cubeDataRef.current;
  const showSlider = props.cube?.showSlider !== false && cube !== null && liveIsovalue !== null;
  const range = cube ? isosurfaceRange(cube.min, cube.max) : null;

  let sliderInputValue = 0;
  let sliderMin = 0, sliderMax = 1, sliderStep = 0.001;
  if (range && liveIsovalue !== null) {
    if (range.log) {
      const lo = Math.log10(range.lo);
      const hi = Math.log10(range.hi);
      sliderMin = lo;
      sliderMax = hi;
      sliderStep = (hi - lo) / 200;
      sliderInputValue = Math.log10(Math.max(range.lo, Math.min(range.hi, liveIsovalue)));
    } else {
      sliderMin = range.lo;
      sliderMax = range.hi;
      sliderStep = (range.hi - range.lo) / 200;
      sliderInputValue = Math.max(range.lo, Math.min(range.hi, liveIsovalue));
    }
  }

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!range) return;
    const raw = parseFloat(e.target.value);
    setLiveIsovalue(range.log ? 10 ** raw : raw);
  };

  return (
    <div
      ref={containerRef}
      className={[
        styles.container,
        props.chrome === false ? styles.naked : null,
        props.className,
      ].filter(Boolean).join(" ")}
      style={{
        width: props.width ?? "100%",
        height: props.height ?? 400,
        ...(props.background && props.background !== "auto" ? { background: props.background } : null),
      }}
    >
      <canvas ref={canvasRef} className={styles.canvas} />
      {showSlider && liveIsovalue !== null && (
        <div className={styles.slider}>
          <span className={styles.label}>Isovalue</span>
          <input
            type="range"
            min={sliderMin}
            max={sliderMax}
            step={sliderStep}
            value={sliderInputValue}
            onChange={handleSliderChange}
          />
          <span className={styles.value}>{liveIsovalue.toExponential(2)}</span>
        </div>
      )}
      {error && <div className={styles.error}>Viewer error: {error}</div>}
    </div>
  );
}

export default function MolView(props: MolViewProps): React.ReactElement {
  return (
    <BrowserOnly fallback={<div style={{ height: props.height ?? 400 }} />}>
      {() => <MolViewInner {...props} />}
    </BrowserOnly>
  );
}
