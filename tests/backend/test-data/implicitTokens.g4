grammar implicitTokens;

start
    : '(' value ')'
    ;

value
    : ID
    ;

ID: [a-z]+;
WS: [ \t\r\n]+ -> skip;
