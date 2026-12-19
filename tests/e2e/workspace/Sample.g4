grammar Sample;

start: expression EOF;

expression
    : expression PLUS expression
    | NUMBER
    | ID
    ;

ID: [a-zA-Z_] [a-zA-Z0-9_]*;
NUMBER: [0-9]+;
PLUS: '+';
WS: [ \t\r\n]+ -> skip;
