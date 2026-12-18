/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { IGenerationOptions, IRRDDiagramNode } from "../language-service/api/types.js";
import type { IBackendSymbolInfo, IGrammarBackend } from "../language-service/local/GrammarBackend.js";
import { AntlrFacade } from "./AntlrFacade.js";

/** Host-side implementation of the legacy grammar backend used by the language service. */
export class GrammarBackend implements IGrammarBackend {
    private facade: AntlrFacade;

    public constructor(baseDir = process.cwd(), importDir = "") {
        AntlrFacade.initialize();
        this.facade = new AntlrFacade(importDir, baseDir);
    }

    public initialize(baseDir: string, importDir: string): void {
        AntlrFacade.initialize();

        if (this.facade.getSelfDiagnostics().contextCount === 0) {
            this.facade = new AntlrFacade(importDir, baseDir);
        } else {
            this.facade.setImportDir(importDir);
        }
    }

    public setImportDir(importDir: string): void {
        this.facade.setImportDir(importDir);
    }

    public loadGrammar(fileName: string, source?: string): void {
        this.facade.loadGrammar(fileName, source);
    }

    public setText(fileName: string, source: string): void {
        this.facade.setText(fileName, source);
    }

    public releaseGrammar(fileName: string): void {
        this.facade.releaseGrammar(fileName);
    }

    public hasGrammar(fileName: string): boolean {
        return this.facade.hasGrammar(fileName);
    }

    public reparse(fileName: string): void {
        this.facade.reparse(fileName);
    }

    public getDependencies(fileName: string): string[] {
        return this.facade.getDependencies(fileName);
    }

    public listTopLevelSymbols(fileName: string, fullList: boolean): IBackendSymbolInfo[] {
        return this.facade.listTopLevelSymbols(fileName, fullList);
    }

    public infoForSymbol(fileName: string, symbol: string): IBackendSymbolInfo | undefined {
        return this.facade.infoForSymbol(fileName, symbol);
    }

    public symbolInfoAtPosition(fileName: string, column: number, row: number,
        limitToChildren: boolean): IBackendSymbolInfo | undefined {
        return this.facade.symbolInfoAtPosition(fileName, column, row, limitToChildren);
    }

    public enclosingSymbolAtPosition(fileName: string, column: number, row: number,
        ruleScope: boolean): IBackendSymbolInfo | undefined {
        return this.facade.enclosingSymbolAtPosition(fileName, column, row, ruleScope);
    }

    public getSymbolOccurrences(fileName: string, symbolName: string): IBackendSymbolInfo[] {
        return this.facade.getSymbolOccurrences(fileName, symbolName);
    }

    public countReferences(fileName: string, symbolName: string): number {
        return this.facade.countReferences(fileName, symbolName);
    }

    public getCodeCompletionCandidates(fileName: string, column: number,
        row: number): Promise<IBackendSymbolInfo[]> {
        return this.facade.getCodeCompletionCandidates(fileName, column, row);
    }

    public getRRDScript(fileName: string, rule: string, strip: RegExp, wrapAfter: number): [IRRDDiagramNode, boolean] {
        return this.facade.getRRDScript(fileName, rule, strip, wrapAfter);
    }

    public generate(fileName: string, options: IGenerationOptions): Promise<string[]> {
        return this.facade.generate(fileName, options);
    }
}
