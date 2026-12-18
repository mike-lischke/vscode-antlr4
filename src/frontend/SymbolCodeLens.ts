import { CodeLens, Range } from "vscode";
import type { ISymbolInfo } from "../language-service/api/index.js";

export class SymbolCodeLens extends CodeLens {
    public constructor(public symbol: ISymbolInfo, range: Range, public documentUri: string) {
        super(range);
    }
}
