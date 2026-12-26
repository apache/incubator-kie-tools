#!/usr/bin/env node
/*
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

// Writes the LICENSE, NOTICE and DISCLAIMER of the binary distributions of Apache KIE Tools into <dest-dir>.
//   LICENSE = Apache 2.0 + the terms selected for this distribution (not the full source inventory).
//   NOTICE  = <repo root>/NOTICE plus notices applicable to this distribution
// BINARY-LICENSE-APPENDIX.txt is the single shared inventory of bundled third-party components. It is split in blocks
// by "#@section <a>,<b>" marker lines ("*" = always). <profile> is a comma-separated list of sections:
//   js      JavaScript bundles (PatternFly, React, Lodash, Red Hat fonts, ...)
//   bundles   JavaScript bundles with all third-party terms in adjacent files
//   lightningfs   Sandbox filesystem and Dexie storage backend
//   elk, codicons, fontawesome   optional editor layout engine and fonts
//   chrome  JavaScript bundled in the Chrome extension ZIP (React, Octokit, minimatch, ...; no elkjs/PatternFly/fonts)
//   go      Go binaries (dev-deployment-upload-service, image-env-to-json)
//   drl     drools-lsp-server jar
//   ext     extended-services-java jars
//   quarkus Maven dependencies of the dev deployment Quarkus blank app image
//   npm     outer ZIP containing individually licensed npm packages
//   xml     W3C schemas in xml-parser-ts-codegen
//   uniforms, typeahead   MIT portions of the form wrapper and BPMN editor
// Without <profile> only the Apache License is written.
// Usage: node build-legal.js <dest-dir> [profile]

const fs = require("fs");
const path = require("path");

const destDir = process.argv[2];
const profile = (process.argv[3] || "").split(",").filter(Boolean);
if (!destDir) {
  console.error("Usage: node build-legal.js <dest-dir> [profile]");
  process.exit(1);
}

const repoRoot = path.resolve(__dirname, "..", "..");
// The same separator precedes each third-party section in the source LICENSE.
const [apache, ...sections] = fs.readFileSync(path.join(repoRoot, "LICENSE"), "utf8").split(/\r?\n-+\r?\n(?=for )/);
if (!sections.length || !apache.includes("END OF TERMS AND CONDITIONS")) {
  throw new Error("Cannot separate the Apache license from the source inventory");
}
let license = apache.trimEnd() + "\n";
if (profile.includes("xml")) {
  const schemas = sections.find((section) => section.startsWith("for packages/xml-parser-ts-codegen/"));
  if (!schemas) throw new Error("Missing W3C schema terms in LICENSE");
  license += "\n" + schemas.replaceAll("packages/xml-parser-ts-codegen/", "");
}

if (profile.includes("npm")) {
  license += "\nEach npm archive includes its own license and third-party terms in package/LICENSE.\n";
}

if (profile.includes("bundles")) {
  license += "\nFor bundled JavaScript dependencies, see the *.js.LICENSE.txt files alongside the bundles.\n";
}

if (profile.some((section) => !["xml", "npm", "bundles"].includes(section))) {
  let include = false;
  const lines = fs.readFileSync(path.join(__dirname, "BINARY-LICENSE-APPENDIX.txt"), "utf8").split("\n");
  const selected = [];
  for (const line of lines) {
    const marker = line.match(/^#@section (.+)$/);
    if (marker) {
      const sections = marker[1].split(",").map((s) => s.trim());
      include = sections.includes("*") || sections.some((s) => profile.includes(s));
    } else if (include) {
      selected.push(line);
    }
  }
  license += "\n" + selected.join("\n");
}

fs.mkdirSync(destDir, { recursive: true });
fs.writeFileSync(path.join(destDir, "LICENSE"), license);
for (const file of ["NOTICE", "DISCLAIMER"]) {
  fs.copyFileSync(path.join(repoRoot, file), path.join(destDir, file));
}
if (profile.includes("lightningfs")) {
  fs.appendFileSync(path.join(destDir, "NOTICE"), "\nDexie.js\nCopyright (c) 2014-2017 David Fahlander\n");
}
