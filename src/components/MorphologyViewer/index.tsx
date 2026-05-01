import React, { useEffect, useState } from "react";
import BrowserOnly from "@docusaurus/BrowserOnly";
import MolView from "../MolView";
import { vfsManager } from "../InteractiveCommand/vfsManager";
import styles from "./styles.module.css";

interface MorphologyViewerProps {
  vacuumFile: string;
  solvatedFile: string;
  height?: number;
  width?: number | string;
}

function MorphologyViewerContent({
  vacuumFile,
  solvatedFile,
  height = 500,
  width = "100%",
}: MorphologyViewerProps): React.ReactElement {
  const [mode, setMode] = useState<"vacuum" | "solvated">("vacuum");
  const [vacuumData, setVacuumData] = useState<Uint8Array | null>(null);
  const [solvatedData, setSolvatedData] = useState<Uint8Array | null>(null);
  const [vfsVersion, setVfsVersion] = useState(0);

  useEffect(() => vfsManager.subscribe(() => setVfsVersion((v) => v + 1)), []);

  useEffect(() => {
    const files = vfsManager.getFiles();
    const vacPath = vacuumFile.startsWith("/") ? vacuumFile : "/" + vacuumFile;
    const solvPath = solvatedFile.startsWith("/") ? solvatedFile : "/" + solvatedFile;
    setVacuumData(files[vacPath] ?? null);
    setSolvatedData(files[solvPath] ?? null);
  }, [vacuumFile, solvatedFile, vfsVersion]);

  const data = mode === "vacuum" ? vacuumData : solvatedData;
  const color = mode === "vacuum" ? "#ff8c42" : "#4a90e2";
  const opts: Array<["vacuum" | "solvated", string, Uint8Array | null]> = [
    ["vacuum", "Vacuum", vacuumData],
    ["solvated", "Water", solvatedData],
  ];

  return (
    <div className={styles.container} style={{ width, height }}>
      <div className={styles.header}>
        <div className={styles.title}>Crystal Morphology</div>
        <div className={styles.controls}>
          <fieldset className={styles.fieldset}>
            {opts.map(([value, label, available]) => (
              <label key={value} className={styles.radio} data-disabled={!available}>
                <input
                  type="radio"
                  name="morphologyMode"
                  value={value}
                  checked={mode === value}
                  onChange={() => setMode(value)}
                  disabled={!available}
                />
                {label}
              </label>
            ))}
          </fieldset>
        </div>
      </div>
      <div className={styles.viewerWrapper}>
        {data ? (
          <MolView
            surfaceMeshes={[{ ply: data, color, opacity: 0.95, forceColor: true, flatShading: true }]}
            width="100%"
            height="100%"
            chrome={false}
          />
        ) : (
          <div className={styles.placeholder}>
            Run the crystal growth calculations above to visualize morphologies
          </div>
        )}
      </div>
    </div>
  );
}

export default function MorphologyViewer(props: MorphologyViewerProps): React.ReactElement {
  return (
    <BrowserOnly fallback={<div>Loading viewer...</div>}>
      {() => <MorphologyViewerContent {...props} />}
    </BrowserOnly>
  );
}
