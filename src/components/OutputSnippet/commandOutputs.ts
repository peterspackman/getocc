// Shared store of command output, keyed by the `id` given to <InteractiveCommand>.
// <OutputSnippet commandId=…> subscribes so it can quote parts of the output.
const outputs = new Map<string, string>();
const listeners = new Set<() => void>();

export function setCommandOutput(id: string, output: string): void {
  outputs.set(id, output);
  listeners.forEach((listener) => listener());
}

export function getCommandOutput(id: string): string | undefined {
  return outputs.get(id);
}

export function subscribeCommandOutputs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
