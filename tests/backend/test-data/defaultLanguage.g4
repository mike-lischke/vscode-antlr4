grammar defaultLanguage;

start: ID;

ID: [a-z]+;
WS: [ \t\r\n]+ -> skip;
