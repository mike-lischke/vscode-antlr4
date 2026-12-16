// Generated from grammars/ANTLRv4Parser.g4 by ANTLR 4.13.1

import * as antlr from "antlr4ng";
import { Token } from "antlr4ng";

import { ANTLRv4ParserListener } from "./ANTLRv4ParserListener.js";
import { ANTLRv4ParserVisitor } from "./ANTLRv4ParserVisitor.js";

// for running tests with parameters, TODO: discuss strategy for typed parameters in CI
// eslint-disable-next-line no-unused-vars
type int = number;


export class ANTLRv4Parser extends antlr.Parser {
    public static readonly ACTION = 4;
    public static readonly ARG_ACTION = 5;
    public static readonly ARG_OR_CHARSET = 6;
    public static readonly ASSIGN = 7;
    public static readonly LEXER_CHAR_SET = 8;
    public static readonly RULE_REF = 9;
    public static readonly SEMPRED = 10;
    public static readonly STRING_LITERAL = 11;
    public static readonly TOKEN_REF = 12;
    public static readonly UNICODE_ESC = 13;
    public static readonly UNICODE_EXTENDED_ESC = 14;
    public static readonly WS = 15;
    public static readonly ALT = 16;
    public static readonly BLOCK = 17;
    public static readonly CLOSURE = 18;
    public static readonly ELEMENT_OPTIONS = 19;
    public static readonly EPSILON = 20;
    public static readonly LEXER_ACTION_CALL = 21;
    public static readonly LEXER_ALT_ACTION = 22;
    public static readonly OPTIONAL = 23;
    public static readonly POSITIVE_CLOSURE = 24;
    public static readonly RULE = 25;
    public static readonly RULEMODIFIERS = 26;
    public static readonly RULES = 27;
    public static readonly SET = 28;
    public static readonly WILDCARD = 29;
    public static readonly DOC_COMMENT = 30;
    public static readonly BLOCK_COMMENT = 31;
    public static readonly LINE_COMMENT = 32;
    public static readonly INT = 33;
    public static readonly UNTERMINATED_STRING_LITERAL = 34;
    public static readonly BEGIN_ARGUMENT = 35;
    public static readonly OPTIONS = 36;
    public static readonly TOKENS = 37;
    public static readonly CHANNELS = 38;
    public static readonly IMPORT = 39;
    public static readonly FRAGMENT = 40;
    public static readonly LEXER = 41;
    public static readonly PARSER = 42;
    public static readonly GRAMMAR = 43;
    public static readonly PROTECTED = 44;
    public static readonly PUBLIC = 45;
    public static readonly PRIVATE = 46;
    public static readonly RETURNS = 47;
    public static readonly LOCALS = 48;
    public static readonly THROWS = 49;
    public static readonly CATCH = 50;
    public static readonly FINALLY = 51;
    public static readonly MODE = 52;
    public static readonly COLON = 53;
    public static readonly COLONCOLON = 54;
    public static readonly COMMA = 55;
    public static readonly SEMI = 56;
    public static readonly LPAREN = 57;
    public static readonly RPAREN = 58;
    public static readonly RBRACE = 59;
    public static readonly RARROW = 60;
    public static readonly LT = 61;
    public static readonly GT = 62;
    public static readonly QUESTION = 63;
    public static readonly STAR = 64;
    public static readonly PLUS_ASSIGN = 65;
    public static readonly PLUS = 66;
    public static readonly OR = 67;
    public static readonly DOLLAR = 68;
    public static readonly RANGE = 69;
    public static readonly DOT = 70;
    public static readonly AT = 71;
    public static readonly POUND = 72;
    public static readonly NOT = 73;
    public static readonly ID = 74;
    public static readonly END_ARGUMENT = 75;
    public static readonly UNTERMINATED_ARGUMENT = 76;
    public static readonly ARGUMENT_CONTENT = 77;
    public static readonly UNTERMINATED_CHAR_SET = 78;
    public static readonly RULE_grammarSpec = 0;
    public static readonly RULE_grammarDecl = 1;
    public static readonly RULE_grammarType = 2;
    public static readonly RULE_prequelConstruct = 3;
    public static readonly RULE_optionsSpec = 4;
    public static readonly RULE_option = 5;
    public static readonly RULE_optionValue = 6;
    public static readonly RULE_delegateGrammars = 7;
    public static readonly RULE_delegateGrammar = 8;
    public static readonly RULE_tokensSpec = 9;
    public static readonly RULE_channelsSpec = 10;
    public static readonly RULE_idList = 11;
    public static readonly RULE_action_ = 12;
    public static readonly RULE_actionScopeName = 13;
    public static readonly RULE_actionBlock = 14;
    public static readonly RULE_argActionBlock = 15;
    public static readonly RULE_modeSpec = 16;
    public static readonly RULE_rules = 17;
    public static readonly RULE_ruleSpec = 18;
    public static readonly RULE_parserRuleSpec = 19;
    public static readonly RULE_exceptionGroup = 20;
    public static readonly RULE_exceptionHandler = 21;
    public static readonly RULE_finallyClause = 22;
    public static readonly RULE_rulePrequel = 23;
    public static readonly RULE_ruleReturns = 24;
    public static readonly RULE_throwsSpec = 25;
    public static readonly RULE_localsSpec = 26;
    public static readonly RULE_ruleAction = 27;
    public static readonly RULE_ruleModifiers = 28;
    public static readonly RULE_ruleModifier = 29;
    public static readonly RULE_ruleBlock = 30;
    public static readonly RULE_ruleAltList = 31;
    public static readonly RULE_labeledAlt = 32;
    public static readonly RULE_lexerRuleSpec = 33;
    public static readonly RULE_lexerRuleBlock = 34;
    public static readonly RULE_lexerAltList = 35;
    public static readonly RULE_lexerAlt = 36;
    public static readonly RULE_lexerElements = 37;
    public static readonly RULE_lexerElement = 38;
    public static readonly RULE_lexerBlock = 39;
    public static readonly RULE_lexerCommands = 40;
    public static readonly RULE_lexerCommand = 41;
    public static readonly RULE_lexerCommandName = 42;
    public static readonly RULE_lexerCommandExpr = 43;
    public static readonly RULE_altList = 44;
    public static readonly RULE_alternative = 45;
    public static readonly RULE_element = 46;
    public static readonly RULE_predicateOptions = 47;
    public static readonly RULE_predicateOption = 48;
    public static readonly RULE_labeledElement = 49;
    public static readonly RULE_ebnf = 50;
    public static readonly RULE_blockSuffix = 51;
    public static readonly RULE_ebnfSuffix = 52;
    public static readonly RULE_lexerAtom = 53;
    public static readonly RULE_atom = 54;
    public static readonly RULE_wildcard = 55;
    public static readonly RULE_notSet = 56;
    public static readonly RULE_blockSet = 57;
    public static readonly RULE_setElement = 58;
    public static readonly RULE_block = 59;
    public static readonly RULE_ruleref = 60;
    public static readonly RULE_characterRange = 61;
    public static readonly RULE_terminalDef = 62;
    public static readonly RULE_elementOptions = 63;
    public static readonly RULE_elementOption = 64;
    public static readonly RULE_identifier = 65;
    public static readonly RULE_qualifiedIdentifier = 66;

    public static readonly literalNames = [
        null, null, null, null, null, null, null, "'='", null, null, null, 
        null, null, null, null, null, null, null, null, null, null, null, 
        null, null, null, null, null, null, null, null, null, null, null, 
        null, null, "'['", null, null, null, "'import'", "'fragment'", "'lexer'", 
        "'parser'", "'grammar'", "'protected'", "'public'", "'private'", 
        "'returns'", "'locals'", "'throws'", "'catch'", "'finally'", "'mode'", 
        "':'", "'::'", "','", "';'", "'('", "')'", "'}'", "'->'", "'<'", 
        "'>'", "'?'", "'*'", "'+='", "'+'", "'|'", "'$'", "'..'", "'.'", 
        "'@'", "'#'", "'~'"
    ];

    public static readonly symbolicNames = [
        null, null, null, null, "ACTION", "ARG_ACTION", "ARG_OR_CHARSET", 
        "ASSIGN", "LEXER_CHAR_SET", "RULE_REF", "SEMPRED", "STRING_LITERAL", 
        "TOKEN_REF", "UNICODE_ESC", "UNICODE_EXTENDED_ESC", "WS", "ALT", 
        "BLOCK", "CLOSURE", "ELEMENT_OPTIONS", "EPSILON", "LEXER_ACTION_CALL", 
        "LEXER_ALT_ACTION", "OPTIONAL", "POSITIVE_CLOSURE", "RULE", "RULEMODIFIERS", 
        "RULES", "SET", "WILDCARD", "DOC_COMMENT", "BLOCK_COMMENT", "LINE_COMMENT", 
        "INT", "UNTERMINATED_STRING_LITERAL", "BEGIN_ARGUMENT", "OPTIONS", 
        "TOKENS", "CHANNELS", "IMPORT", "FRAGMENT", "LEXER", "PARSER", "GRAMMAR", 
        "PROTECTED", "PUBLIC", "PRIVATE", "RETURNS", "LOCALS", "THROWS", 
        "CATCH", "FINALLY", "MODE", "COLON", "COLONCOLON", "COMMA", "SEMI", 
        "LPAREN", "RPAREN", "RBRACE", "RARROW", "LT", "GT", "QUESTION", 
        "STAR", "PLUS_ASSIGN", "PLUS", "OR", "DOLLAR", "RANGE", "DOT", "AT", 
        "POUND", "NOT", "ID", "END_ARGUMENT", "UNTERMINATED_ARGUMENT", "ARGUMENT_CONTENT", 
        "UNTERMINATED_CHAR_SET"
    ];
    public static readonly ruleNames = [
        "grammarSpec", "grammarDecl", "grammarType", "prequelConstruct", 
        "optionsSpec", "option", "optionValue", "delegateGrammars", "delegateGrammar", 
        "tokensSpec", "channelsSpec", "idList", "action_", "actionScopeName", 
        "actionBlock", "argActionBlock", "modeSpec", "rules", "ruleSpec", 
        "parserRuleSpec", "exceptionGroup", "exceptionHandler", "finallyClause", 
        "rulePrequel", "ruleReturns", "throwsSpec", "localsSpec", "ruleAction", 
        "ruleModifiers", "ruleModifier", "ruleBlock", "ruleAltList", "labeledAlt", 
        "lexerRuleSpec", "lexerRuleBlock", "lexerAltList", "lexerAlt", "lexerElements", 
        "lexerElement", "lexerBlock", "lexerCommands", "lexerCommand", "lexerCommandName", 
        "lexerCommandExpr", "altList", "alternative", "element", "predicateOptions", 
        "predicateOption", "labeledElement", "ebnf", "blockSuffix", "ebnfSuffix", 
        "lexerAtom", "atom", "wildcard", "notSet", "blockSet", "setElement", 
        "block", "ruleref", "characterRange", "terminalDef", "elementOptions", 
        "elementOption", "identifier", "qualifiedIdentifier",
    ];

    public get grammarFileName(): string { return "ANTLRv4Parser.g4"; }
    public get literalNames(): (string | null)[] { return ANTLRv4Parser.literalNames; }
    public get symbolicNames(): (string | null)[] { return ANTLRv4Parser.symbolicNames; }
    public get ruleNames(): string[] { return ANTLRv4Parser.ruleNames; }
    public get serializedATN(): number[] { return ANTLRv4Parser._serializedATN; }

    protected createFailedPredicateException(predicate?: string, message?: string): antlr.FailedPredicateException {
        return new antlr.FailedPredicateException(this, predicate, message);
    }

    public constructor(input: antlr.TokenStream) {
        super(input);
        this.interpreter = new antlr.ParserATNSimulator(this, ANTLRv4Parser._ATN, ANTLRv4Parser.decisionsToDFA, new antlr.PredictionContextCache());
    }
    public grammarSpec(): GrammarSpecContext {
        let localContext = new GrammarSpecContext(this.context, this.state);
        this.enterRule(localContext, 0, ANTLRv4Parser.RULE_grammarSpec);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 134;
            this.grammarDecl();
            this.state = 138;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (((((_la - 36)) & ~0x1F) === 0 && ((1 << (_la - 36)) & 15) !== 0) || _la === 71) {
                {
                {
                this.state = 135;
                this.prequelConstruct();
                }
                }
                this.state = 140;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            this.state = 141;
            this.rules();
            this.state = 145;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 52) {
                {
                {
                this.state = 142;
                this.modeSpec();
                }
                }
                this.state = 147;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            this.state = 148;
            this.match(ANTLRv4Parser.EOF);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public grammarDecl(): GrammarDeclContext {
        let localContext = new GrammarDeclContext(this.context, this.state);
        this.enterRule(localContext, 2, ANTLRv4Parser.RULE_grammarDecl);
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 150;
            this.grammarType();
            this.state = 151;
            this.identifier();
            this.state = 152;
            this.match(ANTLRv4Parser.SEMI);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public grammarType(): GrammarTypeContext {
        let localContext = new GrammarTypeContext(this.context, this.state);
        this.enterRule(localContext, 4, ANTLRv4Parser.RULE_grammarType);
        try {
            this.state = 159;
            this.errorHandler.sync(this);
            switch (this.tokenStream.LA(1)) {
            case ANTLRv4Parser.LEXER:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 154;
                this.match(ANTLRv4Parser.LEXER);
                this.state = 155;
                this.match(ANTLRv4Parser.GRAMMAR);
                }
                break;
            case ANTLRv4Parser.PARSER:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 156;
                this.match(ANTLRv4Parser.PARSER);
                this.state = 157;
                this.match(ANTLRv4Parser.GRAMMAR);
                }
                break;
            case ANTLRv4Parser.GRAMMAR:
                this.enterOuterAlt(localContext, 3);
                {
                this.state = 158;
                this.match(ANTLRv4Parser.GRAMMAR);
                }
                break;
            default:
                throw new antlr.NoViableAltException(this);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public prequelConstruct(): PrequelConstructContext {
        let localContext = new PrequelConstructContext(this.context, this.state);
        this.enterRule(localContext, 6, ANTLRv4Parser.RULE_prequelConstruct);
        try {
            this.state = 166;
            this.errorHandler.sync(this);
            switch (this.tokenStream.LA(1)) {
            case ANTLRv4Parser.OPTIONS:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 161;
                this.optionsSpec();
                }
                break;
            case ANTLRv4Parser.IMPORT:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 162;
                this.delegateGrammars();
                }
                break;
            case ANTLRv4Parser.TOKENS:
                this.enterOuterAlt(localContext, 3);
                {
                this.state = 163;
                this.tokensSpec();
                }
                break;
            case ANTLRv4Parser.CHANNELS:
                this.enterOuterAlt(localContext, 4);
                {
                this.state = 164;
                this.channelsSpec();
                }
                break;
            case ANTLRv4Parser.AT:
                this.enterOuterAlt(localContext, 5);
                {
                this.state = 165;
                this.action_();
                }
                break;
            default:
                throw new antlr.NoViableAltException(this);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public optionsSpec(): OptionsSpecContext {
        let localContext = new OptionsSpecContext(this.context, this.state);
        this.enterRule(localContext, 8, ANTLRv4Parser.RULE_optionsSpec);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 168;
            this.match(ANTLRv4Parser.OPTIONS);
            this.state = 174;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 9 || _la === 12) {
                {
                {
                this.state = 169;
                this.option();
                this.state = 170;
                this.match(ANTLRv4Parser.SEMI);
                }
                }
                this.state = 176;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            this.state = 177;
            this.match(ANTLRv4Parser.RBRACE);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public option(): OptionContext {
        let localContext = new OptionContext(this.context, this.state);
        this.enterRule(localContext, 10, ANTLRv4Parser.RULE_option);
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 179;
            this.identifier();
            this.state = 180;
            this.match(ANTLRv4Parser.ASSIGN);
            this.state = 181;
            this.optionValue();
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public optionValue(): OptionValueContext {
        let localContext = new OptionValueContext(this.context, this.state);
        this.enterRule(localContext, 12, ANTLRv4Parser.RULE_optionValue);
        let _la: number;
        try {
            this.state = 194;
            this.errorHandler.sync(this);
            switch (this.tokenStream.LA(1)) {
            case ANTLRv4Parser.RULE_REF:
            case ANTLRv4Parser.TOKEN_REF:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 183;
                this.identifier();
                this.state = 188;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                while (_la === 70) {
                    {
                    {
                    this.state = 184;
                    this.match(ANTLRv4Parser.DOT);
                    this.state = 185;
                    this.identifier();
                    }
                    }
                    this.state = 190;
                    this.errorHandler.sync(this);
                    _la = this.tokenStream.LA(1);
                }
                }
                break;
            case ANTLRv4Parser.STRING_LITERAL:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 191;
                this.match(ANTLRv4Parser.STRING_LITERAL);
                }
                break;
            case ANTLRv4Parser.ACTION:
                this.enterOuterAlt(localContext, 3);
                {
                this.state = 192;
                this.actionBlock();
                }
                break;
            case ANTLRv4Parser.INT:
                this.enterOuterAlt(localContext, 4);
                {
                this.state = 193;
                this.match(ANTLRv4Parser.INT);
                }
                break;
            default:
                throw new antlr.NoViableAltException(this);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public delegateGrammars(): DelegateGrammarsContext {
        let localContext = new DelegateGrammarsContext(this.context, this.state);
        this.enterRule(localContext, 14, ANTLRv4Parser.RULE_delegateGrammars);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 196;
            this.match(ANTLRv4Parser.IMPORT);
            this.state = 197;
            this.delegateGrammar();
            this.state = 202;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 55) {
                {
                {
                this.state = 198;
                this.match(ANTLRv4Parser.COMMA);
                this.state = 199;
                this.delegateGrammar();
                }
                }
                this.state = 204;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            this.state = 205;
            this.match(ANTLRv4Parser.SEMI);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public delegateGrammar(): DelegateGrammarContext {
        let localContext = new DelegateGrammarContext(this.context, this.state);
        this.enterRule(localContext, 16, ANTLRv4Parser.RULE_delegateGrammar);
        try {
            this.state = 213;
            this.errorHandler.sync(this);
            switch (this.interpreter.adaptivePredict(this.tokenStream, 8, this.context) ) {
            case 1:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 207;
                this.identifier();
                this.state = 208;
                this.match(ANTLRv4Parser.ASSIGN);
                this.state = 209;
                this.identifier();
                }
                break;
            case 2:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 211;
                this.identifier();
                }
                break;
            case 3:
                this.enterOuterAlt(localContext, 3);
                {
                this.state = 212;
                this.match(ANTLRv4Parser.STRING_LITERAL);
                }
                break;
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public tokensSpec(): TokensSpecContext {
        let localContext = new TokensSpecContext(this.context, this.state);
        this.enterRule(localContext, 18, ANTLRv4Parser.RULE_tokensSpec);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 215;
            this.match(ANTLRv4Parser.TOKENS);
            this.state = 217;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 9 || _la === 12) {
                {
                this.state = 216;
                this.idList();
                }
            }

            this.state = 219;
            this.match(ANTLRv4Parser.RBRACE);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public channelsSpec(): ChannelsSpecContext {
        let localContext = new ChannelsSpecContext(this.context, this.state);
        this.enterRule(localContext, 20, ANTLRv4Parser.RULE_channelsSpec);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 221;
            this.match(ANTLRv4Parser.CHANNELS);
            this.state = 223;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 9 || _la === 12) {
                {
                this.state = 222;
                this.idList();
                }
            }

            this.state = 225;
            this.match(ANTLRv4Parser.RBRACE);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public idList(): IdListContext {
        let localContext = new IdListContext(this.context, this.state);
        this.enterRule(localContext, 22, ANTLRv4Parser.RULE_idList);
        let _la: number;
        try {
            let alternative: number;
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 227;
            this.identifier();
            this.state = 232;
            this.errorHandler.sync(this);
            alternative = this.interpreter.adaptivePredict(this.tokenStream, 11, this.context);
            while (alternative !== 2 && alternative !== antlr.ATN.INVALID_ALT_NUMBER) {
                if (alternative === 1) {
                    {
                    {
                    this.state = 228;
                    this.match(ANTLRv4Parser.COMMA);
                    this.state = 229;
                    this.identifier();
                    }
                    }
                }
                this.state = 234;
                this.errorHandler.sync(this);
                alternative = this.interpreter.adaptivePredict(this.tokenStream, 11, this.context);
            }
            this.state = 236;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 55) {
                {
                this.state = 235;
                this.match(ANTLRv4Parser.COMMA);
                }
            }

            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public action_(): Action_Context {
        let localContext = new Action_Context(this.context, this.state);
        this.enterRule(localContext, 24, ANTLRv4Parser.RULE_action_);
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 238;
            this.match(ANTLRv4Parser.AT);
            this.state = 242;
            this.errorHandler.sync(this);
            switch (this.interpreter.adaptivePredict(this.tokenStream, 13, this.context) ) {
            case 1:
                {
                this.state = 239;
                this.actionScopeName();
                this.state = 240;
                this.match(ANTLRv4Parser.COLONCOLON);
                }
                break;
            }
            this.state = 244;
            this.identifier();
            this.state = 245;
            this.actionBlock();
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public actionScopeName(): ActionScopeNameContext {
        let localContext = new ActionScopeNameContext(this.context, this.state);
        this.enterRule(localContext, 26, ANTLRv4Parser.RULE_actionScopeName);
        try {
            this.state = 250;
            this.errorHandler.sync(this);
            switch (this.tokenStream.LA(1)) {
            case ANTLRv4Parser.RULE_REF:
            case ANTLRv4Parser.TOKEN_REF:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 247;
                this.identifier();
                }
                break;
            case ANTLRv4Parser.LEXER:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 248;
                this.match(ANTLRv4Parser.LEXER);
                }
                break;
            case ANTLRv4Parser.PARSER:
                this.enterOuterAlt(localContext, 3);
                {
                this.state = 249;
                this.match(ANTLRv4Parser.PARSER);
                }
                break;
            default:
                throw new antlr.NoViableAltException(this);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public actionBlock(): ActionBlockContext {
        let localContext = new ActionBlockContext(this.context, this.state);
        this.enterRule(localContext, 28, ANTLRv4Parser.RULE_actionBlock);
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 252;
            this.match(ANTLRv4Parser.ACTION);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public argActionBlock(): ArgActionBlockContext {
        let localContext = new ArgActionBlockContext(this.context, this.state);
        this.enterRule(localContext, 30, ANTLRv4Parser.RULE_argActionBlock);
        try {
            let alternative: number;
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 254;
            this.match(ANTLRv4Parser.BEGIN_ARGUMENT);
            this.state = 258;
            this.errorHandler.sync(this);
            alternative = this.interpreter.adaptivePredict(this.tokenStream, 15, this.context);
            while (alternative !== 1 && alternative !== antlr.ATN.INVALID_ALT_NUMBER) {
                if (alternative === 1 + 1) {
                    {
                    {
                    this.state = 255;
                    this.match(ANTLRv4Parser.ARGUMENT_CONTENT);
                    }
                    }
                }
                this.state = 260;
                this.errorHandler.sync(this);
                alternative = this.interpreter.adaptivePredict(this.tokenStream, 15, this.context);
            }
            this.state = 261;
            this.match(ANTLRv4Parser.END_ARGUMENT);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public modeSpec(): ModeSpecContext {
        let localContext = new ModeSpecContext(this.context, this.state);
        this.enterRule(localContext, 32, ANTLRv4Parser.RULE_modeSpec);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 263;
            this.match(ANTLRv4Parser.MODE);
            this.state = 264;
            this.identifier();
            this.state = 265;
            this.match(ANTLRv4Parser.SEMI);
            this.state = 269;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 12 || _la === 40) {
                {
                {
                this.state = 266;
                this.lexerRuleSpec();
                }
                }
                this.state = 271;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public rules(): RulesContext {
        let localContext = new RulesContext(this.context, this.state);
        this.enterRule(localContext, 34, ANTLRv4Parser.RULE_rules);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 275;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 9 || _la === 12 || ((((_la - 40)) & ~0x1F) === 0 && ((1 << (_la - 40)) & 113) !== 0)) {
                {
                {
                this.state = 272;
                this.ruleSpec();
                }
                }
                this.state = 277;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public ruleSpec(): RuleSpecContext {
        let localContext = new RuleSpecContext(this.context, this.state);
        this.enterRule(localContext, 36, ANTLRv4Parser.RULE_ruleSpec);
        try {
            this.state = 280;
            this.errorHandler.sync(this);
            switch (this.interpreter.adaptivePredict(this.tokenStream, 18, this.context) ) {
            case 1:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 278;
                this.parserRuleSpec();
                }
                break;
            case 2:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 279;
                this.lexerRuleSpec();
                }
                break;
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public parserRuleSpec(): ParserRuleSpecContext {
        let localContext = new ParserRuleSpecContext(this.context, this.state);
        this.enterRule(localContext, 38, ANTLRv4Parser.RULE_parserRuleSpec);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 283;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (((((_la - 40)) & ~0x1F) === 0 && ((1 << (_la - 40)) & 113) !== 0)) {
                {
                this.state = 282;
                this.ruleModifiers();
                }
            }

            this.state = 285;
            this.match(ANTLRv4Parser.RULE_REF);
            this.state = 287;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 35) {
                {
                this.state = 286;
                this.argActionBlock();
                }
            }

            this.state = 290;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 47) {
                {
                this.state = 289;
                this.ruleReturns();
                }
            }

            this.state = 293;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 49) {
                {
                this.state = 292;
                this.throwsSpec();
                }
            }

            this.state = 296;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 48) {
                {
                this.state = 295;
                this.localsSpec();
                }
            }

            this.state = 301;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 36 || _la === 71) {
                {
                {
                this.state = 298;
                this.rulePrequel();
                }
                }
                this.state = 303;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            this.state = 304;
            this.match(ANTLRv4Parser.COLON);
            this.state = 305;
            this.ruleBlock();
            this.state = 306;
            this.match(ANTLRv4Parser.SEMI);
            this.state = 307;
            this.exceptionGroup();
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public exceptionGroup(): ExceptionGroupContext {
        let localContext = new ExceptionGroupContext(this.context, this.state);
        this.enterRule(localContext, 40, ANTLRv4Parser.RULE_exceptionGroup);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 312;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 50) {
                {
                {
                this.state = 309;
                this.exceptionHandler();
                }
                }
                this.state = 314;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            this.state = 316;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 51) {
                {
                this.state = 315;
                this.finallyClause();
                }
            }

            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public exceptionHandler(): ExceptionHandlerContext {
        let localContext = new ExceptionHandlerContext(this.context, this.state);
        this.enterRule(localContext, 42, ANTLRv4Parser.RULE_exceptionHandler);
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 318;
            this.match(ANTLRv4Parser.CATCH);
            this.state = 319;
            this.argActionBlock();
            this.state = 320;
            this.actionBlock();
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public finallyClause(): FinallyClauseContext {
        let localContext = new FinallyClauseContext(this.context, this.state);
        this.enterRule(localContext, 44, ANTLRv4Parser.RULE_finallyClause);
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 322;
            this.match(ANTLRv4Parser.FINALLY);
            this.state = 323;
            this.actionBlock();
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public rulePrequel(): RulePrequelContext {
        let localContext = new RulePrequelContext(this.context, this.state);
        this.enterRule(localContext, 46, ANTLRv4Parser.RULE_rulePrequel);
        try {
            this.state = 327;
            this.errorHandler.sync(this);
            switch (this.tokenStream.LA(1)) {
            case ANTLRv4Parser.OPTIONS:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 325;
                this.optionsSpec();
                }
                break;
            case ANTLRv4Parser.AT:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 326;
                this.ruleAction();
                }
                break;
            default:
                throw new antlr.NoViableAltException(this);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public ruleReturns(): RuleReturnsContext {
        let localContext = new RuleReturnsContext(this.context, this.state);
        this.enterRule(localContext, 48, ANTLRv4Parser.RULE_ruleReturns);
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 329;
            this.match(ANTLRv4Parser.RETURNS);
            this.state = 330;
            this.argActionBlock();
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public throwsSpec(): ThrowsSpecContext {
        let localContext = new ThrowsSpecContext(this.context, this.state);
        this.enterRule(localContext, 50, ANTLRv4Parser.RULE_throwsSpec);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 332;
            this.match(ANTLRv4Parser.THROWS);
            this.state = 333;
            this.qualifiedIdentifier();
            this.state = 338;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 55) {
                {
                {
                this.state = 334;
                this.match(ANTLRv4Parser.COMMA);
                this.state = 335;
                this.qualifiedIdentifier();
                }
                }
                this.state = 340;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public localsSpec(): LocalsSpecContext {
        let localContext = new LocalsSpecContext(this.context, this.state);
        this.enterRule(localContext, 52, ANTLRv4Parser.RULE_localsSpec);
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 341;
            this.match(ANTLRv4Parser.LOCALS);
            this.state = 342;
            this.argActionBlock();
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public ruleAction(): RuleActionContext {
        let localContext = new RuleActionContext(this.context, this.state);
        this.enterRule(localContext, 54, ANTLRv4Parser.RULE_ruleAction);
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 344;
            this.match(ANTLRv4Parser.AT);
            this.state = 345;
            this.identifier();
            this.state = 346;
            this.actionBlock();
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public ruleModifiers(): RuleModifiersContext {
        let localContext = new RuleModifiersContext(this.context, this.state);
        this.enterRule(localContext, 56, ANTLRv4Parser.RULE_ruleModifiers);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 349;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            do {
                {
                {
                this.state = 348;
                this.ruleModifier();
                }
                }
                this.state = 351;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            } while (((((_la - 40)) & ~0x1F) === 0 && ((1 << (_la - 40)) & 113) !== 0));
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public ruleModifier(): RuleModifierContext {
        let localContext = new RuleModifierContext(this.context, this.state);
        this.enterRule(localContext, 58, ANTLRv4Parser.RULE_ruleModifier);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 353;
            _la = this.tokenStream.LA(1);
            if(!(((((_la - 40)) & ~0x1F) === 0 && ((1 << (_la - 40)) & 113) !== 0))) {
            this.errorHandler.recoverInline(this);
            }
            else {
                this.errorHandler.reportMatch(this);
                this.consume();
            }
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public ruleBlock(): RuleBlockContext {
        let localContext = new RuleBlockContext(this.context, this.state);
        this.enterRule(localContext, 60, ANTLRv4Parser.RULE_ruleBlock);
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 355;
            this.ruleAltList();
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public ruleAltList(): RuleAltListContext {
        let localContext = new RuleAltListContext(this.context, this.state);
        this.enterRule(localContext, 62, ANTLRv4Parser.RULE_ruleAltList);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 357;
            this.labeledAlt();
            this.state = 362;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 67) {
                {
                {
                this.state = 358;
                this.match(ANTLRv4Parser.OR);
                this.state = 359;
                this.labeledAlt();
                }
                }
                this.state = 364;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public labeledAlt(): LabeledAltContext {
        let localContext = new LabeledAltContext(this.context, this.state);
        this.enterRule(localContext, 64, ANTLRv4Parser.RULE_labeledAlt);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 365;
            this.alternative();
            this.state = 368;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 72) {
                {
                this.state = 366;
                this.match(ANTLRv4Parser.POUND);
                this.state = 367;
                this.identifier();
                }
            }

            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public lexerRuleSpec(): LexerRuleSpecContext {
        let localContext = new LexerRuleSpecContext(this.context, this.state);
        this.enterRule(localContext, 66, ANTLRv4Parser.RULE_lexerRuleSpec);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 371;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 40) {
                {
                this.state = 370;
                this.match(ANTLRv4Parser.FRAGMENT);
                }
            }

            this.state = 373;
            this.match(ANTLRv4Parser.TOKEN_REF);
            this.state = 375;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 36) {
                {
                this.state = 374;
                this.optionsSpec();
                }
            }

            this.state = 377;
            this.match(ANTLRv4Parser.COLON);
            this.state = 378;
            this.lexerRuleBlock();
            this.state = 379;
            this.match(ANTLRv4Parser.SEMI);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public lexerRuleBlock(): LexerRuleBlockContext {
        let localContext = new LexerRuleBlockContext(this.context, this.state);
        this.enterRule(localContext, 68, ANTLRv4Parser.RULE_lexerRuleBlock);
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 381;
            this.lexerAltList();
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public lexerAltList(): LexerAltListContext {
        let localContext = new LexerAltListContext(this.context, this.state);
        this.enterRule(localContext, 70, ANTLRv4Parser.RULE_lexerAltList);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 383;
            this.lexerAlt();
            this.state = 388;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 67) {
                {
                {
                this.state = 384;
                this.match(ANTLRv4Parser.OR);
                this.state = 385;
                this.lexerAlt();
                }
                }
                this.state = 390;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public lexerAlt(): LexerAltContext {
        let localContext = new LexerAltContext(this.context, this.state);
        this.enterRule(localContext, 72, ANTLRv4Parser.RULE_lexerAlt);
        let _la: number;
        try {
            this.state = 396;
            this.errorHandler.sync(this);
            switch (this.interpreter.adaptivePredict(this.tokenStream, 36, this.context) ) {
            case 1:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 391;
                this.lexerElements();
                this.state = 393;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (_la === 60) {
                    {
                    this.state = 392;
                    this.lexerCommands();
                    }
                }

                }
                break;
            case 2:
                this.enterOuterAlt(localContext, 2);
                // tslint:disable-next-line:no-empty
                {
                }
                break;
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public lexerElements(): LexerElementsContext {
        let localContext = new LexerElementsContext(this.context, this.state);
        this.enterRule(localContext, 74, ANTLRv4Parser.RULE_lexerElements);
        let _la: number;
        try {
            this.state = 404;
            this.errorHandler.sync(this);
            switch (this.tokenStream.LA(1)) {
            case ANTLRv4Parser.ACTION:
            case ANTLRv4Parser.LEXER_CHAR_SET:
            case ANTLRv4Parser.STRING_LITERAL:
            case ANTLRv4Parser.TOKEN_REF:
            case ANTLRv4Parser.LPAREN:
            case ANTLRv4Parser.DOT:
            case ANTLRv4Parser.NOT:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 399;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                do {
                    {
                    {
                    this.state = 398;
                    this.lexerElement();
                    }
                    }
                    this.state = 401;
                    this.errorHandler.sync(this);
                    _la = this.tokenStream.LA(1);
                } while ((((_la) & ~0x1F) === 0 && ((1 << _la) & 6416) !== 0) || ((((_la - 57)) & ~0x1F) === 0 && ((1 << (_la - 57)) & 73729) !== 0));
                }
                break;
            case ANTLRv4Parser.SEMI:
            case ANTLRv4Parser.RPAREN:
            case ANTLRv4Parser.RARROW:
            case ANTLRv4Parser.OR:
                this.enterOuterAlt(localContext, 2);
                // tslint:disable-next-line:no-empty
                {
                }
                break;
            default:
                throw new antlr.NoViableAltException(this);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public lexerElement(): LexerElementContext {
        let localContext = new LexerElementContext(this.context, this.state);
        this.enterRule(localContext, 76, ANTLRv4Parser.RULE_lexerElement);
        let _la: number;
        try {
            this.state = 418;
            this.errorHandler.sync(this);
            switch (this.tokenStream.LA(1)) {
            case ANTLRv4Parser.LEXER_CHAR_SET:
            case ANTLRv4Parser.STRING_LITERAL:
            case ANTLRv4Parser.TOKEN_REF:
            case ANTLRv4Parser.DOT:
            case ANTLRv4Parser.NOT:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 406;
                this.lexerAtom();
                this.state = 408;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (((((_la - 63)) & ~0x1F) === 0 && ((1 << (_la - 63)) & 11) !== 0)) {
                    {
                    this.state = 407;
                    this.ebnfSuffix();
                    }
                }

                }
                break;
            case ANTLRv4Parser.LPAREN:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 410;
                this.lexerBlock();
                this.state = 412;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (((((_la - 63)) & ~0x1F) === 0 && ((1 << (_la - 63)) & 11) !== 0)) {
                    {
                    this.state = 411;
                    this.ebnfSuffix();
                    }
                }

                }
                break;
            case ANTLRv4Parser.ACTION:
                this.enterOuterAlt(localContext, 3);
                {
                this.state = 414;
                this.actionBlock();
                this.state = 416;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (_la === 63) {
                    {
                    this.state = 415;
                    this.match(ANTLRv4Parser.QUESTION);
                    }
                }

                }
                break;
            default:
                throw new antlr.NoViableAltException(this);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public lexerBlock(): LexerBlockContext {
        let localContext = new LexerBlockContext(this.context, this.state);
        this.enterRule(localContext, 78, ANTLRv4Parser.RULE_lexerBlock);
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 420;
            this.match(ANTLRv4Parser.LPAREN);
            this.state = 421;
            this.lexerAltList();
            this.state = 422;
            this.match(ANTLRv4Parser.RPAREN);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public lexerCommands(): LexerCommandsContext {
        let localContext = new LexerCommandsContext(this.context, this.state);
        this.enterRule(localContext, 80, ANTLRv4Parser.RULE_lexerCommands);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 424;
            this.match(ANTLRv4Parser.RARROW);
            this.state = 425;
            this.lexerCommand();
            this.state = 430;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 55) {
                {
                {
                this.state = 426;
                this.match(ANTLRv4Parser.COMMA);
                this.state = 427;
                this.lexerCommand();
                }
                }
                this.state = 432;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public lexerCommand(): LexerCommandContext {
        let localContext = new LexerCommandContext(this.context, this.state);
        this.enterRule(localContext, 82, ANTLRv4Parser.RULE_lexerCommand);
        try {
            this.state = 439;
            this.errorHandler.sync(this);
            switch (this.interpreter.adaptivePredict(this.tokenStream, 44, this.context) ) {
            case 1:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 433;
                this.lexerCommandName();
                this.state = 434;
                this.match(ANTLRv4Parser.LPAREN);
                this.state = 435;
                this.lexerCommandExpr();
                this.state = 436;
                this.match(ANTLRv4Parser.RPAREN);
                }
                break;
            case 2:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 438;
                this.lexerCommandName();
                }
                break;
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public lexerCommandName(): LexerCommandNameContext {
        let localContext = new LexerCommandNameContext(this.context, this.state);
        this.enterRule(localContext, 84, ANTLRv4Parser.RULE_lexerCommandName);
        try {
            this.state = 443;
            this.errorHandler.sync(this);
            switch (this.tokenStream.LA(1)) {
            case ANTLRv4Parser.RULE_REF:
            case ANTLRv4Parser.TOKEN_REF:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 441;
                this.identifier();
                }
                break;
            case ANTLRv4Parser.MODE:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 442;
                this.match(ANTLRv4Parser.MODE);
                }
                break;
            default:
                throw new antlr.NoViableAltException(this);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public lexerCommandExpr(): LexerCommandExprContext {
        let localContext = new LexerCommandExprContext(this.context, this.state);
        this.enterRule(localContext, 86, ANTLRv4Parser.RULE_lexerCommandExpr);
        try {
            this.state = 447;
            this.errorHandler.sync(this);
            switch (this.tokenStream.LA(1)) {
            case ANTLRv4Parser.RULE_REF:
            case ANTLRv4Parser.TOKEN_REF:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 445;
                this.identifier();
                }
                break;
            case ANTLRv4Parser.INT:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 446;
                this.match(ANTLRv4Parser.INT);
                }
                break;
            default:
                throw new antlr.NoViableAltException(this);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public altList(): AltListContext {
        let localContext = new AltListContext(this.context, this.state);
        this.enterRule(localContext, 88, ANTLRv4Parser.RULE_altList);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 449;
            this.alternative();
            this.state = 454;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 67) {
                {
                {
                this.state = 450;
                this.match(ANTLRv4Parser.OR);
                this.state = 451;
                this.alternative();
                }
                }
                this.state = 456;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public alternative(): AlternativeContext {
        let localContext = new AlternativeContext(this.context, this.state);
        this.enterRule(localContext, 90, ANTLRv4Parser.RULE_alternative);
        let _la: number;
        try {
            this.state = 466;
            this.errorHandler.sync(this);
            switch (this.tokenStream.LA(1)) {
            case ANTLRv4Parser.ACTION:
            case ANTLRv4Parser.RULE_REF:
            case ANTLRv4Parser.STRING_LITERAL:
            case ANTLRv4Parser.TOKEN_REF:
            case ANTLRv4Parser.LPAREN:
            case ANTLRv4Parser.LT:
            case ANTLRv4Parser.DOT:
            case ANTLRv4Parser.NOT:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 458;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (_la === 61) {
                    {
                    this.state = 457;
                    this.elementOptions();
                    }
                }

                this.state = 461;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                do {
                    {
                    {
                    this.state = 460;
                    this.element();
                    }
                    }
                    this.state = 463;
                    this.errorHandler.sync(this);
                    _la = this.tokenStream.LA(1);
                } while ((((_la) & ~0x1F) === 0 && ((1 << _la) & 6672) !== 0) || ((((_la - 57)) & ~0x1F) === 0 && ((1 << (_la - 57)) & 73729) !== 0));
                }
                break;
            case ANTLRv4Parser.SEMI:
            case ANTLRv4Parser.RPAREN:
            case ANTLRv4Parser.OR:
            case ANTLRv4Parser.POUND:
                this.enterOuterAlt(localContext, 2);
                // tslint:disable-next-line:no-empty
                {
                }
                break;
            default:
                throw new antlr.NoViableAltException(this);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public element(): ElementContext {
        let localContext = new ElementContext(this.context, this.state);
        this.enterRule(localContext, 92, ANTLRv4Parser.RULE_element);
        let _la: number;
        try {
            this.state = 486;
            this.errorHandler.sync(this);
            switch (this.interpreter.adaptivePredict(this.tokenStream, 55, this.context) ) {
            case 1:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 468;
                this.labeledElement();
                this.state = 471;
                this.errorHandler.sync(this);
                switch (this.tokenStream.LA(1)) {
                case ANTLRv4Parser.QUESTION:
                case ANTLRv4Parser.STAR:
                case ANTLRv4Parser.PLUS:
                    {
                    this.state = 469;
                    this.ebnfSuffix();
                    }
                    break;
                case ANTLRv4Parser.ACTION:
                case ANTLRv4Parser.RULE_REF:
                case ANTLRv4Parser.STRING_LITERAL:
                case ANTLRv4Parser.TOKEN_REF:
                case ANTLRv4Parser.SEMI:
                case ANTLRv4Parser.LPAREN:
                case ANTLRv4Parser.RPAREN:
                case ANTLRv4Parser.OR:
                case ANTLRv4Parser.DOT:
                case ANTLRv4Parser.POUND:
                case ANTLRv4Parser.NOT:
                    // tslint:disable-next-line:no-empty
                    {
                    }
                    break;
                default:
                    throw new antlr.NoViableAltException(this);
                }
                }
                break;
            case 2:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 473;
                this.atom();
                this.state = 476;
                this.errorHandler.sync(this);
                switch (this.tokenStream.LA(1)) {
                case ANTLRv4Parser.QUESTION:
                case ANTLRv4Parser.STAR:
                case ANTLRv4Parser.PLUS:
                    {
                    this.state = 474;
                    this.ebnfSuffix();
                    }
                    break;
                case ANTLRv4Parser.ACTION:
                case ANTLRv4Parser.RULE_REF:
                case ANTLRv4Parser.STRING_LITERAL:
                case ANTLRv4Parser.TOKEN_REF:
                case ANTLRv4Parser.SEMI:
                case ANTLRv4Parser.LPAREN:
                case ANTLRv4Parser.RPAREN:
                case ANTLRv4Parser.OR:
                case ANTLRv4Parser.DOT:
                case ANTLRv4Parser.POUND:
                case ANTLRv4Parser.NOT:
                    // tslint:disable-next-line:no-empty
                    {
                    }
                    break;
                default:
                    throw new antlr.NoViableAltException(this);
                }
                }
                break;
            case 3:
                this.enterOuterAlt(localContext, 3);
                {
                this.state = 478;
                this.ebnf();
                }
                break;
            case 4:
                this.enterOuterAlt(localContext, 4);
                {
                this.state = 479;
                this.actionBlock();
                this.state = 481;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (_la === 63) {
                    {
                    this.state = 480;
                    this.match(ANTLRv4Parser.QUESTION);
                    }
                }

                this.state = 484;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (_la === 61) {
                    {
                    this.state = 483;
                    this.predicateOptions();
                    }
                }

                }
                break;
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public predicateOptions(): PredicateOptionsContext {
        let localContext = new PredicateOptionsContext(this.context, this.state);
        this.enterRule(localContext, 94, ANTLRv4Parser.RULE_predicateOptions);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 488;
            this.match(ANTLRv4Parser.LT);
            this.state = 489;
            this.predicateOption();
            this.state = 494;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 55) {
                {
                {
                this.state = 490;
                this.match(ANTLRv4Parser.COMMA);
                this.state = 491;
                this.predicateOption();
                }
                }
                this.state = 496;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            this.state = 497;
            this.match(ANTLRv4Parser.GT);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public predicateOption(): PredicateOptionContext {
        let localContext = new PredicateOptionContext(this.context, this.state);
        this.enterRule(localContext, 96, ANTLRv4Parser.RULE_predicateOption);
        try {
            this.state = 507;
            this.errorHandler.sync(this);
            switch (this.interpreter.adaptivePredict(this.tokenStream, 58, this.context) ) {
            case 1:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 499;
                this.elementOption();
                }
                break;
            case 2:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 500;
                this.identifier();
                this.state = 501;
                this.match(ANTLRv4Parser.ASSIGN);
                this.state = 505;
                this.errorHandler.sync(this);
                switch (this.tokenStream.LA(1)) {
                case ANTLRv4Parser.ACTION:
                    {
                    this.state = 502;
                    this.actionBlock();
                    }
                    break;
                case ANTLRv4Parser.INT:
                    {
                    this.state = 503;
                    this.match(ANTLRv4Parser.INT);
                    }
                    break;
                case ANTLRv4Parser.STRING_LITERAL:
                    {
                    this.state = 504;
                    this.match(ANTLRv4Parser.STRING_LITERAL);
                    }
                    break;
                default:
                    throw new antlr.NoViableAltException(this);
                }
                }
                break;
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public labeledElement(): LabeledElementContext {
        let localContext = new LabeledElementContext(this.context, this.state);
        this.enterRule(localContext, 98, ANTLRv4Parser.RULE_labeledElement);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 509;
            this.identifier();
            this.state = 510;
            _la = this.tokenStream.LA(1);
            if(!(_la === 7 || _la === 65)) {
            this.errorHandler.recoverInline(this);
            }
            else {
                this.errorHandler.reportMatch(this);
                this.consume();
            }
            this.state = 513;
            this.errorHandler.sync(this);
            switch (this.tokenStream.LA(1)) {
            case ANTLRv4Parser.RULE_REF:
            case ANTLRv4Parser.STRING_LITERAL:
            case ANTLRv4Parser.TOKEN_REF:
            case ANTLRv4Parser.DOT:
            case ANTLRv4Parser.NOT:
                {
                this.state = 511;
                this.atom();
                }
                break;
            case ANTLRv4Parser.LPAREN:
                {
                this.state = 512;
                this.block();
                }
                break;
            default:
                throw new antlr.NoViableAltException(this);
            }
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public ebnf(): EbnfContext {
        let localContext = new EbnfContext(this.context, this.state);
        this.enterRule(localContext, 100, ANTLRv4Parser.RULE_ebnf);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 515;
            this.block();
            this.state = 517;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (((((_la - 63)) & ~0x1F) === 0 && ((1 << (_la - 63)) & 11) !== 0)) {
                {
                this.state = 516;
                this.blockSuffix();
                }
            }

            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public blockSuffix(): BlockSuffixContext {
        let localContext = new BlockSuffixContext(this.context, this.state);
        this.enterRule(localContext, 102, ANTLRv4Parser.RULE_blockSuffix);
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 519;
            this.ebnfSuffix();
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public ebnfSuffix(): EbnfSuffixContext {
        let localContext = new EbnfSuffixContext(this.context, this.state);
        this.enterRule(localContext, 104, ANTLRv4Parser.RULE_ebnfSuffix);
        let _la: number;
        try {
            this.state = 533;
            this.errorHandler.sync(this);
            switch (this.tokenStream.LA(1)) {
            case ANTLRv4Parser.QUESTION:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 521;
                this.match(ANTLRv4Parser.QUESTION);
                this.state = 523;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (_la === 63) {
                    {
                    this.state = 522;
                    this.match(ANTLRv4Parser.QUESTION);
                    }
                }

                }
                break;
            case ANTLRv4Parser.STAR:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 525;
                this.match(ANTLRv4Parser.STAR);
                this.state = 527;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (_la === 63) {
                    {
                    this.state = 526;
                    this.match(ANTLRv4Parser.QUESTION);
                    }
                }

                }
                break;
            case ANTLRv4Parser.PLUS:
                this.enterOuterAlt(localContext, 3);
                {
                this.state = 529;
                this.match(ANTLRv4Parser.PLUS);
                this.state = 531;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (_la === 63) {
                    {
                    this.state = 530;
                    this.match(ANTLRv4Parser.QUESTION);
                    }
                }

                }
                break;
            default:
                throw new antlr.NoViableAltException(this);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public lexerAtom(): LexerAtomContext {
        let localContext = new LexerAtomContext(this.context, this.state);
        this.enterRule(localContext, 106, ANTLRv4Parser.RULE_lexerAtom);
        try {
            this.state = 540;
            this.errorHandler.sync(this);
            switch (this.interpreter.adaptivePredict(this.tokenStream, 65, this.context) ) {
            case 1:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 535;
                this.characterRange();
                }
                break;
            case 2:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 536;
                this.terminalDef();
                }
                break;
            case 3:
                this.enterOuterAlt(localContext, 3);
                {
                this.state = 537;
                this.notSet();
                }
                break;
            case 4:
                this.enterOuterAlt(localContext, 4);
                {
                this.state = 538;
                this.match(ANTLRv4Parser.LEXER_CHAR_SET);
                }
                break;
            case 5:
                this.enterOuterAlt(localContext, 5);
                {
                this.state = 539;
                this.wildcard();
                }
                break;
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public atom(): AtomContext {
        let localContext = new AtomContext(this.context, this.state);
        this.enterRule(localContext, 108, ANTLRv4Parser.RULE_atom);
        try {
            this.state = 546;
            this.errorHandler.sync(this);
            switch (this.tokenStream.LA(1)) {
            case ANTLRv4Parser.STRING_LITERAL:
            case ANTLRv4Parser.TOKEN_REF:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 542;
                this.terminalDef();
                }
                break;
            case ANTLRv4Parser.RULE_REF:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 543;
                this.ruleref();
                }
                break;
            case ANTLRv4Parser.NOT:
                this.enterOuterAlt(localContext, 3);
                {
                this.state = 544;
                this.notSet();
                }
                break;
            case ANTLRv4Parser.DOT:
                this.enterOuterAlt(localContext, 4);
                {
                this.state = 545;
                this.wildcard();
                }
                break;
            default:
                throw new antlr.NoViableAltException(this);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public wildcard(): WildcardContext {
        let localContext = new WildcardContext(this.context, this.state);
        this.enterRule(localContext, 110, ANTLRv4Parser.RULE_wildcard);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 548;
            this.match(ANTLRv4Parser.DOT);
            this.state = 550;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 61) {
                {
                this.state = 549;
                this.elementOptions();
                }
            }

            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public notSet(): NotSetContext {
        let localContext = new NotSetContext(this.context, this.state);
        this.enterRule(localContext, 112, ANTLRv4Parser.RULE_notSet);
        try {
            this.state = 556;
            this.errorHandler.sync(this);
            switch (this.interpreter.adaptivePredict(this.tokenStream, 68, this.context) ) {
            case 1:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 552;
                this.match(ANTLRv4Parser.NOT);
                this.state = 553;
                this.setElement();
                }
                break;
            case 2:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 554;
                this.match(ANTLRv4Parser.NOT);
                this.state = 555;
                this.blockSet();
                }
                break;
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public blockSet(): BlockSetContext {
        let localContext = new BlockSetContext(this.context, this.state);
        this.enterRule(localContext, 114, ANTLRv4Parser.RULE_blockSet);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 558;
            this.match(ANTLRv4Parser.LPAREN);
            this.state = 559;
            this.setElement();
            this.state = 564;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 67) {
                {
                {
                this.state = 560;
                this.match(ANTLRv4Parser.OR);
                this.state = 561;
                this.setElement();
                }
                }
                this.state = 566;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            this.state = 567;
            this.match(ANTLRv4Parser.RPAREN);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public setElement(): SetElementContext {
        let localContext = new SetElementContext(this.context, this.state);
        this.enterRule(localContext, 116, ANTLRv4Parser.RULE_setElement);
        let _la: number;
        try {
            this.state = 579;
            this.errorHandler.sync(this);
            switch (this.interpreter.adaptivePredict(this.tokenStream, 72, this.context) ) {
            case 1:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 569;
                this.match(ANTLRv4Parser.TOKEN_REF);
                this.state = 571;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (_la === 61) {
                    {
                    this.state = 570;
                    this.elementOptions();
                    }
                }

                }
                break;
            case 2:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 573;
                this.match(ANTLRv4Parser.STRING_LITERAL);
                this.state = 575;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (_la === 61) {
                    {
                    this.state = 574;
                    this.elementOptions();
                    }
                }

                }
                break;
            case 3:
                this.enterOuterAlt(localContext, 3);
                {
                this.state = 577;
                this.characterRange();
                }
                break;
            case 4:
                this.enterOuterAlt(localContext, 4);
                {
                this.state = 578;
                this.match(ANTLRv4Parser.LEXER_CHAR_SET);
                }
                break;
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public block(): BlockContext {
        let localContext = new BlockContext(this.context, this.state);
        this.enterRule(localContext, 118, ANTLRv4Parser.RULE_block);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 581;
            this.match(ANTLRv4Parser.LPAREN);
            this.state = 592;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 36 || _la === 53 || _la === 71) {
                {
                this.state = 583;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (_la === 36) {
                    {
                    this.state = 582;
                    this.optionsSpec();
                    }
                }

                this.state = 588;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                while (_la === 71) {
                    {
                    {
                    this.state = 585;
                    this.ruleAction();
                    }
                    }
                    this.state = 590;
                    this.errorHandler.sync(this);
                    _la = this.tokenStream.LA(1);
                }
                this.state = 591;
                this.match(ANTLRv4Parser.COLON);
                }
            }

            this.state = 594;
            this.altList();
            this.state = 595;
            this.match(ANTLRv4Parser.RPAREN);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public ruleref(): RulerefContext {
        let localContext = new RulerefContext(this.context, this.state);
        this.enterRule(localContext, 120, ANTLRv4Parser.RULE_ruleref);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 597;
            this.match(ANTLRv4Parser.RULE_REF);
            this.state = 599;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 35) {
                {
                this.state = 598;
                this.argActionBlock();
                }
            }

            this.state = 602;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            if (_la === 61) {
                {
                this.state = 601;
                this.elementOptions();
                }
            }

            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public characterRange(): CharacterRangeContext {
        let localContext = new CharacterRangeContext(this.context, this.state);
        this.enterRule(localContext, 122, ANTLRv4Parser.RULE_characterRange);
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 604;
            this.match(ANTLRv4Parser.STRING_LITERAL);
            this.state = 605;
            this.match(ANTLRv4Parser.RANGE);
            this.state = 606;
            this.match(ANTLRv4Parser.STRING_LITERAL);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public terminalDef(): TerminalDefContext {
        let localContext = new TerminalDefContext(this.context, this.state);
        this.enterRule(localContext, 124, ANTLRv4Parser.RULE_terminalDef);
        let _la: number;
        try {
            this.state = 616;
            this.errorHandler.sync(this);
            switch (this.tokenStream.LA(1)) {
            case ANTLRv4Parser.TOKEN_REF:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 608;
                this.match(ANTLRv4Parser.TOKEN_REF);
                this.state = 610;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (_la === 61) {
                    {
                    this.state = 609;
                    this.elementOptions();
                    }
                }

                }
                break;
            case ANTLRv4Parser.STRING_LITERAL:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 612;
                this.match(ANTLRv4Parser.STRING_LITERAL);
                this.state = 614;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
                if (_la === 61) {
                    {
                    this.state = 613;
                    this.elementOptions();
                    }
                }

                }
                break;
            default:
                throw new antlr.NoViableAltException(this);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public elementOptions(): ElementOptionsContext {
        let localContext = new ElementOptionsContext(this.context, this.state);
        this.enterRule(localContext, 126, ANTLRv4Parser.RULE_elementOptions);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 618;
            this.match(ANTLRv4Parser.LT);
            this.state = 619;
            this.elementOption();
            this.state = 624;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 55) {
                {
                {
                this.state = 620;
                this.match(ANTLRv4Parser.COMMA);
                this.state = 621;
                this.elementOption();
                }
                }
                this.state = 626;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            this.state = 627;
            this.match(ANTLRv4Parser.GT);
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public elementOption(): ElementOptionContext {
        let localContext = new ElementOptionContext(this.context, this.state);
        this.enterRule(localContext, 128, ANTLRv4Parser.RULE_elementOption);
        try {
            this.state = 637;
            this.errorHandler.sync(this);
            switch (this.interpreter.adaptivePredict(this.tokenStream, 83, this.context) ) {
            case 1:
                this.enterOuterAlt(localContext, 1);
                {
                this.state = 629;
                this.qualifiedIdentifier();
                }
                break;
            case 2:
                this.enterOuterAlt(localContext, 2);
                {
                this.state = 630;
                this.identifier();
                this.state = 631;
                this.match(ANTLRv4Parser.ASSIGN);
                this.state = 635;
                this.errorHandler.sync(this);
                switch (this.tokenStream.LA(1)) {
                case ANTLRv4Parser.RULE_REF:
                case ANTLRv4Parser.TOKEN_REF:
                    {
                    this.state = 632;
                    this.qualifiedIdentifier();
                    }
                    break;
                case ANTLRv4Parser.STRING_LITERAL:
                    {
                    this.state = 633;
                    this.match(ANTLRv4Parser.STRING_LITERAL);
                    }
                    break;
                case ANTLRv4Parser.INT:
                    {
                    this.state = 634;
                    this.match(ANTLRv4Parser.INT);
                    }
                    break;
                default:
                    throw new antlr.NoViableAltException(this);
                }
                }
                break;
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public identifier(): IdentifierContext {
        let localContext = new IdentifierContext(this.context, this.state);
        this.enterRule(localContext, 130, ANTLRv4Parser.RULE_identifier);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 639;
            _la = this.tokenStream.LA(1);
            if(!(_la === 9 || _la === 12)) {
            this.errorHandler.recoverInline(this);
            }
            else {
                this.errorHandler.reportMatch(this);
                this.consume();
            }
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }
    public qualifiedIdentifier(): QualifiedIdentifierContext {
        let localContext = new QualifiedIdentifierContext(this.context, this.state);
        this.enterRule(localContext, 132, ANTLRv4Parser.RULE_qualifiedIdentifier);
        let _la: number;
        try {
            this.enterOuterAlt(localContext, 1);
            {
            this.state = 641;
            this.identifier();
            this.state = 646;
            this.errorHandler.sync(this);
            _la = this.tokenStream.LA(1);
            while (_la === 70) {
                {
                {
                this.state = 642;
                this.match(ANTLRv4Parser.DOT);
                this.state = 643;
                this.identifier();
                }
                }
                this.state = 648;
                this.errorHandler.sync(this);
                _la = this.tokenStream.LA(1);
            }
            }
        }
        catch (re) {
            if (re instanceof antlr.RecognitionException) {
                this.errorHandler.reportError(this, re);
                this.errorHandler.recover(this, re);
            } else {
                throw re;
            }
        }
        finally {
            this.exitRule();
        }
        return localContext;
    }

    public static readonly _serializedATN: number[] = [
        4,1,78,650,2,0,7,0,2,1,7,1,2,2,7,2,2,3,7,3,2,4,7,4,2,5,7,5,2,6,7,
        6,2,7,7,7,2,8,7,8,2,9,7,9,2,10,7,10,2,11,7,11,2,12,7,12,2,13,7,13,
        2,14,7,14,2,15,7,15,2,16,7,16,2,17,7,17,2,18,7,18,2,19,7,19,2,20,
        7,20,2,21,7,21,2,22,7,22,2,23,7,23,2,24,7,24,2,25,7,25,2,26,7,26,
        2,27,7,27,2,28,7,28,2,29,7,29,2,30,7,30,2,31,7,31,2,32,7,32,2,33,
        7,33,2,34,7,34,2,35,7,35,2,36,7,36,2,37,7,37,2,38,7,38,2,39,7,39,
        2,40,7,40,2,41,7,41,2,42,7,42,2,43,7,43,2,44,7,44,2,45,7,45,2,46,
        7,46,2,47,7,47,2,48,7,48,2,49,7,49,2,50,7,50,2,51,7,51,2,52,7,52,
        2,53,7,53,2,54,7,54,2,55,7,55,2,56,7,56,2,57,7,57,2,58,7,58,2,59,
        7,59,2,60,7,60,2,61,7,61,2,62,7,62,2,63,7,63,2,64,7,64,2,65,7,65,
        2,66,7,66,1,0,1,0,5,0,137,8,0,10,0,12,0,140,9,0,1,0,1,0,5,0,144,
        8,0,10,0,12,0,147,9,0,1,0,1,0,1,1,1,1,1,1,1,1,1,2,1,2,1,2,1,2,1,
        2,3,2,160,8,2,1,3,1,3,1,3,1,3,1,3,3,3,167,8,3,1,4,1,4,1,4,1,4,5,
        4,173,8,4,10,4,12,4,176,9,4,1,4,1,4,1,5,1,5,1,5,1,5,1,6,1,6,1,6,
        5,6,187,8,6,10,6,12,6,190,9,6,1,6,1,6,1,6,3,6,195,8,6,1,7,1,7,1,
        7,1,7,5,7,201,8,7,10,7,12,7,204,9,7,1,7,1,7,1,8,1,8,1,8,1,8,1,8,
        1,8,3,8,214,8,8,1,9,1,9,3,9,218,8,9,1,9,1,9,1,10,1,10,3,10,224,8,
        10,1,10,1,10,1,11,1,11,1,11,5,11,231,8,11,10,11,12,11,234,9,11,1,
        11,3,11,237,8,11,1,12,1,12,1,12,1,12,3,12,243,8,12,1,12,1,12,1,12,
        1,13,1,13,1,13,3,13,251,8,13,1,14,1,14,1,15,1,15,5,15,257,8,15,10,
        15,12,15,260,9,15,1,15,1,15,1,16,1,16,1,16,1,16,5,16,268,8,16,10,
        16,12,16,271,9,16,1,17,5,17,274,8,17,10,17,12,17,277,9,17,1,18,1,
        18,3,18,281,8,18,1,19,3,19,284,8,19,1,19,1,19,3,19,288,8,19,1,19,
        3,19,291,8,19,1,19,3,19,294,8,19,1,19,3,19,297,8,19,1,19,5,19,300,
        8,19,10,19,12,19,303,9,19,1,19,1,19,1,19,1,19,1,19,1,20,5,20,311,
        8,20,10,20,12,20,314,9,20,1,20,3,20,317,8,20,1,21,1,21,1,21,1,21,
        1,22,1,22,1,22,1,23,1,23,3,23,328,8,23,1,24,1,24,1,24,1,25,1,25,
        1,25,1,25,5,25,337,8,25,10,25,12,25,340,9,25,1,26,1,26,1,26,1,27,
        1,27,1,27,1,27,1,28,4,28,350,8,28,11,28,12,28,351,1,29,1,29,1,30,
        1,30,1,31,1,31,1,31,5,31,361,8,31,10,31,12,31,364,9,31,1,32,1,32,
        1,32,3,32,369,8,32,1,33,3,33,372,8,33,1,33,1,33,3,33,376,8,33,1,
        33,1,33,1,33,1,33,1,34,1,34,1,35,1,35,1,35,5,35,387,8,35,10,35,12,
        35,390,9,35,1,36,1,36,3,36,394,8,36,1,36,3,36,397,8,36,1,37,4,37,
        400,8,37,11,37,12,37,401,1,37,3,37,405,8,37,1,38,1,38,3,38,409,8,
        38,1,38,1,38,3,38,413,8,38,1,38,1,38,3,38,417,8,38,3,38,419,8,38,
        1,39,1,39,1,39,1,39,1,40,1,40,1,40,1,40,5,40,429,8,40,10,40,12,40,
        432,9,40,1,41,1,41,1,41,1,41,1,41,1,41,3,41,440,8,41,1,42,1,42,3,
        42,444,8,42,1,43,1,43,3,43,448,8,43,1,44,1,44,1,44,5,44,453,8,44,
        10,44,12,44,456,9,44,1,45,3,45,459,8,45,1,45,4,45,462,8,45,11,45,
        12,45,463,1,45,3,45,467,8,45,1,46,1,46,1,46,3,46,472,8,46,1,46,1,
        46,1,46,3,46,477,8,46,1,46,1,46,1,46,3,46,482,8,46,1,46,3,46,485,
        8,46,3,46,487,8,46,1,47,1,47,1,47,1,47,5,47,493,8,47,10,47,12,47,
        496,9,47,1,47,1,47,1,48,1,48,1,48,1,48,1,48,1,48,3,48,506,8,48,3,
        48,508,8,48,1,49,1,49,1,49,1,49,3,49,514,8,49,1,50,1,50,3,50,518,
        8,50,1,51,1,51,1,52,1,52,3,52,524,8,52,1,52,1,52,3,52,528,8,52,1,
        52,1,52,3,52,532,8,52,3,52,534,8,52,1,53,1,53,1,53,1,53,1,53,3,53,
        541,8,53,1,54,1,54,1,54,1,54,3,54,547,8,54,1,55,1,55,3,55,551,8,
        55,1,56,1,56,1,56,1,56,3,56,557,8,56,1,57,1,57,1,57,1,57,5,57,563,
        8,57,10,57,12,57,566,9,57,1,57,1,57,1,58,1,58,3,58,572,8,58,1,58,
        1,58,3,58,576,8,58,1,58,1,58,3,58,580,8,58,1,59,1,59,3,59,584,8,
        59,1,59,5,59,587,8,59,10,59,12,59,590,9,59,1,59,3,59,593,8,59,1,
        59,1,59,1,59,1,60,1,60,3,60,600,8,60,1,60,3,60,603,8,60,1,61,1,61,
        1,61,1,61,1,62,1,62,3,62,611,8,62,1,62,1,62,3,62,615,8,62,3,62,617,
        8,62,1,63,1,63,1,63,1,63,5,63,623,8,63,10,63,12,63,626,9,63,1,63,
        1,63,1,64,1,64,1,64,1,64,1,64,1,64,3,64,636,8,64,3,64,638,8,64,1,
        65,1,65,1,66,1,66,1,66,5,66,645,8,66,10,66,12,66,648,9,66,1,66,1,
        258,0,67,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,32,34,36,38,
        40,42,44,46,48,50,52,54,56,58,60,62,64,66,68,70,72,74,76,78,80,82,
        84,86,88,90,92,94,96,98,100,102,104,106,108,110,112,114,116,118,
        120,122,124,126,128,130,132,0,3,2,0,40,40,44,46,2,0,7,7,65,65,2,
        0,9,9,12,12,688,0,134,1,0,0,0,2,150,1,0,0,0,4,159,1,0,0,0,6,166,
        1,0,0,0,8,168,1,0,0,0,10,179,1,0,0,0,12,194,1,0,0,0,14,196,1,0,0,
        0,16,213,1,0,0,0,18,215,1,0,0,0,20,221,1,0,0,0,22,227,1,0,0,0,24,
        238,1,0,0,0,26,250,1,0,0,0,28,252,1,0,0,0,30,254,1,0,0,0,32,263,
        1,0,0,0,34,275,1,0,0,0,36,280,1,0,0,0,38,283,1,0,0,0,40,312,1,0,
        0,0,42,318,1,0,0,0,44,322,1,0,0,0,46,327,1,0,0,0,48,329,1,0,0,0,
        50,332,1,0,0,0,52,341,1,0,0,0,54,344,1,0,0,0,56,349,1,0,0,0,58,353,
        1,0,0,0,60,355,1,0,0,0,62,357,1,0,0,0,64,365,1,0,0,0,66,371,1,0,
        0,0,68,381,1,0,0,0,70,383,1,0,0,0,72,396,1,0,0,0,74,404,1,0,0,0,
        76,418,1,0,0,0,78,420,1,0,0,0,80,424,1,0,0,0,82,439,1,0,0,0,84,443,
        1,0,0,0,86,447,1,0,0,0,88,449,1,0,0,0,90,466,1,0,0,0,92,486,1,0,
        0,0,94,488,1,0,0,0,96,507,1,0,0,0,98,509,1,0,0,0,100,515,1,0,0,0,
        102,519,1,0,0,0,104,533,1,0,0,0,106,540,1,0,0,0,108,546,1,0,0,0,
        110,548,1,0,0,0,112,556,1,0,0,0,114,558,1,0,0,0,116,579,1,0,0,0,
        118,581,1,0,0,0,120,597,1,0,0,0,122,604,1,0,0,0,124,616,1,0,0,0,
        126,618,1,0,0,0,128,637,1,0,0,0,130,639,1,0,0,0,132,641,1,0,0,0,
        134,138,3,2,1,0,135,137,3,6,3,0,136,135,1,0,0,0,137,140,1,0,0,0,
        138,136,1,0,0,0,138,139,1,0,0,0,139,141,1,0,0,0,140,138,1,0,0,0,
        141,145,3,34,17,0,142,144,3,32,16,0,143,142,1,0,0,0,144,147,1,0,
        0,0,145,143,1,0,0,0,145,146,1,0,0,0,146,148,1,0,0,0,147,145,1,0,
        0,0,148,149,5,0,0,1,149,1,1,0,0,0,150,151,3,4,2,0,151,152,3,130,
        65,0,152,153,5,56,0,0,153,3,1,0,0,0,154,155,5,41,0,0,155,160,5,43,
        0,0,156,157,5,42,0,0,157,160,5,43,0,0,158,160,5,43,0,0,159,154,1,
        0,0,0,159,156,1,0,0,0,159,158,1,0,0,0,160,5,1,0,0,0,161,167,3,8,
        4,0,162,167,3,14,7,0,163,167,3,18,9,0,164,167,3,20,10,0,165,167,
        3,24,12,0,166,161,1,0,0,0,166,162,1,0,0,0,166,163,1,0,0,0,166,164,
        1,0,0,0,166,165,1,0,0,0,167,7,1,0,0,0,168,174,5,36,0,0,169,170,3,
        10,5,0,170,171,5,56,0,0,171,173,1,0,0,0,172,169,1,0,0,0,173,176,
        1,0,0,0,174,172,1,0,0,0,174,175,1,0,0,0,175,177,1,0,0,0,176,174,
        1,0,0,0,177,178,5,59,0,0,178,9,1,0,0,0,179,180,3,130,65,0,180,181,
        5,7,0,0,181,182,3,12,6,0,182,11,1,0,0,0,183,188,3,130,65,0,184,185,
        5,70,0,0,185,187,3,130,65,0,186,184,1,0,0,0,187,190,1,0,0,0,188,
        186,1,0,0,0,188,189,1,0,0,0,189,195,1,0,0,0,190,188,1,0,0,0,191,
        195,5,11,0,0,192,195,3,28,14,0,193,195,5,33,0,0,194,183,1,0,0,0,
        194,191,1,0,0,0,194,192,1,0,0,0,194,193,1,0,0,0,195,13,1,0,0,0,196,
        197,5,39,0,0,197,202,3,16,8,0,198,199,5,55,0,0,199,201,3,16,8,0,
        200,198,1,0,0,0,201,204,1,0,0,0,202,200,1,0,0,0,202,203,1,0,0,0,
        203,205,1,0,0,0,204,202,1,0,0,0,205,206,5,56,0,0,206,15,1,0,0,0,
        207,208,3,130,65,0,208,209,5,7,0,0,209,210,3,130,65,0,210,214,1,
        0,0,0,211,214,3,130,65,0,212,214,5,11,0,0,213,207,1,0,0,0,213,211,
        1,0,0,0,213,212,1,0,0,0,214,17,1,0,0,0,215,217,5,37,0,0,216,218,
        3,22,11,0,217,216,1,0,0,0,217,218,1,0,0,0,218,219,1,0,0,0,219,220,
        5,59,0,0,220,19,1,0,0,0,221,223,5,38,0,0,222,224,3,22,11,0,223,222,
        1,0,0,0,223,224,1,0,0,0,224,225,1,0,0,0,225,226,5,59,0,0,226,21,
        1,0,0,0,227,232,3,130,65,0,228,229,5,55,0,0,229,231,3,130,65,0,230,
        228,1,0,0,0,231,234,1,0,0,0,232,230,1,0,0,0,232,233,1,0,0,0,233,
        236,1,0,0,0,234,232,1,0,0,0,235,237,5,55,0,0,236,235,1,0,0,0,236,
        237,1,0,0,0,237,23,1,0,0,0,238,242,5,71,0,0,239,240,3,26,13,0,240,
        241,5,54,0,0,241,243,1,0,0,0,242,239,1,0,0,0,242,243,1,0,0,0,243,
        244,1,0,0,0,244,245,3,130,65,0,245,246,3,28,14,0,246,25,1,0,0,0,
        247,251,3,130,65,0,248,251,5,41,0,0,249,251,5,42,0,0,250,247,1,0,
        0,0,250,248,1,0,0,0,250,249,1,0,0,0,251,27,1,0,0,0,252,253,5,4,0,
        0,253,29,1,0,0,0,254,258,5,35,0,0,255,257,5,77,0,0,256,255,1,0,0,
        0,257,260,1,0,0,0,258,259,1,0,0,0,258,256,1,0,0,0,259,261,1,0,0,
        0,260,258,1,0,0,0,261,262,5,75,0,0,262,31,1,0,0,0,263,264,5,52,0,
        0,264,265,3,130,65,0,265,269,5,56,0,0,266,268,3,66,33,0,267,266,
        1,0,0,0,268,271,1,0,0,0,269,267,1,0,0,0,269,270,1,0,0,0,270,33,1,
        0,0,0,271,269,1,0,0,0,272,274,3,36,18,0,273,272,1,0,0,0,274,277,
        1,0,0,0,275,273,1,0,0,0,275,276,1,0,0,0,276,35,1,0,0,0,277,275,1,
        0,0,0,278,281,3,38,19,0,279,281,3,66,33,0,280,278,1,0,0,0,280,279,
        1,0,0,0,281,37,1,0,0,0,282,284,3,56,28,0,283,282,1,0,0,0,283,284,
        1,0,0,0,284,285,1,0,0,0,285,287,5,9,0,0,286,288,3,30,15,0,287,286,
        1,0,0,0,287,288,1,0,0,0,288,290,1,0,0,0,289,291,3,48,24,0,290,289,
        1,0,0,0,290,291,1,0,0,0,291,293,1,0,0,0,292,294,3,50,25,0,293,292,
        1,0,0,0,293,294,1,0,0,0,294,296,1,0,0,0,295,297,3,52,26,0,296,295,
        1,0,0,0,296,297,1,0,0,0,297,301,1,0,0,0,298,300,3,46,23,0,299,298,
        1,0,0,0,300,303,1,0,0,0,301,299,1,0,0,0,301,302,1,0,0,0,302,304,
        1,0,0,0,303,301,1,0,0,0,304,305,5,53,0,0,305,306,3,60,30,0,306,307,
        5,56,0,0,307,308,3,40,20,0,308,39,1,0,0,0,309,311,3,42,21,0,310,
        309,1,0,0,0,311,314,1,0,0,0,312,310,1,0,0,0,312,313,1,0,0,0,313,
        316,1,0,0,0,314,312,1,0,0,0,315,317,3,44,22,0,316,315,1,0,0,0,316,
        317,1,0,0,0,317,41,1,0,0,0,318,319,5,50,0,0,319,320,3,30,15,0,320,
        321,3,28,14,0,321,43,1,0,0,0,322,323,5,51,0,0,323,324,3,28,14,0,
        324,45,1,0,0,0,325,328,3,8,4,0,326,328,3,54,27,0,327,325,1,0,0,0,
        327,326,1,0,0,0,328,47,1,0,0,0,329,330,5,47,0,0,330,331,3,30,15,
        0,331,49,1,0,0,0,332,333,5,49,0,0,333,338,3,132,66,0,334,335,5,55,
        0,0,335,337,3,132,66,0,336,334,1,0,0,0,337,340,1,0,0,0,338,336,1,
        0,0,0,338,339,1,0,0,0,339,51,1,0,0,0,340,338,1,0,0,0,341,342,5,48,
        0,0,342,343,3,30,15,0,343,53,1,0,0,0,344,345,5,71,0,0,345,346,3,
        130,65,0,346,347,3,28,14,0,347,55,1,0,0,0,348,350,3,58,29,0,349,
        348,1,0,0,0,350,351,1,0,0,0,351,349,1,0,0,0,351,352,1,0,0,0,352,
        57,1,0,0,0,353,354,7,0,0,0,354,59,1,0,0,0,355,356,3,62,31,0,356,
        61,1,0,0,0,357,362,3,64,32,0,358,359,5,67,0,0,359,361,3,64,32,0,
        360,358,1,0,0,0,361,364,1,0,0,0,362,360,1,0,0,0,362,363,1,0,0,0,
        363,63,1,0,0,0,364,362,1,0,0,0,365,368,3,90,45,0,366,367,5,72,0,
        0,367,369,3,130,65,0,368,366,1,0,0,0,368,369,1,0,0,0,369,65,1,0,
        0,0,370,372,5,40,0,0,371,370,1,0,0,0,371,372,1,0,0,0,372,373,1,0,
        0,0,373,375,5,12,0,0,374,376,3,8,4,0,375,374,1,0,0,0,375,376,1,0,
        0,0,376,377,1,0,0,0,377,378,5,53,0,0,378,379,3,68,34,0,379,380,5,
        56,0,0,380,67,1,0,0,0,381,382,3,70,35,0,382,69,1,0,0,0,383,388,3,
        72,36,0,384,385,5,67,0,0,385,387,3,72,36,0,386,384,1,0,0,0,387,390,
        1,0,0,0,388,386,1,0,0,0,388,389,1,0,0,0,389,71,1,0,0,0,390,388,1,
        0,0,0,391,393,3,74,37,0,392,394,3,80,40,0,393,392,1,0,0,0,393,394,
        1,0,0,0,394,397,1,0,0,0,395,397,1,0,0,0,396,391,1,0,0,0,396,395,
        1,0,0,0,397,73,1,0,0,0,398,400,3,76,38,0,399,398,1,0,0,0,400,401,
        1,0,0,0,401,399,1,0,0,0,401,402,1,0,0,0,402,405,1,0,0,0,403,405,
        1,0,0,0,404,399,1,0,0,0,404,403,1,0,0,0,405,75,1,0,0,0,406,408,3,
        106,53,0,407,409,3,104,52,0,408,407,1,0,0,0,408,409,1,0,0,0,409,
        419,1,0,0,0,410,412,3,78,39,0,411,413,3,104,52,0,412,411,1,0,0,0,
        412,413,1,0,0,0,413,419,1,0,0,0,414,416,3,28,14,0,415,417,5,63,0,
        0,416,415,1,0,0,0,416,417,1,0,0,0,417,419,1,0,0,0,418,406,1,0,0,
        0,418,410,1,0,0,0,418,414,1,0,0,0,419,77,1,0,0,0,420,421,5,57,0,
        0,421,422,3,70,35,0,422,423,5,58,0,0,423,79,1,0,0,0,424,425,5,60,
        0,0,425,430,3,82,41,0,426,427,5,55,0,0,427,429,3,82,41,0,428,426,
        1,0,0,0,429,432,1,0,0,0,430,428,1,0,0,0,430,431,1,0,0,0,431,81,1,
        0,0,0,432,430,1,0,0,0,433,434,3,84,42,0,434,435,5,57,0,0,435,436,
        3,86,43,0,436,437,5,58,0,0,437,440,1,0,0,0,438,440,3,84,42,0,439,
        433,1,0,0,0,439,438,1,0,0,0,440,83,1,0,0,0,441,444,3,130,65,0,442,
        444,5,52,0,0,443,441,1,0,0,0,443,442,1,0,0,0,444,85,1,0,0,0,445,
        448,3,130,65,0,446,448,5,33,0,0,447,445,1,0,0,0,447,446,1,0,0,0,
        448,87,1,0,0,0,449,454,3,90,45,0,450,451,5,67,0,0,451,453,3,90,45,
        0,452,450,1,0,0,0,453,456,1,0,0,0,454,452,1,0,0,0,454,455,1,0,0,
        0,455,89,1,0,0,0,456,454,1,0,0,0,457,459,3,126,63,0,458,457,1,0,
        0,0,458,459,1,0,0,0,459,461,1,0,0,0,460,462,3,92,46,0,461,460,1,
        0,0,0,462,463,1,0,0,0,463,461,1,0,0,0,463,464,1,0,0,0,464,467,1,
        0,0,0,465,467,1,0,0,0,466,458,1,0,0,0,466,465,1,0,0,0,467,91,1,0,
        0,0,468,471,3,98,49,0,469,472,3,104,52,0,470,472,1,0,0,0,471,469,
        1,0,0,0,471,470,1,0,0,0,472,487,1,0,0,0,473,476,3,108,54,0,474,477,
        3,104,52,0,475,477,1,0,0,0,476,474,1,0,0,0,476,475,1,0,0,0,477,487,
        1,0,0,0,478,487,3,100,50,0,479,481,3,28,14,0,480,482,5,63,0,0,481,
        480,1,0,0,0,481,482,1,0,0,0,482,484,1,0,0,0,483,485,3,94,47,0,484,
        483,1,0,0,0,484,485,1,0,0,0,485,487,1,0,0,0,486,468,1,0,0,0,486,
        473,1,0,0,0,486,478,1,0,0,0,486,479,1,0,0,0,487,93,1,0,0,0,488,489,
        5,61,0,0,489,494,3,96,48,0,490,491,5,55,0,0,491,493,3,96,48,0,492,
        490,1,0,0,0,493,496,1,0,0,0,494,492,1,0,0,0,494,495,1,0,0,0,495,
        497,1,0,0,0,496,494,1,0,0,0,497,498,5,62,0,0,498,95,1,0,0,0,499,
        508,3,128,64,0,500,501,3,130,65,0,501,505,5,7,0,0,502,506,3,28,14,
        0,503,506,5,33,0,0,504,506,5,11,0,0,505,502,1,0,0,0,505,503,1,0,
        0,0,505,504,1,0,0,0,506,508,1,0,0,0,507,499,1,0,0,0,507,500,1,0,
        0,0,508,97,1,0,0,0,509,510,3,130,65,0,510,513,7,1,0,0,511,514,3,
        108,54,0,512,514,3,118,59,0,513,511,1,0,0,0,513,512,1,0,0,0,514,
        99,1,0,0,0,515,517,3,118,59,0,516,518,3,102,51,0,517,516,1,0,0,0,
        517,518,1,0,0,0,518,101,1,0,0,0,519,520,3,104,52,0,520,103,1,0,0,
        0,521,523,5,63,0,0,522,524,5,63,0,0,523,522,1,0,0,0,523,524,1,0,
        0,0,524,534,1,0,0,0,525,527,5,64,0,0,526,528,5,63,0,0,527,526,1,
        0,0,0,527,528,1,0,0,0,528,534,1,0,0,0,529,531,5,66,0,0,530,532,5,
        63,0,0,531,530,1,0,0,0,531,532,1,0,0,0,532,534,1,0,0,0,533,521,1,
        0,0,0,533,525,1,0,0,0,533,529,1,0,0,0,534,105,1,0,0,0,535,541,3,
        122,61,0,536,541,3,124,62,0,537,541,3,112,56,0,538,541,5,8,0,0,539,
        541,3,110,55,0,540,535,1,0,0,0,540,536,1,0,0,0,540,537,1,0,0,0,540,
        538,1,0,0,0,540,539,1,0,0,0,541,107,1,0,0,0,542,547,3,124,62,0,543,
        547,3,120,60,0,544,547,3,112,56,0,545,547,3,110,55,0,546,542,1,0,
        0,0,546,543,1,0,0,0,546,544,1,0,0,0,546,545,1,0,0,0,547,109,1,0,
        0,0,548,550,5,70,0,0,549,551,3,126,63,0,550,549,1,0,0,0,550,551,
        1,0,0,0,551,111,1,0,0,0,552,553,5,73,0,0,553,557,3,116,58,0,554,
        555,5,73,0,0,555,557,3,114,57,0,556,552,1,0,0,0,556,554,1,0,0,0,
        557,113,1,0,0,0,558,559,5,57,0,0,559,564,3,116,58,0,560,561,5,67,
        0,0,561,563,3,116,58,0,562,560,1,0,0,0,563,566,1,0,0,0,564,562,1,
        0,0,0,564,565,1,0,0,0,565,567,1,0,0,0,566,564,1,0,0,0,567,568,5,
        58,0,0,568,115,1,0,0,0,569,571,5,12,0,0,570,572,3,126,63,0,571,570,
        1,0,0,0,571,572,1,0,0,0,572,580,1,0,0,0,573,575,5,11,0,0,574,576,
        3,126,63,0,575,574,1,0,0,0,575,576,1,0,0,0,576,580,1,0,0,0,577,580,
        3,122,61,0,578,580,5,8,0,0,579,569,1,0,0,0,579,573,1,0,0,0,579,577,
        1,0,0,0,579,578,1,0,0,0,580,117,1,0,0,0,581,592,5,57,0,0,582,584,
        3,8,4,0,583,582,1,0,0,0,583,584,1,0,0,0,584,588,1,0,0,0,585,587,
        3,54,27,0,586,585,1,0,0,0,587,590,1,0,0,0,588,586,1,0,0,0,588,589,
        1,0,0,0,589,591,1,0,0,0,590,588,1,0,0,0,591,593,5,53,0,0,592,583,
        1,0,0,0,592,593,1,0,0,0,593,594,1,0,0,0,594,595,3,88,44,0,595,596,
        5,58,0,0,596,119,1,0,0,0,597,599,5,9,0,0,598,600,3,30,15,0,599,598,
        1,0,0,0,599,600,1,0,0,0,600,602,1,0,0,0,601,603,3,126,63,0,602,601,
        1,0,0,0,602,603,1,0,0,0,603,121,1,0,0,0,604,605,5,11,0,0,605,606,
        5,69,0,0,606,607,5,11,0,0,607,123,1,0,0,0,608,610,5,12,0,0,609,611,
        3,126,63,0,610,609,1,0,0,0,610,611,1,0,0,0,611,617,1,0,0,0,612,614,
        5,11,0,0,613,615,3,126,63,0,614,613,1,0,0,0,614,615,1,0,0,0,615,
        617,1,0,0,0,616,608,1,0,0,0,616,612,1,0,0,0,617,125,1,0,0,0,618,
        619,5,61,0,0,619,624,3,128,64,0,620,621,5,55,0,0,621,623,3,128,64,
        0,622,620,1,0,0,0,623,626,1,0,0,0,624,622,1,0,0,0,624,625,1,0,0,
        0,625,627,1,0,0,0,626,624,1,0,0,0,627,628,5,62,0,0,628,127,1,0,0,
        0,629,638,3,132,66,0,630,631,3,130,65,0,631,635,5,7,0,0,632,636,
        3,132,66,0,633,636,5,11,0,0,634,636,5,33,0,0,635,632,1,0,0,0,635,
        633,1,0,0,0,635,634,1,0,0,0,636,638,1,0,0,0,637,629,1,0,0,0,637,
        630,1,0,0,0,638,129,1,0,0,0,639,640,7,2,0,0,640,131,1,0,0,0,641,
        646,3,130,65,0,642,643,5,70,0,0,643,645,3,130,65,0,644,642,1,0,0,
        0,645,648,1,0,0,0,646,644,1,0,0,0,646,647,1,0,0,0,647,133,1,0,0,
        0,648,646,1,0,0,0,85,138,145,159,166,174,188,194,202,213,217,223,
        232,236,242,250,258,269,275,280,283,287,290,293,296,301,312,316,
        327,338,351,362,368,371,375,388,393,396,401,404,408,412,416,418,
        430,439,443,447,454,458,463,466,471,476,481,484,486,494,505,507,
        513,517,523,527,531,533,540,546,550,556,564,571,575,579,583,588,
        592,599,602,610,614,616,624,635,637,646
    ];

    private static __ATN: antlr.ATN;
    public static get _ATN(): antlr.ATN {
        if (!ANTLRv4Parser.__ATN) {
            ANTLRv4Parser.__ATN = new antlr.ATNDeserializer().deserialize(ANTLRv4Parser._serializedATN);
        }

        return ANTLRv4Parser.__ATN;
    }


    private static readonly vocabulary = new antlr.Vocabulary(ANTLRv4Parser.literalNames, ANTLRv4Parser.symbolicNames, []);

    public override get vocabulary(): antlr.Vocabulary {
        return ANTLRv4Parser.vocabulary;
    }

    private static readonly decisionsToDFA = ANTLRv4Parser._ATN.decisionToState.map( (ds: antlr.DecisionState, index: number) => new antlr.DFA(ds, index) );
}

export class GrammarSpecContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public grammarDecl(): GrammarDeclContext {
        return this.getRuleContext(0, GrammarDeclContext)!;
    }
    public rules(): RulesContext {
        return this.getRuleContext(0, RulesContext)!;
    }
    public EOF(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.EOF, 0)!;
    }
    public prequelConstruct(): PrequelConstructContext[];
    public prequelConstruct(i: number): PrequelConstructContext | null;
    public prequelConstruct(i?: number): PrequelConstructContext[] | PrequelConstructContext | null {
        if (i === undefined) {
            return this.getRuleContexts(PrequelConstructContext);
        }

        return this.getRuleContext(i, PrequelConstructContext);
    }
    public modeSpec(): ModeSpecContext[];
    public modeSpec(i: number): ModeSpecContext | null;
    public modeSpec(i?: number): ModeSpecContext[] | ModeSpecContext | null {
        if (i === undefined) {
            return this.getRuleContexts(ModeSpecContext);
        }

        return this.getRuleContext(i, ModeSpecContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_grammarSpec;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterGrammarSpec) {
             listener.enterGrammarSpec(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitGrammarSpec) {
             listener.exitGrammarSpec(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitGrammarSpec) {
            return visitor.visitGrammarSpec(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class GrammarDeclContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public grammarType(): GrammarTypeContext {
        return this.getRuleContext(0, GrammarTypeContext)!;
    }
    public identifier(): IdentifierContext {
        return this.getRuleContext(0, IdentifierContext)!;
    }
    public SEMI(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.SEMI, 0)!;
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_grammarDecl;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterGrammarDecl) {
             listener.enterGrammarDecl(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitGrammarDecl) {
             listener.exitGrammarDecl(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitGrammarDecl) {
            return visitor.visitGrammarDecl(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class GrammarTypeContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public LEXER(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.LEXER, 0);
    }
    public GRAMMAR(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.GRAMMAR, 0)!;
    }
    public PARSER(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.PARSER, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_grammarType;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterGrammarType) {
             listener.enterGrammarType(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitGrammarType) {
             listener.exitGrammarType(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitGrammarType) {
            return visitor.visitGrammarType(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class PrequelConstructContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public optionsSpec(): OptionsSpecContext | null {
        return this.getRuleContext(0, OptionsSpecContext);
    }
    public delegateGrammars(): DelegateGrammarsContext | null {
        return this.getRuleContext(0, DelegateGrammarsContext);
    }
    public tokensSpec(): TokensSpecContext | null {
        return this.getRuleContext(0, TokensSpecContext);
    }
    public channelsSpec(): ChannelsSpecContext | null {
        return this.getRuleContext(0, ChannelsSpecContext);
    }
    public action_(): Action_Context | null {
        return this.getRuleContext(0, Action_Context);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_prequelConstruct;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterPrequelConstruct) {
             listener.enterPrequelConstruct(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitPrequelConstruct) {
             listener.exitPrequelConstruct(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitPrequelConstruct) {
            return visitor.visitPrequelConstruct(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class OptionsSpecContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public OPTIONS(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.OPTIONS, 0)!;
    }
    public RBRACE(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.RBRACE, 0)!;
    }
    public option(): OptionContext[];
    public option(i: number): OptionContext | null;
    public option(i?: number): OptionContext[] | OptionContext | null {
        if (i === undefined) {
            return this.getRuleContexts(OptionContext);
        }

        return this.getRuleContext(i, OptionContext);
    }
    public SEMI(): antlr.TerminalNode[];
    public SEMI(i: number): antlr.TerminalNode | null;
    public SEMI(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.SEMI);
    	} else {
    		return this.getToken(ANTLRv4Parser.SEMI, i);
    	}
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_optionsSpec;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterOptionsSpec) {
             listener.enterOptionsSpec(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitOptionsSpec) {
             listener.exitOptionsSpec(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitOptionsSpec) {
            return visitor.visitOptionsSpec(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class OptionContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public identifier(): IdentifierContext {
        return this.getRuleContext(0, IdentifierContext)!;
    }
    public ASSIGN(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.ASSIGN, 0)!;
    }
    public optionValue(): OptionValueContext {
        return this.getRuleContext(0, OptionValueContext)!;
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_option;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterOption) {
             listener.enterOption(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitOption) {
             listener.exitOption(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitOption) {
            return visitor.visitOption(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class OptionValueContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public identifier(): IdentifierContext[];
    public identifier(i: number): IdentifierContext | null;
    public identifier(i?: number): IdentifierContext[] | IdentifierContext | null {
        if (i === undefined) {
            return this.getRuleContexts(IdentifierContext);
        }

        return this.getRuleContext(i, IdentifierContext);
    }
    public DOT(): antlr.TerminalNode[];
    public DOT(i: number): antlr.TerminalNode | null;
    public DOT(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.DOT);
    	} else {
    		return this.getToken(ANTLRv4Parser.DOT, i);
    	}
    }
    public STRING_LITERAL(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.STRING_LITERAL, 0);
    }
    public actionBlock(): ActionBlockContext | null {
        return this.getRuleContext(0, ActionBlockContext);
    }
    public INT(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.INT, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_optionValue;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterOptionValue) {
             listener.enterOptionValue(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitOptionValue) {
             listener.exitOptionValue(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitOptionValue) {
            return visitor.visitOptionValue(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class DelegateGrammarsContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public IMPORT(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.IMPORT, 0)!;
    }
    public delegateGrammar(): DelegateGrammarContext[];
    public delegateGrammar(i: number): DelegateGrammarContext | null;
    public delegateGrammar(i?: number): DelegateGrammarContext[] | DelegateGrammarContext | null {
        if (i === undefined) {
            return this.getRuleContexts(DelegateGrammarContext);
        }

        return this.getRuleContext(i, DelegateGrammarContext);
    }
    public SEMI(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.SEMI, 0)!;
    }
    public COMMA(): antlr.TerminalNode[];
    public COMMA(i: number): antlr.TerminalNode | null;
    public COMMA(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.COMMA);
    	} else {
    		return this.getToken(ANTLRv4Parser.COMMA, i);
    	}
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_delegateGrammars;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterDelegateGrammars) {
             listener.enterDelegateGrammars(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitDelegateGrammars) {
             listener.exitDelegateGrammars(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitDelegateGrammars) {
            return visitor.visitDelegateGrammars(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class DelegateGrammarContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public identifier(): IdentifierContext[];
    public identifier(i: number): IdentifierContext | null;
    public identifier(i?: number): IdentifierContext[] | IdentifierContext | null {
        if (i === undefined) {
            return this.getRuleContexts(IdentifierContext);
        }

        return this.getRuleContext(i, IdentifierContext);
    }
    public ASSIGN(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.ASSIGN, 0);
    }
    public STRING_LITERAL(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.STRING_LITERAL, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_delegateGrammar;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterDelegateGrammar) {
             listener.enterDelegateGrammar(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitDelegateGrammar) {
             listener.exitDelegateGrammar(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitDelegateGrammar) {
            return visitor.visitDelegateGrammar(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class TokensSpecContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public TOKENS(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.TOKENS, 0)!;
    }
    public RBRACE(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.RBRACE, 0)!;
    }
    public idList(): IdListContext | null {
        return this.getRuleContext(0, IdListContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_tokensSpec;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterTokensSpec) {
             listener.enterTokensSpec(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitTokensSpec) {
             listener.exitTokensSpec(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitTokensSpec) {
            return visitor.visitTokensSpec(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class ChannelsSpecContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public CHANNELS(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.CHANNELS, 0)!;
    }
    public RBRACE(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.RBRACE, 0)!;
    }
    public idList(): IdListContext | null {
        return this.getRuleContext(0, IdListContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_channelsSpec;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterChannelsSpec) {
             listener.enterChannelsSpec(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitChannelsSpec) {
             listener.exitChannelsSpec(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitChannelsSpec) {
            return visitor.visitChannelsSpec(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class IdListContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public identifier(): IdentifierContext[];
    public identifier(i: number): IdentifierContext | null;
    public identifier(i?: number): IdentifierContext[] | IdentifierContext | null {
        if (i === undefined) {
            return this.getRuleContexts(IdentifierContext);
        }

        return this.getRuleContext(i, IdentifierContext);
    }
    public COMMA(): antlr.TerminalNode[];
    public COMMA(i: number): antlr.TerminalNode | null;
    public COMMA(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.COMMA);
    	} else {
    		return this.getToken(ANTLRv4Parser.COMMA, i);
    	}
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_idList;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterIdList) {
             listener.enterIdList(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitIdList) {
             listener.exitIdList(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitIdList) {
            return visitor.visitIdList(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class Action_Context extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public AT(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.AT, 0)!;
    }
    public identifier(): IdentifierContext {
        return this.getRuleContext(0, IdentifierContext)!;
    }
    public actionBlock(): ActionBlockContext {
        return this.getRuleContext(0, ActionBlockContext)!;
    }
    public actionScopeName(): ActionScopeNameContext | null {
        return this.getRuleContext(0, ActionScopeNameContext);
    }
    public COLONCOLON(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.COLONCOLON, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_action_;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterAction_) {
             listener.enterAction_(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitAction_) {
             listener.exitAction_(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitAction_) {
            return visitor.visitAction_(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class ActionScopeNameContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public identifier(): IdentifierContext | null {
        return this.getRuleContext(0, IdentifierContext);
    }
    public LEXER(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.LEXER, 0);
    }
    public PARSER(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.PARSER, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_actionScopeName;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterActionScopeName) {
             listener.enterActionScopeName(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitActionScopeName) {
             listener.exitActionScopeName(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitActionScopeName) {
            return visitor.visitActionScopeName(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class ActionBlockContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public ACTION(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.ACTION, 0)!;
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_actionBlock;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterActionBlock) {
             listener.enterActionBlock(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitActionBlock) {
             listener.exitActionBlock(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitActionBlock) {
            return visitor.visitActionBlock(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class ArgActionBlockContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public BEGIN_ARGUMENT(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.BEGIN_ARGUMENT, 0)!;
    }
    public END_ARGUMENT(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.END_ARGUMENT, 0)!;
    }
    public ARGUMENT_CONTENT(): antlr.TerminalNode[];
    public ARGUMENT_CONTENT(i: number): antlr.TerminalNode | null;
    public ARGUMENT_CONTENT(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.ARGUMENT_CONTENT);
    	} else {
    		return this.getToken(ANTLRv4Parser.ARGUMENT_CONTENT, i);
    	}
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_argActionBlock;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterArgActionBlock) {
             listener.enterArgActionBlock(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitArgActionBlock) {
             listener.exitArgActionBlock(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitArgActionBlock) {
            return visitor.visitArgActionBlock(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class ModeSpecContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public MODE(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.MODE, 0)!;
    }
    public identifier(): IdentifierContext {
        return this.getRuleContext(0, IdentifierContext)!;
    }
    public SEMI(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.SEMI, 0)!;
    }
    public lexerRuleSpec(): LexerRuleSpecContext[];
    public lexerRuleSpec(i: number): LexerRuleSpecContext | null;
    public lexerRuleSpec(i?: number): LexerRuleSpecContext[] | LexerRuleSpecContext | null {
        if (i === undefined) {
            return this.getRuleContexts(LexerRuleSpecContext);
        }

        return this.getRuleContext(i, LexerRuleSpecContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_modeSpec;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterModeSpec) {
             listener.enterModeSpec(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitModeSpec) {
             listener.exitModeSpec(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitModeSpec) {
            return visitor.visitModeSpec(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class RulesContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public ruleSpec(): RuleSpecContext[];
    public ruleSpec(i: number): RuleSpecContext | null;
    public ruleSpec(i?: number): RuleSpecContext[] | RuleSpecContext | null {
        if (i === undefined) {
            return this.getRuleContexts(RuleSpecContext);
        }

        return this.getRuleContext(i, RuleSpecContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_rules;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterRules) {
             listener.enterRules(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitRules) {
             listener.exitRules(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitRules) {
            return visitor.visitRules(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class RuleSpecContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public parserRuleSpec(): ParserRuleSpecContext | null {
        return this.getRuleContext(0, ParserRuleSpecContext);
    }
    public lexerRuleSpec(): LexerRuleSpecContext | null {
        return this.getRuleContext(0, LexerRuleSpecContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_ruleSpec;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterRuleSpec) {
             listener.enterRuleSpec(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitRuleSpec) {
             listener.exitRuleSpec(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitRuleSpec) {
            return visitor.visitRuleSpec(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class ParserRuleSpecContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public RULE_REF(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.RULE_REF, 0)!;
    }
    public COLON(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.COLON, 0)!;
    }
    public ruleBlock(): RuleBlockContext {
        return this.getRuleContext(0, RuleBlockContext)!;
    }
    public SEMI(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.SEMI, 0)!;
    }
    public exceptionGroup(): ExceptionGroupContext {
        return this.getRuleContext(0, ExceptionGroupContext)!;
    }
    public ruleModifiers(): RuleModifiersContext | null {
        return this.getRuleContext(0, RuleModifiersContext);
    }
    public argActionBlock(): ArgActionBlockContext | null {
        return this.getRuleContext(0, ArgActionBlockContext);
    }
    public ruleReturns(): RuleReturnsContext | null {
        return this.getRuleContext(0, RuleReturnsContext);
    }
    public throwsSpec(): ThrowsSpecContext | null {
        return this.getRuleContext(0, ThrowsSpecContext);
    }
    public localsSpec(): LocalsSpecContext | null {
        return this.getRuleContext(0, LocalsSpecContext);
    }
    public rulePrequel(): RulePrequelContext[];
    public rulePrequel(i: number): RulePrequelContext | null;
    public rulePrequel(i?: number): RulePrequelContext[] | RulePrequelContext | null {
        if (i === undefined) {
            return this.getRuleContexts(RulePrequelContext);
        }

        return this.getRuleContext(i, RulePrequelContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_parserRuleSpec;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterParserRuleSpec) {
             listener.enterParserRuleSpec(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitParserRuleSpec) {
             listener.exitParserRuleSpec(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitParserRuleSpec) {
            return visitor.visitParserRuleSpec(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class ExceptionGroupContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public exceptionHandler(): ExceptionHandlerContext[];
    public exceptionHandler(i: number): ExceptionHandlerContext | null;
    public exceptionHandler(i?: number): ExceptionHandlerContext[] | ExceptionHandlerContext | null {
        if (i === undefined) {
            return this.getRuleContexts(ExceptionHandlerContext);
        }

        return this.getRuleContext(i, ExceptionHandlerContext);
    }
    public finallyClause(): FinallyClauseContext | null {
        return this.getRuleContext(0, FinallyClauseContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_exceptionGroup;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterExceptionGroup) {
             listener.enterExceptionGroup(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitExceptionGroup) {
             listener.exitExceptionGroup(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitExceptionGroup) {
            return visitor.visitExceptionGroup(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class ExceptionHandlerContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public CATCH(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.CATCH, 0)!;
    }
    public argActionBlock(): ArgActionBlockContext {
        return this.getRuleContext(0, ArgActionBlockContext)!;
    }
    public actionBlock(): ActionBlockContext {
        return this.getRuleContext(0, ActionBlockContext)!;
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_exceptionHandler;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterExceptionHandler) {
             listener.enterExceptionHandler(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitExceptionHandler) {
             listener.exitExceptionHandler(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitExceptionHandler) {
            return visitor.visitExceptionHandler(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class FinallyClauseContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public FINALLY(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.FINALLY, 0)!;
    }
    public actionBlock(): ActionBlockContext {
        return this.getRuleContext(0, ActionBlockContext)!;
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_finallyClause;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterFinallyClause) {
             listener.enterFinallyClause(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitFinallyClause) {
             listener.exitFinallyClause(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitFinallyClause) {
            return visitor.visitFinallyClause(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class RulePrequelContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public optionsSpec(): OptionsSpecContext | null {
        return this.getRuleContext(0, OptionsSpecContext);
    }
    public ruleAction(): RuleActionContext | null {
        return this.getRuleContext(0, RuleActionContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_rulePrequel;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterRulePrequel) {
             listener.enterRulePrequel(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitRulePrequel) {
             listener.exitRulePrequel(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitRulePrequel) {
            return visitor.visitRulePrequel(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class RuleReturnsContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public RETURNS(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.RETURNS, 0)!;
    }
    public argActionBlock(): ArgActionBlockContext {
        return this.getRuleContext(0, ArgActionBlockContext)!;
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_ruleReturns;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterRuleReturns) {
             listener.enterRuleReturns(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitRuleReturns) {
             listener.exitRuleReturns(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitRuleReturns) {
            return visitor.visitRuleReturns(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class ThrowsSpecContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public THROWS(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.THROWS, 0)!;
    }
    public qualifiedIdentifier(): QualifiedIdentifierContext[];
    public qualifiedIdentifier(i: number): QualifiedIdentifierContext | null;
    public qualifiedIdentifier(i?: number): QualifiedIdentifierContext[] | QualifiedIdentifierContext | null {
        if (i === undefined) {
            return this.getRuleContexts(QualifiedIdentifierContext);
        }

        return this.getRuleContext(i, QualifiedIdentifierContext);
    }
    public COMMA(): antlr.TerminalNode[];
    public COMMA(i: number): antlr.TerminalNode | null;
    public COMMA(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.COMMA);
    	} else {
    		return this.getToken(ANTLRv4Parser.COMMA, i);
    	}
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_throwsSpec;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterThrowsSpec) {
             listener.enterThrowsSpec(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitThrowsSpec) {
             listener.exitThrowsSpec(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitThrowsSpec) {
            return visitor.visitThrowsSpec(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LocalsSpecContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public LOCALS(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.LOCALS, 0)!;
    }
    public argActionBlock(): ArgActionBlockContext {
        return this.getRuleContext(0, ArgActionBlockContext)!;
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_localsSpec;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLocalsSpec) {
             listener.enterLocalsSpec(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLocalsSpec) {
             listener.exitLocalsSpec(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLocalsSpec) {
            return visitor.visitLocalsSpec(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class RuleActionContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public AT(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.AT, 0)!;
    }
    public identifier(): IdentifierContext {
        return this.getRuleContext(0, IdentifierContext)!;
    }
    public actionBlock(): ActionBlockContext {
        return this.getRuleContext(0, ActionBlockContext)!;
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_ruleAction;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterRuleAction) {
             listener.enterRuleAction(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitRuleAction) {
             listener.exitRuleAction(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitRuleAction) {
            return visitor.visitRuleAction(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class RuleModifiersContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public ruleModifier(): RuleModifierContext[];
    public ruleModifier(i: number): RuleModifierContext | null;
    public ruleModifier(i?: number): RuleModifierContext[] | RuleModifierContext | null {
        if (i === undefined) {
            return this.getRuleContexts(RuleModifierContext);
        }

        return this.getRuleContext(i, RuleModifierContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_ruleModifiers;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterRuleModifiers) {
             listener.enterRuleModifiers(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitRuleModifiers) {
             listener.exitRuleModifiers(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitRuleModifiers) {
            return visitor.visitRuleModifiers(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class RuleModifierContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public PUBLIC(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.PUBLIC, 0);
    }
    public PRIVATE(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.PRIVATE, 0);
    }
    public PROTECTED(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.PROTECTED, 0);
    }
    public FRAGMENT(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.FRAGMENT, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_ruleModifier;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterRuleModifier) {
             listener.enterRuleModifier(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitRuleModifier) {
             listener.exitRuleModifier(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitRuleModifier) {
            return visitor.visitRuleModifier(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class RuleBlockContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public ruleAltList(): RuleAltListContext {
        return this.getRuleContext(0, RuleAltListContext)!;
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_ruleBlock;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterRuleBlock) {
             listener.enterRuleBlock(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitRuleBlock) {
             listener.exitRuleBlock(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitRuleBlock) {
            return visitor.visitRuleBlock(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class RuleAltListContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public labeledAlt(): LabeledAltContext[];
    public labeledAlt(i: number): LabeledAltContext | null;
    public labeledAlt(i?: number): LabeledAltContext[] | LabeledAltContext | null {
        if (i === undefined) {
            return this.getRuleContexts(LabeledAltContext);
        }

        return this.getRuleContext(i, LabeledAltContext);
    }
    public OR(): antlr.TerminalNode[];
    public OR(i: number): antlr.TerminalNode | null;
    public OR(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.OR);
    	} else {
    		return this.getToken(ANTLRv4Parser.OR, i);
    	}
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_ruleAltList;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterRuleAltList) {
             listener.enterRuleAltList(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitRuleAltList) {
             listener.exitRuleAltList(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitRuleAltList) {
            return visitor.visitRuleAltList(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LabeledAltContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public alternative(): AlternativeContext {
        return this.getRuleContext(0, AlternativeContext)!;
    }
    public POUND(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.POUND, 0);
    }
    public identifier(): IdentifierContext | null {
        return this.getRuleContext(0, IdentifierContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_labeledAlt;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLabeledAlt) {
             listener.enterLabeledAlt(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLabeledAlt) {
             listener.exitLabeledAlt(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLabeledAlt) {
            return visitor.visitLabeledAlt(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LexerRuleSpecContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public TOKEN_REF(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.TOKEN_REF, 0)!;
    }
    public COLON(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.COLON, 0)!;
    }
    public lexerRuleBlock(): LexerRuleBlockContext {
        return this.getRuleContext(0, LexerRuleBlockContext)!;
    }
    public SEMI(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.SEMI, 0)!;
    }
    public FRAGMENT(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.FRAGMENT, 0);
    }
    public optionsSpec(): OptionsSpecContext | null {
        return this.getRuleContext(0, OptionsSpecContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_lexerRuleSpec;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLexerRuleSpec) {
             listener.enterLexerRuleSpec(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLexerRuleSpec) {
             listener.exitLexerRuleSpec(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLexerRuleSpec) {
            return visitor.visitLexerRuleSpec(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LexerRuleBlockContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public lexerAltList(): LexerAltListContext {
        return this.getRuleContext(0, LexerAltListContext)!;
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_lexerRuleBlock;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLexerRuleBlock) {
             listener.enterLexerRuleBlock(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLexerRuleBlock) {
             listener.exitLexerRuleBlock(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLexerRuleBlock) {
            return visitor.visitLexerRuleBlock(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LexerAltListContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public lexerAlt(): LexerAltContext[];
    public lexerAlt(i: number): LexerAltContext | null;
    public lexerAlt(i?: number): LexerAltContext[] | LexerAltContext | null {
        if (i === undefined) {
            return this.getRuleContexts(LexerAltContext);
        }

        return this.getRuleContext(i, LexerAltContext);
    }
    public OR(): antlr.TerminalNode[];
    public OR(i: number): antlr.TerminalNode | null;
    public OR(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.OR);
    	} else {
    		return this.getToken(ANTLRv4Parser.OR, i);
    	}
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_lexerAltList;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLexerAltList) {
             listener.enterLexerAltList(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLexerAltList) {
             listener.exitLexerAltList(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLexerAltList) {
            return visitor.visitLexerAltList(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LexerAltContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public lexerElements(): LexerElementsContext | null {
        return this.getRuleContext(0, LexerElementsContext);
    }
    public lexerCommands(): LexerCommandsContext | null {
        return this.getRuleContext(0, LexerCommandsContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_lexerAlt;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLexerAlt) {
             listener.enterLexerAlt(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLexerAlt) {
             listener.exitLexerAlt(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLexerAlt) {
            return visitor.visitLexerAlt(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LexerElementsContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public lexerElement(): LexerElementContext[];
    public lexerElement(i: number): LexerElementContext | null;
    public lexerElement(i?: number): LexerElementContext[] | LexerElementContext | null {
        if (i === undefined) {
            return this.getRuleContexts(LexerElementContext);
        }

        return this.getRuleContext(i, LexerElementContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_lexerElements;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLexerElements) {
             listener.enterLexerElements(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLexerElements) {
             listener.exitLexerElements(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLexerElements) {
            return visitor.visitLexerElements(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LexerElementContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public lexerAtom(): LexerAtomContext | null {
        return this.getRuleContext(0, LexerAtomContext);
    }
    public ebnfSuffix(): EbnfSuffixContext | null {
        return this.getRuleContext(0, EbnfSuffixContext);
    }
    public lexerBlock(): LexerBlockContext | null {
        return this.getRuleContext(0, LexerBlockContext);
    }
    public actionBlock(): ActionBlockContext | null {
        return this.getRuleContext(0, ActionBlockContext);
    }
    public QUESTION(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.QUESTION, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_lexerElement;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLexerElement) {
             listener.enterLexerElement(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLexerElement) {
             listener.exitLexerElement(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLexerElement) {
            return visitor.visitLexerElement(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LexerBlockContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public LPAREN(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.LPAREN, 0)!;
    }
    public lexerAltList(): LexerAltListContext {
        return this.getRuleContext(0, LexerAltListContext)!;
    }
    public RPAREN(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.RPAREN, 0)!;
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_lexerBlock;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLexerBlock) {
             listener.enterLexerBlock(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLexerBlock) {
             listener.exitLexerBlock(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLexerBlock) {
            return visitor.visitLexerBlock(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LexerCommandsContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public RARROW(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.RARROW, 0)!;
    }
    public lexerCommand(): LexerCommandContext[];
    public lexerCommand(i: number): LexerCommandContext | null;
    public lexerCommand(i?: number): LexerCommandContext[] | LexerCommandContext | null {
        if (i === undefined) {
            return this.getRuleContexts(LexerCommandContext);
        }

        return this.getRuleContext(i, LexerCommandContext);
    }
    public COMMA(): antlr.TerminalNode[];
    public COMMA(i: number): antlr.TerminalNode | null;
    public COMMA(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.COMMA);
    	} else {
    		return this.getToken(ANTLRv4Parser.COMMA, i);
    	}
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_lexerCommands;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLexerCommands) {
             listener.enterLexerCommands(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLexerCommands) {
             listener.exitLexerCommands(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLexerCommands) {
            return visitor.visitLexerCommands(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LexerCommandContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public lexerCommandName(): LexerCommandNameContext {
        return this.getRuleContext(0, LexerCommandNameContext)!;
    }
    public LPAREN(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.LPAREN, 0);
    }
    public lexerCommandExpr(): LexerCommandExprContext | null {
        return this.getRuleContext(0, LexerCommandExprContext);
    }
    public RPAREN(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.RPAREN, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_lexerCommand;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLexerCommand) {
             listener.enterLexerCommand(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLexerCommand) {
             listener.exitLexerCommand(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLexerCommand) {
            return visitor.visitLexerCommand(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LexerCommandNameContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public identifier(): IdentifierContext | null {
        return this.getRuleContext(0, IdentifierContext);
    }
    public MODE(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.MODE, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_lexerCommandName;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLexerCommandName) {
             listener.enterLexerCommandName(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLexerCommandName) {
             listener.exitLexerCommandName(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLexerCommandName) {
            return visitor.visitLexerCommandName(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LexerCommandExprContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public identifier(): IdentifierContext | null {
        return this.getRuleContext(0, IdentifierContext);
    }
    public INT(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.INT, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_lexerCommandExpr;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLexerCommandExpr) {
             listener.enterLexerCommandExpr(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLexerCommandExpr) {
             listener.exitLexerCommandExpr(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLexerCommandExpr) {
            return visitor.visitLexerCommandExpr(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class AltListContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public alternative(): AlternativeContext[];
    public alternative(i: number): AlternativeContext | null;
    public alternative(i?: number): AlternativeContext[] | AlternativeContext | null {
        if (i === undefined) {
            return this.getRuleContexts(AlternativeContext);
        }

        return this.getRuleContext(i, AlternativeContext);
    }
    public OR(): antlr.TerminalNode[];
    public OR(i: number): antlr.TerminalNode | null;
    public OR(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.OR);
    	} else {
    		return this.getToken(ANTLRv4Parser.OR, i);
    	}
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_altList;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterAltList) {
             listener.enterAltList(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitAltList) {
             listener.exitAltList(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitAltList) {
            return visitor.visitAltList(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class AlternativeContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public elementOptions(): ElementOptionsContext | null {
        return this.getRuleContext(0, ElementOptionsContext);
    }
    public element(): ElementContext[];
    public element(i: number): ElementContext | null;
    public element(i?: number): ElementContext[] | ElementContext | null {
        if (i === undefined) {
            return this.getRuleContexts(ElementContext);
        }

        return this.getRuleContext(i, ElementContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_alternative;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterAlternative) {
             listener.enterAlternative(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitAlternative) {
             listener.exitAlternative(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitAlternative) {
            return visitor.visitAlternative(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class ElementContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public labeledElement(): LabeledElementContext | null {
        return this.getRuleContext(0, LabeledElementContext);
    }
    public ebnfSuffix(): EbnfSuffixContext | null {
        return this.getRuleContext(0, EbnfSuffixContext);
    }
    public atom(): AtomContext | null {
        return this.getRuleContext(0, AtomContext);
    }
    public ebnf(): EbnfContext | null {
        return this.getRuleContext(0, EbnfContext);
    }
    public actionBlock(): ActionBlockContext | null {
        return this.getRuleContext(0, ActionBlockContext);
    }
    public QUESTION(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.QUESTION, 0);
    }
    public predicateOptions(): PredicateOptionsContext | null {
        return this.getRuleContext(0, PredicateOptionsContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_element;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterElement) {
             listener.enterElement(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitElement) {
             listener.exitElement(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitElement) {
            return visitor.visitElement(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class PredicateOptionsContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public LT(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.LT, 0)!;
    }
    public predicateOption(): PredicateOptionContext[];
    public predicateOption(i: number): PredicateOptionContext | null;
    public predicateOption(i?: number): PredicateOptionContext[] | PredicateOptionContext | null {
        if (i === undefined) {
            return this.getRuleContexts(PredicateOptionContext);
        }

        return this.getRuleContext(i, PredicateOptionContext);
    }
    public GT(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.GT, 0)!;
    }
    public COMMA(): antlr.TerminalNode[];
    public COMMA(i: number): antlr.TerminalNode | null;
    public COMMA(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.COMMA);
    	} else {
    		return this.getToken(ANTLRv4Parser.COMMA, i);
    	}
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_predicateOptions;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterPredicateOptions) {
             listener.enterPredicateOptions(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitPredicateOptions) {
             listener.exitPredicateOptions(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitPredicateOptions) {
            return visitor.visitPredicateOptions(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class PredicateOptionContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public elementOption(): ElementOptionContext | null {
        return this.getRuleContext(0, ElementOptionContext);
    }
    public identifier(): IdentifierContext | null {
        return this.getRuleContext(0, IdentifierContext);
    }
    public ASSIGN(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.ASSIGN, 0);
    }
    public actionBlock(): ActionBlockContext | null {
        return this.getRuleContext(0, ActionBlockContext);
    }
    public INT(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.INT, 0);
    }
    public STRING_LITERAL(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.STRING_LITERAL, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_predicateOption;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterPredicateOption) {
             listener.enterPredicateOption(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitPredicateOption) {
             listener.exitPredicateOption(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitPredicateOption) {
            return visitor.visitPredicateOption(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LabeledElementContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public identifier(): IdentifierContext {
        return this.getRuleContext(0, IdentifierContext)!;
    }
    public ASSIGN(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.ASSIGN, 0);
    }
    public PLUS_ASSIGN(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.PLUS_ASSIGN, 0);
    }
    public atom(): AtomContext | null {
        return this.getRuleContext(0, AtomContext);
    }
    public block(): BlockContext | null {
        return this.getRuleContext(0, BlockContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_labeledElement;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLabeledElement) {
             listener.enterLabeledElement(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLabeledElement) {
             listener.exitLabeledElement(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLabeledElement) {
            return visitor.visitLabeledElement(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class EbnfContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public block(): BlockContext {
        return this.getRuleContext(0, BlockContext)!;
    }
    public blockSuffix(): BlockSuffixContext | null {
        return this.getRuleContext(0, BlockSuffixContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_ebnf;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterEbnf) {
             listener.enterEbnf(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitEbnf) {
             listener.exitEbnf(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitEbnf) {
            return visitor.visitEbnf(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class BlockSuffixContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public ebnfSuffix(): EbnfSuffixContext {
        return this.getRuleContext(0, EbnfSuffixContext)!;
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_blockSuffix;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterBlockSuffix) {
             listener.enterBlockSuffix(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitBlockSuffix) {
             listener.exitBlockSuffix(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitBlockSuffix) {
            return visitor.visitBlockSuffix(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class EbnfSuffixContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public QUESTION(): antlr.TerminalNode[];
    public QUESTION(i: number): antlr.TerminalNode | null;
    public QUESTION(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.QUESTION);
    	} else {
    		return this.getToken(ANTLRv4Parser.QUESTION, i);
    	}
    }
    public STAR(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.STAR, 0);
    }
    public PLUS(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.PLUS, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_ebnfSuffix;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterEbnfSuffix) {
             listener.enterEbnfSuffix(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitEbnfSuffix) {
             listener.exitEbnfSuffix(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitEbnfSuffix) {
            return visitor.visitEbnfSuffix(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class LexerAtomContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public characterRange(): CharacterRangeContext | null {
        return this.getRuleContext(0, CharacterRangeContext);
    }
    public terminalDef(): TerminalDefContext | null {
        return this.getRuleContext(0, TerminalDefContext);
    }
    public notSet(): NotSetContext | null {
        return this.getRuleContext(0, NotSetContext);
    }
    public LEXER_CHAR_SET(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.LEXER_CHAR_SET, 0);
    }
    public wildcard(): WildcardContext | null {
        return this.getRuleContext(0, WildcardContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_lexerAtom;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterLexerAtom) {
             listener.enterLexerAtom(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitLexerAtom) {
             listener.exitLexerAtom(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitLexerAtom) {
            return visitor.visitLexerAtom(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class AtomContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public terminalDef(): TerminalDefContext | null {
        return this.getRuleContext(0, TerminalDefContext);
    }
    public ruleref(): RulerefContext | null {
        return this.getRuleContext(0, RulerefContext);
    }
    public notSet(): NotSetContext | null {
        return this.getRuleContext(0, NotSetContext);
    }
    public wildcard(): WildcardContext | null {
        return this.getRuleContext(0, WildcardContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_atom;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterAtom) {
             listener.enterAtom(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitAtom) {
             listener.exitAtom(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitAtom) {
            return visitor.visitAtom(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class WildcardContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public DOT(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.DOT, 0)!;
    }
    public elementOptions(): ElementOptionsContext | null {
        return this.getRuleContext(0, ElementOptionsContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_wildcard;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterWildcard) {
             listener.enterWildcard(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitWildcard) {
             listener.exitWildcard(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitWildcard) {
            return visitor.visitWildcard(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class NotSetContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public NOT(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.NOT, 0)!;
    }
    public setElement(): SetElementContext | null {
        return this.getRuleContext(0, SetElementContext);
    }
    public blockSet(): BlockSetContext | null {
        return this.getRuleContext(0, BlockSetContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_notSet;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterNotSet) {
             listener.enterNotSet(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitNotSet) {
             listener.exitNotSet(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitNotSet) {
            return visitor.visitNotSet(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class BlockSetContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public LPAREN(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.LPAREN, 0)!;
    }
    public setElement(): SetElementContext[];
    public setElement(i: number): SetElementContext | null;
    public setElement(i?: number): SetElementContext[] | SetElementContext | null {
        if (i === undefined) {
            return this.getRuleContexts(SetElementContext);
        }

        return this.getRuleContext(i, SetElementContext);
    }
    public RPAREN(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.RPAREN, 0)!;
    }
    public OR(): antlr.TerminalNode[];
    public OR(i: number): antlr.TerminalNode | null;
    public OR(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.OR);
    	} else {
    		return this.getToken(ANTLRv4Parser.OR, i);
    	}
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_blockSet;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterBlockSet) {
             listener.enterBlockSet(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitBlockSet) {
             listener.exitBlockSet(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitBlockSet) {
            return visitor.visitBlockSet(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class SetElementContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public TOKEN_REF(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.TOKEN_REF, 0);
    }
    public elementOptions(): ElementOptionsContext | null {
        return this.getRuleContext(0, ElementOptionsContext);
    }
    public STRING_LITERAL(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.STRING_LITERAL, 0);
    }
    public characterRange(): CharacterRangeContext | null {
        return this.getRuleContext(0, CharacterRangeContext);
    }
    public LEXER_CHAR_SET(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.LEXER_CHAR_SET, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_setElement;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterSetElement) {
             listener.enterSetElement(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitSetElement) {
             listener.exitSetElement(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitSetElement) {
            return visitor.visitSetElement(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class BlockContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public LPAREN(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.LPAREN, 0)!;
    }
    public altList(): AltListContext {
        return this.getRuleContext(0, AltListContext)!;
    }
    public RPAREN(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.RPAREN, 0)!;
    }
    public COLON(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.COLON, 0);
    }
    public optionsSpec(): OptionsSpecContext | null {
        return this.getRuleContext(0, OptionsSpecContext);
    }
    public ruleAction(): RuleActionContext[];
    public ruleAction(i: number): RuleActionContext | null;
    public ruleAction(i?: number): RuleActionContext[] | RuleActionContext | null {
        if (i === undefined) {
            return this.getRuleContexts(RuleActionContext);
        }

        return this.getRuleContext(i, RuleActionContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_block;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterBlock) {
             listener.enterBlock(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitBlock) {
             listener.exitBlock(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitBlock) {
            return visitor.visitBlock(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class RulerefContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public RULE_REF(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.RULE_REF, 0)!;
    }
    public argActionBlock(): ArgActionBlockContext | null {
        return this.getRuleContext(0, ArgActionBlockContext);
    }
    public elementOptions(): ElementOptionsContext | null {
        return this.getRuleContext(0, ElementOptionsContext);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_ruleref;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterRuleref) {
             listener.enterRuleref(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitRuleref) {
             listener.exitRuleref(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitRuleref) {
            return visitor.visitRuleref(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class CharacterRangeContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public STRING_LITERAL(): antlr.TerminalNode[];
    public STRING_LITERAL(i: number): antlr.TerminalNode | null;
    public STRING_LITERAL(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.STRING_LITERAL);
    	} else {
    		return this.getToken(ANTLRv4Parser.STRING_LITERAL, i);
    	}
    }
    public RANGE(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.RANGE, 0)!;
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_characterRange;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterCharacterRange) {
             listener.enterCharacterRange(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitCharacterRange) {
             listener.exitCharacterRange(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitCharacterRange) {
            return visitor.visitCharacterRange(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class TerminalDefContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public TOKEN_REF(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.TOKEN_REF, 0);
    }
    public elementOptions(): ElementOptionsContext | null {
        return this.getRuleContext(0, ElementOptionsContext);
    }
    public STRING_LITERAL(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.STRING_LITERAL, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_terminalDef;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterTerminalDef) {
             listener.enterTerminalDef(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitTerminalDef) {
             listener.exitTerminalDef(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitTerminalDef) {
            return visitor.visitTerminalDef(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class ElementOptionsContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public LT(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.LT, 0)!;
    }
    public elementOption(): ElementOptionContext[];
    public elementOption(i: number): ElementOptionContext | null;
    public elementOption(i?: number): ElementOptionContext[] | ElementOptionContext | null {
        if (i === undefined) {
            return this.getRuleContexts(ElementOptionContext);
        }

        return this.getRuleContext(i, ElementOptionContext);
    }
    public GT(): antlr.TerminalNode {
        return this.getToken(ANTLRv4Parser.GT, 0)!;
    }
    public COMMA(): antlr.TerminalNode[];
    public COMMA(i: number): antlr.TerminalNode | null;
    public COMMA(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.COMMA);
    	} else {
    		return this.getToken(ANTLRv4Parser.COMMA, i);
    	}
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_elementOptions;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterElementOptions) {
             listener.enterElementOptions(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitElementOptions) {
             listener.exitElementOptions(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitElementOptions) {
            return visitor.visitElementOptions(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class ElementOptionContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public qualifiedIdentifier(): QualifiedIdentifierContext | null {
        return this.getRuleContext(0, QualifiedIdentifierContext);
    }
    public identifier(): IdentifierContext | null {
        return this.getRuleContext(0, IdentifierContext);
    }
    public ASSIGN(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.ASSIGN, 0);
    }
    public STRING_LITERAL(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.STRING_LITERAL, 0);
    }
    public INT(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.INT, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_elementOption;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterElementOption) {
             listener.enterElementOption(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitElementOption) {
             listener.exitElementOption(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitElementOption) {
            return visitor.visitElementOption(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class IdentifierContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public RULE_REF(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.RULE_REF, 0);
    }
    public TOKEN_REF(): antlr.TerminalNode | null {
        return this.getToken(ANTLRv4Parser.TOKEN_REF, 0);
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_identifier;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterIdentifier) {
             listener.enterIdentifier(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitIdentifier) {
             listener.exitIdentifier(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitIdentifier) {
            return visitor.visitIdentifier(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}


export class QualifiedIdentifierContext extends antlr.ParserRuleContext {
    public constructor(parent: antlr.ParserRuleContext | null, invokingState: number) {
        super(parent, invokingState);
    }
    public identifier(): IdentifierContext[];
    public identifier(i: number): IdentifierContext | null;
    public identifier(i?: number): IdentifierContext[] | IdentifierContext | null {
        if (i === undefined) {
            return this.getRuleContexts(IdentifierContext);
        }

        return this.getRuleContext(i, IdentifierContext);
    }
    public DOT(): antlr.TerminalNode[];
    public DOT(i: number): antlr.TerminalNode | null;
    public DOT(i?: number): antlr.TerminalNode | null | antlr.TerminalNode[] {
    	if (i === undefined) {
    		return this.getTokens(ANTLRv4Parser.DOT);
    	} else {
    		return this.getToken(ANTLRv4Parser.DOT, i);
    	}
    }
    public override get ruleIndex(): number {
        return ANTLRv4Parser.RULE_qualifiedIdentifier;
    }
    public override enterRule(listener: ANTLRv4ParserListener): void {
        if(listener.enterQualifiedIdentifier) {
             listener.enterQualifiedIdentifier(this);
        }
    }
    public override exitRule(listener: ANTLRv4ParserListener): void {
        if(listener.exitQualifiedIdentifier) {
             listener.exitQualifiedIdentifier(this);
        }
    }
    public override accept<Result>(visitor: ANTLRv4ParserVisitor<Result>): Result | null {
        if (visitor.visitQualifiedIdentifier) {
            return visitor.visitQualifiedIdentifier(this);
        } else {
            return visitor.visitChildren(this);
        }
    }
}
