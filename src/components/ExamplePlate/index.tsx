import React, { useEffect, useMemo, useRef, useState } from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import MolView from '../MolView';
import styles from './styles.module.css';

// Four things occ computes, side by side like the panels of a figure. Each model is a
// static mesh from a real run (scripts/gen-hero.ts), so the page computes nothing.

type Variant = { label: string; ply: string; color?: string; rotation?: [number, number, number] };

type Example = {
  key: string;
  title: string;
  to: string;
  command: string;
  caption: string;
  xyz?: string;
  representation?: 'ball+stick' | 'tube';
  /** Rock ± this many radians instead of turning fully (flat molecules) */
  rock?: number;
  variants: Variant[];
};

// One turn a minute: slow enough to read the captions beside it, fast enough to show depth.
const TURN = (2 * Math.PI) / 60;
// Flat molecules rock ±30° instead, so they never turn edge-on.
const ROCK = Math.PI / 6;

const SHAPE_VIEW: [number, number, number] = [-1.0, 0, 0.6];

const EXAMPLES: Example[] = [
  {
    key: 'orbital',
    title: 'Orbitals',
    to: '/docs/cli/cube#orbitals',
    command: 'occ isosurface benzene.xyz -w benzene.owf.json --kind mo --orbitals homo',
    caption: 'Benzene’s HOMO, B3LYP/def2-SVP. Colour is the sign of the wavefunction.',
    xyz: '/hero/benzene.xyz',
    rock: ROCK,
    variants: [{ label: 'HOMO', ply: '/hero/benzene_homo.ply' }],
  },
  {
    key: 'esp',
    title: 'Electrostatics',
    to: '/docs/cli/overview#isosurface',
    command: 'occ isosurface caffeine.xyz -w caffeine.owf.json --kind rho --isovalue 0.002 --properties esp',
    caption: 'Caffeine’s density surface by electrostatic potential: red negative, blue positive.',
    xyz: '/hero/caffeine.xyz',
    rock: ROCK,
    variants: [{ label: 'ESP', ply: '/hero/caffeine_esp.ply' }],
  },
  {
    key: 'framework',
    title: 'Energy frameworks',
    to: '/docs/crystal-lattice-energies',
    command: 'occ elat urea.cif',
    caption: 'Pair energies in urea. Thicker rods bind harder, up to −46.6 kJ/mol.',
    xyz: '/hero/urea_framework.xyz',
    representation: 'tube',
    variants: [{ label: 'Total', ply: '/hero/urea_framework.ply' }],
  },
  {
    key: 'shape',
    title: 'Crystal shapes',
    to: '/docs/crystal-growth-morphology',
    command: 'occ cg urea.cif -s water',
    caption: 'Urea’s predicted habit from water and in vacuum. About 4 s on a laptop.',
    variants: [
      { label: 'Water', ply: '/hero/urea_water.ply', color: '#2e7de9', rotation: SHAPE_VIEW },
      { label: 'Vacuum', ply: '/hero/urea_vacuum.ply', color: '#b15c00', rotation: SHAPE_VIEW },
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

/** True once the element has come within a screen of the viewport. */
function useNearViewport(ref: React.RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setNear(true);
        io.disconnect();
      }
    }, { rootMargin: '50% 50%' });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, near]);
  return near;
}

function Viewer({ example, variant, base }: { example: Example; variant: Variant; base: (p: string) => string }) {
  const [ply, setPly] = useState<Uint8Array | null>(null);
  const [xyz, setXyz] = useState<string | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      load(base(variant.ply)),
      example.xyz ? load(base(example.xyz)).then((b) => new TextDecoder().decode(b)) : Promise.resolve(undefined),
    ])
      .then(([buf, text]) => {
        if (cancelled) return;
        setPly(new Uint8Array(buf));
        setXyz(text);
      })
      .catch((e) => console.warn('ExamplePlate:', e));
    return () => {
      cancelled = true;
    };
  }, [example, variant, base]);

  const meshes = useMemo(
    () =>
      ply
        ? [
            variant.color
              ? { ply, color: variant.color, opacity: 1, forceColor: true, flatShading: true, rotation: variant.rotation }
              : { ply, opacity: 0.92 },
          ]
        : [],
    [ply, variant],
  );

  if (!ply) return null;
  return (
    <MolView
      xyz={xyz}
      surfaceMeshes={meshes}
      representation={example.representation ?? 'ball+stick'}
      width="100%"
      height="100%"
      chrome={false}
      fitPadding={1.1}
      autoRotate={TURN}
      autoRotateRock={example.rock}
    />
  );
}

function Panel({ example, base }: { example: Example; base: (p: string) => string }): React.ReactElement {
  const ref = useRef<HTMLElement | null>(null);
  const near = useNearViewport(ref);
  const [variantIndex, setVariantIndex] = useState(0);
  const variant = example.variants[variantIndex];

  return (
    <figure ref={ref} className={styles.panel}>
      <div className={styles.stage}>
        {near ? <Viewer example={example} variant={variant} base={base} /> : null}
        {example.variants.length > 1 ? (
          <div className={styles.toggle} role="radiogroup" aria-label={`${example.title}: grown in`}>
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
      <figcaption>
        <Link to={example.to} className={styles.title}>
          {example.title}
        </Link>
        <code className={styles.command}>
          {example.command.split(' ').map((word, i) => (
            <React.Fragment key={i}>
              {i > 0 ? ' ' : null}
              <span className={styles.word}>{word}</span>
            </React.Fragment>
          ))}
        </code>
        <span className={styles.caption}>{example.caption}</span>
      </figcaption>
    </figure>
  );
}

export default function ExamplePlate(): React.ReactElement {
  const prefix = useBaseUrl('/');
  const base = useMemo(() => (path: string) => prefix.replace(/\/$/, '') + path, [prefix]);
  return (
    <div className={styles.plate}>
      <BrowserOnly
        fallback={
          <>
            {EXAMPLES.map((e) => (
              <div key={e.key} className={styles.panel}>
                <div className={styles.stage} />
              </div>
            ))}
          </>
        }
      >
        {() => <>{EXAMPLES.map((e) => <Panel key={e.key} example={e} base={base} />)}</>}
      </BrowserOnly>
    </div>
  );
}
