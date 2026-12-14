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

import {
  getNodeLabelLineDy,
  getNodeLabelSvgTextAlignmentProps,
} from "@kie-tools/dmn-editor/dist/svg/nodeLabelSvgTextAlignment";

// Only `position`, `width` and `height` are read by the function under test.
const node = { position: { x: 100, y: 200 }, width: 160, height: 80 } as any;

describe("getNodeLabelSvgTextAlignmentProps", () => {
  describe("without alignment", () => {
    test.each([
      ["center-center", "middle", "middle", "translate(180,240)", 140],
      ["top-left", "start", "start", "translate(118,218)", 124],
      ["top-center", "middle", "start", "translate(180,210)", 140],
      ["center-left", "start", "middle", "translate(110,240)", 140],
      ["center-bottom", "middle", "start", "translate(180,284)", 160],
    ] as const)("%s keeps the default position", (position, textAnchor, verticalAnchor, transform, width) => {
      expect(getNodeLabelSvgTextAlignmentProps(node, position)).toEqual({
        textAnchor,
        verticalAnchor,
        transform,
        width,
      });
      expect(getNodeLabelSvgTextAlignmentProps(node, position, {})).toEqual({
        textAnchor,
        verticalAnchor,
        transform,
        width,
      });
    });
  });

  describe("text annotation (top-left)", () => {
    test("start/end alignment", () => {
      expect(getNodeLabelSvgTextAlignmentProps(node, "top-left", { horizontal: "start", vertical: "end" })).toEqual({
        textAnchor: "start",
        verticalAnchor: "end",
        transform: "translate(118,262)",
        width: 124,
      });
    });

    test("center/center alignment", () => {
      expect(getNodeLabelSvgTextAlignmentProps(node, "top-left", { horizontal: "center", vertical: "center" })).toEqual(
        {
          textAnchor: "middle",
          verticalAnchor: "middle",
          transform: "translate(180,240)",
          width: 124,
        }
      );
    });

    test("end/start alignment", () => {
      expect(getNodeLabelSvgTextAlignmentProps(node, "top-left", { horizontal: "end", vertical: "start" })).toEqual({
        textAnchor: "end",
        verticalAnchor: "start",
        transform: "translate(242,218)",
        width: 124,
      });
    });
  });

  describe("decision (center-center)", () => {
    test("overrides only the horizontal axis and preserves the default vertical axis", () => {
      expect(getNodeLabelSvgTextAlignmentProps(node, "center-center", { horizontal: "start" })).toEqual({
        textAnchor: "start",
        verticalAnchor: "middle",
        transform: "translate(110,240)",
        width: 140,
      });
    });

    test("overrides only the vertical axis and preserves the default horizontal axis", () => {
      expect(getNodeLabelSvgTextAlignmentProps(node, "center-center", { vertical: "end" })).toEqual({
        textAnchor: "middle",
        verticalAnchor: "end",
        transform: "translate(180,270)",
        width: 140,
      });
    });
  });

  describe("label outside of the node (center-bottom)", () => {
    test("applies the horizontal alignment without padding and ignores the vertical alignment", () => {
      expect(
        getNodeLabelSvgTextAlignmentProps(node, "center-bottom", { horizontal: "end", vertical: "start" })
      ).toEqual({
        textAnchor: "end",
        verticalAnchor: "start",
        transform: "translate(260,284)",
        width: 160,
      });
    });
  });

  describe("getNodeLabelLineDy (multi-line labels)", () => {
    test.each([
      ["start", 0, 3, "calc(1.5em * 0)"],
      ["start", 2, 3, "calc(1.5em * 2)"],
      ["middle", 0, 3, "calc(1.5em * -1)"],
      ["middle", 1, 3, "calc(1.5em * 0)"],
      ["middle", 2, 3, "calc(1.5em * 1)"],
      ["middle", 0, 2, "calc(1.5em * -0.5)"],
      ["middle", 1, 2, "calc(1.5em * 0.5)"],
      ["end", 0, 3, "calc(1.5em * -2)"],
      ["end", 1, 3, "calc(1.5em * -1)"],
      ["end", 2, 3, "calc(1.5em * 0)"],
      ["end", 0, 1, "calc(1.5em * 0)"],
      ["middle", 0, 1, "calc(1.5em * 0)"],
    ] as const)("%s, line %i of %i", (verticalAnchor, lineIndex, lineCount, expected) => {
      expect(getNodeLabelLineDy(verticalAnchor, lineIndex, lineCount)).toBe(expected);
    });

    test("the last line of an end-aligned label stays at the anchor, so no line leaves the node", () => {
      const lineCount = 5;
      expect(getNodeLabelLineDy("end", lineCount - 1, lineCount)).toBe("calc(1.5em * 0)");
    });
  });
});
