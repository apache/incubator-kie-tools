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

import type * as RF from "reactflow";
import type { DmnDiagramNodeData } from "../diagram/nodes/Nodes";
import type { NodeLabelPosition } from "../diagram/nodes/NodeSvgs";
import { assertUnreachable, type LabelAlignment } from "../diagram/nodes/NodeStyle";

const SVG_NODE_LABEL_TEXT_PADDING_ALL = 10;
const SVG_NODE_LABEL_TEXT_ADDITIONAL_PADDING_TOP_LEFT = 8;

// visx only anchors the first line of a multi-line label, so the remaining lines are offset by the line count.
export function getNodeLabelLineDy(verticalAnchor: "start" | "middle" | "end", lineIndex: number, lineCount: number) {
  switch (verticalAnchor) {
    case "end":
      return `calc(1.5em * ${lineIndex - (lineCount - 1)})`;
    case "middle":
      return `calc(1.5em * ${lineIndex - (lineCount - 1) / 2})`;
    default:
      return `calc(1.5em * ${lineIndex})`;
  }
}

export function getNodeLabelSvgTextAlignmentProps(
  n: RF.Node<DmnDiagramNodeData>,
  labelPosition: NodeLabelPosition,
  labelAlignment?: LabelAlignment
) {
  const defaultProps = getDefaultNodeLabelSvgTextAlignmentProps(n, labelPosition);

  // Labels positioned below the node are not aligned inside of it, so only the horizontal alignment applies.
  const isOutsideOfNode = labelPosition === "center-bottom";
  const paddingX = isOutsideOfNode
    ? 0
    : labelPosition === "top-left"
      ? SVG_NODE_LABEL_TEXT_PADDING_ALL + SVG_NODE_LABEL_TEXT_ADDITIONAL_PADDING_TOP_LEFT
      : SVG_NODE_LABEL_TEXT_PADDING_ALL;
  const paddingY = labelPosition === "top-left" ? paddingX : SVG_NODE_LABEL_TEXT_PADDING_ALL;

  const x = n.position.x!;
  const y = n.position.y!;
  const width = n.width!;
  const height = n.height!;

  // Axes that were not overridden keep the default translate.
  let tx = defaultProps.tx;
  let textAnchor: "start" | "middle" | "end" = defaultProps.textAnchor;
  switch (labelAlignment?.horizontal) {
    case "start":
      tx = x + paddingX;
      textAnchor = "start";
      break;
    case "center":
      tx = x + width / 2;
      textAnchor = "middle";
      break;
    case "end":
      tx = x + width - paddingX;
      textAnchor = "end";
      break;
  }

  let ty = defaultProps.ty;
  let verticalAnchor: "start" | "middle" | "end" = defaultProps.verticalAnchor;
  if (!isOutsideOfNode) {
    switch (labelAlignment?.vertical) {
      case "start":
        ty = y + paddingY;
        verticalAnchor = "start";
        break;
      case "center":
        ty = y + height / 2;
        verticalAnchor = "middle";
        break;
      case "end":
        ty = y + height - paddingY;
        verticalAnchor = "end";
        break;
    }
  }

  return {
    verticalAnchor,
    textAnchor,
    transform: `translate(${tx},${ty})`,
    width: defaultProps.width,
  } as const;
}

function getDefaultNodeLabelSvgTextAlignmentProps(n: RF.Node<DmnDiagramNodeData>, labelPosition: NodeLabelPosition) {
  switch (labelPosition) {
    case "center-bottom":
      const cbTx = n.position.x! + n.width! / 2;
      const cbTy = n.position.y! + n.height! + 4;
      const cbWidth = n.width!;
      return {
        verticalAnchor: "start",
        textAnchor: "middle",
        tx: cbTx,
        ty: cbTy,
        width: cbWidth,
      } as const;

    case "center-center":
      const ccTx = n.position.x! + n.width! / 2;
      const ccTy = n.position.y! + n.height! / 2;
      const ccWidth = n.width! - 2 * SVG_NODE_LABEL_TEXT_PADDING_ALL;
      return {
        verticalAnchor: "middle",
        textAnchor: "middle",
        tx: ccTx,
        ty: ccTy,
        width: ccWidth,
      } as const;

    case "top-center":
      const tcTx = n.position.x! + n.width! / 2;
      const tcTy = n.position.y! + SVG_NODE_LABEL_TEXT_PADDING_ALL;
      const tcWidth = n.width! - 2 * SVG_NODE_LABEL_TEXT_PADDING_ALL;
      return {
        verticalAnchor: "start",
        textAnchor: "middle",
        tx: tcTx,
        ty: tcTy,
        width: tcWidth,
      } as const;

    case "center-left":
      const clTx = n.position.x! + SVG_NODE_LABEL_TEXT_PADDING_ALL;
      const clTy = n.position.y! + n.height! / 2;
      const clWidth = n.width! - 2 * SVG_NODE_LABEL_TEXT_PADDING_ALL;
      return {
        verticalAnchor: "middle",
        textAnchor: "start",
        tx: clTx,
        ty: clTy,
        width: clWidth,
      } as const;

    case "top-left":
      const tlTx = n.position.x! + SVG_NODE_LABEL_TEXT_PADDING_ALL + SVG_NODE_LABEL_TEXT_ADDITIONAL_PADDING_TOP_LEFT;
      const tlTy = n.position.y! + SVG_NODE_LABEL_TEXT_PADDING_ALL + SVG_NODE_LABEL_TEXT_ADDITIONAL_PADDING_TOP_LEFT;
      const tlWidth =
        n.width! - 2 * SVG_NODE_LABEL_TEXT_PADDING_ALL - 2 * SVG_NODE_LABEL_TEXT_ADDITIONAL_PADDING_TOP_LEFT;
      return {
        verticalAnchor: "start",
        textAnchor: "start",
        tx: tlTx,
        ty: tlTy,
        width: tlWidth,
      } as const;
    default:
      assertUnreachable(labelPosition);
  }
}
