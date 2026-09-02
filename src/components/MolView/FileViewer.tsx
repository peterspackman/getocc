import React, { useEffect, useState } from "react";
import BrowserOnly from "@docusaurus/BrowserOnly";
import MolView from ".";
import type { RepresentationType } from "@site/src/lib/molview/representations/types";
import { vfsManager } from "../InteractiveCommand/vfsManager";
import { CellEmpty } from "../Cell";

interface MolFileViewerProps {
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

function MolFileViewerContent({
  file,
  cubeFile,
  format = "xyz",
  representation = "ball+stick",
  width = "100%",
  height = 400,
  cubeIsovalue = 0.002,
  cubeColor = "#4169e1",
  cubeOpacity = 0.7,
}: MolFileViewerProps): React.ReactElement {
  const [data, setData] = useState<string>("");
  const [cubeData, setCubeData] = useState<string>("");
  const [vfsVersion, setVfsVersion] = useState(0);

  useEffect(() => vfsManager.subscribe(() => setVfsVersion((v) => v + 1)), []);

  useEffect(() => {
    const files = vfsManager.getFiles();
    const filePath = file.startsWith("/") ? file : "/" + file;
    const content = files[filePath];
    if (content) {
      setData(new TextDecoder().decode(content));
    } else {
      setData("");
    }
    if (cubeFile) {
      const cubePath = cubeFile.startsWith("/") ? cubeFile : "/" + cubeFile;
      const cube = files[cubePath];
      setCubeData(cube ? new TextDecoder().decode(cube) : "");
    } else {
      setCubeData("");
    }
  }, [file, cubeFile, vfsVersion]);

  if (!data) {
    return (
      <CellEmpty height={height}>
        No <code>{file}</code> yet — run the command above to create it.
      </CellEmpty>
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

export default function MolFileViewer(props: MolFileViewerProps): React.ReactElement {
  return (
    <BrowserOnly fallback={<div>Loading viewer...</div>}>
      {() => <MolFileViewerContent {...props} />}
    </BrowserOnly>
  );
}
