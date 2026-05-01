import React from "react";
import MolView from "../MolView";
import type { RepresentationType } from "@site/src/lib/molview/representations/types";

export interface NGLViewerProps {
  data: string;
  cubeData?: string;
  format?: "pdb" | "cif" | "xyz" | "cube";
  representation?: RepresentationType | "licorice" | "cartoon" | "ribbon";
  width?: number | string;
  height?: number | string;
  backgroundColor?: string;
  showControls?: boolean;
  cubeIsovalue?: number;
  cubeColor?: string;
  cubeOpacity?: number;
  showMolecule?: boolean;
}

const REP_MAP: Record<string, RepresentationType> = {
  "ball+stick": "ball+stick",
  "spacefill": "spacefill",
  "wireframe": "wireframe",
  "tube": "tube",
  "licorice": "ball+stick",
  "cartoon": "tube",
  "ribbon": "tube",
};

export default function NGLViewer({
  data,
  cubeData,
  format = "xyz",
  representation = "ball+stick",
  width = "100%",
  height = 400,
  backgroundColor,
  cubeIsovalue = 0.002,
  cubeColor = "#4169e1",
  cubeOpacity = 0.7,
  showMolecule = true,
}: NGLViewerProps): React.ReactElement {
  const rep = REP_MAP[representation] ?? "ball+stick";
  const props: Parameters<typeof MolView>[0] = {
    representation: rep,
    width,
    height,
    background: backgroundColor ?? "auto",
  };

  if (format === "cube") {
    props.cube = { data, isovalue: cubeIsovalue, color: cubeColor, opacity: cubeOpacity, showSlider: true };
    if (showMolecule === false) {
      // Caller wants the surface but no atoms — feed empty xyz
      props.xyz = "0\n\n";
    }
  } else if (format === "cif") {
    props.cif = data;
  } else if (format === "pdb") {
    props.pdb = data;
  } else {
    props.xyz = data;
  }

  if (cubeData && format !== "cube") {
    props.cube = { data: cubeData, isovalue: cubeIsovalue, color: cubeColor, opacity: cubeOpacity, showSlider: true };
  }

  return <MolView {...props} />;
}
