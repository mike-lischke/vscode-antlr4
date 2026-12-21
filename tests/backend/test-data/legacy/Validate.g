grammar Validate;

start : ID ( PLUS ID )* ;

ID : LETTER+ ;
fragment LETTER : 'a'..'z' ;
PLUS : '+' ;
WS : ( ' ' | '\n' )+ { $channel = HIDDEN; } ;
