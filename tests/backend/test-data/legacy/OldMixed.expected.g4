lexer grammar OldMixed;

LOWER
    : Letter+
    ;

fragment Letter
    : [a-z]
    ;

KEYWORD
    : [aA] [bB] [cC]
    ;

BROKEN
    : 'a\u0042c'
    ;

DOUBLE
    : [dD] [oO] [uU] [bB] [lL] [eE]
    ;
