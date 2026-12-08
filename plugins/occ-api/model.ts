// The API model: what the generator extracts from Doxygen's XML, and what the pages render.
// Kept small and plain so it serialises to compact JSON and needs no parsing at build time.

/**
 * Documentation markup. A string is text; an array is an element: [tag, attrs, ...children].
 * Tags: p, code, pre, em, b, ul, ol, li, math, link (attrs.href), ref (attrs.to, attrs.m),
 * note, warning, see.
 */
export type Doc = string | DocElement;
export type DocElement = [string, Record<string, string> | null, ...Doc[]];

/** A type or signature fragment: text with links to other compounds. */
export type TypeText = Doc[];

export interface Param {
  name: string;
  type: TypeText;
  default?: string;
  doc?: Doc[];
}

export type MemberKind = 'function' | 'variable' | 'typedef' | 'enum' | 'define' | 'other';

export interface Member {
  /** Stable anchor, unique within the compound */
  id: string;
  kind: MemberKind;
  name: string;
  /** Return type, variable type, or typedef target */
  type: TypeText;
  params: Param[];
  /** Trailing qualifiers and the like, e.g. "const", "=delete", "noexcept" */
  qualifiers: string;
  static?: boolean;
  virtual?: boolean;
  initializer?: string;
  templateParams?: Param[];
  enumValues?: { name: string; brief: Doc[] }[];
  brief: Doc[];
  details: Doc[];
  returns?: Doc[];
  line: number;
}

export type CompoundKind = 'class' | 'struct' | 'union' | 'namespace';

export interface Compound {
  /** Canonical id, e.g. "occ/qm/Wavefunction": also the page path */
  id: string;
  kind: CompoundKind;
  /** Qualified C++ name */
  name: string;
  brief: Doc[];
  details: Doc[];
  templateParams?: Param[];
  bases?: TypeText[];
  members: Member[];
  /** Ids of classes and namespaces directly inside a namespace */
  children?: string[];
  /** Header, relative to the occ repository root */
  file?: string;
  line?: number;
  /** Other qualified names the same class is reachable by (using-declarations) */
  aliases?: string[];
}

export interface ApiModel {
  /** occ version the model was generated from, e.g. "0.10.0" */
  version: string;
  compounds: Record<string, Compound>;
}
