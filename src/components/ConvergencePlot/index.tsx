import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import * as Plot from '@observablehq/plot';
import { getCommandOutput, subscribeCommandOutputs } from '../OutputSnippet/commandOutputs';
import { parseScfIterations, type ScfIteration } from '@site/src/lib/scf/parseIterations';
import { Cell, CellHeader, CellTitle, CellEmpty } from '../Cell';
import styles from './styles.module.css';

// Two series, validated against both chart surfaces with the palette checker:
// lightness band, chroma floor, CVD separation (ΔE 25+ protan), normal-vision
// floor and contrast all pass. Do not substitute by eye.
const SERIES = {
  light: { energy: '#2e7de9', diis: '#b15c00' },
  dark: { energy: '#5f8ce6', diis: '#b07f33' },
};

// Drawn at exactly the width it is shown at: Plot's SVG scales down to fit, and a plot drawn
// wider than its box shrinks its text with it.
const PLOT_HEIGHT = 260;

function isDark(): boolean {
  return document.documentElement.getAttribute('data-theme') === 'dark';
}

function ink(): { text: string; muted: string; line: string } {
  const style = getComputedStyle(document.documentElement);
  return {
    text: style.getPropertyValue('--occ-ink').trim() || '#1a1b26',
    muted: style.getPropertyValue('--occ-muted').trim() || '#6b7089',
    line: style.getPropertyValue('--occ-line').trim() || '#e1e4ec',
  };
}

/** Energy against iteration. One series, so no legend — the title names it. */
function energyPlot(rows: ScfIteration[], width: number): (SVGSVGElement | HTMLElement) {
  const colors = isDark() ? SERIES.dark : SERIES.light;
  const { text, muted, line } = ink();

  return Plot.plot({
    width,
    height: PLOT_HEIGHT,
    marginLeft: 72,
    marginTop: 24,
    marginBottom: 40,
    style: { background: 'transparent', color: muted, fontFamily: 'inherit', fontSize: '12px' },
    x: {
      label: 'Iteration',
      tickSize: 0,
      interval: 1,
      tickFormat: (d: number) => String(d),
      insetLeft: 6,
      insetRight: 6,
    },
    y: {
      label: 'Energy (Hartree)',
      grid: true,
      nice: true,
      insetTop: 10,
      tickFormat: (d: number) => d.toFixed(4),
    },
    marks: [
      Plot.gridY({ stroke: line, strokeOpacity: 1 }),
      Plot.ruleY([rows[rows.length - 1]?.energy], { stroke: muted, strokeDasharray: '2,3' }),
      Plot.line(rows, {
        x: 'iteration',
        y: 'energy',
        stroke: colors.energy,
        strokeWidth: 2,
      }),
      Plot.dot(rows, { x: 'iteration', y: 'energy', fill: colors.energy, r: 3.2 }),
      Plot.tip(
        rows,
        Plot.pointerX({
          x: 'iteration',
          y: 'energy',
          fill: 'var(--ifm-background-color)',
          stroke: line,
          textPadding: 8,
          title: (d: ScfIteration) =>
            `Iteration ${d.iteration}\n${d.energy.toFixed(9)} Hartree\n${d.seconds.toFixed(3)} s`,
        }),
      ),
      Plot.text([rows[rows.length - 1]], {
        x: 'iteration',
        y: 'energy',
        text: (d: ScfIteration) => d.energy.toFixed(6),
        dy: -12,
        fill: text,
        fontSize: 12,
        textAnchor: 'end',
      }),
    ],
  });
}

/** Both error measures on a log axis — six decades, so linear would hide it. */
function errorPlot(rows: ScfIteration[], width: number): (SVGSVGElement | HTMLElement) {
  const colors = isDark() ? SERIES.dark : SERIES.light;
  const { muted, line } = ink();

  const series = [
    ...rows.map((row) => ({ ...row, measure: '|dE|/E', value: row.energyError })),
    ...rows.map((row) => ({ ...row, measure: 'max|FDS−SDF|', value: row.diisError })),
  ].filter((row) => row.value > 0);

  return Plot.plot({
    width,
    height: PLOT_HEIGHT,
    marginLeft: 72,
    marginTop: 24,
    marginBottom: 40,
    style: { background: 'transparent', color: muted, fontFamily: 'inherit', fontSize: '12px' },
    color: {
      domain: ['|dE|/E', 'max|FDS−SDF|'],
      range: [colors.energy, colors.diis],
      legend: true,
    },
    x: {
      label: 'Iteration',
      tickSize: 0,
      interval: 1,
      tickFormat: (d: number) => String(d),
      insetLeft: 6,
      insetRight: 6,
    },
    y: { type: 'log', label: 'Convergence measure', grid: true, tickFormat: '.0e', insetTop: 10 },
    marks: [
      Plot.gridY({ stroke: line, strokeOpacity: 1 }),
      Plot.line(series, {
        x: 'iteration',
        y: 'value',
        stroke: 'measure',
        strokeWidth: 2,
      }),
      Plot.dot(series, { x: 'iteration', y: 'value', fill: 'measure', r: 3.2 }),
      Plot.tip(
        series,
        Plot.pointer({
          x: 'iteration',
          y: 'value',
          fill: 'var(--ifm-background-color)',
          stroke: line,
          textPadding: 8,
          title: (d: { iteration: number; measure: string; value: number }) =>
            `Iteration ${d.iteration}\n${d.measure} = ${d.value.toExponential(3)}`,
        }),
      ),
    ],
  });
}

function ConvergencePlotContent({ commandId }: { commandId: string }): React.ReactElement {
  const [version, setVersion] = useState(0);
  const [width, setWidth] = useState(0);
  const resize = useRef<ResizeObserver | null>(null);
  const energyHost = useRef<HTMLDivElement | null>(null);
  const errorHost = useRef<HTMLDivElement | null>(null);

  // A callback ref, not useRef + an effect: the container doesn't exist until
  // the first run replaces the placeholder, so a mount-time observer would
  // never attach and the width would stay 0.
  const setHost = useCallback((node: HTMLDivElement | null) => {
    resize.current?.disconnect();
    resize.current = null;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    resize.current = observer;
    setWidth(node.clientWidth);
  }, []);

  useEffect(() => () => resize.current?.disconnect(), []);

  useEffect(() => subscribeCommandOutputs(() => setVersion((v) => v + 1)), []);

  // Redraw on theme change; Plot bakes colours into the SVG.
  useEffect(() => {
    const observer = new MutationObserver(() => setVersion((v) => v + 1));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  const rows = useMemo(
    () => parseScfIterations(getCommandOutput(commandId) ?? ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [commandId, version],
  );

  useEffect(() => {
    if (rows.length < 2 || width === 0) return;
    energyHost.current?.replaceChildren(energyPlot(rows, width));
    errorHost.current?.replaceChildren(errorPlot(rows, width));
  }, [rows, width, version]);

  if (rows.length < 2) {
    return (
      <CellEmpty className={styles.empty}>
        Run the command above and the SCF iterations are plotted here.
      </CellEmpty>
    );
  }

  const last = rows[rows.length - 1];

  return (
    <Cell className={styles.cell}>
      <CellHeader>
        <CellTitle>SCF convergence</CellTitle>
        <span className={styles.summary}>
          {rows.length} iterations · {last.energy.toFixed(9)} Hartree
        </span>
      </CellHeader>
      <div className={styles.plots} ref={setHost}>
        <div ref={energyHost} />
        <div ref={errorHost} />
      </div>
    </Cell>
  );
}

// Client-only: reads output produced by a command run in this tab
export default function ConvergencePlot({
  commandId,
}: {
  commandId: string;
}): React.ReactElement {
  return (
    <BrowserOnly fallback={<div className={styles.empty} />}>
      {() => <ConvergencePlotContent commandId={commandId} />}
    </BrowserOnly>
  );
}
