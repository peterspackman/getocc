import React, { useEffect, useState } from "react";
import BrowserOnly from "@docusaurus/BrowserOnly";
import MolView from "../MolView";
import type { RepresentationType } from "@site/src/lib/molview/representations/types";
import { vfsManager } from "../InteractiveCommand/vfsManager";

interface NGLFileViewerProps {
  file: string;
  cubeFile?: string;
  format?: "xyz" | "cif" | "pdb";
  representation?: RepresentationType | "licorice";
  width?: number | string;
  height?: number | string;
  cubeIsovalue?: number;
  cubeColor?: string;
  cubeOpacity?: number;
}

const REP_MAP: Record<string, RepresentationType> = {
  "ball+stick": "ball+stick",
  "spacefill": "spacefill",
  "wireframe": "wireframe",
  "tube": "tube",
  // map old NGL names onto closest molview equivalents
  "licorice": "ball+stick",
  "cartoon": "tube",
  "ribbon": "tube",
};

function NGLFileViewerContent({
  file,
  cubeFile,
  format = "xyz",
  representation = "ball+stick",
  width = "100%",
  height = 400,
  cubeIsovalue = 0.002,
  cubeColor = "#4169e1",
  cubeOpacity = 0.7,
}: NGLFileViewerProps): React.ReactElement {
  const [data, setData] = useState<string>("");
  const [cubeData, setCubeData] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [vfsVersion, setVfsVersion] = useState(0);

  useEffect(() => vfsManager.subscribe(() => setVfsVersion((v) => v + 1)), []);

  useEffect(() => {
    const files = vfsManager.getFiles();
    const filePath = file.startsWith("/") ? file : "/" + file;
    const content = files[filePath];
    if (content) {
      setData(new TextDecoder().decode(content));
      setError("");
    } else {
      setData("");
      setError(`File not found: ${file}. Run the command above first.`);
    }
    if (cubeFile) {
      const cubePath = cubeFile.startsWith("/") ? cubeFile : "/" + cubeFile;
      const cube = files[cubePath];
      setCubeData(cube ? new TextDecoder().decode(cube) : "");
    } else {
      setCubeData("");
    }
  }, [file, cubeFile, vfsVersion]);

  if (error && !data) {
    return (
      <div style={{
        padding: "2rem",
        background: "var(--ifm-color-warning-contrast-background)",
        border: "1px solid var(--ifm-color-warning)",
        borderRadius: 8,
        margin: "1rem 0",
      }}>
        <strong>Viewer:</strong> {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div style={{
        padding: "2rem",
        background: "var(--ifm-color-info-contrast-background)",
        border: "1px solid var(--ifm-color-info)",
        borderRadius: 8,
        margin: "1rem 0",
        textAlign: "center",
      }}>
        <p>Waiting for file to load...</p>
        <small>Run the command above to generate the visualization file.</small>
      </div>
    );
  }

  const rep = REP_MAP[representation] ?? "ball+stick";
  const props: Parameters<typeof MolView>[0] = { representation: rep, width, height };
  if (format === "cif") props.cif = data;
  else if (format === "pdb") props.pdb = data;
  else props.xyz = data;

  if (cubeData) {
    props.cube = { data: cubeData, isovalue: cubeIsovalue, color: cubeColor, opacity: cubeOpacity, showSlider: true };
  }

  return <MolView {...props} />;
}

export default function NGLFileViewer(props: NGLFileViewerProps): React.ReactElement {
  return (
    <BrowserOnly fallback={<div>Loading viewer...</div>}>
      {() => <NGLFileViewerContent {...props} />}
    </BrowserOnly>
  );
}
