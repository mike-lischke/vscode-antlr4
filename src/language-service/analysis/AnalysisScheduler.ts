/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { DiagnosticSeverity } from "../api/types.js";
import type { ICancellationToken, IDiagnostic } from "../api/types.js";
import { CancellationToken } from "../workspace/CancellationToken.js";

/** A document analysis job. */
export interface IAnalysisJob {
    /** The document URI. */
    uri: string;

    /** The document version at scheduling time, if the document is open. */
    version?: number;

    /** The normalized file name of the analyzed grammar. */
    fileName: string;
}

/** Output of an analysis runner. */
export interface IAnalysisOutcome<T> {
    /** The analysis result passed to consumers. */
    result: T;

    /** Diagnostics grouped by normalized grammar file name. */
    diagnosticsByFile: Map<string, IDiagnostic[]>;
}

/** Cached result of the last successful analysis for a document. */
export interface IAnalysisEntry<T> {
    uri: string;
    version?: number;
    fileName: string;
    result?: T;
    diagnostics: IDiagnostic[];
    diagnosticsByFile: Map<string, IDiagnostic[]>;
}

export type AnalysisRunner<T> = (job: IAnalysisJob, token: ICancellationToken) => IAnalysisOutcome<T>;

export type AnalysisResultListener<T> = (entry: IAnalysisEntry<T>) => void;

/**
 * Schedules debounced grammar analyses, cancels superseded runs and caches the latest result per document.
 *
 * The runner is invoked with a cancellation token and its result is only published if no newer job for the same
 * document was scheduled in the meantime.
 */
export class AnalysisScheduler<T> {
    public static readonly defaultDebounce = 300;

    /** Delay used for the fast diagnostics phase so errors appear while the user is typing. */
    public static readonly diagnosticsDebounce = 100;

    private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
    private readonly tokens = new Map<string, CancellationToken>();
    private readonly entries = new Map<string, IAnalysisEntry<T>>();

    private readonly runner: AnalysisRunner<T>;
    private readonly listener: AnalysisResultListener<T>;
    private readonly debounce: number;
    private disposed = false;

    public constructor(runner: AnalysisRunner<T>, listener: AnalysisResultListener<T>,
        debounce = AnalysisScheduler.defaultDebounce) {
        this.runner = runner;
        this.listener = listener;
        this.debounce = debounce;
    }

    /**
     * Schedules an analysis after the given delay. A pending job for the same document is cancelled.
     *
     * @param job The job to run.
     * @param delay The delay in milliseconds.
     */
    public schedule(job: IAnalysisJob, delay = this.debounce): void {
        this.cancel(job.uri);
        if (this.disposed) {
            return;
        }

        const timer = setTimeout(() => {
            this.timers.delete(job.uri);
            this.run(job);
        }, delay);
        this.timers.set(job.uri, timer);
    }

    /**
     * Runs an analysis immediately, cancelling a pending job for the same document.
     *
     * @param job The job to run.
     *
     * @returns The analysis entry, or undefined if the scheduler is disposed or the run was cancelled.
     */
    public analyze(job: IAnalysisJob): IAnalysisEntry<T> | undefined {
        this.cancel(job.uri);
        if (this.disposed) {
            return undefined;
        }

        return this.run(job);
    }

    /**
     * @param uri The document URI.
     *
     * @returns The latest analysis entry for the document, if any.
     */
    public get(uri: string): IAnalysisEntry<T> | undefined {
        return this.entries.get(uri);
    }

    /**
     * Cancels a pending or in-flight analysis for the document without dropping its cached result.
     *
     * @param uri The document URI.
     */
    public cancel(uri: string): void {
        const timer = this.timers.get(uri);
        if (timer) {
            clearTimeout(timer);
            this.timers.delete(uri);
        }

        const token = this.tokens.get(uri);
        if (token) {
            this.tokens.delete(uri);
            token.cancel();
        }
    }

    /**
     * Cancels a pending analysis and removes the cached result for a closed document.
     *
     * @param uri The document URI.
     */
    public remove(uri: string): void {
        this.cancel(uri);
        this.entries.delete(uri);
    }

    /** Cancels all pending analyses and drops all cached results. */
    public clear(): void {
        for (const uri of [...this.timers.keys()]) {
            this.cancel(uri);
        }
        for (const uri of [...this.tokens.keys()]) {
            this.cancel(uri);
        }
        this.entries.clear();
    }

    /** Stops all scheduled work and releases the cached results. */
    public dispose(): void {
        if (this.disposed) {
            return;
        }

        this.disposed = true;
        this.clear();
    }

    private run(job: IAnalysisJob): IAnalysisEntry<T> | undefined {
        const token = new CancellationToken();
        this.tokens.set(job.uri, token);

        let outcome: IAnalysisOutcome<T> | undefined;
        let diagnosticsByFile: Map<string, IDiagnostic[]>;
        try {
            outcome = this.runner(job, token);
            diagnosticsByFile = outcome.diagnosticsByFile;
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            diagnosticsByFile = new Map<string, IDiagnostic[]>([[
                job.fileName,
                [{
                    range: {
                        start: { line: 0, character: 0 },
                        end: { line: 0, character: 0 },
                    },
                    severity: DiagnosticSeverity.Error,
                    message,
                    source: "antlr-ng",
                }],
            ]]);
        }

        if (token.isCancellationRequested || this.tokens.get(job.uri) !== token) {
            return undefined;
        }
        this.tokens.delete(job.uri);

        const entry: IAnalysisEntry<T> = {
            uri: job.uri,
            fileName: job.fileName,
            diagnostics: diagnosticsByFile.get(job.fileName) ?? [],
            diagnosticsByFile,
        };
        if (job.version !== undefined) {
            entry.version = job.version;
        }
        if (outcome) {
            entry.result = outcome.result;
        }

        this.entries.set(job.uri, entry);
        this.listener(entry);

        return entry;
    }
}
