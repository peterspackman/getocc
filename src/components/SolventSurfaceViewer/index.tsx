import React, { useEffect, useMemo, useState } from "react";
import BrowserOnly from "@docusaurus/BrowserOnly";
import MolView, { type PointCloudSpec } from "../MolView";
import { vfsManager } from "../InteractiveCommand/vfsManager";
import { buildStructureData } from "@site/src/lib/molview/adapter";
import type { StructureData } from "@site/src/lib/molview/data/types";
import styles from "./styles.module.css";

interface SolventSurfaceViewerProps {
  surfaceFile: string;
  height?: number;
  width?: number | string;
}

interface ParsedPoints {
  positions: [number[], number[], number[]];
  energies: number[];
}

interface SurfaceData {
  cds: ParsedPoints;
  coulomb: ParsedPoints;
  structure?: StructureData;
}

type ColorMode = "uniform" | "energy";
type SurfaceMode = "cds" | "coulomb" | "both";

const BOHR_TO_ANG = 0.529177;

// One cavity from occ's <name>_<idx>_<solvent>_surface.json: positions are
// [xs, ys, zs] in bohr, and energies a list of named per-point channels, each
// [[value], ...] in Hartree. The channel named like the cavity is its own energy.
interface SurfaceCavity {
  name: string;
  positions: [number[], number[], number[]];
  energies: Array<{ name: string; values: number[][] }>;
}

function parseCavity(cavity: SurfaceCavity): ParsedPoints {
  const [xs, ys, zs] = cavity.positions;
  const channel = cavity.energies.find((e) => e.name === cavity.name) ?? cavity.energies[0];
  return {
    positions: [xs.map((x) => x * BOHR_TO_ANG), ys.map((y) => y * BOHR_TO_ANG), zs.map((z) => z * BOHR_TO_ANG)],
    energies: channel ? channel.values.map((v) => v[0]) : [],
  };
}

function SolventSurfaceViewerContent({
  surfaceFile,
  height = 500,
  width = "100%",
}: SolventSurfaceViewerProps): React.ReactElement {
  const [data, setData] = useState<SurfaceData | null>(null);
  const [colorMode, setColorMode] = useState<ColorMode>("energy");
  const [surfaceMode, setSurfaceMode] = useState<SurfaceMode>("coulomb");
  const [showAtoms, setShowAtoms] = useState(true);
  const [pointSize, setPointSize] = useState(12);
  const [vfsVersion, setVfsVersion] = useState(0);

  useEffect(() => vfsManager.subscribe(() => setVfsVersion((v) => v + 1)), []);

  useEffect(() => {
    const files = vfsManager.getFiles();
    const surfacePath = surfaceFile.startsWith("/") ? surfaceFile : "/" + surfaceFile;
    if (!files[surfacePath]) return;
    const baseFile = surfacePath.replace(/_surface\.json$/, "");

    try {
      const decoder = new TextDecoder();
      const surface = JSON.parse(decoder.decode(files[surfacePath]));
      const cavities: SurfaceCavity[] = surface.cavities ?? [];
      const cdsCavity = cavities.find((c) => c.name === "cds");
      const coulombCavity = cavities.find((c) => c.name === "coulomb");
      if (!cdsCavity || !coulombCavity) return;
      const cds = parseCavity(cdsCavity);
      const coulomb = parseCavity(coulombCavity);

      let structure: StructureData | undefined;
      const wfPath = `${baseFile}.owf.json`;
      if (files[wfPath]) {
        try {
          const wfData = JSON.parse(decoder.decode(files[wfPath]));
          if (Array.isArray(wfData.atoms) && wfData.atoms.length) {
            const positions: number[] = [];
            const atomicNumbers: number[] = [];
            for (const atom of wfData.atoms) {
              positions.push(atom.pos[0] * BOHR_TO_ANG, atom.pos[1] * BOHR_TO_ANG, atom.pos[2] * BOHR_TO_ANG);
              atomicNumbers.push(atom.n);
            }
            structure = buildStructureData(positions, atomicNumbers, null, { name: "molecule" });
          }
        } catch (e) {
          console.warn("SolventSurfaceViewer: could not load atoms:", e);
        }
      }
      setData({ cds, coulomb, structure });
    } catch (e) {
      console.error("SolventSurfaceViewer: failed to parse surface data", e);
    }
  }, [surfaceFile, vfsVersion]);

  const pointClouds: PointCloudSpec[] = useMemo(() => {
    if (!data) return [];
    const clouds: PointCloudSpec[] = [];
    if (surfaceMode === "cds" || surfaceMode === "both") {
      clouds.push({
        positions: data.cds.positions,
        values: colorMode === "energy" ? data.cds.energies : undefined,
        mode: colorMode,
        baseColor: [0.0, 0.5, 1.0],
        pointSize,
      });
    }
    if (surfaceMode === "coulomb" || surfaceMode === "both") {
      clouds.push({
        positions: data.coulomb.positions,
        values: colorMode === "energy" ? data.coulomb.energies : undefined,
        mode: colorMode,
        baseColor: [1.0, 0.35, 0.0],
        pointSize,
      });
    }
    return clouds;
  }, [data, surfaceMode, colorMode, pointSize]);

  const hasData = data !== null;
  const surfaceOpts: Array<[SurfaceMode, string]> = [["cds", "CDS"], ["coulomb", "Coulomb"], ["both", "Both"]];
  const colorOpts: Array<[ColorMode, string]> = [["uniform", "Uniform"], ["energy", "Energy"]];

  return (
    <div className={styles.container} style={{ width, height }}>
      <div className={styles.header}>
        <div className={styles.title}>Solvent Accessible Surface</div>
        <div className={styles.controls}>
          <fieldset className={styles.fieldset}>
            {surfaceOpts.map(([value, label]) => (
              <label key={value} className={styles.radio} data-disabled={!hasData}>
                <input
                  type="radio"
                  name="surfaceMode"
                  value={value}
                  checked={surfaceMode === value}
                  onChange={() => setSurfaceMode(value)}
                  disabled={!hasData}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <span className={styles.divider} />
          <fieldset className={styles.fieldset}>
            {colorOpts.map(([value, label]) => (
              <label key={value} className={styles.radio} data-disabled={!hasData}>
                <input
                  type="radio"
                  name="colorMode"
                  value={value}
                  checked={colorMode === value}
                  onChange={() => setColorMode(value)}
                  disabled={!hasData}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <span className={styles.divider} />
          <label className={styles.checkbox} data-disabled={!hasData || !data?.structure}>
            <input
              type="checkbox"
              checked={showAtoms}
              onChange={(e) => setShowAtoms(e.target.checked)}
              disabled={!hasData || !data?.structure}
            />
            Atoms
          </label>
          <span className={styles.divider} />
          <label className={styles.slider} data-disabled={!hasData}>
            Dot size
            <input
              type="range"
              min={2}
              max={20}
              step={1}
              value={pointSize}
              onChange={(e) => setPointSize(parseInt(e.target.value))}
              disabled={!hasData}
            />
            <span className={styles.value}>{pointSize}</span>
          </label>
        </div>
      </div>
      <div className={styles.viewerWrapper}>
        {hasData ? (
          <MolView
            structure={showAtoms ? data?.structure : undefined}
            representation="ball+stick"
            pointClouds={pointClouds}
            width="100%"
            height="100%"
            chrome={false}
          />
        ) : (
          <div className={styles.placeholder}>
            Run the crystal growth calculations above to visualize the solvent surface
          </div>
        )}
      </div>
    </div>
  );
}

export default function SolventSurfaceViewer(props: SolventSurfaceViewerProps): React.ReactElement {
  return (
    <BrowserOnly fallback={<div>Loading viewer...</div>}>
      {() => <SolventSurfaceViewerContent {...props} />}
    </BrowserOnly>
  );
}
