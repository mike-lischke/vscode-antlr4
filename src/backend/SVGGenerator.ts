/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

// Parts written by Bart Kiers, licensed under the MIT license, (c) 2014.

import { ParseTree, TerminalNode } from "antlr4ng";

import type { IRRDDiagramNode, IRRDNode } from "../webview-scripts/types.js";
import { ANTLRv4ParserVisitor } from "../parser/ANTLRv4ParserVisitor.js";
import { ANTLRv4Lexer } from "../parser/ANTLRv4Lexer.js";
import {
    ParserRuleSpecContext, RuleAltListContext, LexerRuleSpecContext, LexerAltListContext, LexerAltContext,
    LexerElementsContext, LexerElementContext, AltListContext, AlternativeContext,
    ElementContext, LabeledElementContext, EbnfContext, EbnfSuffixContext, LexerAtomContext, AtomContext,
    NotSetContext, BlockSetContext, CharacterRangeContext, TerminalDefContext, SetElementContext,
    ElementOptionsContext,
} from "../parser/ANTLRv4Parser.js";

/**
 * A class to generate a structured model for railroad diagrams, which is laid out and rendered by the RRD renderer.
 */
export class SVGGenerator extends ANTLRv4ParserVisitor<IRRDNode> {

    // A tracker of the element's character count which was last added.
    // This is used to decide when to wrap a sequence into a new line.
    #nestedCharLength = 0;

    // Keeps track whether there was a wrap in the last visit.
    #isWrapped = false;

    #requestedRuleName = "";
    #stripPattern!: RegExp;
    #wrapAfter = 0;
    #done = false;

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
     * @returns The generated diagram model and a flag telling whether one of the rules had to be wrapped.
     */
    public generate(tree: ParseTree, name: string, strip: RegExp, wrapAfter: number): [IRRDDiagramNode, boolean] {
        this.#requestedRuleName = name;
        this.#done = false;
        this.#isWrapped = false;
        this.#stripPattern = strip;
        this.#wrapAfter = wrapAfter;

        const result = this.visit(tree);
        const diagram: IRRDDiagramNode = result?.kind === "diagram"
            ? result
            : { kind: "diagram", complex: true, item: this.emptyAlternative() };

        return [diagram, this.#isWrapped];
    }

    public override visitParserRuleSpec = (ctx: ParserRuleSpecContext): IRRDNode => {
        this.#nestedCharLength = 0;
        const ruleName = ctx.RULE_REF().getText();
        if (ruleName === this.#requestedRuleName) {
            this.#done = true;

            return {
                kind: "diagram",
                complex: true,
                item: this.visitRuleAltList(ctx.ruleBlock().ruleAltList()),
            };
        }

        return this.emptySequence();
    };

    public override visitRuleAltList = (ctx: RuleAltListContext): IRRDNode => {
        const items: IRRDNode[] = [];
        let maxChildCharLength = 0;

        const alternatives = ctx.labeledAlt();
        for (const alternative of alternatives) {
            items.push(this.visitAlternative(alternative.alternative()));
            if (this.#nestedCharLength > maxChildCharLength) {
                maxChildCharLength = this.#nestedCharLength;
            }
        }

        this.#nestedCharLength = maxChildCharLength;

        return { kind: "choice", normal: 0, items };
    };

    public override visitLexerRuleSpec = (ctx: LexerRuleSpecContext): IRRDNode => {
        const ruleName = ctx.TOKEN_REF().getText();
        if (ruleName === this.#requestedRuleName) {
            this.#done = true;

            return {
                kind: "diagram",
                complex: false,
                item: this.visitLexerAltList(ctx.lexerRuleBlock().lexerAltList()),
            };
        }

        return this.emptySequence();
    };

    public override visitLexerAltList = (ctx: LexerAltListContext): IRRDNode => {
        const items: IRRDNode[] = [];
        for (const alternative of ctx.lexerAlt()) {
            items.push(this.visitLexerAlt(alternative));
        }

        return { kind: "choice", normal: 0, items };
    };

    public override visitLexerAlt = (ctx: LexerAltContext): IRRDNode => {
        if (ctx.lexerElements()) {
            return this.visitLexerElements(ctx.lexerElements()!);
        }

        return this.emptyAlternative();
    };

    public override visitLexerElements = (ctx: LexerElementsContext): IRRDNode => {
        const rows: IRRDNode[][] = [[]];
        let currentLength = 0;
        for (const element of ctx.lexerElement()) {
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
    };

    public override visitLexerElement = (ctx: LexerElementContext): IRRDNode => {
        const suffix = ctx.ebnfSuffix();

        if (ctx.lexerAtom()) {
            const node = this.visitLexerAtom(ctx.lexerAtom()!);

            return suffix ? this.wrapWithSuffix(suffix, node) : node;
        } else if (ctx.lexerBlock()) {
            const node = this.visitLexerAltList(ctx.lexerBlock()!.lexerAltList());

            return suffix ? this.wrapWithSuffix(suffix, node) : node;
        } else if (ctx.QUESTION()) {
            return { kind: "comment", text: `${ctx.actionBlock()!.getText()}?`, cls: "rrd-predicate" };
        } else {
            return { kind: "comment", text: "{ action code }" };
        }
    };

    public override visitAltList = (ctx: AltListContext): IRRDNode => {
        const items: IRRDNode[] = [];
        let maxChildCharLength = 0;
        for (const alternative of ctx.alternative()) {
            items.push(this.visitAlternative(alternative));
            if (this.#nestedCharLength > maxChildCharLength) {
                maxChildCharLength = this.#nestedCharLength;
            }
        }
        this.#nestedCharLength = maxChildCharLength;

        return { kind: "choice", normal: 0, items };
    };

    public override visitAlternative = (ctx: AlternativeContext): IRRDNode => {
        const rows: IRRDNode[][] = [[]];

        const optionsContext = ctx.elementOptions();
        if (optionsContext) {
            rows[0].push(this.visitElementOptions(optionsContext));
        }

        const wrapAfter = this.#wrapAfter || 1e6;

        let currentCharLength = 0;
        let maxChildCharLength = 0;
        for (const element of ctx.element()) {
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
    };

    public override visitElement = (ctx: ElementContext): IRRDNode => {
        const suffix = ctx.ebnfSuffix();

        if (ctx.labeledElement()) {
            const node = this.visitLabeledElement(ctx.labeledElement()!);

            return suffix ? this.wrapWithSuffix(suffix, node) : node;
        } else if (ctx.atom()) {
            const node = this.visitAtom(ctx.atom()!);

            return suffix ? this.wrapWithSuffix(suffix, node) : node;
        } else if (ctx.ebnf()) {
            return this.visitEbnf(ctx.ebnf()!);
        } else if (ctx.QUESTION()) {
            return { kind: "comment", text: `${ctx.actionBlock()!.getText()}?`, cls: "rrd-predicate" };
        } else {
            return { kind: "comment", text: "{ action code }" };
        }
    };

    public override visitElementOptions = (ctx: ElementOptionsContext): IRRDNode => {
        return { kind: "comment", text: ctx.getText() };
    };

    public override visitLabeledElement = (ctx: LabeledElementContext): IRRDNode => {
        if (ctx.atom()) {
            return this.visitAtom(ctx.atom()!);
        } else {
            return this.visitAltList(ctx.block()!.altList());
        }
    };

    public override visitEbnf = (ctx: EbnfContext): IRRDNode => {
        if (ctx.blockSuffix()) {
            const node = this.visitAltList(ctx.block().altList());

            return this.wrapWithSuffix(ctx.blockSuffix()!.ebnfSuffix(), node);
        } else {
            return this.visitAltList(ctx.block().altList());
        }
    };

    public override visitLexerAtom = (ctx: LexerAtomContext): IRRDNode => {
        if (ctx.characterRange()) {
            return this.visitCharacterRange(ctx.characterRange()!);
        } else if (ctx.terminalDef()) {
            return this.visitTerminalDef(ctx.terminalDef()!);
        } else if (ctx.notSet()) {
            return this.visitNotSet(ctx.notSet()!);
        } else if (ctx.LEXER_CHAR_SET()) {
            return this.visitTerminal(ctx.LEXER_CHAR_SET()!);
        }

        const options = ctx.wildcard()?.elementOptions();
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
    };

    public override visitAtom = (ctx: AtomContext): IRRDNode => {
        if (ctx.terminalDef()) {
            return this.visitTerminalDef(ctx.terminalDef()!);
        } else if (ctx.ruleref()) {
            return this.visitTerminal(ctx.ruleref()!.RULE_REF());
        } else if (ctx.notSet()) {
            return this.visitNotSet(ctx.notSet()!);
        }

        const options = ctx.wildcard()?.elementOptions();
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
    };

    public override visitNotSet = (ctx: NotSetContext): IRRDNode => {
        const comment: IRRDNode = { kind: "comment", text: "not" };
        if (ctx.setElement() != null) {
            return { kind: "sequence", items: [comment, this.visitSetElement(ctx.setElement()!)] };
        } else {
            return { kind: "sequence", items: [comment, this.visitBlockSet(ctx.blockSet()!)] };
        }
    };

    public override visitBlockSet = (ctx: BlockSetContext): IRRDNode => {
        const items: IRRDNode[] = [];
        for (const element of ctx.setElement()) {
            items.push(this.visitSetElement(element));
        }

        return { kind: "choice", normal: 0, items };
    };

    public override visitSetElement = (ctx: SetElementContext): IRRDNode => {
        if (ctx.characterRange()) {
            return this.visitCharacterRange(ctx.characterRange()!);
        } else if (ctx.TOKEN_REF()) {
            return this.visitTerminal(ctx.TOKEN_REF()!);
        } else if (ctx.STRING_LITERAL()) {
            return this.visitTerminal(ctx.STRING_LITERAL()!);
        }

        return this.visitTerminal(ctx.LEXER_CHAR_SET()!);
    };

    public override visitCharacterRange = (ctx: CharacterRangeContext): IRRDNode => {
        // The second literal can be non-existing (e.g. if not properly quoted).
        const literals = ctx.STRING_LITERAL();
        if (literals.length > 1) {
            return { kind: "terminal", text: `${literals[0].getText()} .. ${literals[1].getText()}` };
        }

        return { kind: "terminal", text: `${literals[0].getText()} .. ?` };
    };

    public override visitTerminalDef = (ctx: TerminalDefContext): IRRDNode => {
        if (ctx.TOKEN_REF()) {
            return this.visitTerminal(ctx.TOKEN_REF()!);
        } else {
            return this.visitTerminal(ctx.STRING_LITERAL()!);
        }
    };

    public override visitTerminal = (node: TerminalNode): IRRDNode => {
        switch (node.symbol.type) {
            case ANTLRv4Lexer.STRING_LITERAL:
            case ANTLRv4Lexer.LEXER_CHAR_SET: {
                const content = node.getText().replace(this.#stripPattern, "");
                this.#nestedCharLength = content.length;

                return { kind: "terminal", text: content };
            }

            case ANTLRv4Lexer.TOKEN_REF: {
                const content = node.getText().replace(this.#stripPattern, "");
                this.#nestedCharLength = content.length;

                return { kind: "terminal", text: content };
            }

            default: {
                const content = node.getText().replace(this.#stripPattern, "");
                this.#nestedCharLength = content.length;

                return { kind: "nonTerminal", text: content };
            }
        }
    };

    protected override shouldVisitNextChild(_node: ParseTree, _currentResult: IRRDNode): boolean {
        return !this.#done;
    }

    private emptyAlternative(): IRRDNode {
        return { kind: "comment", text: "<empty alt>", cls: "rrd-warning" };
    }

    private emptySequence(): IRRDNode {
        return { kind: "sequence", items: [] };
    }

    private wrapWithSuffix(ctx: EbnfSuffixContext, item: IRRDNode): IRRDNode {
        const text = ctx.getText();
        if (text === "?") {
            return { kind: "optional", item };
        } else if (text === "*") {
            return { kind: "zeroOrMore", item };
        }

        return { kind: "oneOrMore", item };
    }

}
