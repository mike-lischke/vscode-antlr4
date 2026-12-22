/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "node:fs";

import { InterpreterDataReader as Antlr4ngInterpreterDataReader } from "antlr4ng";
import type { IInterpreterData } from "antlr4ng";

export class InterpreterDataReader {

    public static parseFile(fileName: string): IInterpreterData {
        return Antlr4ngInterpreterDataReader.parseInterpreterData(fs.readFileSync(fileName, "utf8"));
    }
}
