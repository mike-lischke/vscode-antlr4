grammar stepping2;

start
    : calc EOF
    ;

calc
    : calc PLUS term
    | calc STAR term
    | term
    ;

term
    : NUMBER
    ;

emptyAlts
    : alpha
    | beta
    |
    ;

separateColon
    :
    alpha
    | beta
    ;

alpha: A;
beta: B;

wildcardSet
    : . ~A
    ;

optionalBlock
    : alpha (beta alpha)? beta
    ;

optionalStar
    : alpha (beta alpha)* beta
    ;

PLUS: '+';
STAR: '*';
A: 'a';
B: 'b';
NUMBER: [0-9]+;
WS: [ \t\r\n]+ -> skip;
