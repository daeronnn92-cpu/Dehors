// Refait src/data/licences.json : les logiciels libres vraiment présents dans l'app iPhone (écran « Logiciels libres »).
// À relancer après avoir ajouté, retiré ou mis à jour un module, depuis le dossier app : node scripts/licences.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Les morceaux natifs, déjà compilés dans l'app : leur licence n'est pas dans node_modules. Lue dans leurs dépôts ou leurs
// fichiers le 27/12/2026. Boost dispense les programmes compilés de recopier sa licence.
const NATIVE = [
  ["Hermes, Yoga", "MIT", "Copyright (c) Meta Platforms, Inc. and affiliates."],
  ["Folly", "Apache-2.0", "Copyright (c) Meta Platforms, Inc. and affiliates."],
  ["SocketRocket", "BSD-3-Clause", "Copyright 2012 Square Inc. Portions Copyright (c) 2016-present, Facebook, Inc."],
  ["glog", "BSD-3-Clause", "Copyright (c) 2003, Google Inc."],
  ["double-conversion", "BSD-3-Clause", "Copyright 2010 the V8 project authors"],
  ["fmt", "MIT", "Copyright (c) 2012 - present, Victor Zverovich"],
  ["fast_float", "MIT", "Copyright (c) 2021 The fast_float authors"],
  ["Boost", "BSL-1.0", "Copyright Beman Dawes, Daryle Walker and the Boost contributors"],
  ["SDWebImage", "MIT", "Copyright (c) 2009-2020 Olivier Poitrey rs@dailymotion.com"],
  ["SDWebImageWebPCoder", "MIT", "Copyright (c) 2018 Bogdan Poplauschi"],
  ["SDWebImageAVIFCoder", "MIT", "Copyright (c) 2019 lizhuoli1126@126.com"],
  ["SDWebImageSVGCoder", "MIT", "Copyright (c) 2018 lizhuoli1126@126.com"],
  ["libwebp", "BSD-3-Clause", "Copyright (c) 2010, Google Inc."],
  ["libavif", "BSD-2-Clause", "Copyright 2019 Joe Drago"],
  ["dav1d", "BSD-2-Clause", "Copyright © 2018-2025, VideoLAN and dav1d authors"],
  // Pas des modules : une police, et des formules recopiées dans core/src/checkin.ts
  ["Onest", "OFL-1.1", "Copyright 2021 The Onest Project Authors (https://github.com/googlefonts/onest)"],
  ["SunCalc", "BSD-2-Clause", "Copyright (c) 2026, Volodymyr Agafonkin"],
];
// Des modules publiés sans fichier de licence : celle de leur projet
const OWNER = (n, j) => /^@react-native\/|^metro/.test(n) ? "Copyright (c) Meta Platforms, Inc. and affiliates."
  : /^expo/.test(n) ? "Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)" : "Copyright (c) " + String(j.author?.name || j.author || n).replace(/ *[<(].*/, "");

// L'app construite une fois : sa carte des sources dit quels modules y sont
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dehors-licences-"));
execFileSync("npx", ["expo", "export:embed", "--platform", "ios", "--dev", "false", "--entry-file", "index.js", "--bundle-output", tmp + "/b.js", "--sourcemap-output", tmp + "/b.map", "--assets-dest", tmp], { stdio: "ignore" });
const map = JSON.parse(fs.readFileSync(tmp + "/b.map", "utf8"));
fs.rmSync(tmp, { recursive: true });
const sources = map.sources || map.sections.flatMap((s) => s.map.sources);
const dirs = new Set(sources.map((s) => /^\/?(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(s)?.[1]).filter(Boolean));

const libs = new Map();
const add = (names, licence, by) => {
  const who = by.replace(/copyright\s*(\(c\)|©)?\s*/gi, "© ").replace(/\s*[<(][^<>()]*(@|\.com|\.org)[^<>()]*[>)]|\s*all rights reserved\.?/gi, "").replace(/\s+/g, " ").replace(/[\s,]+$/, "").trim();
  const k = licence + "|" + who.replace(/\.$/, "").toLowerCase();
  const g = libs.get(k) || { l: licence, by: who, n: [] };
  g.n.push(...names);
  libs.set(k, g);
};
for (const d of dirs) {
  const j = JSON.parse(fs.readFileSync(d + "/package.json", "utf8")), f = fs.readdirSync(d).find((x) => /^licen[cs]e(\.md|\.txt)?$/i.test(x));
  const text = f ? fs.readFileSync(d + "/" + f, "utf8") : "", by = text.match(/^\W*copyright\b.*$/gim)?.filter((x) => !/^copyright holders/i.test(x.trim()))[0];
  const licence = String(j.license?.type || j.license || "").replace(" AND OFL-1.1", "");
  if (!["MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0"].includes(licence)) throw new Error("Licence à regarder : " + j.name + " (" + licence + ")");
  add([j.name], licence, by || OWNER(j.name, j));
}
NATIVE.forEach(([n, l, by]) => add(n.split(", "), l, by));

// Les textes des licences, une fois chacun, sans leurs retours à la ligne (le téléphone les remet où il faut)
const flow = (t) => t.replace(/\r|-{9,}/g, "").split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean).join("\n\n");
const read = (p, from) => { const t = fs.readFileSync("node_modules/" + p, "utf8"), i = t.indexOf(from); if (i < 0) throw new Error(p); return flow(t.slice(i)); };
const bsd3 = read("hyphenate-style-name/LICENSE", "Redistribution and use");
const texts = [
  ["MIT", read("expo/LICENSE", "Permission is hereby granted")],
  ["ISC", read("@ungap/structured-clone/LICENSE", "Permission to use")],
  ["BSD-2-Clause", bsd3.replace(/\n\n\* Neither the name[^]*?permission\./, "")],
  ["BSD-3-Clause", bsd3],
  ["Apache-2.0", read("@eslint/core/LICENSE", "Apache License")],
  ["OFL-1.1", read("@expo-google-fonts/onest/LICENSE_FONT", "SIL OPEN FONT LICENSE")],
].map(([l, t]) => ({ l, t }));
if (texts[2].t === bsd3) throw new Error("BSD-2-Clause");

const list = [...libs.values()].map((g) => ({ ...g, n: [...new Set(g.n)].sort((a, b) => a.localeCompare(b)) })).sort((a, b) => b.n.length - a.n.length || a.n[0].localeCompare(b.n[0]));
fs.writeFileSync("src/data/licences.json", JSON.stringify({ libs: list, texts }, null, 1) + "\n");
console.log(list.length + " auteurs, " + list.reduce((n, g) => n + g.n.length, 0) + " logiciels");
