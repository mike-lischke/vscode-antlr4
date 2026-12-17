/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { ISentenceGenerationOptions } from "../types.js";
import type { ISentenceGenerationRule, IVSCode } from "./types.js";
import {
    parseRuleMappingsText, validateSentenceGenerationOptions,
} from "./SentenceGenerationOptions.js";

export interface ISentenceGenerationInitialData {
    filePath: string;
    rules: ISentenceGenerationRule[];
    selectedRule: string;
    options: ISentenceGenerationOptions;
    defaults: Required<ISentenceGenerationOptions>;
}

const getElement = <T extends HTMLElement>(id: string): T => {
    const element = document.getElementById(id);
    if (!element) {
        throw new Error(`Missing element #${id}`);
    }

    return element as T;
};

export class SentenceGenerationRenderer {
    private readonly filePath: string;
    private readonly defaults: Required<ISentenceGenerationOptions>;

    private readonly ruleSelect: HTMLSelectElement;
    private readonly countInput: HTMLInputElement;
    private readonly convergenceFactorInput: HTMLInputElement;
    private readonly minParserIterationsInput: HTMLInputElement;
    private readonly maxParserIterationsInput: HTMLInputElement;
    private readonly minLexerIterationsInput: HTMLInputElement;
    private readonly maxLexerIterationsInput: HTMLInputElement;
    private readonly maxRecursionsInput: HTMLInputElement;
    private readonly maxRecursionLabelInput: HTMLInputElement;
    private readonly ruleMappingsInput: HTMLTextAreaElement;
    private readonly actionFileInput: HTMLInputElement;
    private readonly browseActionFileButton: HTMLButtonElement;
    private readonly generateButton: HTMLButtonElement;
    private readonly resetOptionsButton: HTMLButtonElement;
    private readonly clearResultsButton: HTMLButtonElement;
    private readonly formMessage: HTMLDivElement;
    private readonly resultSummary: HTMLSpanElement;
    private readonly sentenceList: HTMLOListElement;
    private readonly emptyState: HTMLDivElement;
    private readonly headerRuleLabel: HTMLLabelElement;

    private currentRule = "";
    private isGenerating = false;

    public constructor(private readonly vscode: IVSCode, data: ISentenceGenerationInitialData) {
        this.filePath = data.filePath;
        this.defaults = data.defaults;

        this.ruleSelect = getElement<HTMLSelectElement>("ruleSelect");
        this.countInput = getElement<HTMLInputElement>("countInput");
        this.convergenceFactorInput = getElement<HTMLInputElement>("convergenceFactorInput");
        this.minParserIterationsInput = getElement<HTMLInputElement>("minParserIterationsInput");
        this.maxParserIterationsInput = getElement<HTMLInputElement>("maxParserIterationsInput");
        this.minLexerIterationsInput = getElement<HTMLInputElement>("minLexerIterationsInput");
        this.maxLexerIterationsInput = getElement<HTMLInputElement>("maxLexerIterationsInput");
        this.maxRecursionsInput = getElement<HTMLInputElement>("maxRecursionsInput");
        this.maxRecursionLabelInput = getElement<HTMLInputElement>("maxRecursionLabelInput");
        this.ruleMappingsInput = getElement<HTMLTextAreaElement>("ruleMappingsInput");
        this.actionFileInput = getElement<HTMLInputElement>("actionFileInput");
        this.browseActionFileButton = getElement<HTMLButtonElement>("browseActionFileButton");
        this.generateButton = getElement<HTMLButtonElement>("generateButton");
        this.resetOptionsButton = getElement<HTMLButtonElement>("resetOptionsButton");
        this.clearResultsButton = getElement<HTMLButtonElement>("clearResultsButton");
        this.formMessage = getElement<HTMLDivElement>("formMessage");
        this.resultSummary = getElement<HTMLSpanElement>("resultSummary");
        this.sentenceList = getElement<HTMLOListElement>("sentenceList");
        this.emptyState = getElement<HTMLDivElement>("emptyState");
        this.headerRuleLabel = getElement<HTMLLabelElement>("headerRuleLabel");

        this.bindEvents();
        this.setRules(data.rules, data.selectedRule);
        this.applyOptions(data.options);
        this.setGenerating(false);
        this.clearResults();
    }

    private bindEvents(): void {
        this.ruleSelect.addEventListener("change", () => {
            this.currentRule = this.ruleSelect.value;
            this.updateRuleLabel();
            this.updateGenerateState();
            this.clearFormMessage();
        });

        this.generateButton.addEventListener("click", () => {
            this.generate();
        });

        this.resetOptionsButton.addEventListener("click", () => {
            this.applyOptions(this.defaults);
            this.clearFormMessage();
        });

        this.clearResultsButton.addEventListener("click", () => {
            this.clearResults();
        });

        this.browseActionFileButton.addEventListener("click", () => {
            this.vscode.postMessage({
                command: "browseActionFile",
                filePath: this.filePath,
                current: this.actionFileInput.value,
            });
        });

        window.addEventListener("message", (event: MessageEvent<unknown>) => {
            this.handleMessage(event.data);
        });

        window.addEventListener("keydown", (event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                event.preventDefault();
                this.generate();
            }
        });
    }

    private setRules(rules: ISentenceGenerationRule[], selectedRule: string): void {
        this.ruleSelect.replaceChildren();

        if (rules.length === 0) {
            const option = document.createElement("option");
            option.value = "";
            option.textContent = "No rules found";
            option.disabled = true;
            this.ruleSelect.append(option);
            this.ruleSelect.disabled = true;
            this.currentRule = "";
            this.updateRuleLabel();
            this.updateGenerateState();

            return;
        }

        this.ruleSelect.disabled = false;

        const appendGroup = (label: string, entries: ISentenceGenerationRule[]): void => {
            if (entries.length === 0) {
                return;
            }

            const group = document.createElement("optgroup");
            group.label = label;
            for (const rule of entries) {
                const option = document.createElement("option");
                option.value = rule.name;
                option.textContent = rule.name;
                group.append(option);
            }

            this.ruleSelect.append(group);
        };

        appendGroup("Parser rules", rules.filter((rule) => {
            return rule.kind === "parser";
        }));
        appendGroup("Lexer rules", rules.filter((rule) => {
            return rule.kind === "lexer";
        }));

        const nextRule = rules.some((rule) => {
            return rule.name === selectedRule;
        }) ? selectedRule : rules[0].name;
        this.ruleSelect.value = nextRule;
        this.currentRule = nextRule;
        this.updateRuleLabel();
        this.updateGenerateState();
    }

    private applyOptions(options: ISentenceGenerationOptions): void {
        this.countInput.value = String(options.count ?? this.defaults.count);
        this.convergenceFactorInput.value = String(options.convergenceFactor ?? this.defaults.convergenceFactor);
        this.minParserIterationsInput.value = String(options.minParserIterations ?? this.defaults.minParserIterations);
        this.maxParserIterationsInput.value = String(options.maxParserIterations ?? this.defaults.maxParserIterations);
        this.minLexerIterationsInput.value = String(options.minLexerIterations ?? this.defaults.minLexerIterations);
        this.maxLexerIterationsInput.value = String(options.maxLexerIterations ?? this.defaults.maxLexerIterations);
        this.maxRecursionsInput.value = String(options.maxRecursions ?? this.defaults.maxRecursions);
        this.maxRecursionLabelInput.value = options.maxRecursionLabel ?? this.defaults.maxRecursionLabel;

        const ruleMappings = options.ruleMappings ?? {};
        this.ruleMappingsInput.value = Object.keys(ruleMappings).length > 0
            ? JSON.stringify(ruleMappings, null, 2)
            : "";
        this.actionFileInput.value = options.actionFile ?? "";
    }

    private readFormOptions(): { options?: ISentenceGenerationOptions; error?: string; } {
        const mappingResult = parseRuleMappingsText(this.ruleMappingsInput.value);
        if (mappingResult.error) {
            return { error: mappingResult.error };
        }

        if (!mappingResult.mappings) {
            return { error: "Rule mappings must be a JSON object." };
        }

        return validateSentenceGenerationOptions({
            count: this.countInput.value,
            convergenceFactor: this.convergenceFactorInput.value,
            minParserIterations: this.minParserIterationsInput.value,
            maxParserIterations: this.maxParserIterationsInput.value,
            minLexerIterations: this.minLexerIterationsInput.value,
            maxLexerIterations: this.maxLexerIterationsInput.value,
            maxRecursions: this.maxRecursionsInput.value,
            maxRecursionLabel: this.maxRecursionLabelInput.value,
            ruleMappings: mappingResult.mappings,
            actionFile: this.actionFileInput.value,
        });
    }

    private generate(): void {
        if (this.isGenerating) {
            return;
        }

        const rule = this.ruleSelect.value;
        if (rule.length === 0) {
            this.showFormMessage("No rule selected.");

            return;
        }

        const result = this.readFormOptions();
        if (!result.options) {
            this.showFormMessage(result.error ?? "Invalid generation options.");

            return;
        }

        this.clearFormMessage();
        this.setGenerating(true);
        this.clearResults();
        this.resultSummary.textContent = `Generating sentences for ${rule}…`;
        this.vscode.postMessage({
            command: "generateSentences",
            filePath: this.filePath,
            rule,
            options: result.options,
        });
    }

    private setGenerating(value: boolean): void {
        this.isGenerating = value;
        this.generateButton.textContent = value ? "Generating…" : "Generate";
        this.updateGenerateState();
    }

    private updateGenerateState(): void {
        this.generateButton.disabled = this.isGenerating || this.currentRule.length === 0;
    }

    private updateRuleLabel(): void {
        this.headerRuleLabel.textContent = this.currentRule.length > 0 ? this.currentRule : "No rule selected";
    }

    private clearResults(): void {
        this.sentenceList.replaceChildren();
        this.sentenceList.hidden = true;
        this.emptyState.hidden = false;
        this.resultSummary.textContent = "No sentences yet";
        this.clearResultsButton.disabled = true;
    }

    private showResults(rule: string, sentences: string[], durationMs: number): void {
        this.sentenceList.replaceChildren();

        if (sentences.length > 0) {
            const fragment = document.createDocumentFragment();
            sentences.forEach((sentence, index) => {
                const item = document.createElement("li");
                item.className = "sentenceResult";

                const number = document.createElement("span");
                number.className = "sentenceIndex";
                number.textContent = String(index + 1);

                const code = document.createElement("code");
                code.className = "sentenceText";
                code.textContent = sentence;

                item.append(number, code);
                fragment.append(item);
            });

            this.sentenceList.append(fragment);
            this.sentenceList.hidden = false;
            this.emptyState.hidden = true;
        }

        const sentenceWord = sentences.length === 1 ? "sentence" : "sentences";
        this.resultSummary.textContent = sentences.length > 0
            ? `${sentences.length} ${sentenceWord} for ${rule} · ${durationMs} ms`
            : `No sentences generated for ${rule}.`;
        this.clearResultsButton.disabled = sentences.length === 0;
    }

    private showFormMessage(message: string): void {
        this.formMessage.textContent = message;
        this.formMessage.hidden = message.length === 0;
    }

    private clearFormMessage(): void {
        this.showFormMessage("");
    }

    private handleMessage(data: unknown): void {
        if (!data || typeof data !== "object") {
            return;
        }

        const message = data as Record<string, unknown>;
        switch (message.command) {
            case "sentencesGenerated": {
                this.setGenerating(false);
                const sentences = this.parseSentences(message.sentences);
                const rule = typeof message.rule === "string" ? message.rule : this.currentRule;
                const durationMs = typeof message.durationMs === "number" ? message.durationMs : 0;
                this.showResults(rule, sentences, durationMs);

                break;
            }

            case "generationError": {
                this.setGenerating(false);
                const messageText = typeof message.message === "string"
                    ? message.message
                    : "Sentence generation failed.";
                this.showFormMessage(messageText);
                this.resultSummary.textContent = "Generation failed";
                this.clearResultsButton.disabled = true;

                break;
            }

            case "actionFileSelected": {
                if (typeof message.actionFile === "string") {
                    this.actionFileInput.value = message.actionFile;
                    this.clearFormMessage();
                }

                break;
            }

            case "updateGrammar": {
                const rules = this.parseRules(message.rules);
                const selectedRule = typeof message.selectedRule === "string" ? message.selectedRule : "";
                const previousRule = this.currentRule;
                this.setRules(rules, selectedRule);
                if (previousRule !== this.currentRule) {
                    this.clearResults();
                }

                break;
            }

            default: {
                break;
            }
        }
    }

    private parseRules(value: unknown): ISentenceGenerationRule[] {
        if (!Array.isArray(value)) {
            return [];
        }

        const rules: ISentenceGenerationRule[] = [];
        for (const item of value as unknown[]) {
            if (item && typeof item === "object") {
                const entry = item as Record<string, unknown>;
                if (typeof entry.name === "string" && (entry.kind === "parser" || entry.kind === "lexer")) {
                    rules.push({ name: entry.name, kind: entry.kind });
                }
            }
        }

        return rules;
    }

    private parseSentences(value: unknown): string[] {
        if (!Array.isArray(value)) {
            return [];
        }

        return (value as unknown[]).filter((item): item is string => {
            return typeof item === "string";
        });
    }
}
