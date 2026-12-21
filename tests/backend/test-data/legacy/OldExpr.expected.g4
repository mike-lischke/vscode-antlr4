/** Old expression grammar used for the v2/v3 conversion fixtures. */

grammar OldExpr;

/* TODO(antlr-ng): AST construction (output=AST/buildAST) is not supported; migrate tree building to Visitor/Listener or rule return values. */
/* TODO(antlr-ng): scope Symbols removed; use rule parameters or Visitor/Listener state. */

import Common;

tokens {
    ASSIGN
}

/* removed @rulecatch action; exception handling must be migrated to the target code */

@parser::header {
package old;
}

@parser::members {
int counter = 0;
}

@lexer::members {
int lexerCounter = 0;
}

expr returns [int value]
    @init {
        $value = 0;
    }
    : left=term (PLUS right=term)* /* removed rewrite: -> ^(PLUS $left $right) */
    ;

// Term rule with a dynamic scope and a predicate.
/* TODO(antlr-ng): rule scope Symbols removed; use rule parameters or return values. */
term
    : {counter > 0}? INT
    | /* removed syntactic predicate */ INT
    | '(' expr ')'
    ;

fragment DIGIT
    : [0-9]
    ;

INT
    : DIGIT+
    ;

ID
    : [a-zA-Z_]+
    ;

WS
    : [ \t\r\n]+ -> channel(HIDDEN)
    ;

PLUS : '+' ;
