/*
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *  http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

const fs = require("fs");
const path = require("path");

// Some published tarballs only declare an SPDX identifier. Keep the upstream
// terms for those exact versions here so upgrades require a fresh review.
const fallback = {
  "@patternfly/patternfly@5.4.2": ["MIT", "Copyright (c) 2019 Red Hat, Inc."],
  "antlr4@4.13.2": ["antlr4"],
  "combine-reducer@1.0.2": ["ISC", "Alex Ferreli"],
  "cookie-signature@1.0.7": ["MIT", "Copyright (c) 2012 LearnBoost <tj@learnboost.com>"],
  "dangerously-set-html-content@1.1.1": ["MIT", "© christo-pr"],
  "data-uri-to-buffer@4.0.1": ["MIT", "Copyright (c) 2014 Nathan Rajlich <nathan@tootallnate.net>"],
  "diff3@0.0.3": [
    "MIT",
    "Copyright (c) 2006, 2008 Tony Garnock-Jones <tonyg@lshift.net>\nCopyright (c) 2006, 2008 LShift Ltd. <query@lshift.net>",
  ],
  "native-promise-only@0.8.1": ["MIT", "(c) Kyle Simpson"],
  "react-svg-pan-zoom-loader@1.6.1": ["MIT", "nufaylr"],
  "schemes@1.4.0": ["MIT", "Copyright (c) 2015 Peter Müller <munter@fumle.dk>"],
  "victory-vendor@37.3.6": ["victory-vendor"],
};

function missingLicense(id) {
  const message = "KIE-MISSING-LICENSE: " + id;
  if (process.env.KIE_TOOLS_BUILD__strictBundleLicenses === "true") throw new Error(message);
  // Preserve the warning in prebuilt bundles so --skip-build can reject them at release time.
  console.warn(message);
  return message;
}

function readTerms(file, id) {
  const text = fs.existsSync(file) && fs.readFileSync(file, "utf8").trim();
  return text || missingLicense(id);
}

function packageTerms(dir, { name, version, license }) {
  // Workspace packages include unscoped VS Code extensions. Keep the MIT forks.
  if (path.dirname(dir) === path.resolve(__dirname, "..") && license !== "MIT") return;

  const id = name + "@" + version;
  const files = fs
    .readdirSync(dir)
    .filter(
      (file) =>
        /^(licen[cs]e(-mit)?|copying|notice|thirdpartynotices)(\.(md|txt))?$/i.test(file) &&
        fs.statSync(path.join(dir, file)).isFile()
    )
    .sort();
  const texts = files.map((file) => fs.readFileSync(path.join(dir, file), "utf8").trim());
  if (!files.some((file, i) => /^(licen[cs]e|copying)/i.test(file) && texts[i])) {
    if (license === "Apache-2.0") {
      texts.push("Apache License, Version 2.0 (see LICENSE)");
    } else if (fallback[id]) {
      const [file, credit] = fallback[id];
      if (credit) texts.push(credit);
      texts.push(readTerms(path.join(__dirname, "licenses", "LICENSE." + file), id));
    } else {
      texts.push(missingLicense(id));
    }
  }
  return [id, texts.join("\n\n")];
}

module.exports = class BundleLicensesPlugin {
  apply(compiler) {
    if (compiler.options.mode !== "production") return;
    const { Compilation, sources } = compiler.webpack;
    const name = "BundleLicensesPlugin";
    compiler.hooks.thisCompilation.tap(name, (compilation) => {
      // Run after Terser extracts comments, before zip-webpack-plugin packages Chrome.
      compilation.hooks.processAssets.tap({ name, stage: Compilation.PROCESS_ASSETS_STAGE_SUMMARIZE }, () => {
        const cache = new Map();
        function lookup(dir) {
          if (cache.has(dir)) return cache.get(dir);
          const file = path.join(dir, "package.json");
          const pkg = fs.existsSync(file) && JSON.parse(fs.readFileSync(file, "utf8"));
          const parent = path.dirname(dir);
          const terms = pkg.name && pkg.version ? packageTerms(dir, pkg) : parent !== dir && lookup(parent);
          cache.set(dir, terms);
          return terms;
        }

        for (const chunk of compilation.chunks) {
          const terms = new Map();
          function collect(module) {
            // ConcatenatedModule hides the individual resources under scope hoisting.
            if (module.modules) for (const child of module.modules) collect(child);
            const file = module.nameForCondition();
            if (!file || !path.isAbsolute(file)) return;
            const entry = lookup(path.dirname(file));
            if (!entry) return;
            const [id, text] = entry;
            terms.set(id, text);
            if (id.startsWith("@kie-tools-core/monaco-editor@") && path.basename(file) === "monaco.min.js") {
              terms.set(id + " dependencies", readTerms(file + ".LICENSE.txt", id + " dependencies"));
            }
          }
          for (const module of compilation.chunkGraph.getChunkModulesIterable(chunk)) collect(module);
          if (!terms.size) continue;
          const notices =
            [...terms.keys()]
              .sort()
              .map((id) => "\n\n" + id + "\n\n" + terms.get(id))
              .join("") + "\n";
          for (const file of chunk.files) {
            if (!file.endsWith(".js")) continue;
            const target = file + ".LICENSE.txt";
            if (compilation.getAsset(target)) {
              compilation.updateAsset(target, (original) => new sources.ConcatSource(original, notices));
            } else {
              compilation.emitAsset(target, new sources.RawSource(notices.trimStart()));
            }
          }
        }
      });
    });
  }
};
