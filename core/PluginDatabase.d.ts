/**
 * Type definitions for PluginDatabase
 */

export interface Migration {
  version: number;
  sql: string;
}

export interface PluginDatabaseOptions {
  dataDir?: string;
  walMode?: boolean;
  foreignKeys?: boolean;
}

export interface DatabaseInstance {
  prepare(sql: string): Statement;
  exec(sql: string): void;
  pragma(statement: string): any;
  transaction<T>(fn: (...args: any[]) => T): (...args: any[]) => T;
  close(): void;
}

export interface Statement {
  run(...params: any[]): RunResult;
  get(...params: any[]): any;
  all(...params: any[]): any[];
}

export interface RunResult {
  changes: number;
  lastInsertRowid: number;
}

export class PluginDatabase {
  constructor(pluginName: string, options?: PluginDatabaseOptions);
  
  registerMigrations(migrations: Migration[]): void;
  initialize(): Promise<void>;
  get(): DatabaseInstance;
  close(): void;
  
  readonly pluginName: string;
  readonly dbPath: string;
}
