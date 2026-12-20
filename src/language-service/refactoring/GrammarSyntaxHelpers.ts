/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { ParserRuleContext, TerminalNode } from "antlr4ng";
import type { ParseTree } from "antlr4ng";

import type { IRange, ITextEdit } from "../api/types.js";
import { grammarRules, grammarTokens } from "../syntax/GrammarSyntaxParser.js";
import { positionAt } from "../workspace/ls-utilities.js";
import type { IElementInfo, IOffsetEdit, IRuleDefinition } from "./RefactoringTypes.js";

/** Parse tree navigation and text utilities shared by the grammar refactorings. */
export class GrammarSyntaxHelpers {
    /**
     * Checks if the given context is a parser rule context with the requested rule index.
     *
     * @param node The node to check.
     * @param ruleIndex The grammar syntax rule index.
     *
     * @returns True if the node is a context of the requested rule.
     */
    public static isRule(node: ParseTree | null | undefined, ruleIndex: number): node is ParserRuleContext {
        return node instanceof ParserRuleContext && node.ruleIndex === ruleIndex;
    }

    /**
     * Returns the direct child contexts of the given context with the requested rule index.
     *
     * @param context The parent context.
     * @param ruleIndex The grammar syntax rule index.
     *
     * @returns The matching child contexts.
     */
    public static childContexts(context: ParserRuleContext, ruleIndex: number): ParserRuleContext[] {
        const result: ParserRuleContext[] = [];
        for (const child of context.children) {
            if (child instanceof ParserRuleContext && child.ruleIndex === ruleIndex) {
                result.push(child);
            }
        }

        return result;
    }

    /**
     * Returns the first direct child context with the requested rule index.
     *
     * @param context The parent context.
     * @param ruleIndex The grammar syntax rule index.
     *
     * @returns The child context, if found.
     */
    public static childContext(context: ParserRuleContext, ruleIndex: number): ParserRuleContext | undefined {
        return GrammarSyntaxHelpers.childContexts(context, ruleIndex)[0];
    }

    /**
     * Returns the direct child terminals with the requested token type.
     *
     * @param context The parent context.
     * @param tokenType The token type to look for.
     *
     * @returns The matching terminals.
     */
    public static terminalNodes(context: ParserRuleContext, tokenType: number): TerminalNode[] {
        const result: TerminalNode[] = [];
        for (const child of context.children) {
            if (child instanceof TerminalNode && child.symbol.type === tokenType) {
                result.push(child);
            }
        }

        return result;
    }

    /**
     * Returns the first direct child terminal with the requested token type.
     *
     * @param context The parent context.
     * @param tokenType The token type to look for.
     *
     * @returns The terminal, if found.
     */
    public static terminalNode(context: ParserRuleContext, tokenType: number): TerminalNode | undefined {
        return GrammarSyntaxHelpers.terminalNodes(context, tokenType)[0];
    }

    /**
     * Collects all terminals in the subtree of the given node in source order.
     *
     * @param node The subtree root.
     *
     * @returns The terminals in source order.
     */
    public static collectTerminals(node: ParseTree): TerminalNode[] {
        const result: TerminalNode[] = [];
        const visit = (current: ParseTree): void => {
            if (current instanceof TerminalNode) {
                result.push(current);

                return;
            }

            if (current instanceof ParserRuleContext) {
                for (const child of current.children) {
                    visit(child);
                }
            }
        };
        visit(node);

        return result;
    }

    /**
     * Returns the text of all tokens in the subtree of the given context.
     *
     * @param context The subtree root.
     *
     * @returns The token texts.
     */
    public static tokenTexts(context: ParserRuleContext): string[] {
        return GrammarSyntaxHelpers.collectTerminals(context).map((terminal) => {
            return terminal.symbol.text ?? "";
        });
    }

    /**
     * Computes a whitespace-independent key for the token sequence of a context.
     *
     * @param context The subtree root.
     *
     * @returns The normalized key.
     */
    public static normalizedKey(context: ParserRuleContext): string {
        return GrammarSyntaxHelpers.tokenTexts(context).join("\u0000");
    }

    /**
     * Returns the inclusive character offset of the first token of a context.
     *
     * @param context The context to inspect.
     *
     * @returns The start offset, or -1 for an empty context.
     */
    public static startOffset(context: ParserRuleContext): number {
        return context.start ? context.start.start : -1;
    }

    /**
     * Returns the exclusive character offset after the last token of a context.
     *
     * @param context The context to inspect.
     *
     * @returns The end offset, or -1 for an empty context.
     */
    public static endOffset(context: ParserRuleContext): number {
        return context.stop ? context.stop.stop + 1 : -1;
    }

    /**
     * Returns the source text covered by a context.
     *
     * @param text The document text.
     * @param context The context to extract.
     *
     * @returns The covered text, or an empty string for an empty context.
     */
    public static contextText(text: string, context: ParserRuleContext): string {
        const start = GrammarSyntaxHelpers.startOffset(context);
        const end = GrammarSyntaxHelpers.endOffset(context);
        if (start < 0 || end < start) {
            return "";
        }

        return text.substring(start, end);
    }

    /**
     * Finds the nearest ancestor (including the context itself) with the given rule index.
     *
     * @param context The starting context.
     * @param ruleIndex The grammar syntax rule index.
     *
     * @returns The ancestor context, if found.
     */
    public static findAncestor(context: ParserRuleContext, ruleIndex: number): ParserRuleContext | undefined {
        let current: ParserRuleContext | null = context;
        while (current) {
            if (current.ruleIndex === ruleIndex) {
                return current;
            }

            current = current.parent;
        }

        return undefined;
    }

    /**
     * Returns the ancestor chain starting with the given context itself.
     *
     * @param context The starting context.
     *
     * @returns The contexts from the innermost to the outermost.
     */
    public static ancestors(context: ParserRuleContext): ParserRuleContext[] {
        const result: ParserRuleContext[] = [];
        let current: ParserRuleContext | null = context;
        while (current) {
            result.push(current);
            current = current.parent;
        }

        return result;
    }

    /**
     * Collects all contexts with the given rule index below (and including) the root in parse order.
     *
     * @param root The subtree root.
     * @param ruleIndex The grammar syntax rule index.
     *
     * @returns The matching contexts.
     */
    public static contextsOfRule(root: ParserRuleContext, ruleIndex: number): ParserRuleContext[] {
        const result: ParserRuleContext[] = [];
        const visit = (context: ParserRuleContext): void => {
            if (context.ruleIndex === ruleIndex) {
                result.push(context);
            }

            for (const child of context.children) {
                if (child instanceof ParserRuleContext) {
                    visit(child);
                }
            }
        };
        visit(root);

        return result;
    }

    /**
     * Collects all rule definitions in the grammar.
     *
     * @param tree The grammar syntax tree.
     *
     * @returns Parser and lexer rule definitions.
     */
    public static ruleDefinitions(tree: ParserRuleContext): IRuleDefinition[] {
        const result: IRuleDefinition[] = [];
        const parserSpecs = GrammarSyntaxHelpers.contextsOfRule(tree, grammarRules.RULE_parserRuleSpec);
        for (const spec of parserSpecs) {
            const definition = GrammarSyntaxHelpers.ruleDefinition(spec, false);
            if (definition) {
                result.push(definition);
            }
        }

        const lexerSpecs = GrammarSyntaxHelpers.contextsOfRule(tree, grammarRules.RULE_lexerRuleSpec);
        for (const spec of lexerSpecs) {
            const definition = GrammarSyntaxHelpers.ruleDefinition(spec, true);
            if (definition) {
                result.push(definition);
            }
        }

        return result;
    }

    /**
     * Returns the source alternatives of a parser rule definition.
     *
     * @param definition The rule definition.
     *
     * @returns The `labeledAlt` contexts in source order.
     */
    public static ruleAlternatives(definition: IRuleDefinition): ParserRuleContext[] {
        const altList = GrammarSyntaxHelpers.childContext(definition.block, grammarRules.RULE_ruleAltList);

        return altList ? GrammarSyntaxHelpers.childContexts(altList, grammarRules.RULE_labeledAlt) : [];
    }

    /**
     * Returns the alternatives of a `block` context.
     *
     * @param block The block context.
     *
     * @returns The `alternative` contexts in source order.
     */
    public static blockAlternatives(block: ParserRuleContext): ParserRuleContext[] {
        const altList = GrammarSyntaxHelpers.childContext(block, grammarRules.RULE_altList);

        return altList ? GrammarSyntaxHelpers.childContexts(altList, grammarRules.RULE_alternative) : [];
    }

    /**
     * Returns the inclusive end offset of a rule definition, including its terminating semicolon.
     *
     * @param definition The rule definition.
     *
     * @returns The exclusive end offset after the semicolon.
     */
    public static ruleEndOffset(definition: IRuleDefinition): number {
        const semicolon = GrammarSyntaxHelpers.terminalNode(definition.spec, grammarTokens.SEMI);

        return semicolon ? semicolon.symbol.stop + 1 : GrammarSyntaxHelpers.endOffset(definition.spec);
    }

    /**
     * Checks if a rule has arguments, return values, locals, options, named actions or exception handlers, which are
     * not preserved by rule form conversions.
     *
     * @param definition The rule definition.
     *
     * @returns True when the rule carries such a header.
     */
    public static ruleHasComplexHeader(definition: IRuleDefinition): boolean {
        const complexRules = new Set([
            grammarRules.RULE_argActionBlock,
            grammarRules.RULE_ruleReturns,
            grammarRules.RULE_throwsSpec,
            grammarRules.RULE_localsSpec,
            grammarRules.RULE_optionsSpec,
            grammarRules.RULE_rulePrequel,
            grammarRules.RULE_ruleAction,
            grammarRules.RULE_exceptionGroup,
            grammarRules.RULE_exceptionHandler,
            grammarRules.RULE_finallyClause,
        ]);

        return definition.spec.children.some((child) => {
            return child instanceof ParserRuleContext && complexRules.has(child.ruleIndex) && child.children.length > 0;
        });
    }

    /**
     * Returns all rule names declared in the grammar, including token declarations.
     *
     * @param tree The grammar syntax tree.
     *
     * @returns The declared names.
     */
    public static declaredNames(tree: ParserRuleContext): Set<string> {
        const result = new Set<string>();
        for (const definition of GrammarSyntaxHelpers.ruleDefinitions(tree)) {
            result.add(definition.name);
        }

        for (const spec of GrammarSyntaxHelpers.contextsOfRule(tree, grammarRules.RULE_tokensSpec)) {
            for (const identifier of GrammarSyntaxHelpers.contextsOfRule(spec, grammarRules.RULE_identifier)) {
                result.add(GrammarSyntaxHelpers.identifierText(identifier));
            }
        }

        return result;
    }

    /**
     * Returns the identifier text of an `identifier` context.
     *
     * @param context The identifier context.
     *
     * @returns The identifier text.
     */
    public static identifierText(context: ParserRuleContext): string {
        const terminal = GrammarSyntaxHelpers.collectTerminals(context)[0];

        return terminal.symbol.text ?? "";
    }

    /**
     * Finds the deepest parse tree node covering the given character offset.
     *
     * @param root The subtree root.
     * @param offset The character offset.
     *
     * @returns The deepest covering node, if any.
     */
    public static nodeAt(root: ParseTree, offset: number): ParseTree | undefined {
        if (root instanceof TerminalNode) {
            const token = root.symbol;

            return token.start <= offset && offset <= token.stop ? root : undefined;
        }

        if (!(root instanceof ParserRuleContext) || !root.start || !root.stop) {
            return undefined;
        }

        if (offset < root.start.start || offset > root.stop.stop) {
            return undefined;
        }

        for (const child of root.children) {
            const found = GrammarSyntaxHelpers.nodeAt(child, offset);
            if (found) {
                return found;
            }
        }

        return root;
    }

    /**
     * Finds the token at the given character offset, also accepting a cursor directly after a token.
     *
     * @param root The subtree root.
     * @param offset The character offset.
     *
     * @returns The terminal node at the offset, if any.
     */
    public static terminalAtOffset(root: ParserRuleContext, offset: number): TerminalNode | undefined {
        const terminals = GrammarSyntaxHelpers.collectTerminals(root);
        let endingBefore: TerminalNode | undefined;
        let startingAt: TerminalNode | undefined;
        for (const terminal of terminals) {
            const token = terminal.symbol;
            if (token.start < offset && offset <= token.stop) {
                return terminal;
            }

            if (!endingBefore && token.stop === offset - 1) {
                endingBefore = terminal;
            }

            if (!startingAt && token.start === offset) {
                startingAt = terminal;
            }
        }

        if (endingBefore && startingAt) {
            const endingIsName = endingBefore.symbol.type === grammarTokens.RULE_REF
                || endingBefore.symbol.type === grammarTokens.TOKEN_REF;

            return endingIsName ? endingBefore : startingAt;
        }

        return endingBefore ?? startingAt;
    }

    /**
     * Returns the offset at which the line containing the given offset starts.
     *
     * @param text The document text.
     * @param offset The character offset.
     *
     * @returns The line start offset.
     */
    public static lineStartOffset(text: string, offset: number): number {
        if (offset <= 0) {
            return 0;
        }

        return text.lastIndexOf("\n", offset - 1) + 1;
    }

    /**
     * Returns the offset of the line break ending the line that contains the given offset.
     *
     * @param text The document text.
     * @param offset The character offset.
     *
     * @returns The offset of the line break (before `\r\n`), or the text length.
     */
    public static lineEndOffset(text: string, offset: number): number {
        const newline = text.indexOf("\n", offset);
        if (newline < 0) {
            return text.length;
        }

        return newline > 0 && text[newline - 1] === "\r" ? newline - 1 : newline;
    }

    /**
     * Detects the line ending style used by the document.
     *
     * @param text The document text.
     *
     * @returns The line ending to use for inserted text.
     */
    public static lineEnding(text: string): string {
        return text.includes("\r\n") ? "\r\n" : "\n";
    }

    /**
     * Returns the leading whitespace of the line containing the given offset.
     *
     * @param text The document text.
     * @param offset The character offset.
     *
     * @returns The indentation text.
     */
    public static indentationAt(text: string, offset: number): string {
        const lineStart = GrammarSyntaxHelpers.lineStartOffset(text, offset);
        let end = lineStart;
        while (end < text.length && (text[end] === " " || text[end] === "\t")) {
            end++;
        }

        return text.substring(lineStart, end);
    }

    /**
     * Converts character offsets into a range with 0-based positions.
     *
     * @param text The document text.
     * @param start The inclusive start offset.
     * @param end The exclusive end offset.
     *
     * @returns The range.
     */
    public static toRange(text: string, start: number, end: number): IRange {
        return { start: positionAt(text, start), end: positionAt(text, end) };
    }

    /**
     * Converts offset edits into text edits with positions.
     *
     * @param text The document text.
     * @param edits The offset edits.
     *
     * @returns The text edits.
     */
    public static toTextEdits(text: string, edits: IOffsetEdit[]): ITextEdit[] {
        return edits.map((edit) => {
            return {
                range: GrammarSyntaxHelpers.toRange(text, edit.start, edit.end),
                newText: edit.newText,
            };
        });
    }

    /**
     * Checks if an element carries an EBNF suffix (`?`, `*`, `+` or their non-greedy variants).
     *
     * @param context The element context.
     *
     * @returns True when the element has an EBNF suffix.
     */
    public static elementHasSuffix(context: ParserRuleContext): boolean {
        return GrammarSyntaxHelpers.descendantContexts(context).some((candidate) => {
            return candidate.ruleIndex === grammarRules.RULE_ebnfSuffix;
        });
    }

    /**
     * Derives the refactoring information for a parser `element` or lexer `lexerElement` context.
     *
     * @param text The document text.
     * @param context The element context.
     *
     * @returns The element information.
     */
    public static elementInfo(text: string, context: ParserRuleContext): IElementInfo {
        const start = GrammarSyntaxHelpers.startOffset(context);
        const end = GrammarSyntaxHelpers.endOffset(context);
        const contexts = GrammarSyntaxHelpers.descendantContexts(context);

        let label: string | undefined;
        const labeledElement = contexts.find((candidate) => {
            return candidate.ruleIndex === grammarRules.RULE_labeledElement;
        });
        if (labeledElement) {
            const identifier = GrammarSyntaxHelpers.childContext(labeledElement, grammarRules.RULE_identifier);
            label = identifier ? GrammarSyntaxHelpers.identifierText(identifier) : undefined;
        }

        const hasAction = contexts.some((candidate) => {
            return candidate.ruleIndex === grammarRules.RULE_actionBlock
                || candidate.ruleIndex === grammarRules.RULE_predicateOptions
                || GrammarSyntaxHelpers.terminalNode(candidate, grammarTokens.SEMPRED) !== undefined;
        });
        const hasElementOptions = contexts.some((candidate) => {
            return candidate.ruleIndex === grammarRules.RULE_elementOptions
                || candidate.ruleIndex === grammarRules.RULE_predicateOptions;
        });
        const hasArguments = contexts.some((candidate) => {
            return candidate.ruleIndex === grammarRules.RULE_argActionBlock;
        });

        return {
            context,
            start,
            end,
            text: start >= 0 && end >= start ? text.substring(start, end) : "",
            key: GrammarSyntaxHelpers.normalizedKey(context),
            label,
            hasAction,
            hasElementOptions,
            hasArguments,
            plainRuleReference: GrammarSyntaxHelpers.plainRuleReference(context),
        };
    }

    /**
     * Returns the referenced rule name if the element is a plain rule reference without labels, arguments,
     * element options or an EBNF suffix.
     *
     * @param context The element context.
     *
     * @returns The referenced rule name, if the element is a plain rule reference.
     */
    public static plainRuleReference(context: ParserRuleContext): string | undefined {
        if (context.children.length !== 1) {
            return undefined;
        }

        const child = context.children[0];
        if (!(child instanceof ParserRuleContext)) {
            return undefined;
        }

        if (context.ruleIndex === grammarRules.RULE_element) {
            if (child.ruleIndex !== grammarRules.RULE_atom || child.children.length !== 1) {
                return undefined;
            }

            const ruleRef = child.children[0];
            if (!GrammarSyntaxHelpers.isRule(ruleRef, grammarRules.RULE_ruleref)
                || ruleRef.children.length !== 1) {
                return undefined;
            }

            const terminal = ruleRef.children[0];

            return terminal instanceof TerminalNode && terminal.symbol.type === grammarTokens.RULE_REF
                ? terminal.symbol.text ?? ""
                : undefined;
        }

        if (context.ruleIndex === grammarRules.RULE_lexerElement) {
            if (child.ruleIndex !== grammarRules.RULE_lexerAtom || child.children.length !== 1) {
                return undefined;
            }

            const terminalDef = child.children[0];
            if (!GrammarSyntaxHelpers.isRule(terminalDef, grammarRules.RULE_terminalDef)
                || terminalDef.children.length !== 1) {
                return undefined;
            }

            const terminal = terminalDef.children[0];

            return terminal instanceof TerminalNode && terminal.symbol.type === grammarTokens.TOKEN_REF
                ? terminal.symbol.text ?? ""
                : undefined;
        }

        return undefined;
    }

    /**
     * Returns the elements (parser `element` or lexer `lexerElement` children) of an alternative.
     *
     * @param text The document text.
     * @param alternative The `alternative` or `lexerElements` context, or empty.
     *
     * @returns The element information list.
     */
    public static alternativeElements(text: string, alternative: ParserRuleContext): IElementInfo[] {
        const elementRule = alternative.ruleIndex === grammarRules.RULE_lexerElements
            ? grammarRules.RULE_lexerElement
            : grammarRules.RULE_element;

        return GrammarSyntaxHelpers.childContexts(alternative, elementRule).map((context) => {
            return GrammarSyntaxHelpers.elementInfo(text, context);
        });
    }

    /**
     * Collects the given context and all context descendants.
     *
     * @param context The subtree root.
     *
     * @returns The contexts in depth-first order.
     */
    public static descendantContexts(context: ParserRuleContext): ParserRuleContext[] {
        const result: ParserRuleContext[] = [context];
        for (const child of context.children) {
            if (child instanceof ParserRuleContext) {
                result.push(...GrammarSyntaxHelpers.descendantContexts(child));
            }
        }

        return result;
    }

    private static ruleDefinition(spec: ParserRuleContext, lexerRule: boolean): IRuleDefinition | undefined {
        const nameType = lexerRule ? grammarTokens.TOKEN_REF : grammarTokens.RULE_REF;
        const nameTerminal = GrammarSyntaxHelpers.terminalNode(spec, nameType);
        if (!nameTerminal) {
            return undefined;
        }

        const blockRule = lexerRule ? grammarRules.RULE_lexerRuleBlock : grammarRules.RULE_ruleBlock;
        const block = GrammarSyntaxHelpers.childContext(spec, blockRule);
        if (!block) {
            return undefined;
        }

        let fragment: boolean;
        if (lexerRule) {
            fragment = GrammarSyntaxHelpers.terminalNode(spec, grammarTokens.FRAGMENT) !== undefined;
        } else {
            const modifiers = GrammarSyntaxHelpers.childContext(spec, grammarRules.RULE_ruleModifiers);
            fragment = modifiers !== undefined
                && GrammarSyntaxHelpers.terminalNode(modifiers, grammarTokens.FRAGMENT) !== undefined;
        }

        return {
            name: nameTerminal.symbol.text ?? "",
            nameTokenStart: nameTerminal.symbol.start,
            nameTokenEnd: nameTerminal.symbol.stop + 1,
            lexerRule,
            fragment,
            spec,
            block,
        };
    }
}
