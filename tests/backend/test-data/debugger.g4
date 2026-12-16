grammar debugger;

start
    : {isAllowed()}? value EOF
    ;

value
    : number
    | '(' value ')'
    ;

number
    : INT
    ;

INT: [0-9]+;
LPAREN: '(';
RPAREN: ')';
WS: [ \t\r\n]+ -> skip;
