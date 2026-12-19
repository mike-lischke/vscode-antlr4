/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { ExtensionContext } from "vscode";
import { ExtensionHost } from "./ExtensionHost.js";
import { WebviewProvider } from "./frontend/webviews/WebviewProvider.js";
import { LocalAntlrLanguageService } from "./language-service/LocalAntlrLanguageService.js";

// eslint-disable-next-line @typescript-eslint/no-unused-vars
let extensionHost: ExtensionHost;

/**
 * Entry function for the extension. Called when the extension is activated.
 *
 * @param context The extension context from vscode.
 */
export const activate = (context: ExtensionContext): void => {
    extensionHost = new ExtensionHost(context);

    LocalAntlrLanguageService.initialize();
};

/**
 * Called by VS Code when the extension host shuts down. Keeps the remembered webviews when panels are disposed
 * during shutdown.
 */
export const deactivate = (): void => {
    WebviewProvider.beginShutdown();
};
