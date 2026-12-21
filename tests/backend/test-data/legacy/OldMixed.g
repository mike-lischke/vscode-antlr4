lexer grammar OldMixed;

options {
    caseInsensitive = true;
}

LOWER : letter+ ;
fragment letter : 'a'..'z' ;
KEYWORD : 'abc' ;
BROKEN : 'a\u0042c' ;
DOUBLE : "double" ;
