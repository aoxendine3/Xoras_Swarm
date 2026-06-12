export interface FileRegistryEntry {
  filePath: string;
  sha256Hash: string;
  lastModified: number;
}

export interface SymbolIndexEntry {
  symbolId: string;
  filePath: string;
  symbolName: string;
  symbolType: 'class' | 'method' | 'function' | 'interface';
  startLine: number;
  endLine: number;
  contentHash: string;
}

export interface IngestionResult {
  indexedFiles: number;
  indexedSymbols: number;
  tokenReductionMarginPct: number;
  elapsedMs: number;
}
