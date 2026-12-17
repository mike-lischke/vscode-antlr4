import { CodeLens, Range } from "vscode";
import { ISymbolInfo } from "../types.js";

export class SymbolCodeLens extends CodeLens {
    public constructor(public symbol: ISymbolInfo, range: Range, public documentName: string) {
        super(range);
    }
}
