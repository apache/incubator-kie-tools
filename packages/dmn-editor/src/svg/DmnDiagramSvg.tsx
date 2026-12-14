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

import * as React from "react";
import * as RF from "reactflow";
import {
  AssociationPath,
  AuthorityRequirementPath,
  DmnDiagramEdgeData,
  InformationRequirementPath,
  KnowledgeRequirementPath,
} from "../diagram/edges/Edges";
import { DmnDiagramNodeData } from "../diagram/nodes/Nodes";
import { Computed, SnapGrid, State } from "../store/Store";
import { EdgeMarkers } from "../diagram/edges/EdgeMarkers";
import { EDGE_TYPES } from "../diagram/edges/EdgeTypes";
import { getSnappedMultiPointAnchoredEdgePath } from "../diagram/edges/getSnappedMultiPointAnchoredEdgePath";
import {
  InputDataNodeSvg,
  DecisionNodeSvg,
  BkmNodeSvg,
  KnowledgeSourceNodeSvg,
  DecisionServiceNodeSvg,
  GroupNodeSvg,
  TextAnnotationNodeSvg,
  UnknownNodeSvg,
  AlternativeInputDataNodeSvg,
} from "../diagram/nodes/NodeSvgs";
import { NODE_TYPES } from "../diagram/nodes/NodeTypes";
import { useMemo } from "react";
import {
  getDmnFontStyle,
  getNodeLabelPosition,
  getNodeShapeFillColor,
  getNodeShapeStrokeColor,
  getNodeStyle,
} from "../diagram/nodes/NodeStyle";
import { NodeType } from "../diagram/connections/graphStructure";
import { buildFeelQNameFromXmlQName } from "../feel/buildFeelQName";
import { Text } from "@visx/text";
import { TypeOrReturnType } from "../store/ComputedStateCache";
import { UniqueNameIndex } from "@kie-tools/dmn-marshaller/dist/schemas/dmn-1_6/Dmn16Spec";
import { DataTypeIndex } from "../dataTypes/DataTypes";
import { getNodeLabelLineDy, getNodeLabelSvgTextAlignmentProps } from "./nodeLabelSvgTextAlignment";

export function DmnDiagramSvg({
  nodes,
  edges,
  snapGrid,
  thisDmn,
  importsByNamespace,
  isAlternativeInputDataShape,
  allDataTypesById,
  allTopLevelItemDefinitionUniqueNames,
}: {
  nodes: RF.Node<DmnDiagramNodeData>[];
  edges: RF.Edge<DmnDiagramEdgeData>[];
  snapGrid: SnapGrid;
  thisDmn: State["dmn"];
  importsByNamespace: TypeOrReturnType<Computed["importsByNamespace"]>;
  isAlternativeInputDataShape: boolean;
  allDataTypesById: DataTypeIndex;
  allTopLevelItemDefinitionUniqueNames: UniqueNameIndex;
}) {
  const { nodesSvg, nodesById } = useMemo(() => {
    const nodesById = new Map<string, RF.Node<DmnDiagramNodeData>>();

    const nodesSvg = nodes.map((node) => {
      const {
        fontCssProperties: fontStyle,
        labelAlignment,
        shapeStyle,
      } = getNodeStyle({
        fillColor: getNodeShapeFillColor({
          dmnStyle: node.data.shape["di:Style"],
          nodeType: node.type as NodeType,
          isEnabled: true,
        }),
        strokeColor: getNodeShapeStrokeColor({ dmnStyle: node.data.shape["di:Style"], isEnabled: true }),
        dmnFontStyle: getDmnFontStyle({ dmnStyle: node.data.shape["di:Style"], isEnabled: true }),
      });

      nodesById.set(node.id, node);

      const { height, width, ...style } = node.style!;

      const isCollection =
        node.data?.dmnObject?.__$$element === "inputData"
          ? (allDataTypesById.get(
              allTopLevelItemDefinitionUniqueNames.get(node.data.dmnObject.variable?.["@_typeRef"] ?? "") ?? ""
            )?.itemDefinition?.["@_isCollection"] ?? false)
          : node.data?.dmnObject?.__$$element === "decision"
            ? (allDataTypesById.get(
                allTopLevelItemDefinitionUniqueNames.get(node.data.dmnObject.variable?.["@_typeRef"] ?? "") ?? ""
              )?.itemDefinition?.["@_isCollection"] ?? false)
            : false;

      const label =
        node.data?.dmnObject?.__$$element === "group"
          ? (node.data.dmnObject?.["@_label"] ?? node.data?.dmnObject?.["@_name"] ?? "<Empty>")
          : node.data?.dmnObject?.__$$element === "textAnnotation"
            ? (node.data.dmnObject?.["@_label"] ?? node.data?.dmnObject?.text?.__$$text ?? "<Empty>")
            : buildFeelQNameFromXmlQName({
                namedElement: node.data!.dmnObject!,
                importsByNamespace,
                model: thisDmn.model.definitions,
                namedElementQName: node.data!.dmnObjectQName,
                relativeToNamespace: thisDmn.model.definitions["@_namespace"],
              }).full;

      return (
        <g data-kie-dmn-node-id={node.id} key={node.id}>
          {node.type === NODE_TYPES.inputData &&
            (isAlternativeInputDataShape ? (
              <AlternativeInputDataNodeSvg
                width={node.width!}
                height={node.height!}
                x={node.positionAbsolute!.x}
                y={node.positionAbsolute!.y}
                {...style}
                {...(shapeStyle as any)}
                isIcon={false}
                isCollection={isCollection}
              />
            ) : (
              <InputDataNodeSvg
                width={node.width!}
                height={node.height!}
                x={node.positionAbsolute!.x}
                y={node.positionAbsolute!.y}
                {...style}
                {...(shapeStyle as any)}
                isCollection={isCollection}
              />
            ))}
          {node.type === NODE_TYPES.decision && (
            <DecisionNodeSvg
              width={node.width!}
              height={node.height!}
              x={node.positionAbsolute!.x}
              y={node.positionAbsolute!.y}
              {...style}
              {...(shapeStyle as any)}
              isCollection={isCollection}
              hasHiddenRequirements={node.data.hasHiddenRequirements ?? false}
            />
          )}
          {node.type === NODE_TYPES.bkm && (
            <BkmNodeSvg
              width={node.width!}
              height={node.height!}
              x={node.positionAbsolute!.x}
              y={node.positionAbsolute!.y}
              {...style}
              {...(shapeStyle as any)}
              hasHiddenRequirements={node.data.hasHiddenRequirements ?? false}
            />
          )}
          {node.type === NODE_TYPES.knowledgeSource && (
            <KnowledgeSourceNodeSvg
              width={node.width!}
              height={node.height!}
              x={node.positionAbsolute!.x}
              y={node.positionAbsolute!.y}
              {...style}
              {...(shapeStyle as any)}
              hasHiddenRequirements={node.data.hasHiddenRequirements ?? false}
            />
          )}
          {node.type === NODE_TYPES.decisionService && (
            <DecisionServiceNodeSvg
              width={node.width!}
              height={node.height!}
              x={node.positionAbsolute!.x}
              y={node.positionAbsolute!.y}
              showSectionLabels={false}
              isReadOnly={true}
              {...style}
              {...(shapeStyle as any)}
            />
          )}
          {node.type === NODE_TYPES.group && (
            <GroupNodeSvg
              width={node.width!}
              height={node.height!}
              x={node.positionAbsolute!.x}
              y={node.positionAbsolute!.y}
              {...style}
              {...(shapeStyle as any)}
            />
          )}
          {node.type === NODE_TYPES.textAnnotation && (
            <TextAnnotationNodeSvg
              width={node.width!}
              height={node.height!}
              x={node.positionAbsolute!.x}
              y={node.positionAbsolute!.y}
              {...style}
              {...(shapeStyle as any)}
            />
          )}
          {node.type === NODE_TYPES.unknown && (
            <UnknownNodeSvg
              width={node.width!}
              height={node.height!}
              x={node.positionAbsolute!.x}
              y={node.positionAbsolute!.y}
              {...style}
              {...(shapeStyle as any)}
            />
          )}
          <>
            {(() => {
              const labelLines = label.split("\n");
              const alignmentProps = getNodeLabelSvgTextAlignmentProps(
                node,
                getNodeLabelPosition({ nodeType: node.type as NodeType, isAlternativeInputDataShape }),
                labelAlignment
              );
              return labelLines.map((labelLine, i) => (
                <Text
                  key={i}
                  lineHeight={fontStyle.lineHeight}
                  style={{ ...fontStyle }}
                  dy={getNodeLabelLineDy(alignmentProps.verticalAnchor, i, labelLines.length)}
                  {...alignmentProps}
                >
                  {labelLine}
                </Text>
              ));
            })()}
          </>
        </g>
      );
    });

    return { nodesSvg, nodesById };
  }, [
    allDataTypesById,
    allTopLevelItemDefinitionUniqueNames,
    importsByNamespace,
    isAlternativeInputDataShape,
    nodes,
    thisDmn.model.definitions,
  ]);

  return (
    <>
      <EdgeMarkers />
      {edges.map((e) => {
        const s = nodesById?.get(e.source);
        const t = nodesById?.get(e.target);
        const { path } = getSnappedMultiPointAnchoredEdgePath({
          snapGrid,
          dmnEdge: e.data?.dmnEdge,
          dmnShapeSource: e.data?.dmnShapeSource,
          dmnShapeTarget: e.data?.dmnShapeTarget,
          sourceNodeBounds: {
            x: s?.positionAbsolute?.x,
            y: s?.positionAbsolute?.y,
            width: s?.width,
            height: s?.height,
          },
          targetNodeBounds: {
            x: t?.positionAbsolute?.x,
            y: t?.positionAbsolute?.y,
            width: t?.width,
            height: t?.height,
          },
        });
        return (
          <React.Fragment key={e.id}>
            {e.type === EDGE_TYPES.informationRequirement && <InformationRequirementPath d={path} />}
            {e.type === EDGE_TYPES.knowledgeRequirement && <KnowledgeRequirementPath d={path} />}
            {e.type === EDGE_TYPES.authorityRequirement && (
              <AuthorityRequirementPath d={path} centerToConnectionPoint={true} />
            )}
            {e.type === EDGE_TYPES.association && <AssociationPath d={path} />}
          </React.Fragment>
        );
      })}
      {nodesSvg}
    </>
  );
}
