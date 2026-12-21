grammar OldParser;

/* TODO(antlr-ng): AST construction (output=AST/buildAST) is not supported; migrate tree building to Visitor/Listener or rule return values. */

@parser::header {
package old;
}

@lexer::header {
package old;
}

@parser::members { int counter = 0; }

expr returns [int value]
    : a=ID { value = 1; } (PLUS expr)?
    | {counter > 0}? INT
    ;

IF
    : [iI] [fF]
    ;

ID
    : [a-zA-Z_]+
    ;

PLUS
    : '+'
    ;

INT
    : [0-9]+
    ;

WS
    : [ \t\r\n]+ -> skip
    ;
