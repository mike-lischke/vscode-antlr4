/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { parsePrecedenceOperators } from "./PrecedenceAssistantOptions.js";
import type {
    IPrecedenceAssistantEditorState, IPrecedenceAssistantState, IPrecedenceOperator, IVSCode,
    PrecedenceOperatorArity,
} from "./types.js";

const getElement = <T extends HTMLElement>(id: string): T => {
    const element = document.getElementById(id);
    if (!element) {
        throw new Error(`Missing element #${id}`);
    }

    return element as T;
};

export class PrecedenceAssistantRenderer {
    private filePath = "";
    private ruleName = "";
    private previewTimer: ReturnType<typeof setTimeout> | undefined;
    private requestId = 0;

    private readonly grammarName: HTMLSpanElement;
    private readonly emptyState: HTMLDivElement;
    private readonly assistantForm: HTMLDivElement;
    private readonly reasonMessage: HTMLDivElement;
    private readonly formContent: HTMLDivElement;
    private readonly ruleNameInput: HTMLInputElement;
    private readonly primaryInput: HTMLInputElement;
    private readonly operatorRows: HTMLDivElement;
    private readonly addOperatorButton: HTMLButtonElement;
    private readonly preview: HTMLPreElement;
    private readonly statusMessage: HTMLDivElement;
    private readonly applyButton: HTMLButtonElement;
    private readonly reloadButton: HTMLButtonElement;
    private operators: IPrecedenceOperator[] = [];
    private blocked = false;

    public constructor(private readonly vscode: IVSCode, data: IPrecedenceAssistantState) {
        this.grammarName = getElement<HTMLSpanElement>("grammarName");
        this.emptyState = getElement<HTMLDivElement>("emptyState");
        this.assistantForm = getElement<HTMLDivElement>("assistantForm");
        this.reasonMessage = getElement<HTMLDivElement>("reasonMessage");
        this.formContent = getElement<HTMLDivElement>("formContent");
        this.ruleNameInput = getElement<HTMLInputElement>("ruleNameInput");
        this.primaryInput = getElement<HTMLInputElement>("primaryInput");
        this.operatorRows = getElement<HTMLDivElement>("operatorRows");
        this.addOperatorButton = getElement<HTMLButtonElement>("addOperatorButton");
        this.preview = getElement<HTMLPreElement>("preview");
        this.statusMessage = getElement<HTMLDivElement>("statusMessage");
        this.applyButton = getElement<HTMLButtonElement>("applyButton");
        this.reloadButton = getElement<HTMLButtonElement>("reloadButton");

        this.bindEvents();
        this.applyState(data);
        this.vscode.postMessage({ command: "ready" });
    }

    private bindEvents(): void {
        this.ruleNameInput.addEventListener("input", () => {
            this.schedulePreview();
        });

        this.primaryInput.addEventListener("input", () => {
            this.schedulePreview();
        });

        this.addOperatorButton.addEventListener("click", () => {
            const maxLevel = this.operators.reduce((maximum, entry) => {
                return Math.max(maximum, entry.level);
            }, 0);
            this.operators.push({
                operator: "",
                arity: "infix",
                associativity: "left",
                level: maxLevel + 1,
            });
            this.renderRows();
            this.schedulePreview();
        });

        this.reloadButton.addEventListener("click", () => {
            this.vscode.postMessage({ command: "reload" });
        });

        this.applyButton.addEventListener("click", () => {
            this.applyButton.disabled = true;
            this.showMessage("Applying…", "info");
            this.vscode.postMessage({ command: "apply", state: this.collectState() });
        });

        window.addEventListener("message", (event: MessageEvent<unknown>) => {
            this.handleMessage(event.data);
        });
    }

    private applyState(state: IPrecedenceAssistantState): void {
        this.filePath = state.filePath;
        this.ruleName = state.ruleName;
        this.operators = state.operators.map((entry) => {
            return { ...entry };
        });
        this.blocked = state.reason !== undefined;
        this.grammarName.textContent = state.grammarName.length > 0 ? state.grammarName : "No grammar selected";

        const hasGrammar = this.filePath.length > 0;
        this.emptyState.hidden = hasGrammar;
        this.assistantForm.hidden = !hasGrammar;
        if (!hasGrammar) {
            return;
        }

        this.reasonMessage.hidden = !this.blocked;
        this.reasonMessage.textContent = state.reason ?? "";
        this.formContent.hidden = this.blocked;
        this.setInputValue(this.ruleNameInput, state.ruleName);
        this.setInputValue(this.primaryInput, state.primary);
        this.renderRows();
        this.preview.textContent = state.preview ?? "";
        this.applyButton.disabled = this.blocked || state.operators.length === 0;
    }

    private renderRows(): void {
        this.operatorRows.replaceChildren();
        this.operators.forEach((entry, index) => {
            const row = document.createElement("div");
            row.className = "precedenceRow";

            const levelInput = document.createElement("input");
            levelInput.type = "number";
            levelInput.min = "1";
            levelInput.className = "precedenceLevelInput";
            levelInput.value = String(entry.level);
            levelInput.addEventListener("input", () => {
                const parsed = Number.parseInt(levelInput.value, 10);
                entry.level = Number.isNaN(parsed) ? 1 : parsed;
                this.schedulePreview();
            });

            const operatorInput = document.createElement("input");
            operatorInput.type = "text";
            operatorInput.spellcheck = false;
            operatorInput.className = "precedenceOperatorInput";
            operatorInput.placeholder = "PLUS | MINUS";
            operatorInput.value = entry.operator;
            operatorInput.addEventListener("input", () => {
                entry.operator = operatorInput.value;
                this.schedulePreview();
            });

            const aritySelect = document.createElement("select");
            aritySelect.className = "precedenceAritySelect";
            for (const arity of ["prefix", "infix", "postfix"] as PrecedenceOperatorArity[]) {
                const option = document.createElement("option");
                option.value = arity;
                option.textContent = arity;
                aritySelect.append(option);
            }
            aritySelect.value = entry.arity;
            aritySelect.addEventListener("change", () => {
                entry.arity = aritySelect.value as PrecedenceOperatorArity;
                this.schedulePreview();
            });

            const associativitySelect = document.createElement("select");
            associativitySelect.className = "precedenceAssociativitySelect";
            for (const associativity of ["left", "right"]) {
                const option = document.createElement("option");
                option.value = associativity;
                option.textContent = associativity;
                associativitySelect.append(option);
            }
            associativitySelect.value = entry.associativity;
            associativitySelect.addEventListener("change", () => {
                entry.associativity = associativitySelect.value === "right" ? "right" : "left";
                this.schedulePreview();
            });

            const labelInput = document.createElement("input");
            labelInput.type = "text";
            labelInput.spellcheck = false;
            labelInput.className = "precedenceLabelInput";
            labelInput.value = entry.label ?? "";
            labelInput.addEventListener("input", () => {
                entry.label = labelInput.value;
                this.schedulePreview();
            });

            const removeButton = document.createElement("button");
            removeButton.type = "button";
            removeButton.className = "precedenceRemoveButton";
            removeButton.title = "Remove operator";
            removeButton.textContent = "×";
            removeButton.addEventListener("click", () => {
                this.operators.splice(index, 1);
                this.renderRows();
                this.schedulePreview();
            });

            row.append(levelInput, operatorInput, aritySelect, associativitySelect, labelInput, removeButton);
            this.operatorRows.append(row);
        });
    }

    private collectState(): IPrecedenceAssistantEditorState {
        return {
            ruleName: this.ruleNameInput.value,
            primary: this.primaryInput.value,
            operators: this.operators.map((entry) => {
                const result: IPrecedenceOperator = {
                    operator: entry.operator,
                    arity: entry.arity,
                    associativity: entry.associativity,
                    level: entry.level,
                };
                if (entry.label && entry.label.length > 0) {
                    result.label = entry.label;
                }

                return result;
            }),
        };
    }

    private schedulePreview(): void {
        if (this.blocked || this.filePath.length === 0) {
            return;
        }

        if (this.previewTimer) {
            clearTimeout(this.previewTimer);
        }

        this.applyButton.disabled = true;
        this.previewTimer = setTimeout(() => {
            this.previewTimer = undefined;
            const requestId = ++this.requestId;
            this.vscode.postMessage({ command: "preview", requestId, state: this.collectState() });
        }, 150);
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
                    this.clearMessage();
                    this.applyState(state);
                    if (typeof message.message === "string" && message.message.length > 0) {
                        this.showMessage(message.message, "success");
                    }
                }

                break;
            }

            case "preview": {
                if (message.requestId !== this.requestId) {
                    return;
                }

                if (typeof message.preview === "string") {
                    this.preview.textContent = message.preview;
                    this.applyButton.disabled = false;
                    this.clearMessage();
                } else if (typeof message.reason === "string") {
                    this.preview.textContent = "";
                    this.applyButton.disabled = true;
                    this.showMessage(message.reason, "error");
                }

                break;
            }

            case "error": {
                this.applyButton.disabled = false;
                if (typeof message.message === "string") {
                    this.showMessage(message.message, "error");
                }

                break;
            }

            default: {
                break;
            }
        }
    }

    private parseState(value: unknown): IPrecedenceAssistantState | undefined {
        if (!value || typeof value !== "object") {
            return undefined;
        }

        const record = value as Record<string, unknown>;
        if (typeof record.filePath !== "string" || typeof record.ruleName !== "string") {
            return undefined;
        }

        const state: IPrecedenceAssistantState = {
            filePath: record.filePath,
            grammarName: typeof record.grammarName === "string" ? record.grammarName : "",
            ruleName: record.ruleName,
            primary: typeof record.primary === "string" ? record.primary : "",
            operators: parsePrecedenceOperators(record.operators),
            directlyLeftRecursive: record.directlyLeftRecursive === true,
        };
        if (typeof record.reason === "string") {
            state.reason = record.reason;
        }
        if (typeof record.preview === "string") {
            state.preview = record.preview;
        }
        if (typeof record.previewReason === "string") {
            state.previewReason = record.previewReason;
        }

        return state;
    }

    private setInputValue(input: HTMLInputElement | HTMLSelectElement, value: string): void {
        if (input.value !== value) {
            input.value = value;
        }
    }

    private showMessage(message: string, kind: "success" | "error" | "info"): void {
        this.statusMessage.textContent = message;
        this.statusMessage.className = `precedenceStatus ${kind}`;
    }

    private clearMessage(): void {
        this.statusMessage.textContent = "";
        this.statusMessage.className = "precedenceStatus";
    }
}
