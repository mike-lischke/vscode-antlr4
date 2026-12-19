grammar Unformatted;
start: ID|NUMBER ;
ID:[a-z]+;
NUMBER:[0-9]+;
WS:[ \t\r\n]+ ->skip;
