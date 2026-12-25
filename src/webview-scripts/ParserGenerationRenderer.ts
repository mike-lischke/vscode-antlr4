/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { IParserGenerationSettings, IParserGenerationState, IVSCode } from "./types.js";
import {
    defaultParserGenerationSettings, normalizeParserGenerationSettings, parserGenerationLanguageValues,
} from "./ParserGenerationOptions.js";

const getElement = <T extends HTMLElement>(id: string): T => {
    const element = document.getElementById(id);
    if (!element) {
        throw new Error(`Missing element #${id}`);
    }

    return element as T;
};

export class ParserGenerationRenderer {
    private filePath = "";
    private generating = false;

    private readonly grammarName: HTMLHeadingElement;
    private readonly emptyState: HTMLDivElement;
    private readonly form: HTMLFormElement;
    private readonly languageSelect: HTMLSelectElement;
    private readonly packageInput: HTMLInputElement;
    private readonly outputDirInput: HTMLInputElement;
    private readonly importDirInput: HTMLInputElement;
    private readonly browseOutputDirButton: HTMLButtonElement;
    private readonly browseImportDirButton: HTMLButtonElement;
    private readonly listenersInput: HTMLInputElement;
    private readonly visitorsInput: HTMLInputElement;
    private readonly resetDefaultsButton: HTMLButtonElement;
    private readonly generateButton: HTMLButtonElement;
    private readonly statusMessage: HTMLDivElement;
    private readonly statusSuccessIcon: HTMLSpanElement;
    private readonly statusErrorIcon: HTMLSpanElement;
    private readonly statusText: HTMLSpanElement;

    public constructor(private readonly vscode: IVSCode, data: IParserGenerationState) {
        this.grammarName = getElement<HTMLHeadingElement>("grammarName");
        this.emptyState = getElement<HTMLDivElement>("emptyState");
        this.form = getElement<HTMLFormElement>("generationForm");
        this.languageSelect = getElement<HTMLSelectElement>("languageSelect");
        this.packageInput = getElement<HTMLInputElement>("packageInput");
        this.outputDirInput = getElement<HTMLInputElement>("outputDirInput");
        this.importDirInput = getElement<HTMLInputElement>("importDirInput");
        this.browseOutputDirButton = getElement<HTMLButtonElement>("browseOutputDirButton");
        this.browseImportDirButton = getElement<HTMLButtonElement>("browseImportDirButton");
        this.listenersInput = getElement<HTMLInputElement>("listenersInput");
        this.visitorsInput = getElement<HTMLInputElement>("visitorsInput");
        this.resetDefaultsButton = getElement<HTMLButtonElement>("resetDefaultsButton");
        this.generateButton = getElement<HTMLButtonElement>("generateButton");
        this.statusMessage = getElement<HTMLDivElement>("statusMessage");
        this.statusSuccessIcon = getElement<HTMLSpanElement>("statusSuccessIcon");
        this.statusErrorIcon = getElement<HTMLSpanElement>("statusErrorIcon");
        this.statusText = getElement<HTMLSpanElement>("statusText");

        this.bindEvents();
        this.applyState(data);
        this.vscode.postMessage({ command: "ready" });
    }

    private bindEvents(): void {
        this.languageSelect.addEventListener("change", () => {
            this.emitSettingsChanged();
        });

        for (const input of [this.packageInput, this.outputDirInput, this.importDirInput]) {
            input.addEventListener("input", () => {
                this.emitSettingsChanged();
            });
        }

        this.listenersInput.addEventListener("change", () => {
            this.emitSettingsChanged();
        });

        this.visitorsInput.addEventListener("change", () => {
            this.emitSettingsChanged();
        });

        this.browseOutputDirButton.addEventListener("click", () => {
            this.browseDirectory("outputDir", this.outputDirInput.value);
        });

        this.browseImportDirButton.addEventListener("click", () => {
            this.browseDirectory("importDir", this.importDirInput.value);
        });

        this.resetDefaultsButton.addEventListener("click", () => {
            if (this.filePath.length === 0) {
                return;
            }

            this.showMessage("Restored default options", "info");
            this.vscode.postMessage({ command: "resetDefaults", filePath: this.filePath });
        });

        this.form.addEventListener("submit", (event) => {
            event.preventDefault();
            this.requestGeneration();
        });

        window.addEventListener("message", (event: MessageEvent<unknown>) => {
            this.handleMessage(event.data);
        });
    }

    private applyState(state: IParserGenerationState): void {
        const fileChanged = state.filePath !== this.filePath;
        this.filePath = state.filePath;
        this.generating = state.generating;
        if (fileChanged) {
            this.clearMessage();
        }

        this.updateLanguageOptions(state.languages, state.settings.language);
        this.grammarName.textContent = state.grammarName.length > 0 ? state.grammarName : "No grammar selected";
        this.grammarName.title = state.filePath;

        const hasGrammar = state.filePath.length > 0;
        this.emptyState.hidden = hasGrammar;
        this.form.hidden = !hasGrammar;

        this.setInputValue(this.languageSelect, state.settings.language);
        this.setInputValue(this.packageInput, state.settings.package);
        this.setInputValue(this.outputDirInput, state.settings.outputDir);
        this.setInputValue(this.importDirInput, state.settings.importDir);
        this.setCheckboxValue(this.listenersInput, state.settings.listeners);
        this.setCheckboxValue(this.visitorsInput, state.settings.visitors);

        this.updateActionState();
    }

    private updateLanguageOptions(languages: string[], selected: string): void {
        const values = parserGenerationLanguageValues(languages, selected);

        const existing = this.languageSelect.options;
        const unchanged = existing.length === values.length
            && values.every((value, index) => {
                return existing[index].value === value;
            });
        if (unchanged) {
            return;
        }

        const fragment = document.createDocumentFragment();
        for (const value of values) {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = value.length > 0 ? value : "From grammar (default)";
            fragment.append(option);
        }

        this.languageSelect.replaceChildren(fragment);
    }

    private updateActionState(): void {
        const hasGrammar = this.filePath.length > 0;
        const disabled = !hasGrammar || this.generating;
        this.generateButton.disabled = disabled;
        this.generateButton.textContent = this.generating ? "Generating…" : "Generate";
        this.resetDefaultsButton.disabled = disabled;
        this.browseOutputDirButton.disabled = disabled;
        this.browseImportDirButton.disabled = disabled;
        this.languageSelect.disabled = !hasGrammar;
        this.packageInput.disabled = !hasGrammar;
        this.outputDirInput.disabled = !hasGrammar;
        this.importDirInput.disabled = !hasGrammar;
        this.listenersInput.disabled = !hasGrammar;
        this.visitorsInput.disabled = !hasGrammar;
    }

    private setInputValue(input: HTMLInputElement | HTMLSelectElement, value: string): void {
        if (input.value !== value) {
            input.value = value;
        }
    }

    private setCheckboxValue(input: HTMLInputElement, value: boolean): void {
        if (input.checked !== value) {
            input.checked = value;
        }
    }

    private collectSettings(): IParserGenerationSettings {
        return {
            outputDir: this.outputDirInput.value,
            importDir: this.importDirInput.value,
            package: this.packageInput.value,
            language: this.languageSelect.value,
            listeners: this.listenersInput.checked,
            visitors: this.visitorsInput.checked,
        };
    }

    private emitSettingsChanged(): void {
        if (this.filePath.length === 0) {
            return;
        }

        this.clearMessage();
        this.vscode.postMessage({
            command: "settingsChanged",
            filePath: this.filePath,
            settings: this.collectSettings(),
        });
    }

    private browseDirectory(field: "outputDir" | "importDir", current: string): void {
        if (this.filePath.length === 0 || this.generating) {
            return;
        }

        this.vscode.postMessage({
            command: "browseDirectory",
            filePath: this.filePath,
            field,
            current,
        });
    }

    private requestGeneration(): void {
        if (this.filePath.length === 0 || this.generating) {
            return;
        }

        this.generating = true;
        this.clearMessage();
        this.updateActionState();
        this.vscode.postMessage({
            command: "generate",
            filePath: this.filePath,
            settings: this.collectSettings(),
        });
    }

    private handleMessage(data: unknown): void {
        if (!data || typeof data !== "object") {
            return;
        }

        const message = data as Record<string, unknown>;
        switch (message.command) {
            case "updateState": {
                const state = this.parseState(message.state);
                if (state) {
                    this.applyState(state);
                }

                break;
            }

            case "generationStarted": {
                if (typeof message.filePath === "string" && message.filePath === this.filePath) {
                    this.generating = true;
                    this.clearMessage();
                    this.updateActionState();
                }

                break;
            }

            case "generationFinished": {
                if (typeof message.filePath === "string" && message.filePath === this.filePath) {
                    this.generating = false;
                    this.updateActionState();
                    if (message.success === true) {
                        const outputDir = typeof message.outputDir === "string" ? message.outputDir : "";
                        this.showMessage(outputDir.length > 0
                            ? `Parser files generated in ${outputDir}.`
                            : "Parser files generated.", "success");
                    } else {
                        const messageText = typeof message.message === "string"
                            ? message.message
                            : "Parser generation failed.";
                        this.showMessage(messageText, "error");
                    }
                }

                break;
            }

            case "directorySelected": {
                if (typeof message.filePath === "string" && message.filePath === this.filePath
                    && typeof message.path === "string") {
                    if (message.field === "outputDir") {
                        this.outputDirInput.value = message.path;
                        this.emitSettingsChanged();
                        this.showMessage("Selected output directory", "info");
                    } else if (message.field === "importDir") {
                        this.importDirInput.value = message.path;
                        this.emitSettingsChanged();
                        this.showMessage("Selected import directory", "info");
                    }
                }

                break;
            }

            default: {
                break;
            }
        }
    }

    private parseState(value: unknown): IParserGenerationState | undefined {
        if (!value || typeof value !== "object") {
            return undefined;
        }

        const record = value as Record<string, unknown>;
        if (typeof record.filePath !== "string") {
            return undefined;
        }

        const languages: string[] = [];
        if (Array.isArray(record.languages)) {
            for (const language of record.languages as unknown[]) {
                if (typeof language === "string") {
                    languages.push(language);
                }
            }
        }

        return {
            filePath: record.filePath,
            grammarName: typeof record.grammarName === "string" ? record.grammarName : "",
            settings: normalizeParserGenerationSettings(record.settings, defaultParserGenerationSettings),
            languages,
            generating: record.generating === true,
        };
    }

    private showMessage(message: string, kind: "success" | "error" | "info"): void {
        this.statusText.textContent = message;
        this.statusMessage.className = `parserGenerationStatus ${kind}`;
        this.statusMessage.hidden = false;
        this.statusSuccessIcon.hidden = kind !== "success";
        this.statusErrorIcon.hidden = kind !== "error";
    }

    private clearMessage(): void {
        this.statusText.textContent = "";
        this.statusMessage.className = "parserGenerationStatus";
        this.statusMessage.hidden = true;
        this.statusSuccessIcon.hidden = true;
        this.statusErrorIcon.hidden = true;
    }
}
