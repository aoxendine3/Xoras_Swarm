import Database from 'better-sqlite3';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import type { FileRegistryEntry, SymbolIndexEntry, IngestionResult } from './context_types.ts';

export class XiceEngine {
  private db: Database.Database;
  private dbPath: string;

  constructor(memoryOnly: boolean = false) {
    this.dbPath = memoryOnly ? ':memory:' : path.join(import.meta.dirname, '../cache/xice_context.db');
    this.db = new Database(this.dbPath);
    this.initializeDatabase();
  }

  /**
   * Initializes the SQLite schema for tracking file states and AST chunks.
   */
  private initializeDatabase(): void {
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS file_registry (
        file_path TEXT PRIMARY KEY,
        sha256_hash TEXT NOT NULL,
        last_modified INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS symbol_index (
        symbol_id TEXT PRIMARY KEY,
        file_path TEXT NOT NULL,
        symbol_name TEXT NOT NULL,
        symbol_type TEXT NOT NULL,
        start_line INTEGER NOT NULL,
        end_line INTEGER NOT NULL,
        content_hash TEXT NOT NULL,
        FOREIGN KEY(file_path) REFERENCES file_registry(file_path) ON DELETE CASCADE
      );
    `);
  }

  /**
   * Closes the active database connection.
   */
  public close(): void {
    this.db.close();
  }

  /**
   * Computes the SHA-256 hash of a string.
   */
  private computeHash(content: string): string {
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  /**
   * Parses a TypeScript/JavaScript file into semantic symbol chunks using a bracket-counting AST simulator.
   */
  public parseFileSymbols(filePath: string, content: string): SymbolIndexEntry[] {
    const lines = content.split('\n');
    const symbols: SymbolIndexEntry[] = [];
    
    let braceCount = 0;
    const activeSymbols: {
      name: string;
      type: 'class' | 'method' | 'function' | 'interface';
      startLine: number;
      startBraceCount: number;
    }[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      // Track braces
      const opens = (line.match(/{/g) || []).length;
      const closes = (line.match(/}/g) || []).length;
      
      const currentBraceCountBefore = braceCount;
      braceCount += opens - closes;

      // Identify new symbols
      let matched = false;
      let name = '';
      let type: 'class' | 'method' | 'function' | 'interface' | null = null;

      // 1. Class Detection
      const classMatch = trimmed.match(/(?:export\s+)?class\s+(\w+)/);
      if (classMatch) {
        name = classMatch[1];
        type = 'class';
        matched = true;
      }

      // 2. Interface Detection
      const interfaceMatch = trimmed.match(/(?:export\s+)?interface\s+(\w+)/);
      if (interfaceMatch && !matched) {
        name = interfaceMatch[1];
        type = 'interface';
        matched = true;
      }

      // 3. Function Detection
      const functionMatch = trimmed.match(/(?:export\s+)?(?:async\s+)?function\s+(\w+)/);
      if (functionMatch && !matched) {
        name = functionMatch[1];
        type = 'function';
        matched = true;
      }

      // 4. Method Detection (public/private/async class methods)
      const methodMatch = trimmed.match(/(?:public|private|protected|async)\s+(\w+)\s*\(/);
      if (methodMatch && !matched && currentBraceCountBefore > 0) {
        name = methodMatch[1];
        type = 'method';
        matched = true;
      }

      if (matched && type) {
        activeSymbols.push({
          name,
          type,
          startLine: i + 1,
          startBraceCount: currentBraceCountBefore
        });
      }

      // Check if any active symbols have closed (checked in reverse order for stack compliance)
      for (let j = activeSymbols.length - 1; j >= 0; j--) {
        const sym = activeSymbols[j];
        if (braceCount <= sym.startBraceCount) {
          const endLine = i + 1;
          const symbolContent = lines.slice(sym.startLine - 1, endLine).join('\n');
          const contentHash = this.computeHash(symbolContent);
          
          symbols.push({
            symbolId: `${path.basename(filePath)}_${sym.name}_${sym.startLine}`,
            filePath,
            symbolName: sym.name,
            symbolType: sym.type,
            startLine: sym.startLine,
            endLine,
            contentHash
          });
          
          activeSymbols.splice(j, 1);
        }
      }
    }

    return symbols;
  }

  /**
   * Performs an incremental ingestion sweep over target files.
   */
  public ingestFiles(filePaths: string[]): IngestionResult {
    const startTime = timeHighResMs();
    let indexedFiles = 0;
    let indexedSymbols = 0;

    let totalRawBytes = 0;
    let totalSymbolBytes = 0;

    // Prepared statements
    const checkFile = this.db.prepare('SELECT sha256_hash FROM file_registry WHERE file_path = ?');
    const deleteFileSymbols = this.db.prepare('DELETE FROM symbol_index WHERE file_path = ?');
    const insertFile = this.db.prepare('INSERT OR REPLACE INTO file_registry (file_path, sha256_hash, last_modified) VALUES (?, ?, ?)');
    const insertSymbol = this.db.prepare(`
      INSERT OR REPLACE INTO symbol_index 
      (symbol_id, file_path, symbol_name, symbol_type, start_line, end_line, content_hash) 
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    // Wrap in SQLite transaction
    const transaction = this.db.transaction((paths: string[]) => {
      for (const filePath of paths) {
        if (!fs.existsSync(filePath)) continue;

        const stat = fs.statSync(filePath);
        const content = fs.readFileSync(filePath, 'utf-8');
        const fileHash = this.computeHash(content);

        totalRawBytes += Buffer.byteLength(content, 'utf-8');

        // Check if file is already registered with matching hash
        const row = checkFile.get(filePath) as { sha256_hash: string } | undefined;
        if (row && row.sha256_hash === fileHash) {
          // File has not changed; skip parsing
          continue;
        }

        // Incrementally update index
        deleteFileSymbols.run(filePath);
        insertFile.run(filePath, fileHash, stat.mtimeMs);

        const symbols = this.parseFileSymbols(filePath, content);
        for (const sym of symbols) {
          insertSymbol.run(
            sym.symbolId,
            sym.filePath,
            sym.symbolName,
            sym.symbolType,
            sym.startLine,
            sym.endLine,
            sym.contentHash
          );
          
          const symContent = content.split('\n').slice(sym.startLine - 1, sym.endLine).join('\n');
          totalSymbolBytes += Buffer.byteLength(symContent, 'utf-8');
          indexedSymbols++;
        }
        indexedFiles++;
      }
    });

    transaction(filePaths);

    const endTime = timeHighResMs();
    const elapsedMs = endTime - startTime;

    // Calculate token reduction (approximate based on byte compression)
    const tokenReductionMarginPct = totalRawBytes > 0 
      ? parseFloat(((1 - (totalSymbolBytes / totalRawBytes)) * 100).toFixed(4))
      : 100.0;

    return {
      indexedFiles,
      indexedSymbols,
      tokenReductionMarginPct,
      elapsedMs
    };
  }

  /**
   * Retrieves an isolated symbol's source code by name.
   */
  public getSymbolSource(symbolName: string): { code: string; lineRange: string } | null {
    const row = this.db.prepare(`
      SELECT file_path, start_line, end_line 
      FROM symbol_index 
      WHERE symbol_name = ?
    `).get(symbolName) as { file_path: string; start_line: number; end_line: number } | undefined;

    if (!row) return null;

    const content = fs.readFileSync(row.file_path, 'utf-8');
    const lines = content.split('\n');
    const code = lines.slice(row.start_line - 1, row.end_line).join('\n');

    return {
      code,
      lineRange: `${row.start_line}-${row.end_line}`
    };
  }
}

// Microsecond-precision timing helper
function timeHighResMs(): number {
  const hrTime = process.hrtime();
  return hrTime[0] * 1000 + hrTime[1] / 1000000;
}
