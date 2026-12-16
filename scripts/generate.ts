/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { Tool } from "@antlr-ng/antlr-ng";
import type { IToolConfiguration } from "@antlr-ng/antlr-ng";

import config from "../antlr-ng.config.mjs";
import { AntlrNgFileSystem } from "../src/backend/AntlrNgFileSystem.js";

// The antlr-ng CLI resolves grammar paths before generating code, which puts absolute local paths into the
// checked-in parser headers. Running the configuration through the API keeps relative paths in the generated files.
const tool = new Tool(new AntlrNgFileSystem());
const success = tool.generate(config as IToolConfiguration);

if (!success) {
    process.exitCode = 1;
}
