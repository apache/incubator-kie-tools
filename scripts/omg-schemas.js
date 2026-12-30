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

// The OMG schemas are build inputs only. Keep both the cache and adapted copies outside src and dist.
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

// Multiple versions of DMN share the same DI and DC schemas.
const checksums = {
  "BPMN/20100501/BPMN20.xsd": "a07c159cb0594573dd7c97b1370dd116112378f377e43c89a8bf512ac5030705",
  "BPMN/20100501/BPMNDI.xsd": "f0dff1cd559d1514d8ebfc8c646f58402bcaced27ec22e2aa6456c2dcc80b038",
  "BPMN/20100501/DC.xsd": "a2f90e5ad9bb48c6915e4e034b4e27ac838264a1d4f27bfc70dbdfc69351312d",
  "BPMN/20100501/DI.xsd": "8220b179c175572df74e08a51bffabe957867962035cee7b5fee0b6acb4c4498",
  "BPMN/20100501/Semantic.xsd": "c4318842f7d2bbc262d7954c9452c501db16f0868eac0b8732ec5d7fb384d9a7",
  "DMN/20141115/dmn.xsd": "e4a806860b506980bb97c18730a6eff4a2df8dab124d8298d6cb2e53118576ec",
  "DMN/20141115/dmn3.xsd": "4a958df8038e40875dcc27e2b4f1518d62f017ebfd040ed98269aea2fae6db0e",
  "DMN/20151101/dmn.xsd": "d63d9aa8ac96eb1e84a7879bdb69c0bf6adac2928454a306adfd9f544097be96",
  "DMN/20180521/DC.xsd": "9f57b8e99b00163a65dfaf5de2a3e3ea4be041a1bb23228044c50693334d59e6",
  "DMN/20180521/DI.xsd": "73a5908426f12021da85c9cce74ae70db5ddac1ebe9c9d28d8495f34bea60f07",
  "DMN/20180521/DMN12.xsd": "c1085ef49542e45f35625b5e96f419c59e77d4bac4770ba483913e642121eb15",
  "DMN/20180521/DMNDI12.xsd": "eff07eff12bc1107af3c91192a045ee3c3f2b3eb4b4da2770da3114dbe7db1d7",
  "DMN/20191111/DMN13.xsd": "9d303f7a2146b98c00a3a53a5dce5364bfe4a22b1b1938933a5be4a2d1945834",
  "DMN/20191111/DMNDI13.xsd": "fa65df22ef7ea6f98379e7c60dd874d8118c50d1cccaab1f0e1f0a1a5d36cc46",
  "DMN/20211108/DMN14.xsd": "7eaa6ccc9d12c96e89acee66497feb3c4ac8d56f9802d808064e44835c1e42d4",
  "DMN/20230324/DMN15.xsd": "3ffdbc068815b0d94094a43c5c26b1fa1151e09d4a6a83ac637f347c637181f1",
  "DMN/20230324/DMNDI15.xsd": "6e78fe9621d7360c96609523afef3da5ba4fee6a2ad53ec4cd12d126c7795c50",
  "DMN/20240513/DMN16.xsd": "861483990d3df4c771c16e8516bc36a5120ee2051decc1146fcb18e4f0a4a318",
};

// The task force tags include the two DMN 1.0 drafts. Use the same BPMN mirror as jbpm-xsd-resources.
const dmnTags = {
  20141115: "1.0-beta2",
  20151101: "1.1",
  20180521: "1.2",
  20191111: "v1.3",
  20211108: "v1.4",
  20230324: "v1.5",
  20240513: "v1.6",
};

async function fetchSchema(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Cannot download ${url}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function download(resource) {
  const url = "https://www.omg.org/spec/" + resource;
  const cache = path.join("target", "omg", resource);
  const expected = checksums[resource];
  if (!expected) throw new Error(`No checksum for ${url}`);
  const valid = (data) => createHash("sha256").update(data).digest("hex") === expected;
  if (fs.existsSync(cache)) {
    const cached = fs.readFileSync(cache);
    if (valid(cached)) return cached.toString();
  }

  let data;
  try {
    data = await fetchSchema(url);
  } catch (error) {
    const [spec, date, name] = resource.split("/");
    const mirror =
      spec === "BPMN"
        ? "omg-bpm-taskforces/omg-bpm-specs/2e4f874b14e41a9f401a3a0bbb959482c39d8575/BPMN"
        : `omg-dmn-taskforce/omg-dmn-spec/${dmnTags[date]}/xsd`;
    console.warn(`${error.message}. Trying ${mirror}/${name}`);
    data = await fetchSchema(`https://raw.githubusercontent.com/${mirror}/${name}`);
  }
  if (!valid(data))
    throw new Error(`SHA-256 mismatch for ${url}. Check the upstream schema before updating the checksum.`);
  fs.mkdirSync(path.dirname(cache), { recursive: true });
  fs.writeFileSync(cache, data);
  return data.toString();
}

async function generate(version, input, rootElement, resources, adapt) {
  const schemas = new Map(
    await Promise.all(resources.map(async (resource) => [path.basename(resource), await download(resource)]))
  );
  adapt(schemas);
  const dir = path.join("target", "schemas", version);
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, contents] of schemas) {
    fs.writeFileSync(path.join(dir, name), contents);
  }
  const codegen = require.resolve("@kie-tools/xml-parser-ts-codegen/bin.js", { paths: [process.cwd()] });
  execFileSync(process.execPath, [codegen, path.join(dir, input), rootElement], { stdio: "inherit" });
  fs.cpSync(path.join(dir, "ts-gen"), path.join("src", "schemas", version, "ts-gen"), { recursive: true });
}

module.exports = { generate };
