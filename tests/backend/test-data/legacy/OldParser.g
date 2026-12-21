header {
package old;
}

options {
    language = Java;
}

class OldParser extends Parser;
options {
    k = 2;
    buildAST = true;
}

tokens {
    IF = "if";
}

{ int counter = 0; }

expr returns [int value]
    : a=ID { value = 1; } ( PLUS^ expr )?
    | {counter > 0}? INT
    ;

class OldLexer extends Lexer;
options {
    caseSensitive = false;
    k = 2;
}

IF : "if" ;
ID : ( "a".."z" | "A".."Z" | "_" )+ ;
PLUS : "+" ;
INT : ( "0".."9" )+ ;
WS : ( " " | "\t" | "\r" | "\n" )+ { $setType(Token.SKIP); } ;
