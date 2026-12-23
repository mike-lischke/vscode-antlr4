grammar importedMain;

import importedBase;

start
    : alpha EOF
    ;

WS: [ \t\r\n]+ -> skip;
