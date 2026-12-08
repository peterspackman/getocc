import React, { useEffect, useMemo, useState } from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import useBaseUrl from '@docusaurus/useBaseUrl';
import MolView from '../MolView';
import styles from './styles.module.css';

// Urea's Wulff shapes from `occ cg urea.cif -s water --surface-d-min 3` (occ 0.10.0),
// shipped as static PLY files so the homepage needs no calculation to show them.
type Medium = 'water' | 'vacuum';

const COLOURS: Record<Medium, string> = { water: '#2e7de9', vacuum: '#b15c00' };

// Tip the c axis toward the viewer so the shape reads as a solid, not a diamond.
const VIEW: [number, number, number] = [-1.0, 0, 0.6];

function Shape({ water, vacuum }: { water: string; vacuum: string }): React.ReactElement {
  const [medium, setMedium] = useState<Medium>('water');
  const [plys, setPlys] = useState<Partial<Record<Medium, Uint8Array>>>({});

  useEffect(() => {
    let cancelled = false;
    (Object.entries({ water, vacuum }) as Array<[Medium, string]>).forEach(([key, url]) => {
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${url}: ${r.status}`))))
        .then((buf) => {
          if (!cancelled) setPlys((prev) => ({ ...prev, [key]: new Uint8Array(buf) }));
        })
        .catch((e) => console.warn('HeroShape:', e));
    });
    return () => {
      cancelled = true;
    };
  }, [water, vacuum]);

  const ply = plys[medium];
  const meshes = useMemo(
    () => (ply ? [{ ply, color: COLOURS[medium], opacity: 1, forceColor: true, flatShading: true, rotation: VIEW }] : []),
    [ply, medium],
  );

  return (
    <div className={styles.shape}>
      <div className={styles.stage}>
        {ply ? <MolView surfaceMeshes={meshes} width="100%" height="100%" chrome={false} /> : null}
      </div>
      <div className={styles.toggle} role="radiogroup" aria-label="Grown in">
        {(['water', 'vacuum'] as Medium[]).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={medium === m}
            className={styles.option}
            data-medium={m}
            onClick={() => setMedium(m)}
          >
            {m === 'water' ? 'In water' : 'In vacuum'}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function HeroShape(): React.ReactElement {
  const water = useBaseUrl('/hero/urea_water.ply');
  const vacuum = useBaseUrl('/hero/urea_vacuum.ply');
  return (
    <BrowserOnly fallback={<div className={styles.shape} />}>
      {() => <Shape water={water} vacuum={vacuum} />}
    </BrowserOnly>
  );
}
