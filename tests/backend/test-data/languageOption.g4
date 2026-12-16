grammar languageOption;

options {
	language = TypeScript;
}

start: ID;

ID: [a-z]+;
WS: [ \t\r\n]+ -> skip;
