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

import { domParser, getInstanceNs, getInstanceNsFromJson, getParser } from "@kie-tools/xml-parser-ts";
import { getNsDeclarationPropName } from "@kie-tools/xml-parser-ts/dist/ns";
import * as mySchema10 from "./schemas/my-schema-1.0/ts-gen/meta";

const ROOT_NS = "https://kie.apache.org/my-schema-1.0";
const EXT_NS = "urn:example:ext";
const OTHER_NS = "urn:example:other";

const ns = new Map<string, string>([...mySchema10.ns, [EXT_NS, "ext:"], ["ext:", EXT_NS]]);

describe("namespace prefix collisions", () => {
  const parser = getParser<{ rootElement: any }>({ ...mySchema10, ns });

  test("keeps an occupied prefix and declares the missing namespace under a free one", () => {
    const { json, instanceNs } = parser.parse({
      type: "xml",
      xml: `<rootElement xmlns="${ROOT_NS}" xmlns:ext="${OTHER_NS}" foo="ext:value" />`,
    });
    json.rootElement["ext:child"] = { "@_ext:attr": "1" };

    const xml = parser.build({ json, instanceNs });
    const root = domParser.getDomDocument(xml).documentElement;

    expect(root.getAttribute("xmlns:ext")).toStrictEqual(OTHER_NS);
    expect(root.getAttribute("xmlns:ext1")).toStrictEqual(EXT_NS);
    expect(root.getAttribute("foo")).toStrictEqual("ext:value");

    const child = root.firstElementChild!;
    expect(child.nodeName).toStrictEqual("ext1:child");
    expect(child.namespaceURI).toStrictEqual(EXT_NS);
    expect(child.getAttributeNS(EXT_NS, "attr")).toStrictEqual("1");

    // The caller's map is left untouched.
    expect(instanceNs.has(EXT_NS)).toStrictEqual(false);
  });

  test("skips occupied numbered prefixes", () => {
    const { json, instanceNs } = parser.parse({
      type: "xml",
      xml: `<rootElement xmlns="${ROOT_NS}" xmlns:ext="${OTHER_NS}" xmlns:ext1="urn:example:taken" />`,
    });

    const root = domParser.getDomDocument(parser.build({ json, instanceNs })).documentElement;

    expect(root.getAttribute("xmlns:ext")).toStrictEqual(OTHER_NS);
    expect(root.getAttribute("xmlns:ext1")).toStrictEqual("urn:example:taken");
    expect(root.getAttribute("xmlns:ext2")).toStrictEqual(EXT_NS);
  });

  test("keeps an occupied default namespace", () => {
    const xml = parser.build({
      json: { rootElement: { "@_xmlns": OTHER_NS } },
      instanceNs: getInstanceNsFromJson({ "@_xmlns": OTHER_NS }),
    });
    const root = domParser.getDomDocument(xml).documentElement;

    expect(root.getAttribute("xmlns")).toStrictEqual(OTHER_NS);
    expect(root.getAttribute("xmlns:ns1")).toStrictEqual(ROOT_NS);
    expect(root.nodeName).toStrictEqual("ns1:rootElement");
    expect(root.namespaceURI).toStrictEqual(ROOT_NS);
  });

  test("round-trips a document that received an alternative prefix", () => {
    const first = parser.parse({ type: "xml", xml: `<rootElement xmlns="${ROOT_NS}" xmlns:ext="${OTHER_NS}" />` });
    first.json.rootElement["ext:child"] = {};
    const xml = parser.build(first);

    const second = parser.parse({ type: "xml", xml });
    expect(second.instanceNs.get(EXT_NS)).toStrictEqual("ext1:");
    expect(second.json.rootElement["ext:child"]).toStrictEqual({});
    expect(parser.build(second)).toStrictEqual(xml);
  });

  test("reuses an alternative prefix already declared on the root element", () => {
    const { json, instanceNs } = parser.parse({
      type: "xml",
      xml: `<rootElement xmlns="${ROOT_NS}" xmlns:ext="${OTHER_NS}" />`,
    });
    json.rootElement["@_xmlns:ext1"] = EXT_NS;
    json.rootElement["ext:child"] = {};

    const root = domParser.getDomDocument(parser.build({ json, instanceNs })).documentElement;

    expect(root.hasAttribute("xmlns:ext2")).toStrictEqual(false);
    expect(root.firstElementChild!.nodeName).toStrictEqual("ext1:child");
  });

  test("getNsDeclarationPropName avoids an occupied fallback prefix", () => {
    const atInstanceNs = getInstanceNs(domParser.getDomDocument(`<root xmlns:ext="${OTHER_NS}" />`));

    expect(getNsDeclarationPropName({ namespace: EXT_NS, atInstanceNs, fallingBackToNs: ns })).toStrictEqual(
      "@_xmlns:ext1"
    );
    expect(getNsDeclarationPropName({ namespace: OTHER_NS, atInstanceNs, fallingBackToNs: ns })).toStrictEqual(
      "@_xmlns:ext"
    );
    expect(getNsDeclarationPropName({ namespace: ROOT_NS, atInstanceNs, fallingBackToNs: ns })).toStrictEqual(
      "@_xmlns"
    );
  });
});
