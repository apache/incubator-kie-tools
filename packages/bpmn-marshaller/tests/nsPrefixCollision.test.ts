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

import { getMarshaller } from "@kie-tools/bpmn-marshaller";
import { domParser } from "@kie-tools/xml-parser-ts";

describe("namespace prefix collisions", () => {
  test("keeps an occupied bpmndi prefix", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="urn:example:model" id="_bpmn_1" targetNamespace="urn:example:model">
  <itemDefinition id="_item_1" structureRef="bpmndi:Foo" />
</definitions>`;
    const marshaller = getMarshaller(xml, { upgradeTo: "latest" });
    const json: any = marshaller.parser.parse();
    json.definitions["bpmndi:BPMNDiagram"] = [{ "@_id": "_diagram_1" }];

    const root = domParser.getDomDocument(marshaller.builder.build(json)).documentElement;

    expect(root.getAttribute("xmlns:bpmndi")).toStrictEqual("urn:example:model");
    expect(root.getAttribute("xmlns:bpmndi1")).toStrictEqual("http://www.omg.org/spec/BPMN/20100524/DI");
    expect(root.firstElementChild!.getAttribute("structureRef")).toStrictEqual("bpmndi:Foo");
    expect(root.getElementsByTagNameNS("http://www.omg.org/spec/BPMN/20100524/DI", "BPMNDiagram")[0].nodeName).toBe(
      "bpmndi1:BPMNDiagram"
    );
  });
});
