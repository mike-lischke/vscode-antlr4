/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type {
    IGenerationOptions, IRRDDiagramNode, SymbolKind,
} from "../api/types.js";

/** A lexical range with the backend's 1-based rows and 0-based columns. */
export interface IBackendRange {
    start: { row: number; column: number; };
    end: { row: number; column: number; };
}

/** Symbol definition as reported by the legacy syntax backend. */
export interface IBackendDefinition {
    text: string;
    range: IBackendRange;
}

/** Symbol info as reported by the legacy syntax backend. */
export interface IBackendSymbolInfo {
    kind: SymbolKind;
    name: string;
    source: string;
    definition?: IBackendDefinition;
    description?: string;
}

/**
 * Host-provided backend for language features that still depend on the legacy syntax index and code
 * generation (ADR 0014, phases 4/5). The language service itself does not import backend modules.
 */
export interface IGrammarBackend {
    initialize(baseDir: string, importDir: string): void;
    setImportDir(importDir: string): void;
    loadGrammar(fileName: string, source?: string): void;
    setText(fileName: string, source: string): void;
    releaseGrammar(fileName: string): void;
    hasGrammar(fileName: string): boolean;
    reparse(fileName: string): void;
    getDependencies(fileName: string): string[];
    listTopLevelSymbols(fileName: string, fullList: boolean): IBackendSymbolInfo[];
    infoForSymbol(fileName: string, symbol: string): IBackendSymbolInfo | undefined;
    symbolInfoAtPosition(fileName: string, column: number, row: number,
        limitToChildren: boolean): IBackendSymbolInfo | undefined;
    enclosingSymbolAtPosition(fileName: string, column: number, row: number,
        ruleScope: boolean): IBackendSymbolInfo | undefined;
    getSymbolOccurrences(fileName: string, symbolName: string): IBackendSymbolInfo[];
    countReferences(fileName: string, symbolName: string): number;
    getCodeCompletionCandidates(fileName: string, column: number, row: number): Promise<IBackendSymbolInfo[]>;
    getRRDScript(fileName: string, rule: string, strip: RegExp, wrapAfter: number): [IRRDDiagramNode, boolean];
    generate(fileName: string, options: IGenerationOptions): Promise<string[]>;
}
