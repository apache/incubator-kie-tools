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

import { DmnVersions, FEEL_NAMESPACES, getMarshaller } from "@kie-tools/dmn-marshaller";
import { domParser } from "@kie-tools/xml-parser-ts";

const KIE_NS_URI = "https://kie.org/dmn/extensions/1.0";
const MODEL_NS_URI = "urn:example:model";

const dmn12 = (extraNs: string) => `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/DMN/20180521/MODEL/"
             xmlns:dmndi="http://www.omg.org/spec/DMN/20180521/DMNDI/"
             xmlns:dc="http://www.omg.org/spec/DMN/20180521/DC/"
             ${extraNs}
             id="definitions_1"
             name="Prefix collision example"
             namespace="${MODEL_NS_URI}">
  <decision id="decision_1" name="Example decision" />
  <dmndi:DMNDI>
    <dmndi:DMNDiagram id="diagram_1">
      <dmndi:DMNShape id="shape_1" dmnElementRef="kie:decision_1">
        <dc:Bounds x="0" y="0" width="100" height="50" />
      </dmndi:DMNShape>
    </dmndi:DMNDiagram>
  </dmndi:DMNDI>
</definitions>`;

describe("namespace prefix collisions", () => {
  test.each<DmnVersions>(["1.3", "1.4", "1.5", "1.6"])("upgrading to %s keeps an occupied kie prefix", (upgradeTo) => {
    const marshaller = getMarshaller(dmn12(`xmlns:kie="${MODEL_NS_URI}"`), { upgradeTo });
    const json: any = marshaller.parser.parse();
    const diagram = json.definitions["dmndi:DMNDI"]["dmndi:DMNDiagram"][0];
    diagram["di:extension"] = { "kie:ComponentsWidthsExtension": {} };

    const root = domParser.getDomDocument(marshaller.builder.build(json)).documentElement;

    expect(root.getAttribute("xmlns:kie")).toStrictEqual(MODEL_NS_URI);
    expect(root.getAttribute("xmlns:kie1")).toStrictEqual(KIE_NS_URI);

    const shape = root.getElementsByTagNameNS("*", "DMNShape")[0];
    expect(shape.getAttribute("dmnElementRef")).toStrictEqual("kie:decision_1");
    expect(shape.lookupNamespaceURI("kie")).toStrictEqual(MODEL_NS_URI);

    const extension = root.getElementsByTagNameNS(KIE_NS_URI, "ComponentsWidthsExtension")[0];
    expect(extension.nodeName).toStrictEqual("kie1:ComponentsWidthsExtension");
  });

  test.each<[DmnVersions, string, string]>([
    ["1.3", "https://www.omg.org/spec/DMN/20191111/MODEL/", "https://www.omg.org/spec/DMN/20191111/DMNDI/"],
    ["1.4", "https://www.omg.org/spec/DMN/20211108/MODEL/", "https://www.omg.org/spec/DMN/20191111/DMNDI/"],
    ["1.5", "https://www.omg.org/spec/DMN/20230324/MODEL/", "https://www.omg.org/spec/DMN/20230324/DMNDI/"],
    ["1.6", "https://www.omg.org/spec/DMN/20240513/MODEL/", "https://www.omg.org/spec/DMN/20230324/DMNDI/"],
  ])("building a DMN %s model keeps an occupied kie prefix", (_version, dmnNs, dmndiNs) => {
    const xml = `<definitions xmlns="${dmnNs}" xmlns:dmndi="${dmndiNs}" xmlns:kie="${MODEL_NS_URI}" id="d" name="d" namespace="${MODEL_NS_URI}" />`;
    const marshaller = getMarshaller(xml, { upgradeTo: "latest" });

    const root = domParser.getDomDocument(marshaller.builder.build(marshaller.parser.parse())).documentElement;

    expect(root.getAttribute("xmlns:kie")).toStrictEqual(MODEL_NS_URI);
    expect(root.getAttribute("xmlns:kie1")).toStrictEqual(KIE_NS_URI);
  });

  test("upgrading keeps occupied feel and di prefixes", () => {
    const marshaller = getMarshaller(dmn12(`xmlns:feel="${MODEL_NS_URI}" xmlns:di="urn:example:di"`), {
      upgradeTo: "1.6",
    });
    const json: any = marshaller.parser.parse();
    json.definitions["dmndi:DMNDI"]["dmndi:DMNDiagram"][0]["di:extension"] = { "kie:ComponentsWidthsExtension": {} };

    const output = marshaller.builder.build(json);
    const root = domParser.getDomDocument(output).documentElement;

    expect(root.getAttribute("xmlns:feel")).toStrictEqual(MODEL_NS_URI);
    expect(root.getAttribute("xmlns:feel1")).toStrictEqual(FEEL_NAMESPACES["1.6"]);
    expect(root.getAttribute("xmlns:di")).toStrictEqual("urn:example:di");
    expect(root.getAttribute("xmlns:di1")).toStrictEqual("http://www.omg.org/spec/DMN/20180521/DI/");
    expect(root.getElementsByTagNameNS("http://www.omg.org/spec/DMN/20180521/DI/", "extension")[0].nodeName).toBe(
      "di1:extension"
    );

    const reparsed = getMarshaller(output, { upgradeTo: "latest" });
    expect(reparsed.builder.build(reparsed.parser.parse())).toStrictEqual(output);
  });

  test("records prefixes that the builder added during an upgrade", () => {
    const xml = `<definitions xmlns="http://www.omg.org/spec/DMN/20180521/MODEL/" xmlns:dmndi="http://www.omg.org/spec/DMN/20180521/DMNDI/" xmlns:di="urn:example:di" id="d" name="d" namespace="${MODEL_NS_URI}">
  <dmndi:DMNDI><dmndi:DMNDiagram id="diagram_1" /></dmndi:DMNDI>
</definitions>`;
    const marshaller = getMarshaller(xml, { upgradeTo: "1.6" });

    expect(marshaller.instanceNs.get("http://www.omg.org/spec/DMN/20180521/DI/")).toStrictEqual("di1:");
    expect((marshaller.parser.parse().definitions as any)["@_xmlns:di"]).toStrictEqual("urn:example:di");
  });

  test.each([KIE_NS_URI, "http://www.drools.org/kie/dmn/1.2", "https://kie.apache.org/dmn/extensions/1.0"])(
    "keeps using the kie prefix for the KIE extension namespace %s",
    (kieNs) => {
      const marshaller = getMarshaller(dmn12(`xmlns:kie="${kieNs}"`), { upgradeTo: "latest" });
      const root = domParser.getDomDocument(marshaller.builder.build(marshaller.parser.parse())).documentElement;

      expect(root.getAttribute("xmlns:kie")).toStrictEqual(KIE_NS_URI);
      expect(root.hasAttribute("xmlns:kie1")).toStrictEqual(false);
    }
  );

  test("migrates a legacy KIE extension namespace when building without an upgrade", () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" xmlns:kie="http://www.drools.org/kie/dmn/1.2" id="d" name="d" namespace="${MODEL_NS_URI}" />`;
    const marshaller = getMarshaller(xml, { upgradeTo: "1.6" });
    const root = domParser.getDomDocument(marshaller.builder.build(marshaller.parser.parse())).documentElement;

    expect(root.getAttribute("xmlns:kie")).toStrictEqual(KIE_NS_URI);
    expect(root.hasAttribute("xmlns:kie1")).toStrictEqual(false);
  });
});
