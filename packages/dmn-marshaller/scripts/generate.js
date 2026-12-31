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

const { generate } = require("../../../scripts/omg-schemas");

const diagram = ["20180521/DC.xsd", "20180521/DI.xsd"];
const models = {
  "1_0": ["20141115/dmn3.xsd", "20141115/dmn.xsd"],
  "1_1": ["20151101/dmn.xsd"],
  "1_2": ["20180521/DMN12.xsd", "20180521/DMNDI12.xsd", ...diagram],
  "1_3": ["20191111/DMN13.xsd", "20191111/DMNDI13.xsd", ...diagram],
  "1_4": ["20211108/DMN14.xsd", "20191111/DMNDI13.xsd", ...diagram],
  "1_5": ["20230324/DMN15.xsd", "20230324/DMNDI15.xsd", ...diagram],
  "1_6": ["20240513/DMN16.xsd", "20230324/DMNDI15.xsd", ...diagram],
};

const version = process.argv[2];
const resources = models[version].map((resource) => "DMN/" + resource);
const input = require("node:path").basename(resources[0]);
generate("dmn-" + version, input, version === "1_0" ? "Definitions" : "definitions", resources, (schemas) => {
  if (version === "1_0") {
    // The level 3 schema references a draft filename and the FEEL namespace instead of the base DMN schema.
    schemas.set(
      input,
      schemas
        .get(input)
        .replaceAll("http://www.omg.org/spec/FEEL/20140401", "http://www.omg.org/spec/DMN/20130901")
        .replace("DMN 10 level 1+2 (corrected for all FTF issues).xsd", "dmn.xsd")
    );
  }
  if (version === "1_6") {
    // Preserve the marshaller's existing type union until ONNX support is implemented.
    schemas.set(input, schemas.get(input).replace('<xsd:enumeration value="ONNX"/>', ""));
  }
});
