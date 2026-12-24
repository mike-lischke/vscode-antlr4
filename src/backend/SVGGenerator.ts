/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

// Parts written by Bart Kiers, licensed under the MIT license, (c) 2014.

import { ParserRuleContext, TerminalNode } from "antlr4ng";

import { grammarRules, grammarTokens } from "../language-service/syntax/GrammarSyntaxParser.js";
import type { IRRDDiagramNode, IRRDNode } from "../webview-scripts/types.js";
import { BackendUtils } from "./BackendUtils.js";

/**
 * A class to generate a structured model for railroad diagrams, which is laid out and rendered by the RRD renderer.
 */
export class SVGGenerator {
    // A tracker of the element's character count which was last added.
    // This is used to decide when to wrap a sequence into a new line.
    #nestedCharLength = 0;

    // Keeps track whether there was a wrap in the last visit.
    #isWrapped = false;

    #requestedRuleName = "";
    #stripPattern!: RegExp;
    #wrapAfter = 0;

    /**
     * @returns True if the last visit caused a wrap.
     */
    public get isWrapped(): boolean {
        return this.#isWrapped;
    }

    /**
     * Generates the model for the given parse tree, for a given rule.
     *
     * @param tree The parse tree to generate the model for.
     * @param name The name of a rule to generate the model for.
     * @param strip A pattern to strip from names before using them in the diagram.
     * @param wrapAfter The number of characters after sequences are wrapped (if > 0).
     *
     * @returns The generated diagram model, a flag telling whether one of the rules had to be wrapped and a flag
     * telling whether the requested rule was found.
     */
    public generate(tree: ParserRuleContext, name: string, strip: RegExp, wrapAfter: number):
    [IRRDDiagramNode, boolean, boolean] {
        this.#requestedRuleName = name;
        this.#isWrapped = false;
        this.#stripPattern = strip;
        this.#wrapAfter = wrapAfter;

        const result = this.visitContext(tree);
        const found = result.kind === "diagram";
        const diagram: IRRDDiagramNode = found
            ? result
            : { kind: "diagram", complex: true, item: this.emptyAlternative() };

        return [diagram, this.#isWrapped, found];
    }

    private visitContext(context: ParserRuleContext): IRRDNode {
        switch (context.ruleIndex) {
            case grammarRules.RULE_parserRuleSpec: {
                return this.visitParserRuleSpec(context);
            }

            case grammarRules.RULE_ruleAltList: {
                return this.visitRuleAltList(context);
            }

            case grammarRules.RULE_lexerRuleSpec: {
                return this.visitLexerRuleSpec(context);
            }

            case grammarRules.RULE_lexerAltList: {
                return this.visitLexerAltList(context);
            }

            case grammarRules.RULE_lexerAlt: {
                return this.visitLexerAlt(context);
            }

            case grammarRules.RULE_lexerElements: {
                return this.visitLexerElements(context);
            }

            case grammarRules.RULE_lexerElement: {
                return this.visitLexerElement(context);
            }

            case grammarRules.RULE_altList: {
                return this.visitAltList(context);
            }

            case grammarRules.RULE_alternative: {
                return this.visitAlternative(context);
            }

            case grammarRules.RULE_element: {
                return this.visitElement(context);
            }

            case grammarRules.RULE_elementOptions: {
                return this.visitElementOptions(context);
            }

            case grammarRules.RULE_labeledElement: {
                return this.visitLabeledElement(context);
            }

            case grammarRules.RULE_ebnf: {
                return this.visitEbnf(context);
            }

            case grammarRules.RULE_lexerAtom: {
                return this.visitLexerAtom(context);
            }

            case grammarRules.RULE_atom: {
                return this.visitAtom(context);
            }

            case grammarRules.RULE_notSet: {
                return this.visitNotSet(context);
            }

            case grammarRules.RULE_blockSet: {
                return this.visitBlockSet(context);
            }

            case grammarRules.RULE_setElement: {
                return this.visitSetElement(context);
            }

            case grammarRules.RULE_characterRange: {
                return this.visitCharacterRange(context);
            }

            case grammarRules.RULE_terminalDef: {
                return this.visitTerminalDef(context);
            }

            default: {
                for (const child of context.children) {
                    if (child instanceof ParserRuleContext) {
                        const result = this.visitContext(child);
                        if (result.kind === "diagram") {
                            return result;
                        }
                    }
                }

                return this.emptySequence();
            }
        }
    }

    private visitParserRuleSpec(context: ParserRuleContext): IRRDNode {
        this.#nestedCharLength = 0;
        const name = BackendUtils.terminalNode(context, grammarTokens.RULE_REF);
        if (name?.getText() === this.#requestedRuleName) {
            const ruleBlock = BackendUtils.childContext(context, grammarRules.RULE_ruleBlock)!;
            const altList = BackendUtils.childContext(ruleBlock, grammarRules.RULE_ruleAltList)!;

            return { kind: "diagram", complex: true, item: this.visitRuleAltList(altList) };
        }

        return this.emptySequence();
    }

    private visitRuleAltList(context: ParserRuleContext): IRRDNode {
        const items: IRRDNode[] = [];
        let maxChildCharLength = 0;

        for (const labeledAlt of BackendUtils.childContexts(context, grammarRules.RULE_labeledAlt)) {
            const alternative = BackendUtils.childContext(labeledAlt, grammarRules.RULE_alternative)!;
            items.push(this.visitAlternative(alternative));
            if (this.#nestedCharLength > maxChildCharLength) {
                maxChildCharLength = this.#nestedCharLength;
            }
        }

        this.#nestedCharLength = maxChildCharLength;

        return { kind: "choice", normal: 0, items };
    }

    private visitLexerRuleSpec(context: ParserRuleContext): IRRDNode {
        const name = BackendUtils.terminalNode(context, grammarTokens.TOKEN_REF);
        if (name?.getText() === this.#requestedRuleName) {
            const ruleBlock = BackendUtils.childContext(context, grammarRules.RULE_lexerRuleBlock)!;
            const altList = BackendUtils.childContext(ruleBlock, grammarRules.RULE_lexerAltList)!;

            return { kind: "diagram", complex: false, item: this.visitLexerAltList(altList) };
        }

        return this.emptySequence();
    }

    private visitLexerAltList(context: ParserRuleContext): IRRDNode {
        const items = BackendUtils.childContexts(context, grammarRules.RULE_lexerAlt).map((alternative) => {
            return this.visitLexerAlt(alternative);
        });

        return { kind: "choice", normal: 0, items };
    }

    private visitLexerAlt(context: ParserRuleContext): IRRDNode {
        const elements = BackendUtils.childContext(context, grammarRules.RULE_lexerElements);
        if (elements) {
            return this.visitLexerElements(elements);
        }

        return this.emptyAlternative();
    }

    private visitLexerElements(context: ParserRuleContext): IRRDNode {
        const rows: IRRDNode[][] = [[]];
        let currentLength = 0;
        for (const element of BackendUtils.childContexts(context, grammarRules.RULE_lexerElement)) {
            if (rows[rows.length - 1].length > 0 && currentLength > 4) {
                rows.push([]);
                currentLength = 0;
            }

            rows[rows.length - 1].push(this.visitLexerElement(element));
        }

        if (rows[0].length === 0) {
            rows[0].push(this.emptyAlternative());
        }

        return {
            kind: "stack",
            items: rows.map((items) => {
                return { kind: "sequence", items };
            }),
        };
    }

    private visitLexerElement(context: ParserRuleContext): IRRDNode {
        const suffix = BackendUtils.childContext(context, grammarRules.RULE_ebnfSuffix);
        const lexerAtom = BackendUtils.childContext(context, grammarRules.RULE_lexerAtom);
        if (lexerAtom) {
            const node = this.visitLexerAtom(lexerAtom);

            return suffix ? this.wrapWithSuffix(suffix, node) : node;
        }

        const lexerBlock = BackendUtils.childContext(context, grammarRules.RULE_lexerBlock);
        if (lexerBlock) {
            const altList = BackendUtils.childContext(lexerBlock, grammarRules.RULE_lexerAltList)!;
            const node = this.visitLexerAltList(altList);

            return suffix ? this.wrapWithSuffix(suffix, node) : node;
        }

        if (BackendUtils.terminalNode(context, grammarTokens.QUESTION)) {
            const action = BackendUtils.childContext(context, grammarRules.RULE_actionBlock);

            return { kind: "comment", text: `${action?.getText() ?? ""}?`, cls: "rrd-predicate" };
        }

        return { kind: "comment", text: "{ action code }" };
    }

    private visitAltList(context: ParserRuleContext): IRRDNode {
        const items: IRRDNode[] = [];
        let maxChildCharLength = 0;
        for (const alternative of BackendUtils.childContexts(context, grammarRules.RULE_alternative)) {
            items.push(this.visitAlternative(alternative));
            if (this.#nestedCharLength > maxChildCharLength) {
                maxChildCharLength = this.#nestedCharLength;
            }
        }
        this.#nestedCharLength = maxChildCharLength;

        return { kind: "choice", normal: 0, items };
    }

    private visitAlternative(context: ParserRuleContext): IRRDNode {
        const rows: IRRDNode[][] = [[]];

        const optionsContext = BackendUtils.childContext(context, grammarRules.RULE_elementOptions);
        if (optionsContext) {
            rows[0].push(this.visitElementOptions(optionsContext));
        }

        const wrapAfter = this.#wrapAfter || 1e6;
        let currentCharLength = 0;
        let maxChildCharLength = 0;
        for (const element of BackendUtils.childContexts(context, grammarRules.RULE_element)) {
            const subNode = this.visitElement(element);
            if (currentCharLength > maxChildCharLength) {
                maxChildCharLength = currentCharLength;
            }
            currentCharLength += this.#nestedCharLength;

            const currentRow = rows[rows.length - 1];
            if (currentRow.length > 0 && currentCharLength > wrapAfter) {
                this.#isWrapped = true;
                rows.push([]);
                currentCharLength = this.#nestedCharLength;
            }

            rows[rows.length - 1].push(subNode);
        }

        this.#nestedCharLength = Math.max(maxChildCharLength, currentCharLength);

        if (rows[0].length === 0) {
            rows[0].push(this.emptyAlternative());
        }

        return {
            kind: "stack",
            items: rows.map((items) => {
                return { kind: "sequence", items };
            }),
        };
    }

    private visitElement(context: ParserRuleContext): IRRDNode {
        const suffix = BackendUtils.childContext(context, grammarRules.RULE_ebnfSuffix);
        const labeledElement = BackendUtils.childContext(context, grammarRules.RULE_labeledElement);
        if (labeledElement) {
            const node = this.visitLabeledElement(labeledElement);

            return suffix ? this.wrapWithSuffix(suffix, node) : node;
        }

        const atom = BackendUtils.childContext(context, grammarRules.RULE_atom);
        if (atom) {
            const node = this.visitAtom(atom);

            return suffix ? this.wrapWithSuffix(suffix, node) : node;
        }

        const ebnf = BackendUtils.childContext(context, grammarRules.RULE_ebnf);
        if (ebnf) {
            return this.visitEbnf(ebnf);
        }

        if (BackendUtils.terminalNode(context, grammarTokens.QUESTION)) {
            const action = BackendUtils.childContext(context, grammarRules.RULE_actionBlock);

            return { kind: "comment", text: `${action?.getText() ?? ""}?`, cls: "rrd-predicate" };
        }

        return { kind: "comment", text: "{ action code }" };
    }

    private visitElementOptions(context: ParserRuleContext): IRRDNode {
        return { kind: "comment", text: context.getText() };
    }

    private visitLabeledElement(context: ParserRuleContext): IRRDNode {
        const atom = BackendUtils.childContext(context, grammarRules.RULE_atom);
        if (atom) {
            return this.visitAtom(atom);
        }

        const block = BackendUtils.childContext(context, grammarRules.RULE_block)!;
        const altList = BackendUtils.childContext(block, grammarRules.RULE_altList)!;

        return this.visitAltList(altList);
    }

    private visitEbnf(context: ParserRuleContext): IRRDNode {
        const block = BackendUtils.childContext(context, grammarRules.RULE_block)!;
        const altList = BackendUtils.childContext(block, grammarRules.RULE_altList)!;
        const blockSuffix = BackendUtils.childContext(context, grammarRules.RULE_blockSuffix);
        if (blockSuffix) {
            const suffix = BackendUtils.childContext(blockSuffix, grammarRules.RULE_ebnfSuffix)!;

            return this.wrapWithSuffix(suffix, this.visitAltList(altList));
        }

        return this.visitAltList(altList);
    }

    private visitLexerAtom(context: ParserRuleContext): IRRDNode {
        const characterRange = BackendUtils.childContext(context, grammarRules.RULE_characterRange);
        if (characterRange) {
            return this.visitCharacterRange(characterRange);
        }

        const terminalDef = BackendUtils.childContext(context, grammarRules.RULE_terminalDef);
        if (terminalDef) {
            return this.visitTerminalDef(terminalDef);
        }

        const notSet = BackendUtils.childContext(context, grammarRules.RULE_notSet);
        if (notSet) {
            return this.visitNotSet(notSet);
        }

        const charSet = BackendUtils.terminalNode(context, grammarTokens.LEXER_CHAR_SET);
        if (charSet) {
            return this.visitTerminal(charSet);
        }

        const wildcard = BackendUtils.childContext(context, grammarRules.RULE_wildcard);
        const options = wildcard
            ? BackendUtils.childContext(wildcard, grammarRules.RULE_elementOptions)
            : undefined;
        if (options) {
            return {
                kind: "sequence",
                items: [
                    { kind: "terminal", text: "any char" },
                    this.visitElementOptions(options),
                ],
            };
        }

        return { kind: "terminal", text: "any char" };
    }

    private visitAtom(context: ParserRuleContext): IRRDNode {
        const terminalDef = BackendUtils.childContext(context, grammarRules.RULE_terminalDef);
        if (terminalDef) {
            return this.visitTerminalDef(terminalDef);
        }

        const ruleref = BackendUtils.childContext(context, grammarRules.RULE_ruleref);
        if (ruleref) {
            const token = BackendUtils.terminalNode(ruleref, grammarTokens.RULE_REF)!;

            return this.visitTerminal(token);
        }

        const notSet = BackendUtils.childContext(context, grammarRules.RULE_notSet);
        if (notSet) {
            return this.visitNotSet(notSet);
        }

        const wildcard = BackendUtils.childContext(context, grammarRules.RULE_wildcard);
        const options = wildcard
            ? BackendUtils.childContext(wildcard, grammarRules.RULE_elementOptions)
            : undefined;
        if (options) {
            return {
                kind: "sequence",
                items: [
                    { kind: "nonTerminal", text: "any token" },
                    this.visitElementOptions(options),
                ],
            };
        }

        return { kind: "nonTerminal", text: "any token" };
    }

    private visitNotSet(context: ParserRuleContext): IRRDNode {
        const comment: IRRDNode = { kind: "comment", text: "not" };
        const setElement = BackendUtils.childContext(context, grammarRules.RULE_setElement);
        if (setElement) {
            return { kind: "sequence", items: [comment, this.visitSetElement(setElement)] };
        }

        const blockSet = BackendUtils.childContext(context, grammarRules.RULE_blockSet)!;

        return { kind: "sequence", items: [comment, this.visitBlockSet(blockSet)] };
    }

    private visitBlockSet(context: ParserRuleContext): IRRDNode {
        const items = BackendUtils.childContexts(context, grammarRules.RULE_setElement).map((element) => {
            return this.visitSetElement(element);
        });

        return { kind: "choice", normal: 0, items };
    }

    private visitSetElement(context: ParserRuleContext): IRRDNode {
        const characterRange = BackendUtils.childContext(context, grammarRules.RULE_characterRange);
        if (characterRange) {
            return this.visitCharacterRange(characterRange);
        }

        const token = BackendUtils.terminalNode(context, grammarTokens.TOKEN_REF);
        if (token) {
            return this.visitTerminal(token);
        }

        const literal = BackendUtils.terminalNode(context, grammarTokens.STRING_LITERAL);
        if (literal) {
            return this.visitTerminal(literal);
        }

        return this.visitTerminal(BackendUtils.terminalNode(context, grammarTokens.LEXER_CHAR_SET)!);
    }

    private visitCharacterRange(context: ParserRuleContext): IRRDNode {
        // The second literal can be non-existing (e.g. if not properly quoted).
        const literals = BackendUtils.terminalNodes(context, grammarTokens.STRING_LITERAL);
        if (literals.length > 1) {
            return { kind: "terminal", text: `${literals[0].getText()} .. ${literals[1].getText()}` };
        }

        return { kind: "terminal", text: `${literals[0].getText()} .. ?` };
    }

    private visitTerminalDef(context: ParserRuleContext): IRRDNode {
        const token = BackendUtils.terminalNode(context, grammarTokens.TOKEN_REF);
        if (token) {
            return this.visitTerminal(token, true);
        }

        return this.visitTerminal(BackendUtils.terminalNode(context, grammarTokens.STRING_LITERAL)!);
    }

    private visitTerminal(node: TerminalNode, expandable = false): IRRDNode {
        const content = node.getText().replace(this.#stripPattern, "");
        this.#nestedCharLength = content.length;

        switch (node.symbol.type) {
            case grammarTokens.STRING_LITERAL:
            case grammarTokens.LEXER_CHAR_SET: {
                return { kind: "terminal", text: content };
            }

            case grammarTokens.TOKEN_REF: {
                return expandable
                    ? { kind: "terminal", text: content, ruleName: node.getText() }
                    : { kind: "terminal", text: content };
            }

            case grammarTokens.RULE_REF: {
                return { kind: "nonTerminal", text: content, ruleName: node.getText() };
            }

            default: {
                return { kind: "nonTerminal", text: content };
            }
        }
    }

    private emptyAlternative(): IRRDNode {
        return { kind: "comment", text: "<empty alt>", cls: "rrd-warning" };
    }

    private emptySequence(): IRRDNode {
        return { kind: "sequence", items: [] };
    }

    private wrapWithSuffix(context: ParserRuleContext, item: IRRDNode): IRRDNode {
        const text = context.getText();
        if (text === "?") {
            return { kind: "optional", item };
        } else if (text === "*") {
            return { kind: "zeroOrMore", item };
        }

        return { kind: "oneOrMore", item };
    }
}
