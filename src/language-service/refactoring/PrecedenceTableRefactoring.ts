/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type {
    IPrecedenceOperator, IPrecedenceTable, IPrecedenceTableRequest, IPosition, IRefactoringResult, IWorkspaceEdit,
} from "../api/types.js";
import { offsetAt } from "../workspace/ls-utilities.js";
import { GrammarSyntaxHelpers } from "./GrammarSyntaxHelpers.js";
import { LeftRecursionRefactoring } from "./LeftRecursionRefactoring.js";
import type { IOffsetEdit, IRefactoringContext, IRuleDefinition } from "./RefactoringTypes.js";

/** Reads precedence tables from left-recursive rules and creates or updates rules from a table. */
export class PrecedenceTableRefactoring {
    /**
     * Returns the precedence table for the parser rule at the given position.
     *
     * @param context The parsed grammar.
     * @param position The cursor position.
     *
     * @returns The precedence table or undefined when no parser rule is at the position.
     */
    public static getTable(context: IRefactoringContext, position: IPosition): IPrecedenceTable | undefined {
        const definitions = GrammarSyntaxHelpers.ruleDefinitions(context.tree);
        const rule = PrecedenceTableRefactoring.ruleAtPosition(context.text, definitions, position);
        if (!rule) {
            return undefined;
        }

        const info = LeftRecursionRefactoring.analyzeRule(context.text, rule, definitions);
        const range = GrammarSyntaxHelpers.toRange(context.text, GrammarSyntaxHelpers.startOffset(rule.spec),
            GrammarSyntaxHelpers.ruleEndOffset(rule));
        if (info.indirectlyLeftRecursive) {
            return {
                ruleName: rule.name,
                range,
                operators: [],
                primary: "",
                directlyLeftRecursive: false,
                reason: "Indirect left recursion is not supported. Break the cycle first.",
            };
        }

        if (!info.directlyLeftRecursive) {
            const primary = info.alternatives.map((alternative) => {
                return alternative.label ? `${alternative.text} # ${alternative.label}` : alternative.text;
            }).join(" | ");

            return {
                ruleName: rule.name,
                range,
                operators: [],
                primary,
                directlyLeftRecursive: false,
            };
        }

        const operatorAlts = info.alternatives.filter((alternative) => {
            return alternative.kind === "prefix" || alternative.kind === "infix"
                || alternative.kind === "postfix" || alternative.kind === "unsupported";
        });
        const unsupported = operatorAlts.some((alternative) => {
            return alternative.kind === "unsupported";
        });
        const operators: IPrecedenceOperator[] = operatorAlts.filter((alternative) => {
            return alternative.kind !== "unsupported";
        }).map((alternative, index) => {
            const operator: IPrecedenceOperator = {
                operator: alternative.operatorText ?? alternative.text,
                arity: alternative.kind as IPrecedenceOperator["arity"],
                associativity: alternative.associativity,
                level: index + 1,
            };
            if (alternative.label !== undefined) {
                operator.label = alternative.label;
            }

            return operator;
        });
        const primary = info.alternatives.filter((alternative) => {
            return alternative.kind === "primary";
        }).map((alternative) => {
            return alternative.label ? `${alternative.text} # ${alternative.label}` : alternative.text;
        }).join(" | ");

        const result: IPrecedenceTable = {
            ruleName: rule.name,
            range,
            operators,
            primary,
            directlyLeftRecursive: true,
        };
        if (unsupported) {
            result.reason = "The rule contains an unsupported left-recursive alternative.";
        }

        return result;
    }

    /**
     * Creates or updates a directly left-recursive rule from a precedence table.
     *
     * @param context The parsed grammar.
     * @param request The precedence table request.
     *
     * @returns The workspace edit or a refusal reason.
     */
    public static apply(context: IRefactoringContext, request: IPrecedenceTableRequest): IRefactoringResult {
        const ruleName = request.ruleName.trim();
        if (!/^[a-z][A-Za-z0-9_]*$/.test(ruleName)) {
            return {
                reason: "The rule name must start with a lowercase letter and may contain letters, digits and " +
                    "underscores.",
            };
        }

        if (request.operators.length === 0) {
            return { reason: "Add at least one operator." };
        }

        const primaryAlternatives = PrecedenceTableRefactoring.splitAlternatives(request.primary);
        if (primaryAlternatives.length === 0) {
            return { reason: "Add at least one primary alternative." };
        }

        const operators: Array<{ entry: IPrecedenceOperator; index: number; }> = [];
        for (let index = 0; index < request.operators.length; index++) {
            const entry = request.operators[index];
            const operator = entry.operator.trim();
            if (operator.length === 0) {
                return { reason: "Operator entries must not be empty." };
            }
            if (!Number.isInteger(entry.level) || entry.level < 1) {
                return { reason: "Precedence levels must be positive integers." };
            }
            operators.push({ entry: { ...entry, operator }, index });
        }
        operators.sort((lhs, rhs) => {
            return lhs.entry.level !== rhs.entry.level
                ? lhs.entry.level - rhs.entry.level
                : lhs.index - rhs.index;
        });

        const recursiveAlternatives = operators.map(({ entry }) => {
            let alternative: string;
            switch (entry.arity) {
                case "prefix": {
                    alternative = `${entry.operator} ${ruleName}`;

                    break;
                }

                case "postfix": {
                    alternative = `${ruleName} ${entry.operator}`;

                    break;
                }

                default: {
                    const assoc = entry.associativity === "right" ? "<assoc=right> " : "";
                    alternative = `${assoc}${ruleName} ${entry.operator} ${ruleName}`;
                }
            }

            if (entry.label && entry.label.trim().length > 0) {
                alternative += ` # ${entry.label.trim()}`;
            }

            return alternative;
        });
        const alternatives = [...recursiveAlternatives, ...primaryAlternatives];
        const definitions = GrammarSyntaxHelpers.ruleDefinitions(context.tree);
        const existing = definitions.find((definition) => {
            return !definition.lexerRule && definition.name === ruleName;
        });
        const lineEnding = GrammarSyntaxHelpers.lineEnding(context.text);

        if (existing) {
            if (GrammarSyntaxHelpers.ruleHasComplexHeader(existing)) {
                return {
                    reason: "Rules with arguments, options or named actions cannot be edited as a precedence table.",
                };
            }

            const start = GrammarSyntaxHelpers.startOffset(existing.spec);
            const indent = GrammarSyntaxHelpers.indentationAt(context.text, start);
            const header = context.text.substring(start, existing.nameTokenStart) + existing.name;
            const newText = PrecedenceTableRefactoring.formatRule(header, alternatives, indent, lineEnding, false);
            const edits: IOffsetEdit[] = [{
                start,
                end: GrammarSyntaxHelpers.ruleEndOffset(existing),
                newText,
            }];

            return { edit: PrecedenceTableRefactoring.toWorkspaceEdit(context, edits) };
        }

        const declared = GrammarSyntaxHelpers.declaredNames(context.tree);
        if (declared.has(ruleName)) {
            return { reason: `The name '${ruleName}' is already declared in this grammar.` };
        }

        if (request.position) {
            const target = PrecedenceTableRefactoring.ruleAtPosition(context.text, definitions, request.position);
            if (target) {
                const start = GrammarSyntaxHelpers.startOffset(target.spec);
                const indent = GrammarSyntaxHelpers.indentationAt(context.text, start);
                const newText = `${lineEnding}${lineEnding}` +
                    PrecedenceTableRefactoring.formatRule(ruleName, alternatives, indent, lineEnding, true);
                const edits: IOffsetEdit[] = [{
                    start: GrammarSyntaxHelpers.ruleEndOffset(target),
                    end: GrammarSyntaxHelpers.ruleEndOffset(target),
                    newText,
                }];

                return { edit: PrecedenceTableRefactoring.toWorkspaceEdit(context, edits) };
            }
        }

        const appendOffset = context.text.length;
        const separator = context.text.length === 0 || context.text.endsWith(`${lineEnding}${lineEnding}`)
            ? ""
            : context.text.endsWith(lineEnding) ? lineEnding : lineEnding + lineEnding;
        const formattedRule = PrecedenceTableRefactoring.formatRule(ruleName, alternatives, "", lineEnding, true);
        const newText = `${separator}${formattedRule}${lineEnding}`;
        const edits: IOffsetEdit[] = [{ start: appendOffset, end: appendOffset, newText }];

        return { edit: PrecedenceTableRefactoring.toWorkspaceEdit(context, edits) };
    }

    private static ruleAtPosition(text: string, definitions: IRuleDefinition[],
        position: IPosition): IRuleDefinition | undefined {
        const offset = offsetAt(text, position);

        return definitions.find((definition) => {
            if (definition.lexerRule) {
                return false;
            }

            return offset >= GrammarSyntaxHelpers.startOffset(definition.spec)
                && offset <= GrammarSyntaxHelpers.ruleEndOffset(definition);
        });
    }

    private static splitAlternatives(source: string): string[] {
        const result: string[] = [];
        let depth = 0;
        let quote: string | undefined;
        let current = "";
        for (let index = 0; index < source.length; index++) {
            const character = source[index];
            if (quote) {
                current += character;
                if (character === quote && source[index - 1] !== "\\") {
                    quote = undefined;
                }

                continue;
            }

            if (character === "'" || character === "\"") {
                quote = character;
                current += character;

                continue;
            }

            if (character === "(" || character === "[" || character === "{") {
                depth++;
            } else if (character === ")" || character === "]" || character === "}") {
                depth = Math.max(0, depth - 1);
            }

            if (character === "|" && depth === 0) {
                result.push(current.trim());
                current = "";
            } else {
                current += character;
            }
        }

        if (current.trim().length > 0) {
            result.push(current.trim());
        }

        return result.filter((entry) => {
            return entry.length > 0;
        });
    }

    private static formatRule(header: string, alternatives: string[], indent: string, lineEnding: string,
        includeFirstIndent: boolean): string {
        const innerIndent = indent + "    ";
        const lines: string[] = [`${includeFirstIndent ? indent : ""}${header}`];
        alternatives.forEach((alternative, index) => {
            lines.push(`${innerIndent}${index === 0 ? ": " : "| "}${alternative}`);
        });
        lines.push(`${innerIndent};`);

        return lines.join(lineEnding);
    }

    private static toWorkspaceEdit(context: IRefactoringContext, edits: IOffsetEdit[]): IWorkspaceEdit {
        return {
            changes: {
                [context.uri]: GrammarSyntaxHelpers.toTextEdits(context.text, edits),
            },
        };
    }
}
