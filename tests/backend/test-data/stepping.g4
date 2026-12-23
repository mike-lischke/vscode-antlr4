grammar stepping;

start
    : {true}? selectItemList EOF
    ;

selectItemList
    : (selectItem | MULT_OPERATOR) (COMMA_SYMBOL selectItem)*
    ;

selectItem
    : expr selectAlias?
    ;

expr
    : boolPri (IS_SYMBOL boolPri)?
    | expr (AND_SYMBOL | OR_SYMBOL) expr
    ;

boolPri
    : identifier
    ;

selectAlias
    : AS_SYMBOL identifier
    ;

identifier
    : ID
    ;

COMMA_SYMBOL: ',';
MULT_OPERATOR: '*';
IS_SYMBOL: 'is';
AND_SYMBOL: 'and';
OR_SYMBOL: 'or';
AS_SYMBOL: 'as';
ID: [a-z]+;
WS: [ \t\r\n]+ -> skip;
