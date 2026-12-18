/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { ATNDeserializer, Vocabulary } from "antlr4ng";

import type { IAnalysisSnapshot, IInterpreterDataSnapshot } from "../language-service/api/types.js";
import { AntlrFacade } from "./AntlrFacade.js";
import { GrammarDebugger } from "./GrammarDebugger.js";
import type { IGrammarDebuggerData } from "./GrammarDebugger.js";
import type { IInterpreterData } from "./InterpreterDataReader.js";

/**
 * Host-side debugging operations, independent of IAntlrLanguageService.
 *
 * The debug adapter runs in the extension host and owns the debug session. The debugger interpreter data comes
 * from an analysis snapshot; the local facade only provides the syntax index for breakpoint validation and rule
 * symbols until the symbol migration (ADR 0014, phase 4) is complete.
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

    /**
     * Creates a debugger for the grammar from an analysis snapshot.
     *
     * @param fileName The grammar file name.
     * @param actionFile The file with the action/predicate implementations.
     * @param snapshot The analysis snapshot containing the interpreter data, or a data directory for the legacy
     *                 `.interp`-based debugger creation until tests and callers use snapshots exclusively.
     *
     * @returns The debugger, or undefined if the snapshot contains no interpreter data.
     */
    createDebugger(fileName: string, actionFile: string,
        snapshot: IAnalysisSnapshot | string): GrammarDebugger | undefined;
}

/** Local implementation of the debug service. */
export class DebugService implements IDebugService {
    private readonly facade: AntlrFacade;
    private readonly baseDir: string;

    public constructor(baseDir: string, importDir = "") {
        this.baseDir = path.resolve(baseDir);
        this.facade = new AntlrFacade(importDir, this.baseDir);
    }

    private static toInterpreterData(snapshot: IInterpreterDataSnapshot): IInterpreterData {
        const atn = new ATNDeserializer().deserialize(snapshot.serializedATN);
        const vocabulary = new Vocabulary(snapshot.literalNames, snapshot.symbolicNames);

        return {
            atn,
            vocabulary,
            ruleNames: [...snapshot.ruleNames],
            channels: [...snapshot.channels],
            modes: [...snapshot.modes],
        };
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

    public createDebugger(fileName: string, actionFile: string,
        snapshot: IAnalysisSnapshot | string): GrammarDebugger | undefined {
        if (typeof snapshot === "string") {
            return this.facade.createDebugger(this.resolve(fileName), actionFile, snapshot);
        }

        if (!snapshot.lexer && !snapshot.parser) {
            return undefined;
        }

        const resolved = this.resolve(fileName);
        const contexts = [this.facade.getContext(resolved)];
        for (const dependency of this.facade.getDependencies(resolved)) {
            const context = this.facade.getContext(dependency);
            if (!contexts.includes(context)) {
                contexts.push(context);
            }
        }

        const debugData: IGrammarDebuggerData = {
            lexerPredicates: [...(snapshot.lexer?.predicates ?? [])],
            parserPredicates: [...(snapshot.parser?.predicates ?? [])],
        };
        if (snapshot.lexer) {
            debugData.lexer = DebugService.toInterpreterData(snapshot.lexer);
        }
        if (snapshot.parser) {
            debugData.parser = DebugService.toInterpreterData(snapshot.parser);
        }

        return new GrammarDebugger(contexts, actionFile, debugData);
    }

    private resolve(fileName: string): string {
        return path.resolve(this.baseDir, fileName);
    }
}

/** Compatibility alias for existing callers; remove when tests are updated. */
export { DebugService as LocalDebugService };
