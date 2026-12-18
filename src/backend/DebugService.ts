/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { AntlrFacade } from "./facade.js";
import type { GrammarDebugger } from "./GrammarDebugger.js";

/**
 * Host-side debugging operations, independent of IAntlrLanguageService.
 *
 * The debug adapter runs in the extension host and owns the debug session. Until the debugger is built from an
 * analysis snapshot (ADR 0014, phases 3/4), this service wraps a local AntlrFacade and creates the existing
 * GrammarDebugger.
 */
export interface IDebugService {
    /**
     * Loads a grammar for a debug session, keeping it alive until releaseGrammar is called.
     *
     * @param fileName The grammar file name.
     * @param source Optional in-memory source, used when the grammar is open in an editor.
     *
     * @returns True if the grammar could be loaded.
     */
    loadGrammar(fileName: string, source?: string): boolean;

    /** Releases a grammar previously loaded for a debug session. */
    releaseGrammar(fileName: string): void;

    /** Creates a debugger for the grammar. */
    createDebugger(fileName: string, actionFile: string, dataDir: string): GrammarDebugger | undefined;
}

/** Local implementation of the debug service with its own AntlrFacade instance. */
export class LocalDebugService implements IDebugService {
    private readonly facade: AntlrFacade;
    private readonly baseDir: string;

    public constructor(baseDir: string, importDir = "") {
        this.baseDir = path.resolve(baseDir);
        this.facade = new AntlrFacade(importDir, this.baseDir);
    }

    public loadGrammar(fileName: string, source?: string): boolean {
        const resolved = this.resolve(fileName);
        if (source === undefined && !fs.existsSync(resolved)) {
            return false;
        }

        this.facade.loadGrammar(resolved, source);

        return true;
    }

    public releaseGrammar(fileName: string): void {
        this.facade.releaseGrammar(this.resolve(fileName));
    }

    public createDebugger(fileName: string, actionFile: string, dataDir: string): GrammarDebugger | undefined {
        return this.facade.createDebugger(this.resolve(fileName), actionFile, dataDir);
    }

    private resolve(fileName: string): string {
        return path.resolve(this.baseDir, fileName);
    }
}
