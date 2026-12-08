// The shell's view of the shared in-memory filesystem.
//
// Files live in vfsManager (a flat map of absolute path -> bytes), which the
// tutorial pages also read and write. vfsManager has no notion of a directory,
// so directories that exist in their own right — after `mkdir`, say — are kept
// here. A directory also exists implicitly whenever some file lives under it.

import { vfsManager } from '@site/src/components/InteractiveCommand/vfsManager';
import { isSystemPath } from '@site/src/lib/shell/systemPaths';

/** A plain, structured-cloneable copy of the filesystem, for workers. */
export interface Snapshot {
  files: Record<string, Uint8Array>;
  dirs: string[];
}

const explicitDirs = new Set<string>();
const dirListeners = new Set<() => void>();

export function normalize(path: string, cwd = '/'): string {
  const base = path.startsWith('/') ? [] : cwd.split('/').filter(Boolean);
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') base.pop();
    else base.push(part);
  }
  return '/' + base.join('/');
}

export function dirname(path: string): string {
  const at = path.lastIndexOf('/');
  return at <= 0 ? '/' : path.slice(0, at);
}

export function basename(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

export function isFile(path: string): boolean {
  return vfsManager.hasFile(path);
}

export function isDirectory(path: string): boolean {
  if (path === '/') return true;
  if (explicitDirs.has(path)) return true;
  const prefix = path + '/';
  return vfsManager.getFilePaths().some((file) => file.startsWith(prefix));
}

export function readFile(path: string): Uint8Array | undefined {
  return vfsManager.getFile(path);
}

export function writeFile(path: string, content: Uint8Array): void {
  vfsManager.writeFile(path, content);
}

/** Every directory, explicit or implied by a file inside it, except `/`. */
export function allDirectories(): string[] {
  const dirs = new Set(explicitDirs);
  for (const file of vfsManager.getFilePaths()) {
    for (let dir = dirname(file); dir !== '/'; dir = dirname(dir)) dirs.add(dir);
  }
  return [...dirs].sort();
}

/** Entries directly inside a directory; directory names end in `/`. */
export function listDirectory(path: string): string[] {
  const prefix = path === '/' ? '/' : path + '/';
  const names = new Set<string>();
  for (const file of vfsManager.getFilePaths()) {
    if (!file.startsWith(prefix)) continue;
    const rest = file.slice(prefix.length);
    const slash = rest.indexOf('/');
    names.add(slash === -1 ? rest : rest.slice(0, slash) + '/');
  }
  for (const dir of allDirectories()) {
    if (!dir.startsWith(prefix)) continue;
    const rest = dir.slice(prefix.length);
    names.add(rest.split('/')[0] + '/');
  }
  return [...names].sort();
}

export function snapshot(): Snapshot {
  return { files: vfsManager.getFiles(), dirs: [...explicitDirs] };
}

/**
 * Makes the filesystem match a snapshot, deletions included. System paths
 * (occ's basis sets and the like) are never let in.
 */
export function restore(next: Snapshot): void {
  const files: Record<string, Uint8Array> = {};
  for (const [path, content] of Object.entries(next.files)) {
    if (!isSystemPath(path)) files[path] = content;
  }

  explicitDirs.clear();
  for (const dir of next.dirs) {
    if (dir !== '/' && !isSystemPath(dir + '/')) explicitDirs.add(dir);
  }

  for (const path of vfsManager.getFilePaths()) {
    if (!(path in files)) vfsManager.removeFile(path);
  }
  vfsManager.addFiles(files);
  dirListeners.forEach((listener) => listener());
}

/** Directory changes alone don't reach vfsManager's subscribers; these hear them. */
export function subscribeDirectories(listener: () => void): () => void {
  dirListeners.add(listener);
  return () => {
    dirListeners.delete(listener);
  };
}
