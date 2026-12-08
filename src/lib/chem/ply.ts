// Minimal PLY reader that keeps every per-vertex property, so a surface can be coloured
// by any of the values occ writes (d_norm, shape_index, esp, ...). three's PLYLoader only
// keeps position, normal, colour and uv.

export interface PlyMesh {
  /** x, y, z per vertex */
  positions: Float32Array;
  /** triangle vertex indices */
  indices: Uint32Array;
  /** every other vertex property, by name */
  properties: Record<string, Float32Array>;
  comments: string[];
}

type ScalarType = 'char' | 'uchar' | 'short' | 'ushort' | 'int' | 'uint' | 'float' | 'double';

const SIZES: Record<ScalarType, number> = { char: 1, uchar: 1, short: 2, ushort: 2, int: 4, uint: 4, float: 4, double: 8 };
const ALIASES: Record<string, ScalarType> = {
  int8: 'char', uint8: 'uchar', int16: 'short', uint16: 'ushort', int32: 'int', uint32: 'uint', float32: 'float', float64: 'double',
};

const scalar = (t: string): ScalarType => {
  const s = (ALIASES[t] ?? t) as ScalarType;
  if (!(s in SIZES)) throw new Error(`PLY: unsupported type ${t}`);
  return s;
};

interface Element {
  name: string;
  count: number;
  props: Array<{ name: string; type: ScalarType; list?: { count: ScalarType } }>;
}

function read(view: DataView, offset: number, type: ScalarType, little: boolean): number {
  switch (type) {
    case 'char': return view.getInt8(offset);
    case 'uchar': return view.getUint8(offset);
    case 'short': return view.getInt16(offset, little);
    case 'ushort': return view.getUint16(offset, little);
    case 'int': return view.getInt32(offset, little);
    case 'uint': return view.getUint32(offset, little);
    case 'float': return view.getFloat32(offset, little);
    case 'double': return view.getFloat64(offset, little);
  }
}

export function parsePly(data: ArrayBuffer | Uint8Array): PlyMesh {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  // The header is ASCII and ends with "end_header\n"
  const probe = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 65536)));
  const end = probe.indexOf('end_header');
  if (!probe.startsWith('ply') || end < 0) throw new Error('PLY: not a PLY file');
  const headerEnd = probe.indexOf('\n', end) + 1;
  const lines = probe.slice(0, headerEnd).split(/\r?\n/);

  let format = 'ascii';
  const elements: Element[] = [];
  const comments: string[] = [];
  for (const line of lines) {
    const w = line.trim().split(/\s+/);
    if (w[0] === 'format') format = w[1];
    else if (w[0] === 'comment') comments.push(line.trim().slice(8));
    else if (w[0] === 'element') elements.push({ name: w[1], count: Number(w[2]), props: [] });
    else if (w[0] === 'property') {
      const el = elements[elements.length - 1];
      if (w[1] === 'list') el.props.push({ name: w[4], type: scalar(w[3]), list: { count: scalar(w[2]) } });
      else el.props.push({ name: w[2], type: scalar(w[1]) });
    }
  }

  const vertex = elements.find((e) => e.name === 'vertex');
  const face = elements.find((e) => e.name === 'face');
  if (!vertex) throw new Error('PLY: no vertex element');
  const nv = vertex.count;
  const columns: Record<string, Float32Array> = {};
  for (const p of vertex.props) columns[p.name] = new Float32Array(nv);
  const tris: number[] = [];

  const addFace = (idx: number[]) => {
    for (let k = 1; k + 1 < idx.length; k++) tris.push(idx[0], idx[k], idx[k + 1]);
  };

  if (format === 'ascii') {
    const body = new TextDecoder().decode(bytes.subarray(headerEnd)).split(/\r?\n/);
    let row = 0;
    for (const el of elements) {
      for (let i = 0; i < el.count; i++, row++) {
        const v = body[row].trim().split(/\s+/).map(Number);
        if (el === vertex) {
          vertex.props.forEach((p, k) => (columns[p.name][i] = v[k]));
        } else if (el === face) {
          addFace(v.slice(1, 1 + v[0]));
        }
      }
    }
  } else {
    const little = format === 'binary_little_endian';
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let o = headerEnd;
    for (const el of elements) {
      for (let i = 0; i < el.count; i++) {
        for (const p of el.props) {
          if (p.list) {
            const n = read(view, o, p.list.count, little);
            o += SIZES[p.list.count];
            const idx: number[] = [];
            for (let k = 0; k < n; k++) {
              idx.push(read(view, o, p.type, little));
              o += SIZES[p.type];
            }
            if (el === face) addFace(idx);
          } else {
            const v = read(view, o, p.type, little);
            o += SIZES[p.type];
            if (el === vertex) columns[p.name][i] = v;
          }
        }
      }
    }
  }

  const positions = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    positions[3 * i] = columns.x[i];
    positions[3 * i + 1] = columns.y[i];
    positions[3 * i + 2] = columns.z[i];
  }
  const properties: Record<string, Float32Array> = {};
  for (const [name, col] of Object.entries(columns)) {
    if (!['x', 'y', 'z'].includes(name)) properties[name] = col;
  }
  return { positions, indices: new Uint32Array(tris), properties, comments };
}

/** Write a binary PLY with per-vertex colours (what three's PLYLoader reads). */
export function coloredPly(positions: Float32Array, indices: Uint32Array, colors: Uint8Array): Uint8Array {
  const nv = positions.length / 3;
  const nf = indices.length / 3;
  const header =
    'ply\nformat binary_little_endian 1.0\n' +
    `element vertex ${nv}\nproperty float x\nproperty float y\nproperty float z\n` +
    'property uchar red\nproperty uchar green\nproperty uchar blue\n' +
    `element face ${nf}\nproperty list uchar int vertex_indices\nend_header\n`;
  const head = new TextEncoder().encode(header);
  const out = new Uint8Array(head.length + nv * 15 + nf * 13);
  out.set(head, 0);
  const view = new DataView(out.buffer);
  let o = head.length;
  for (let i = 0; i < nv; i++) {
    for (let k = 0; k < 3; k++, o += 4) view.setFloat32(o, positions[3 * i + k], true);
    for (let k = 0; k < 3; k++, o += 1) view.setUint8(o, colors[3 * i + k]);
  }
  for (let f = 0; f < nf; f++) {
    view.setUint8(o, 3);
    o += 1;
    for (let k = 0; k < 3; k++, o += 4) view.setInt32(o, indices[3 * f + k], true);
  }
  return out;
}
