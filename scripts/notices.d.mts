// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

export type Package = { name: string; version: string; licence: string; link: string; texts: string[] };
export function npmPackages(folders: string[]): Package[];
export function rustCrates(): Package[];
export function noticesText(packages: Package[]): string;
