import React, { useEffect, useState } from "react";
import BrowserOnly from "@docusaurus/BrowserOnly";
import MolView from "../MolView";
import type { RepresentationType } from "@site/src/lib/molview/representations/types";
import { vfsManager } from "../InteractiveCommand/vfsManager";
import styles from "./styles.module.css";

interface DimerViewerProps {
  directory: string;
  format?: "xyz" | "pdb" | "cif";
  representation?: RepresentationType | "licorice";
  height?: number;
  width?: number | string;
}

const REP_MAP: Record<string, RepresentationType> = {
  "ball+stick": "ball+stick",
  "spacefill": "spacefill",
  "wireframe": "wireframe",
  "tube": "tube",
  "licorice": "ball+stick",
};

function naturalSort(a: string, b: string): number {
  const am = a.match(/dimer_(\d+)/);
  const bm = b.match(/dimer_(\d+)/);
  if (am && bm) return parseInt(am[1]) - parseInt(bm[1]);
  return a.localeCompare(b);
}

function extractEnergy(xyzData: string): string {
  try {
    const lines = xyzData.trim().split(/\r?\n/);
    if (lines.length < 2) return "";
    const m = lines[1].match(/[-+]?\d+\.?\d*/);
    if (!m) return "";
    const valueKjMol = parseFloat(m[0]) * 2625.5;
    return `${valueKjMol.toFixed(2)} kJ/mol`;
  } catch {
    return "";
  }
}

function DimerViewerContent({
  directory,
  format = "xyz",
  representation = "ball+stick",
  height = 400,
  width = "100%",
}: DimerViewerProps): React.ReactElement {
  const [files, setFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>("");
  const [fileData, setFileData] = useState<string>("");
  const [energy, setEnergy] = useState<string>("");
  const [vfsVersion, setVfsVersion] = useState(0);

  useEffect(() => vfsManager.subscribe(() => setVfsVersion((v) => v + 1)), []);

  useEffect(() => {
    const vfsFiles = vfsManager.getFiles();
    const dirPath = directory.startsWith("/") ? directory : "/" + directory;
    const dimerFiles = Object.keys(vfsFiles)
      .filter((path) => path.startsWith(dirPath) && path.endsWith(`.${format}`))
      .map((path) => path.replace(dirPath + "/", ""))
      .sort(naturalSort);
    setFiles(dimerFiles);
    if (dimerFiles.length > 0 && !selectedFile) {
      setSelectedFile(dimerFiles[0]);
    }
  }, [directory, format, vfsVersion]);

  useEffect(() => {
    if (!selectedFile) return;
    const dirPath = directory.startsWith("/") ? directory : "/" + directory;
    const filePath = `${dirPath}/${selectedFile}`;
    const content = vfsManager.getFiles()[filePath];
    if (!content) return;
    const text = new TextDecoder().decode(content);
    setFileData(text);
    setEnergy(format === "xyz" ? extractEnergy(text) : "");
  }, [selectedFile, directory, format]);

  const rep = REP_MAP[representation] ?? "ball+stick";
  const viewProps: Parameters<typeof MolView>[0] = {
    representation: rep,
    width: "100%",
    height: "100%",
    chrome: false,
  };
  if (fileData) {
    if (format === "cif") viewProps.cif = fileData;
    else if (format === "pdb") viewProps.pdb = fileData;
    else viewProps.xyz = fileData;
  }

  return (
    <div className={styles.container} style={{ width, height }}>
      <div className={styles.header}>
        <div className={styles.title}>Dimer Structures</div>
        {energy && (
          <div className={styles.energyInfo}>
            <span className={styles.energyLabel}>Energy:</span>
            <span className={styles.energyValue}>{energy}</span>
          </div>
        )}
      </div>
      <div className={styles.contentWrapper}>
        <div className={styles.viewerWrapper}>
          {fileData ? (
            <MolView {...viewProps} />
          ) : (
            <div className={styles.placeholder}>
              {files.length === 0
                ? "Run a lattice energy calculation to generate dimer structures"
                : "Select a dimer to visualize"}
            </div>
          )}
        </div>
        <div className={styles.listWrapper}>
          <div className={styles.listHeader}>Dimers ({files.length})</div>
          <div className={styles.list}>
            {files.length === 0 ? (
              <div className={styles.emptyList}>No dimers found</div>
            ) : (
              files.map((file) => (
                <div
                  key={file}
                  className={`${styles.listItem} ${selectedFile === file ? styles.listItemActive : ""}`}
                  onClick={() => setSelectedFile(file)}
                >
                  {file}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DimerViewer(props: DimerViewerProps): React.ReactElement {
  return (
    <BrowserOnly fallback={<div>Loading viewer...</div>}>
      {() => <DimerViewerContent {...props} />}
    </BrowserOnly>
  );
}
