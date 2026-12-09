// occ's WebAssembly binaries are shipped gzipped (occ.wasm.gz, occjs.wasm.gz):
// uncompressed they are over 25 MiB, the most Cloudflare Workers will serve as a
// single asset. This fetches one and inflates it with the browser's own
// DecompressionStream, for Emscripten's `wasmBinary` option.
//
// Plain JS in static/ so that both the occ worker (not bundled) and the site's
// bundle can import it.

const GZIP = [0x1f, 0x8b];
const WASM = [0x00, 0x61, 0x73, 0x6d]; // "\0asm"

const startsWith = (bytes, magic) => magic.every((byte, i) => bytes[i] === byte);

export async function fetchGzippedWasm(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not download ${url}: ${response.status} ${response.statusText}`);
  }
  const body = new Uint8Array(await response.arrayBuffer());

  // A server that labels the file Content-Encoding: gzip has the browser inflate
  // it already; only inflate what is still gzip.
  if (startsWith(body, WASM)) return body.buffer;
  if (!startsWith(body, GZIP)) throw new Error(`${url} is neither gzip nor WebAssembly`);

  const inflated = new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'));
  const wasm = await new Response(inflated).arrayBuffer();
  if (!startsWith(new Uint8Array(wasm, 0, 4), WASM)) throw new Error(`${url} did not inflate to WebAssembly`);
  return wasm;
}
