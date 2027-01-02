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

import { getMarshaller } from "@kie-tools/dmn-marshaller";
import {
  BEE_TABLE_ROW_INDEX_COLUMN_WIDTH,
  DECISION_TABLE_ANNOTATION_DEFAULT_WIDTH,
  DECISION_TABLE_INPUT_DEFAULT_WIDTH,
  DECISION_TABLE_OUTPUT_DEFAULT_WIDTH,
} from "../../../src/resizing/WidthConstants";
import {
  DecisionTableColumnType,
  getNextDecisionTableWidthsAfterColumnAdded,
} from "../../../src/expressions/DecisionTableExpression/decisionTableWidths";

describe("getNextDecisionTableWidthsAfterColumnAdded", () => {
  test("inserts multiple input columns at the start of the table", () => {
    const nextWidths = getNextDecisionTableWidthsAfterColumnAdded({
      prevWidths: [60, 734, 379, 354, 180, 240],
      beforeIndex: 0,
      columnsCount: 3,
      groupType: DecisionTableColumnType.InputClause,
      inputCount: 3,
      outputCount: 1,
    });

    expect(nextWidths).toStrictEqual([
      60,
      DECISION_TABLE_INPUT_DEFAULT_WIDTH,
      DECISION_TABLE_INPUT_DEFAULT_WIDTH,
      DECISION_TABLE_INPUT_DEFAULT_WIDTH,
      734,
      379,
      354,
      180,
      240,
    ]);
  });

  test("fills missing preceding widths with column defaults when prevWidths is empty", () => {
    const nextWidths = getNextDecisionTableWidthsAfterColumnAdded({
      prevWidths: [],
      beforeIndex: 5,
      columnsCount: 2,
      groupType: DecisionTableColumnType.Annotation,
      inputCount: 3,
      outputCount: 1,
    });

    expect(nextWidths).toStrictEqual([
      BEE_TABLE_ROW_INDEX_COLUMN_WIDTH,
      DECISION_TABLE_INPUT_DEFAULT_WIDTH,
      DECISION_TABLE_INPUT_DEFAULT_WIDTH,
      DECISION_TABLE_INPUT_DEFAULT_WIDTH,
      DECISION_TABLE_OUTPUT_DEFAULT_WIDTH,
      DECISION_TABLE_ANNOTATION_DEFAULT_WIDTH,
      DECISION_TABLE_ANNOTATION_DEFAULT_WIDTH,
      DECISION_TABLE_ANNOTATION_DEFAULT_WIDTH,
    ]);
  });

  test("fills only missing preceding widths when prevWidths is shorter than the insertion index", () => {
    const prevWidths = [60, 734];
    const nextWidths = getNextDecisionTableWidthsAfterColumnAdded({
      prevWidths,
      beforeIndex: 4,
      columnsCount: 2,
      groupType: DecisionTableColumnType.OutputClause,
      inputCount: 3,
      outputCount: 1,
    });

    expect(prevWidths).toStrictEqual([60, 734]);
    expect(nextWidths).toStrictEqual([
      60,
      734,
      DECISION_TABLE_INPUT_DEFAULT_WIDTH,
      DECISION_TABLE_INPUT_DEFAULT_WIDTH,
      DECISION_TABLE_OUTPUT_DEFAULT_WIDTH,
      DECISION_TABLE_OUTPUT_DEFAULT_WIDTH,
      DECISION_TABLE_OUTPUT_DEFAULT_WIDTH,
    ]);
  });

  test("produces DMN ComponentWidths XML that round-trips through dmn-marshaller", () => {
    const tableId = "_A2D97054-6565-4AB1-9943-B601596FC7A5";
    const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" xmlns:dmndi="https://www.omg.org/spec/DMN/20230324/DMNDI/" xmlns:di="http://www.omg.org/spec/DMN/20180521/DI/" xmlns:kie="https://kie.org/dmn/extensions/1.0" expressionLanguage="https://www.omg.org/spec/DMN/20240513/FEEL/" namespace="https://kie.org/dmn/test" id="_1" name="Test">
  <decision name="TestDecision" id="_D1">
    <variable name="TestDecision" id="_V1" typeRef="string" />
    <decisionTable id="${tableId}" hitPolicy="UNIQUE" label="TestDecision" typeRef="string">
      <input id="_I1"><inputExpression id="_IE1" typeRef="string"><text>a</text></inputExpression></input>
      <input id="_I2"><inputExpression id="_IE2" typeRef="string"><text>b</text></inputExpression></input>
      <input id="_I3"><inputExpression id="_IE3" typeRef="string"><text>c</text></inputExpression></input>
      <output id="_O1" />
      <annotation name="Annotations" />
    </decisionTable>
  </decision>
  <dmndi:DMNDI>
    <dmndi:DMNDiagram id="_DIAG1">
      <di:extension>
        <kie:ComponentsWidthsExtension>
          <kie:ComponentWidths dmnElementRef="${tableId}">
            <kie:width>60</kie:width>
            <kie:width>734</kie:width>
            <kie:width>379</kie:width>
            <kie:width>354</kie:width>
            <kie:width>180</kie:width>
            <kie:width>240</kie:width>
          </kie:ComponentWidths>
        </kie:ComponentsWidthsExtension>
      </di:extension>
    </dmndi:DMNDiagram>
  </dmndi:DMNDI>
</definitions>`;

    const marshaller = getMarshaller(xml, { upgradeTo: "latest" });
    const json = marshaller.parser.parse();
    const componentWidths =
      json.definitions["dmndi:DMNDI"]!["dmndi:DMNDiagram"]![0]["di:extension"]!["kie:ComponentsWidthsExtension"]![
        "kie:ComponentWidths"
      ]![0];
    const prevWidths = (componentWidths["kie:width"] ?? []).map((w) => w.__$$text);

    const nextWidths = getNextDecisionTableWidthsAfterColumnAdded({
      prevWidths,
      beforeIndex: 4,
      columnsCount: 6,
      groupType: DecisionTableColumnType.OutputClause,
      inputCount: 3,
      outputCount: 1,
    });

    componentWidths["kie:width"] = nextWidths.map((w) => ({ __$$text: w }));

    const rebuiltXml = marshaller.builder.build(json);
    const reparsed = getMarshaller(rebuiltXml, { upgradeTo: "latest" }).parser.parse();
    const reparsedWidths =
      reparsed.definitions["dmndi:DMNDI"]?.["dmndi:DMNDiagram"]?.[0]["di:extension"]?.[
        "kie:ComponentsWidthsExtension"
      ]?.["kie:ComponentWidths"]?.[0]["kie:width"] ?? [];

    expect(reparsedWidths.map((w) => w.__$$text)).toStrictEqual([
      60, 734, 379, 354, 180, 100, 100, 100, 100, 100, 100, 240,
    ]);
  });
});
