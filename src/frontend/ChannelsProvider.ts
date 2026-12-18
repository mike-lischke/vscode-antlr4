/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { TreeItemCollapsibleState } from "vscode";

import { AntlrTreeDataProvider } from "./AntlrTreeDataProvider.js";
import { ChannelEntry } from "./ChannelEntry.js";

export class ChannelsProvider extends AntlrTreeDataProvider<ChannelEntry> {

    public override async getChildren(element?: ChannelEntry): Promise<ChannelEntry[]> {
        if (!element && this.currentUri) {
            const grammarInfo = await this.service.getGrammarInfo(this.currentUri);
            const list: ChannelEntry[] = [];
            for (const channel of grammarInfo.channels) {
                if (!channel || channel === "null") {
                    continue;
                }
                list.push(new ChannelEntry(channel, TreeItemCollapsibleState.None, {
                    title: "<unused>",
                    command: "",
                    arguments: [],
                }));
            }

            return list;
        }

        return [];
    }
}
