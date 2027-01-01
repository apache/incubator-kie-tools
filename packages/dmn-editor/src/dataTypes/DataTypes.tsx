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
import { useCallback, useMemo, useState, useEffect } from "react";
import { DMN_LATEST__tItemDefinition } from "@kie-tools/dmn-marshaller";
import { Normalized } from "@kie-tools/dmn-marshaller/dist/normalization/normalize";
import { getNewDmnIdRandomizer } from "@kie-tools/dmn-marshaller/dist/idRandomizer/dmnIdRandomizer";
import {
  Drawer,
  DrawerContent,
  DrawerContentBody,
  DrawerPanelContent,
} from "@patternfly/react-core/dist/js/components/Drawer";
import { Flex } from "@patternfly/react-core/dist/js/layouts/Flex";
import { InfrastructureIcon } from "@patternfly/react-icons/dist/js/icons/infrastructure-icon";
import { PlusCircleIcon } from "@patternfly/react-icons/dist/js/icons/plus-circle-icon";
import { State } from "../store/Store";
import { useDmnEditorStore, useDmnEditorStoreApi } from "../store/StoreContext";
import { DataTypesEmptyState } from "./DataTypesEmptyState";
import { DataTypePanel } from "./DataTypePanel";
import { findDataTypeById, isStruct } from "./DataTypeSpec";
import { DataTypeName } from "./DataTypeName";
import { Label } from "@patternfly/react-core/dist/js/components/Label";
import { DMN16_SPEC } from "@kie-tools/dmn-marshaller/dist/schemas/dmn-1_6/Dmn16Spec";
import { invalidInlineFeelNameStyle } from "../feel/InlineFeelNameInput";
import { Dropdown, DropdownItem, DropdownList } from "@patternfly/react-core/dist/js/components/Dropdown";
import { MenuToggle, MenuToggleAction } from "@patternfly/react-core/dist/js/components/MenuToggle";
import { PasteIcon } from "@patternfly/react-icons/dist/js/icons/paste-icon";
import { InputGroup, InputGroupItem } from "@patternfly/react-core/dist/js/components/InputGroup";
import { SearchInput } from "@patternfly/react-core/dist/js/components/SearchInput";
import { Tooltip } from "@patternfly/react-core/dist/js/components/Tooltip";
import {
  ImportJavaClassesWizard,
  ImportJavaClassesI18nDictionariesProvider,
} from "@kie-tools/import-java-classes-component";
import {
  DMN_EDITOR_DATA_TYPES_CLIPBOARD_MIME_TYPE,
  DmnEditorDataTypesClipboard,
  getClipboard,
} from "../clipboard/Clipboard";
import { addTopLevelItemDefinition as _addTopLevelItemDefinition } from "../mutations/addTopLevelItemDefinition";
import { useExternalModels } from "../includedModels/DmnEditorDependenciesContext";
import { useSettings } from "../settings/DmnEditorSettingsContext";
import { ImportJavaClassesDropdownItem, ImportJavaClassNameConflictsModal } from "./ImportJavaClasses";
import { useImportJavaClasses } from "./useImportJavaClasses";
import { useDmnEditorI18n } from "../i18n";

export type DataType = {
  itemDefinition: Normalized<DMN_LATEST__tItemDefinition>;
  parentId: string | undefined;
  parents: Set<string>;
  index: number;
  namespace: string;
  feelName: string;
  children?: DataType[];
};
export type DataTypeTreeViewDataItem = {};
export type DataTypeIndex = Map<string, DataType>;

export type AddItemComponent = (
  id: string,
  how: "unshift" | "push",
  partial?: Partial<Normalized<DMN_LATEST__tItemDefinition>>
) => void;
export type AddTopLevelItemDefinition = (partial: Partial<Normalized<DMN_LATEST__tItemDefinition>>) => void;

export type EditItemDefinition = (
  id: string,
  consumer: (
    itemDefinition: Normalized<DMN_LATEST__tItemDefinition>,
    items: Normalized<DMN_LATEST__tItemDefinition>[],
    index: number,
    all: Normalized<DMN_LATEST__tItemDefinition>[],
    state: State
  ) => void
) => void;

export function DataTypes() {
  const { i18n, locale } = useDmnEditorI18n();
  const thisDmnsNamespace = useDmnEditorStore((s) => s.dmn.model.definitions["@_namespace"]);
  const dmnEditorStoreApi = useDmnEditorStoreApi();
  const activeItemDefinitionId = useDmnEditorStore((s) => s.dataTypesEditor.activeItemDefinitionId);
  const { isReadOnly, isImportDataTypesFromJavaClassesSupported, javaCodeCompletionService } = useSettings();

  const [filter, setFilter] = useState("");
  const { externalModelsByNamespace } = useExternalModels();
  const allTopLevelItemDefinitionUniqueNames = useDmnEditorStore(
    (s) => s.computed(s).getDataTypes(externalModelsByNamespace).allTopLevelItemDefinitionUniqueNames
  );
  const allDataTypesById = useDmnEditorStore(
    (s) => s.computed(s).getDataTypes(externalModelsByNamespace).allDataTypesById
  );
  const dataTypesTree = useDmnEditorStore((s) => s.computed(s).getDataTypes(externalModelsByNamespace).dataTypesTree);

  const [isOpenImportJavaClassesWizard, setOpenImportJavaClassesWizard] = useState(false);
  const {
    conflictsClasses,
    handleConflictAction,
    handleImportJavaClasses,
    isConflictsOccured,
    handleCloseConflictsModal,
  } = useImportJavaClasses();
  const handleImportJavaClassButtonClick = useCallback(() => {
    setAddDataTypeDropdownOpen(false);
    setOpenImportJavaClassesWizard((prevState) => !prevState);
  }, []);

  useEffect(() => {
    if (isOpenImportJavaClassesWizard || isConflictsOccured) {
      setAddDataTypeDropdownOpen(false);
    }
  }, [isOpenImportJavaClassesWizard, isConflictsOccured]);

  const activeDataType = useMemo(() => {
    return activeItemDefinitionId ? allDataTypesById.get(activeItemDefinitionId) : undefined;
  }, [activeItemDefinitionId, allDataTypesById]);

  const filteredTree = useMemo(
    () => dataTypesTree.filter(({ feelName: dataType }) => dataType.toLowerCase().includes(filter.toLowerCase())),
    [filter, dataTypesTree]
  );

  const editItemDefinition = useCallback<EditItemDefinition>(
    (id, consumer) => {
      dmnEditorStoreApi.setState((state) => {
        const { itemDefinition, items, index } = findDataTypeById({
          definitions: state.dmn.model.definitions,
          itemDefinitionId: id,
          allDataTypesById,
        });

        state.dmn.model.definitions.itemDefinition ??= [];
        consumer(itemDefinition, items, index, state.dmn.model.definitions.itemDefinition, state);
      });
    },
    [allDataTypesById, dmnEditorStoreApi]
  );

  const addTopLevelItemDefinition = useCallback<AddTopLevelItemDefinition>(
    (partial) => {
      dmnEditorStoreApi.setState((state) => {
        const newItemDefinition = _addTopLevelItemDefinition({
          definitions: state.dmn.model.definitions,
          partial,
        });
        state.dataTypesEditor.activeItemDefinitionId = newItemDefinition["@_id"];
        state.focus.consumableId = newItemDefinition["@_id"];
      });
    },
    [dmnEditorStoreApi]
  );

  const pasteTopLevelItemDefinition = useCallback(() => {
    if (isReadOnly) {
      return;
    }
    navigator.clipboard.readText().then((text) => {
      const clipboard = getClipboard<DmnEditorDataTypesClipboard>(text, DMN_EDITOR_DATA_TYPES_CLIPBOARD_MIME_TYPE);
      if (!clipboard) {
        return;
      }

      getNewDmnIdRandomizer()
        .ack({
          json: clipboard.itemDefinitions,
          type: "DMN16__tDefinitions",
          attr: "itemDefinition",
        })
        .randomize({ skipAlreadyAttributedIds: false });

      for (const itemDefinition of clipboard.itemDefinitions) {
        addTopLevelItemDefinition(itemDefinition);
      }
    });
  }, [addTopLevelItemDefinition, isReadOnly]);

  const [isAddDataTypeDropdownOpen, setAddDataTypeDropdownOpen] = useState(false);

  const addDataTypesDropdownItems = useMemo(() => {
    const dropdownItems = [
      <DropdownItem
        key={"paste"}
        onClick={() => pasteTopLevelItemDefinition()}
        style={{ minWidth: "240px" }}
        icon={<PasteIcon />}
      >
        {i18n.dataTypes.paste}
      </DropdownItem>,
    ];
    if (isImportDataTypesFromJavaClassesSupported && javaCodeCompletionService) {
      dropdownItems.unshift(
        <ImportJavaClassesI18nDictionariesProvider key={"import-java-classes"} locale={locale}>
          <ImportJavaClassesDropdownItem
            javaCodeCompletionService={javaCodeCompletionService}
            onClick={handleImportJavaClassButtonClick}
          />
        </ImportJavaClassesI18nDictionariesProvider>
      );
    }
    return dropdownItems;
  }, [
    isImportDataTypesFromJavaClassesSupported,
    javaCodeCompletionService,
    handleImportJavaClassButtonClick,
    pasteTopLevelItemDefinition,
    i18n.dataTypes.paste,
    locale,
  ]);

  return (
    <>
      {(dataTypesTree.length <= 0 && (
        <DataTypesEmptyState
          onAdd={() => addTopLevelItemDefinition({ typeRef: undefined })}
          onPaste={pasteTopLevelItemDefinition}
        />
      )) || (
        <Drawer isExpanded={true} isInline={true} position={"left"} className={"kie-dmn-editor--data-types-container"}>
          <DrawerContent
            panelContent={
              <DrawerPanelContent
                isResizable={true}
                minSize={"300px"}
                defaultSize={"400px"}
                data-testid={"kie-tools--dmn-editor--data-types-list"}
              >
                <Flex
                  justifyContent={{ default: "justifyContentSpaceBetween" }}
                  alignItems={{ default: "alignItemsCenter" }}
                  className={"kie-dmn-editor--data-types-filter kie-dmn-editor--sticky-top-glass-header"}
                >
                  <InputGroup>
                    <InputGroupItem isFill>
                      <SearchInput
                        placeholder={i18n.filter}
                        value={filter}
                        onChange={(_event, value) => setFilter(value)}
                        onClear={() => setFilter("")}
                      />
                    </InputGroupItem>

                    {!isReadOnly && (
                      <Dropdown
                        onSelect={() => setAddDataTypeDropdownOpen(false)}
                        onOpenChange={setAddDataTypeDropdownOpen}
                        popperProps={{ appendTo: document.body, position: "right" }}
                        toggle={(toggleRef) => (
                          <MenuToggle
                            ref={toggleRef}
                            id="add-data-type-toggle"
                            splitButtonOptions={{
                              items: [
                                <Tooltip key="add-data-type-action" content={i18n.dataTypes.newDataType}>
                                  <MenuToggleAction
                                    aria-label="Add Data Type"
                                    onClick={() => addTopLevelItemDefinition({ typeRef: undefined })}
                                  >
                                    <PlusCircleIcon />
                                  </MenuToggleAction>
                                </Tooltip>,
                              ],
                              variant: "action",
                            }}
                            isExpanded={isAddDataTypeDropdownOpen}
                            onClick={() => setAddDataTypeDropdownOpen((prev) => !prev)}
                          />
                        )}
                        isOpen={isAddDataTypeDropdownOpen}
                      >
                        <DropdownList>{addDataTypesDropdownItems}</DropdownList>
                      </Dropdown>
                    )}
                  </InputGroup>
                </Flex>
                <div className={`kie-dmn-editor--data-types-nav`}>
                  {filteredTree.map(({ namespace, itemDefinition, feelName }) => {
                    const isActive =
                      itemDefinition["@_id"] === activeDataType?.itemDefinition["@_id"] ||
                      (activeDataType?.parents.has(itemDefinition["@_id"]!) ?? false);

                    return (
                      <Flex
                        key={itemDefinition["@_id"]}
                        flexWrap={{ default: "nowrap" }}
                        spaceItems={{ default: "spaceItemsNone" }}
                        onClick={() =>
                          dmnEditorStoreApi.setState((state) => {
                            state.dataTypesEditor.activeItemDefinitionId = itemDefinition["@_id"]!;
                          })
                        }
                        justifyContent={{ default: "justifyContentFlexStart" }}
                        alignItems={{ default: "alignItemsCenter" }}
                        className={`kie-dmn-editor--data-types-nav-item ${isActive ? "active" : ""}`}
                      >
                        <InfrastructureIcon
                          style={{ display: "inline", opacity: isStruct(itemDefinition) ? 1 : 0, minWidth: "1em" }}
                        />
                        {(namespace === thisDmnsNamespace && (
                          <DataTypeName
                            relativeToNamespace={thisDmnsNamespace}
                            isReadOnly={isReadOnly || namespace !== thisDmnsNamespace}
                            itemDefinition={itemDefinition}
                            isActive={isActive}
                            editMode={"double-click"}
                            enableAutoFocusing={false} // Let the auto-focusing mechanism go for the title component
                            onGetAllUniqueNames={() => allTopLevelItemDefinitionUniqueNames}
                          />
                        )) || (
                          <>
                            <Label style={{ marginLeft: "8px" }}>{i18n.dataTypes.external}</Label>
                            <div
                              className={`kie-dmn-editor--editable-node-name-input top-left grow`}
                              style={
                                DMN16_SPEC.namedElement.isValidName(
                                  itemDefinition["@_id"]!,
                                  feelName,
                                  allTopLevelItemDefinitionUniqueNames
                                )
                                  ? {}
                                  : invalidInlineFeelNameStyle
                              }
                            >
                              {`${feelName}`}
                            </div>
                          </>
                        )}
                      </Flex>
                    );
                  })}
                </div>
              </DrawerPanelContent>
            }
          >
            <DrawerContentBody>
              {activeDataType && (
                <DataTypePanel
                  isReadOnly={isReadOnly || activeDataType.namespace !== thisDmnsNamespace}
                  dataType={activeDataType}
                  allDataTypesById={allDataTypesById}
                  editItemDefinition={editItemDefinition}
                />
              )}
              {isOpenImportJavaClassesWizard && javaCodeCompletionService && (
                <ImportJavaClassesI18nDictionariesProvider locale={locale}>
                  <ImportJavaClassesWizard
                    javaCodeCompletionService={javaCodeCompletionService}
                    isOpen={isOpenImportJavaClassesWizard}
                    onSave={handleImportJavaClasses}
                    onClose={handleImportJavaClassButtonClick}
                  />
                </ImportJavaClassesI18nDictionariesProvider>
              )}
              {isConflictsOccured && conflictsClasses?.length > 0 && (
                <ImportJavaClassNameConflictsModal
                  isOpen={isConflictsOccured}
                  handleConfirm={handleConflictAction}
                  conflictedJavaClasses={conflictsClasses}
                  onClose={handleCloseConflictsModal}
                />
              )}
            </DrawerContentBody>
          </DrawerContent>
        </Drawer>
      )}
    </>
  );
}
