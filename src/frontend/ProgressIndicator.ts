/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { StatusBarAlignment, StatusBarItem, window } from "vscode";

export class ProgressIndicator {
    private static progressChars = "⠁⠃⠅⡁⢁⠡⠑⠉⠁⠃⠇⡃⢃⠣⠓⠋⠃⠃⠇⡇⢇⠧⠗⠏⠇⠇⠇⡇⣇⡧⡗⡏⡇⡇⡇⡇⣇⣧⣗⣏⣇⣇⣇⣇⣇⣧⣷⣯⣧⣧⣧⣧⣧⣧⣷⣿⣿⣿⣿⣿⣿⣿⣿";

    private statusBarItem: StatusBarItem;
    private timer: ReturnType<typeof setInterval> | null = null;
    private progress = 0;

    public constructor() {
        this.statusBarItem = window.createStatusBarItem(StatusBarAlignment.Left, 0);
        this.statusBarItem.hide();
        this.statusBarItem.tooltip = "antlr-ng generating interpreter data";
    }

    public startAnimation(): void {
        if (this.timer) {
            clearInterval(this.timer);
        }

        this.statusBarItem.show();
        this.timer = setInterval(() => {
            const index = this.progress % ProgressIndicator.progressChars.length;
            this.statusBarItem.text = "antlr-ng " + ProgressIndicator.progressChars.charAt(index);
            this.progress++;
        }, 50);
    }

    public stopAnimation(): void {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
            this.statusBarItem.hide();
        }
    }
}
