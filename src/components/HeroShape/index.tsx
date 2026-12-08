import React, { useEffect, useMemo, useState } from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import useBaseUrl from '@docusaurus/useBaseUrl';
import MolView from '../MolView';
import styles from './styles.module.css';

// Four things occ computes, each from a real run (scripts/gen-hero.ts), shipped as
// static meshes so the homepage needs no calculation to show them.

type Variant = { label: string; ply: string; color?: string; rotation?: [number, number, number] };

type Example = {
  key: string;
  tab: string;
  command: string;
  caption: string;
  xyz?: string;
  variants: Variant[];
};

const EXAMPLES: Example[] = [
  {
    key: 'orbital',
    tab: 'Orbitals',
    command: 'occ isosurface benzene.xyz -w benzene.owf.json --kind mo --orbitals homo',
    caption: 'One of benzene’s two degenerate HOMOs, B3LYP/def2-SVP. Blue and red are the two signs of the wavefunction.',
    xyz: '/hero/benzene.xyz',
    variants: [{ label: 'HOMO', ply: '/hero/benzene_homo.ply' }],
  },
  {
    key: 'esp',
    tab: 'Electrostatics',
    command: 'occ isosurface caffeine.xyz -w caffeine.owf.json --kind rho --isovalue 0.002 --properties esp',
    caption: 'Caffeine’s electron density surface, coloured by electrostatic potential: red is negative, at the two carbonyl oxygens and the bare imidazole nitrogen; blue is positive.',
    xyz: '/hero/caffeine.xyz',
    variants: [{ label: 'ESP', ply: '/hero/caffeine_esp.ply' }],
  },
  {
    key: 'framework',
    tab: 'Energy frameworks',
    command: 'occ elat urea.cif',
    caption: 'Pair energies in crystalline urea, CE-B3LYP. Each rod joins two molecules bound by more than 5 kJ/mol; the thicker the rod, the stronger the pair, up to −46.6 kJ/mol.',
    xyz: '/hero/urea_framework.xyz',
    variants: [{ label: 'Total', ply: '/hero/urea_framework.ply' }],
  },
  {
    key: 'shape',
    tab: 'Crystal shapes',
    command: 'occ cg urea.cif -s water',
    caption: 'Urea’s predicted crystal shape, grown from water and in vacuum. Lattice energy −128.4 kJ/mol, solubility log S = 0.48, about 4 s on a laptop.',
    variants: [
      { label: 'In water', ply: '/hero/urea_water.ply', color: '#2e7de9', rotation: [-1.0, 0, 0.6] },
      { label: 'In vacuum', ply: '/hero/urea_vacuum.ply', color: '#b15c00', rotation: [-1.0, 0, 0.6] },
    ],
  },
];

const cache = new Map<string, Promise<ArrayBuffer>>();
function load(url: string): Promise<ArrayBuffer> {
  if (!cache.has(url)) {
    cache.set(url, fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${url}: ${r.status}`)))));
  }
  return cache.get(url)!;
}

function Gallery({ base }: { base: (path: string) => string }): React.ReactElement {
  const [exampleKey, setExampleKey] = useState(EXAMPLES[0].key);
  const [variantIndex, setVariantIndex] = useState(0);
  const [ply, setPly] = useState<Uint8Array | null>(null);
  const [xyz, setXyz] = useState<string | undefined>(undefined);

  const example = EXAMPLES.find((e) => e.key === exampleKey)!;
  const variant = example.variants[variantIndex] ?? example.variants[0];

  useEffect(() => {
    let cancelled = false;
    setPly(null);
    Promise.all([
      load(base(variant.ply)),
      example.xyz ? load(base(example.xyz)).then((b) => new TextDecoder().decode(b)) : Promise.resolve(undefined),
    ])
      .then(([buf, text]) => {
        if (cancelled) return;
        setPly(new Uint8Array(buf));
        setXyz(text);
      })
      .catch((e) => console.warn('HeroShape:', e));
    return () => {
      cancelled = true;
    };
  }, [example, variant, base]);

  // Warm the cache for the other examples once the first one is up.
  useEffect(() => {
    if (!ply) return;
    for (const e of EXAMPLES) {
      for (const v of e.variants) load(base(v.ply)).catch(() => undefined);
      if (e.xyz) load(base(e.xyz)).catch(() => undefined);
    }
  }, [ply, base]);

  const meshes = useMemo(
    () =>
      ply
        ? [
            variant.color
              ? { ply, color: variant.color, opacity: 1, forceColor: true, flatShading: true, rotation: variant.rotation }
              : { ply, opacity: example.key === 'esp' ? 0.92 : 0.9 },
          ]
        : [],
    [ply, variant, example.key],
  );

  return (
    <div className={styles.gallery}>
      <div className={styles.tabs} role="tablist" aria-label="Examples">
        {EXAMPLES.map((e) => (
          <button
            key={e.key}
            type="button"
            role="tab"
            aria-selected={e.key === exampleKey}
            className={styles.tab}
            onClick={() => {
              setExampleKey(e.key);
              setVariantIndex(0);
            }}
          >
            {e.tab}
          </button>
        ))}
      </div>
      <div className={styles.shape} role="tabpanel" aria-label={example.tab}>
        <div className={styles.stage}>
          {ply ? (
            <MolView
              key={example.key}
              xyz={xyz}
              surfaceMeshes={meshes}
              representation={example.key === "framework" ? "tube" : "ball+stick"}
              width="100%"
              height="100%"
              chrome={false}
            />
          ) : null}
        </div>
        {example.variants.length > 1 ? (
          <div className={styles.toggle} role="radiogroup" aria-label="Variant">
            {example.variants.map((v, i) => (
              <button
                key={v.label}
                type="button"
                role="radio"
                aria-checked={i === variantIndex}
                className={styles.option}
                style={i === variantIndex && v.color ? { borderBottomColor: v.color } : undefined}
                onClick={() => setVariantIndex(i)}
              >
                {v.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <p className={styles.command}>
        <span aria-hidden="true">$ </span>
        {example.command}
      </p>
      <p className={styles.caption}>{example.caption} Drag to turn it.</p>
    </div>
  );
}

export default function HeroShape(): React.ReactElement {
  const prefix = useBaseUrl('/');
  const base = useMemo(() => (path: string) => prefix.replace(/\/$/, '') + path, [prefix]);
  return (
    <BrowserOnly fallback={<div className={styles.gallery} />}>{() => <Gallery base={base} />}</BrowserOnly>
  );
}
