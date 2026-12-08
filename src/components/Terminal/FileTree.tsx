import React, { useMemo, useState } from 'react';
import clsx from 'clsx';
import { vfsManager } from '../InteractiveCommand/vfsManager';
import styles from './styles.module.css';

interface DirNode {
  dirs: Map<string, DirNode>;
  files: { name: string; path: string; size: number }[];
}

function emptyDir(): DirNode {
  return { dirs: new Map(), files: [] };
}

function buildTree(paths: string[], dirs: string[]): DirNode {
  const root = emptyDir();
  for (const dir of dirs) {
    let node = root;
    for (const part of dir.split('/').filter(Boolean)) {
      let next = node.dirs.get(part);
      if (!next) {
        next = emptyDir();
        node.dirs.set(part, next);
      }
      node = next;
    }
  }
  for (const path of paths) {
    const parts = path.split('/').filter(Boolean);
    const name = parts.pop();
    if (!name) continue;
    let node = root;
    for (const part of parts) {
      let next = node.dirs.get(part);
      if (!next) {
        next = emptyDir();
        node.dirs.set(part, next);
      }
      node = next;
    }
    node.files.push({ name, path, size: vfsManager.getFile(path)?.length ?? 0 });
  }
  return root;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} K`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} M`;
}

function download(path: string): void {
  const content = vfsManager.getFile(path);
  if (!content) return;
  const url = URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = path.split('/').pop() || 'download';
  link.click();
  URL.revokeObjectURL(url);
}

function Branch({
  node,
  prefix,
  depth,
  collapsed,
  toggle,
}: {
  node: DirNode;
  prefix: string;
  depth: number;
  collapsed: Set<string>;
  toggle: (path: string) => void;
}): React.ReactElement {
  const indent = { paddingLeft: `${0.4 + depth * 0.85}rem` };

  return (
    <>
      {[...node.dirs.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, child]) => {
          const path = `${prefix}/${name}`;
          const open = !collapsed.has(path);
          return (
            <li key={path}>
              <button
                type="button"
                className={clsx(styles.row, styles.dir)}
                style={indent}
                onClick={() => toggle(path)}
                aria-expanded={open}
              >
                <span className={clsx(styles.chevron, open && styles.chevronOpen)} aria-hidden="true">
                  ▸
                </span>
                <span className={styles.name}>{name}</span>
              </button>
              {open && (
                <ul className={styles.list}>
                  <Branch
                    node={child}
                    prefix={path}
                    depth={depth + 1}
                    collapsed={collapsed}
                    toggle={toggle}
                  />
                </ul>
              )}
            </li>
          );
        })}

      {node.files
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((file) => (
          <li key={file.path}>
            <button
              type="button"
              className={styles.row}
              style={indent}
              onClick={() => download(file.path)}
              title={`Download ${file.path}`}
            >
              <span className={styles.name}>{file.name}</span>
              <span className={styles.size}>{formatSize(file.size)}</span>
            </button>
          </li>
        ))}
    </>
  );
}

export default function FileTree({ paths, dirs = [] }: { paths: string[]; dirs?: string[] }): React.ReactElement {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const tree = useMemo(() => buildTree(paths, dirs), [paths, dirs]);

  const toggle = (path: string) =>
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (!next.delete(path)) next.add(path);
      return next;
    });

  if (paths.length === 0 && dirs.length === 0) {
    return <p className={styles.empty}>No files yet.</p>;
  }

  return (
    <ul className={styles.list}>
      <Branch node={tree} prefix="" depth={0} collapsed={collapsed} toggle={toggle} />
    </ul>
  );
}
