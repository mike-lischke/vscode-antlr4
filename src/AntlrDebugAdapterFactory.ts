/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as net from "net";

import {
    DebugAdapterDescriptor, DebugAdapterDescriptorFactory, DebugAdapterServer, DebugSession, ProviderResult,
} from "vscode";

import type { IDebugService } from "./backend/DebugService.js";
import type { IAntlrLanguageService } from "./language-service/api/index.js";
import { AntlrDebugAdapter } from "./frontend/AntlrDebugAdapter.js";
import { ParseTreeProvider } from "./frontend/webviews/ParseTreeProvider.js";
import { DebugInputProvider } from "./frontend/webviews/DebugInputProvider.js";

/**
 * Creates a debug adapter server for each ANTLR debug session.
 */
export class AntlrDebugAdapterFactory implements DebugAdapterDescriptorFactory {
    public constructor(private debugService: IDebugService, private languageService: IAntlrLanguageService,
        private parseTreeProvider: ParseTreeProvider, private inputProvider: DebugInputProvider) { }

    public createDebugAdapterDescriptor(session: DebugSession): ProviderResult<DebugAdapterDescriptor> {
        return new Promise<DebugAdapterDescriptor>((resolve, reject) => {
            const server = net.createServer((socket) => {
                server.close();

                const debugSession = new AntlrDebugAdapter(session.workspaceFolder, this.debugService,
                    this.languageService, this.inputProvider, [this.parseTreeProvider], session.id);
                debugSession.setRunAsServer(true);
                debugSession.start(socket, socket);
            });

            server.once("error", reject);
            server.listen(0, "127.0.0.1", () => {
                const address = server.address();
                if (address && typeof address === "object") {
                    resolve(new DebugAdapterServer(address.port, "127.0.0.1"));
                } else {
                    server.close();
                    reject(new Error("Could not determine the ANTLR debug adapter port."));
                }
            });
        });
    }
}
