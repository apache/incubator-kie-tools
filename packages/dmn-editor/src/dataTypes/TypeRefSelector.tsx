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

import { DmnBuiltInDataType, DmnDataType, generateUuid } from "@kie-tools/boxed-expression-component/dist/api";
import { Select, SelectGroup, SelectList, SelectOption } from "@patternfly/react-core/dist/js/components/Select";
import { MenuToggle } from "@patternfly/react-core/dist/js/components/MenuToggle";
import { TextInputGroup, TextInputGroupMain } from "@patternfly/react-core/dist/js/components/TextInputGroup";
import * as React from "react";
import { useCallback, useRef, useState, useMemo } from "react";
import { TypeRefLabel } from "./TypeRefLabel";
import { ArrowUpIcon } from "@patternfly/react-icons/dist/js/icons/arrow-up-icon";
import { DmnEditorTab } from "../store/Store";
import { useDmnEditorStore, useDmnEditorStoreApi } from "../store/StoreContext";
import { Button, ButtonVariant } from "@patternfly/react-core/dist/js/components/Button";
import { DataType } from "./DataTypes";
import { builtInFeelTypeNames, builtInFeelTypes } from "./BuiltInFeelTypes";
import { Flex } from "@patternfly/react-core/dist/js/layouts/Flex";
import { useInViewSelect } from "../responsiveness/useInViewSelect";
import { useExternalModels } from "../includedModels/DmnEditorDependenciesContext";
import { useDmnEditorI18n } from "../i18n";

export type OnTypeRefChange = (newDataType: string | undefined) => void;
export type OnCreateDataType = (newDataTypeName: string) => void;

// Contains characters that are not allowed in data type names, so it can't clash with an existing one.
const CREATE_DATA_TYPE_OPTION_VALUE = "<create-data-type>";
export type OnToggle = (isExpanded: boolean) => void;

export function TypeRefSelector({
  zoom,
  heightRef,
  onChange,
  typeRef,
  isDisabled,
  menuAppendTo,
  onCreate,
  onToggle,
  removeDataTypes,
}: {
  zoom?: number;
  heightRef: React.RefObject<HTMLElement>;
  isDisabled?: boolean;
  typeRef: string | undefined;
  onChange: OnTypeRefChange;
  onCreate?: OnCreateDataType;
  onToggle?: OnToggle;
  menuAppendTo?: "parent" | HTMLElement | (() => HTMLElement);
  removeDataTypes?: DataType[];
}) {
  const { i18n } = useDmnEditorI18n();
  const [isOpen, setOpen] = useState(false);
  const { externalModelsByNamespace } = useExternalModels();
  const selectedDataType = useDmnEditorStore((s) =>
    typeRef
      ? s.computed(s).getDataTypes(externalModelsByNamespace).allTopLevelDataTypesByFeelName.get(typeRef)
      : undefined
  );

  const _onToggle = useCallback(
    (isExpanded: boolean) => {
      onToggle?.(isExpanded);
      setOpen(isExpanded);
      if (!isExpanded) {
        setFilterValue("");
      }
    },
    [onToggle]
  );

  const dmnEditorStoreApi = useDmnEditorStoreApi();

  const { customDataTypes, externalDataTypes } = useDmnEditorStore((state) => {
    const customDataTypes: DataType[] = [];
    const externalDataTypes: DataType[] = [];

    [...state.computed(state).getDataTypes(externalModelsByNamespace).allTopLevelDataTypesByFeelName.values()].forEach(
      (s) => {
        if (s.parentId) {
          return; // Not top-level.
        }

        if (s.namespace === state.dmn.model.definitions["@_namespace"]) {
          if ((removeDataTypes ?? []).findIndex((removeDataType) => removeDataType.feelName === s.feelName) < 0) {
            customDataTypes.push(s);
          }
        } else {
          externalDataTypes.push(s);
        }
      }
    );

    return { customDataTypes, externalDataTypes };
  });

  const exists = selectedDataType || (typeRef && builtInFeelTypeNames.has(typeRef));

  const id = generateUuid();

  const toggleRef = useRef<HTMLButtonElement>(null);

  const { maxHeight, direction } = useInViewSelect(heightRef ?? { current: document.body }, toggleRef, zoom ?? 1);

  const buildSelectGroups = useMemo(
    () =>
      (
        builtInFeelTypes: DmnDataType[],
        customDataTypes: DataType[],
        externalDataTypes: DataType[],
        searchText = ""
      ): React.ReactElement[] => {
        const filteredBuiltInFeelTypes = builtInFeelTypes.filter(
          (dt) => !searchText || (dt.name || "").toLowerCase().includes(searchText.toLowerCase())
        );
        const filteredCustomDataTypes = customDataTypes.filter(
          (dt) => !searchText || (dt.feelName || "").toLowerCase().includes(searchText.toLowerCase())
        );
        const filteredExternalDataTypes = externalDataTypes.filter(
          (dt) => !searchText || (dt.feelName || "").toLowerCase().includes(searchText.toLowerCase())
        );

        const selectGroups = [];
        if (filteredBuiltInFeelTypes.length > 0 || !searchText) {
          selectGroups.push(
            <SelectGroup label={i18n.dataTypes.builtIn} key="builtin">
              <SelectList>
                {filteredBuiltInFeelTypes.map((dt) => (
                  <SelectOption key={dt.name} value={dt.name}>
                    {dt.name}
                  </SelectOption>
                ))}
              </SelectList>
            </SelectGroup>
          );
        }
        if (filteredCustomDataTypes.length > 0 || !searchText) {
          selectGroups.push(
            <SelectGroup label={i18n.dataTypes.custom} key="custom">
              <SelectList>
                {filteredCustomDataTypes.length > 0 ? (
                  filteredCustomDataTypes.map((dt) => (
                    <SelectOption key={dt.feelName} value={dt.feelName}>
                      {dt.feelName}
                      &nbsp;
                      <TypeRefLabel
                        typeRef={dt.itemDefinition.typeRef?.__$$text}
                        relativeToNamespace={dt.namespace}
                        isCollection={dt.itemDefinition?.["@_isCollection"]}
                      />
                    </SelectOption>
                  ))
                ) : (
                  <SelectOption key={"None"} value={i18n.none} isDisabled={true}>
                    {i18n.none}
                  </SelectOption>
                )}
              </SelectList>
            </SelectGroup>
          );
        }
        if (filteredExternalDataTypes.length > 0 || !searchText) {
          selectGroups.push(
            <SelectGroup label={i18n.dataTypes.external} key="external">
              <SelectList>
                {filteredExternalDataTypes.length > 0 ? (
                  filteredExternalDataTypes.map((dt) => (
                    <SelectOption key={dt.feelName} value={dt.feelName}>
                      {dt.feelName}
                      &nbsp;
                      <TypeRefLabel
                        typeRef={dt.itemDefinition.typeRef?.__$$text}
                        relativeToNamespace={dt.namespace}
                        isCollection={dt.itemDefinition?.["@_isCollection"]}
                      />
                    </SelectOption>
                  ))
                ) : (
                  <SelectOption key={"None"} value={i18n.none} isDisabled={true}>
                    {i18n.none}
                  </SelectOption>
                )}
              </SelectList>
            </SelectGroup>
          );
        }
        return selectGroups;
      },
    [i18n]
  );

  const [filterValue, setFilterValue] = useState("");

  const trimmedFilterValue = filterValue.trim();
  const canCreateDataType =
    !!onCreate &&
    trimmedFilterValue.length > 0 &&
    ![
      ...builtInFeelTypes.map((dt) => dt.name),
      ...customDataTypes.map((dt) => dt.feelName),
      ...externalDataTypes.map((dt) => dt.feelName),
    ].includes(trimmedFilterValue);

  return (
    <Flex
      id={id}
      justifyContent={{ default: "justifyContentFlexStart" }}
      flexWrap={{ default: "nowrap" }}
      spaceItems={{ default: "spaceItemsNone" }}
    >
      {selectedDataType?.itemDefinition && (
        <Button
          title={i18n.dataTypes.jumpToDefinition}
          className={"kie-dmn-editor--data-type-jump-to-definition"}
          variant={ButtonVariant.control}
          onClick={(e) =>
            dmnEditorStoreApi.setState((state) => {
              state.navigation.tab = DmnEditorTab.DATA_TYPES;
              state.dataTypesEditor.activeItemDefinitionId = selectedDataType?.itemDefinition?.["@_id"];
            })
          }
        >
          <ArrowUpIcon />
        </Button>
      )}
      <Select
        className={!exists && typeRef ? "kie-dmn-editor--type-ref-selector-invalid-value" : undefined}
        isOpen={isOpen}
        isScrollable
        maxMenuHeight={maxHeight ? `${maxHeight}px` : undefined}
        selected={typeRef ?? DmnBuiltInDataType.Undefined}
        onOpenChange={_onToggle}
        onSelect={(_e, v) => {
          _onToggle(false);
          setFilterValue("");
          if (v === CREATE_DATA_TYPE_OPTION_VALUE) {
            onCreate?.(trimmedFilterValue);
            return;
          }
          onChange(v === DmnBuiltInDataType.Undefined ? undefined : (v as string));
        }}
        popperProps={{
          direction,
          minWidth: "300px",
          appendTo: menuAppendTo === "parent" ? "inline" : (menuAppendTo ?? document.body),
        }}
        onWheelCapture={(e) => e.stopPropagation()}
        toggle={{
          toggleRef,
          toggleNode: (
            <MenuToggle
              ref={toggleRef}
              variant="typeahead"
              isFullWidth
              isDisabled={isDisabled}
              isExpanded={isOpen}
              onClick={() => _onToggle(!isOpen)}
            >
              <TextInputGroup isPlain isDisabled={isDisabled}>
                <TextInputGroupMain
                  value={isOpen ? filterValue : (typeRef ?? DmnBuiltInDataType.Undefined)}
                  placeholder={i18n.dataTypes.selectDataType}
                  onClick={() => _onToggle(!isOpen)}
                  onChange={(_e, v) => {
                    setFilterValue(v);
                    !isOpen && _onToggle(true);
                  }}
                  autoComplete="off"
                  role="combobox"
                  isExpanded={isOpen}
                  aria-label={i18n.dataTypes.selectDataType}
                />
              </TextInputGroup>
            </MenuToggle>
          ),
        }}
      >
        {buildSelectGroups(builtInFeelTypes, customDataTypes, externalDataTypes, filterValue)}
        {canCreateDataType && (
          <SelectList>
            <SelectOption key="create-data-type" value={CREATE_DATA_TYPE_OPTION_VALUE}>
              {i18n.dataTypes.createDataType(trimmedFilterValue)}
            </SelectOption>
          </SelectList>
        )}
      </Select>
    </Flex>
  );
}
