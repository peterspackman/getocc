// Bridges the shared in-memory filesystem (vfsManager, which the tutorial
// pages also read and write) to the tree shape browser_wasi_shim expects.
//
// vfsManager stores a flat map of absolute path -> bytes. WASI wants a tree of
// Directory/File inodes. Files here are kilobytes, so we rebuild the tree for
// each command and write back whatever changed; there is no need for anything
// cleverer.

import { Directory, File, type Inode } from '@bjorn3/browser_wasi_shim';
import { vfsManager } from '@site/src/components/InteractiveCommand/vfsManager';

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

function ensureDirectory(root: Directory, parts: string[]): Directory {
  let dir = root;
  for (const part of parts) {
    let next = dir.contents.get(part);
    if (!(next instanceof Directory)) {
      next = new Directory(new Map<string, Inode>());
      dir.contents.set(part, next);
    }
    dir = next as Directory;
  }
  return dir;
}

/** Builds a WASI directory tree from the shared filesystem. */
export function buildTree(): Directory {
  const root = new Directory(new Map<string, Inode>());
  for (const [path, content] of Object.entries(vfsManager.getFiles())) {
    const parts = path.split('/').filter(Boolean);
    const name = parts.pop();
    if (!name) continue;
    ensureDirectory(root, parts).contents.set(name, new File(content));
  }
  return root;
}

/** Resolves a directory in the tree, or null when it is missing or is a file. */
export function resolveDirectory(root: Directory, path: string): Directory | null {
  let dir: Inode = root;
  for (const part of path.split('/').filter(Boolean)) {
    if (!(dir instanceof Directory)) return null;
    const next: Inode | undefined = dir.contents.get(part);
    if (next === undefined) return null;
    dir = next;
  }
  return dir instanceof Directory ? dir : null;
}

function flatten(dir: Directory, prefix: string, out: Record<string, Uint8Array>): void {
  for (const [name, entry] of dir.contents) {
    const path = prefix === '/' ? '/' + name : `${prefix}/${name}`;
    if (entry instanceof Directory) flatten(entry, path, out);
    else if (entry instanceof File) out[path] = entry.data;
  }
}

/**
 * Writes the tree back to the shared filesystem, including deletions, and
 * notifies subscribers once rather than per file.
 */
export function commitTree(root: Directory): void {
  const after: Record<string, Uint8Array> = {};
  flatten(root, '/', after);

  for (const path of vfsManager.getFilePaths()) {
    if (!(path in after)) vfsManager.removeFile(path);
  }
  vfsManager.addFiles(after);
}
