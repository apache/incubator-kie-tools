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
  BEE_TABLE_ROW_INDEX_COLUMN_WIDTH,
  DECISION_TABLE_ANNOTATION_DEFAULT_WIDTH,
  DECISION_TABLE_INPUT_DEFAULT_WIDTH,
  DECISION_TABLE_OUTPUT_DEFAULT_WIDTH,
} from "../../resizing/WidthConstants";

export enum DecisionTableColumnType {
  InputClause = "input",
  OutputClause = "output",
  Annotation = "annotation",
}

function getDefaultWidthForColumnType(groupType: DecisionTableColumnType): number {
  switch (groupType) {
    case DecisionTableColumnType.InputClause:
      return DECISION_TABLE_INPUT_DEFAULT_WIDTH;
    case DecisionTableColumnType.OutputClause:
      return DECISION_TABLE_OUTPUT_DEFAULT_WIDTH;
    case DecisionTableColumnType.Annotation:
      return DECISION_TABLE_ANNOTATION_DEFAULT_WIDTH;
  }
}

function getDefaultWidthAtTableIndex(tableIndex: number, inputCount: number, outputCount: number): number {
  if (tableIndex === 0) {
    return BEE_TABLE_ROW_INDEX_COLUMN_WIDTH;
  }
  if (tableIndex <= inputCount) {
    return DECISION_TABLE_INPUT_DEFAULT_WIDTH;
  }
  if (tableIndex <= inputCount + outputCount) {
    return DECISION_TABLE_OUTPUT_DEFAULT_WIDTH;
  }
  return DECISION_TABLE_ANNOTATION_DEFAULT_WIDTH;
}

export function getNextDecisionTableWidthsAfterColumnAdded(args: {
  prevWidths: number[];
  beforeIndex: number;
  columnsCount: number;
  groupType: DecisionTableColumnType;
  inputCount: number;
  outputCount: number;
}): number[] {
  const defaultWidth = getDefaultWidthForColumnType(args.groupType);
  const insertAtIndex = args.beforeIndex + 1; // + 1 to account for the rowIndex column.
  const nextValues = [...args.prevWidths];

  for (let i = nextValues.length; i < insertAtIndex; i++) {
    nextValues.push(getDefaultWidthAtTableIndex(i, args.inputCount, args.outputCount));
  }

  return [
    ...nextValues.slice(0, insertAtIndex),
    ...Array<number>(args.columnsCount).fill(defaultWidth),
    ...nextValues.slice(insertAtIndex),
  ];
}
