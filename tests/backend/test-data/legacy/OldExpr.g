/** Old expression grammar used for the v2/v3 conversion fixtures. */
grammar OldExpr;

options {
    language = Java;
    output = AST;
    ASTLabelType = CommonTree;
    k = 2;
    backtrack = true;
}

scope Symbols {
    types;
    names;
}

tokens {
    ASSIGN;
    PLUS = "+";
}

import Common;

@header {
package old;
}

@members {
int counter = 0;
}

@lexer::members {
int lexerCounter = 0;
}

@parser::rulecatch {
    catch (RecognitionException e) {
        reportError(e);
    }
}

expr returns [int value]
    options {
        k = 3;
    }
    @init {
        $value = 0;
    }
    : left=term ( PLUS^ right=term )* -> ^(PLUS $left $right)
    ;

// Term rule with a dynamic scope and a predicate.
term
    scope Symbols;
    : {counter > 0}? INT
    | (INT)=> INT
    | '(' expr ')'
    ;

fragment DIGIT : '0'..'9' ;
INT : DIGIT+ ;
ID : ( 'a'..'z' | 'A'..'Z' | '_' )+ ;
WS : ( ' ' | '\t' | '\r' | '\n' )+ { $channel = HIDDEN; } ;
