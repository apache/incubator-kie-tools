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

import { DmnBuiltInDataType } from "@kie-tools/boxed-expression-component/dist/api";
import { Button, ButtonVariant } from "@patternfly/react-core/dist/js/components/Button";
import { Divider } from "@patternfly/react-core/dist/js/components/Divider";
import { PageSection } from "@patternfly/react-core/dist/js/components/Page";
import { Switch } from "@patternfly/react-core/dist/js/components/Switch";
import { TextArea } from "@patternfly/react-core/dist/js/components/TextArea";
import { Title } from "@patternfly/react-core/dist/js/components/Title";
import { Flex, FlexItem } from "@patternfly/react-core/dist/js/layouts/Flex";
import * as React from "react";
import { useCallback, useMemo, useState } from "react";
import { useDmnEditorStore, useDmnEditorStoreApi } from "../store/StoreContext";
import { TypeRefSelector } from "./TypeRefSelector";
import { Dropdown, DropdownItem, DropdownList } from "@patternfly/react-core/dist/js/components/Dropdown";
import { MenuToggle } from "@patternfly/react-core/dist/js/components/MenuToggle";
import EllipsisVIcon from "@patternfly/react-icons/dist/js/icons/ellipsis-v-icon";
import { DataType, DataTypeIndex, EditItemDefinition, AddItemComponent } from "./DataTypes";
import { DataTypeName } from "./DataTypeName";
import { ItemComponentsTable } from "./ItemComponentsTable";
import { getNewItemDefinition, isStruct } from "./DataTypeSpec";
import { TrashIcon } from "@patternfly/react-icons/dist/js/icons/trash-icon";
import { Label } from "@patternfly/react-core/dist/js/components/Label";
import { CopyIcon } from "@patternfly/react-icons/dist/js/icons/copy-icon";
import { UniqueNameIndex } from "@kie-tools/dmn-marshaller/dist/schemas/dmn-1_6/Dmn16Spec";
import { buildFeelQNameFromNamespace } from "../feel/buildFeelQName";
import { buildClipboardFromDataType } from "../clipboard/Clipboard";
import { ConstraintsFromAllowedValuesAttribute, ConstraintsFromTypeConstraintAttribute } from "./Constraints";
import { original } from "immer";
import { builtInFeelTypeNames } from "./BuiltInFeelTypes";
import { useDmnEditor } from "../DmnEditorContext";
import { useResolvedTypeRef } from "./useResolvedTypeRef";
import { useExternalModels } from "../includedModels/DmnEditorDependenciesContext";
import { Alert } from "@patternfly/react-core/dist/js/components/Alert/Alert";
import { Popover } from "@patternfly/react-core/dist/js/components/Popover";
import { InfoAltIcon } from "@patternfly/react-icons/dist/js/icons/info-alt-icon";
import { useDmnEditorI18n } from "../i18n";
import { I18nWrappedTemplate } from "@kie-tools-core/i18n/dist/react-components";

export function DataTypePanel({
  isReadOnly,
  dataType,
  allDataTypesById,
  editItemDefinition,
}: {
  isReadOnly: boolean;
  dataType: DataType;
  allDataTypesById: DataTypeIndex;
  editItemDefinition: EditItemDefinition;
}) {
  const { i18n } = useDmnEditorI18n();
  const thisDmnsNamespace = useDmnEditorStore((s) => s.dmn.model.definitions["@_namespace"]);

  const toggleStruct = useCallback(
    (isChecked: boolean) => {
      if (isReadOnly) {
        return;
      }

      editItemDefinition(dataType.itemDefinition["@_id"]!, (itemDefinition) => {
        if (isChecked) {
          itemDefinition.typeRef = undefined;
          itemDefinition.itemComponent = [];
          itemDefinition.typeConstraint = undefined;
          itemDefinition.allowedValues = undefined;
        } else {
          itemDefinition.typeRef = { __$$text: DmnBuiltInDataType.Any };
          itemDefinition.itemComponent = undefined;
        }
      });
    },
    [dataType.itemDefinition, editItemDefinition, isReadOnly]
  );

  const toggleCollection = useCallback(
    (isChecked: boolean) => {
      if (isReadOnly) {
        return;
      }

      editItemDefinition(dataType.itemDefinition["@_id"]!, (itemDefinition) => {
        itemDefinition["@_isCollection"] = isChecked;
        if (isChecked === true) {
          itemDefinition.allowedValues = itemDefinition.typeConstraint
            ? {
                ...itemDefinition.typeConstraint,
              }
            : undefined;

          itemDefinition.typeConstraint = undefined;
        } else {
          itemDefinition.typeConstraint = itemDefinition.allowedValues
            ? {
                ...itemDefinition.allowedValues,
              }
            : undefined;
          itemDefinition.allowedValues = undefined;
        }
      });
    },
    [dataType.itemDefinition, editItemDefinition, isReadOnly]
  );

  const changeTypeRef = useCallback(
    (typeRef: DmnBuiltInDataType) => {
      if (isReadOnly) {
        return;
      }

      editItemDefinition(dataType.itemDefinition["@_id"]!, (itemDefinition) => {
        itemDefinition.typeRef = typeRef ? { __$$text: typeRef } : undefined;
        const originalItemDefinition = original(itemDefinition);
        if (originalItemDefinition?.typeRef?.__$$text !== typeRef) {
          itemDefinition.typeConstraint = undefined;
          itemDefinition.allowedValues = undefined;
        }
      });
    },
    [dataType.itemDefinition, editItemDefinition, isReadOnly]
  );

  const changeDescription = useCallback(
    (newDescription: string) => {
      if (isReadOnly) {
        return;
      }

      editItemDefinition(dataType.itemDefinition["@_id"]!, (itemDefinition) => {
        itemDefinition.description = { __$$text: newDescription };
      });
    },
    [dataType.itemDefinition, editItemDefinition, isReadOnly]
  );

  const parents = useMemo(() => {
    const parents: DataType[] = [];

    let cur = dataType;
    while (cur.parentId) {
      const p = allDataTypesById.get(cur.parentId)!;
      parents.unshift(p);
      cur = p;
    }

    return parents;
  }, [dataType, allDataTypesById]);

  const addItemComponent = useCallback<AddItemComponent>(
    (id, how, partial) => {
      if (isReadOnly) {
        return;
      }

      editItemDefinition(id, (itemDefinition, items, index, all, state) => {
        const newItemDefinition = getNewItemDefinition(partial);
        itemDefinition.itemComponent ??= [];
        itemDefinition.itemComponent[how](newItemDefinition);
        state.focus.consumableId = newItemDefinition["@_id"];
      });
    },
    [editItemDefinition, isReadOnly]
  );

  const dmnEditorStoreApi = useDmnEditorStoreApi();

  const [dropdownOpenFor, setDropdownOpenFor] = useState<string | undefined>(undefined);
  const [topLevelDropdownOpen, setTopLevelDropdownOpen] = useState<boolean>(false);
  const { externalModelsByNamespace } = useExternalModels();
  const importsByNamespace = useDmnEditorStore((s) => s.computed(s).importsByNamespace());
  const allTopLevelItemDefinitionUniqueNames = useDmnEditorStore(
    (s) => s.computed(s).getDataTypes(externalModelsByNamespace).allTopLevelItemDefinitionUniqueNames
  );
  const [isCollectionConstraintPopoverOpen, setIsCollectionConstraintPopoverOpen] = useState(false);
  const [isCollectionItemConstraintPopoverOpen, setIsCollectionItemConstraintPopoverOpen] = useState(false);

  const allUniqueNames = useMemo(
    () =>
      !dataType.parentId
        ? allTopLevelItemDefinitionUniqueNames
        : (allDataTypesById.get(dataType.parentId)!.itemDefinition.itemComponent ?? []).reduce<UniqueNameIndex>(
            (acc, s) => acc.set(s["@_name"], s["@_id"]!),
            new Map([...builtInFeelTypeNames].map((s) => [s, s]))
          ),
    [allDataTypesById, allTopLevelItemDefinitionUniqueNames, dataType.parentId]
  );

  const { dmnEditorRootElementRef } = useDmnEditor();

  const resolvedTypeRef = useResolvedTypeRef(dataType.itemDefinition.typeRef?.__$$text, dataType.namespace);

  return (
    <>
      <Flex
        className={`kie-dmn-editor--sticky-top-glass-header kie-dmn-editor--data-type-panel-header ${
          parents.length > 0 || dataType.namespace !== thisDmnsNamespace
            ? "kie-dmn-editor--data-type-panel-header-nested-or-external"
            : ""
        }`}
        justifyContent={{ default: "justifyContentSpaceBetween" }}
        direction={{ default: "row" }}
      >
        <FlexItem>
          <Flex direction={{ default: "column" }} gap={{ default: "gapMd" }}>
            <FlexItem>
              <Flex direction={{ default: "row" }}>
                {dataType.namespace !== thisDmnsNamespace && (
                  <FlexItem>
                    <Label>{i18n.dataTypes.external}</Label>
                  </FlexItem>
                )}
                {parents.length > 0 && (
                  <FlexItem className={"kie-dmn-editor--data-type-parents"}>
                    {parents.map((p) => (
                      <Button
                        key={p.itemDefinition["@_id"]!}
                        variant={ButtonVariant.link}
                        onClick={() => {
                          dmnEditorStoreApi.setState((state) => {
                            state.dataTypesEditor.activeItemDefinitionId = p.itemDefinition["@_id"]!;
                          });
                        }}
                      >
                        {
                          buildFeelQNameFromNamespace({
                            namedElement: p.itemDefinition,
                            importsByNamespace,
                            namespace: p!.namespace,
                            relativeToNamespace: !p.parentId ? thisDmnsNamespace : p.namespace,
                          }).full
                        }
                      </Button>
                    ))}
                  </FlexItem>
                )}
              </Flex>
            </FlexItem>

            <FlexItem>
              <div className={"kie-dmn-editor--data-types-title"}>
                <DataTypeName
                  relativeToNamespace={!dataType.parentId ? thisDmnsNamespace : dataType.namespace}
                  itemDefinition={dataType.itemDefinition}
                  isActive={false}
                  editMode={"hover"}
                  isReadOnly={isReadOnly || dataType.namespace !== thisDmnsNamespace}
                  onGetAllUniqueNames={() => allUniqueNames}
                />
              </div>
            </FlexItem>
          </Flex>
        </FlexItem>
        <FlexItem>
          {/* <Button variant={ButtonVariant.link}>Back</Button>
            <Button variant={ButtonVariant.link}>Forward</Button>
            <span>|</span>
            <Button variant={ButtonVariant.link}>View usages</Button> */}
          <Dropdown
            toggle={(toggleRef) => (
              <MenuToggle
                ref={toggleRef}
                id={"toggle-kebab-top-level"}
                variant="plain"
                aria-label="Actions"
                isExpanded={topLevelDropdownOpen}
                onClick={() => setTopLevelDropdownOpen((prev) => !prev)}
              >
                <EllipsisVIcon />
              </MenuToggle>
            )}
            onSelect={() => setTopLevelDropdownOpen(false)}
            onOpenChange={setTopLevelDropdownOpen}
            isOpen={topLevelDropdownOpen}
            popperProps={{ appendTo: document.body, position: "right" }}
            isPlain={true}
          >
            <DropdownList>
              <DropdownItem key={"id"} isDisabled={true} icon={<></>}>
                <div>
                  <b>{i18n.dataTypes.id} </b>
                  {dataType.itemDefinition["@_id"]}
                </div>
              </DropdownItem>
              <Divider component="li" key={"separator-1"} style={{ marginBottom: "8px" }} />
              <DropdownItem
                key={"copy"}
                icon={<CopyIcon />}
                onClick={() => {
                  const clipboard = buildClipboardFromDataType(dataType, thisDmnsNamespace);
                  navigator.clipboard.writeText(JSON.stringify(clipboard));
                }}
              >
                {i18n.dataTypes.copy}
              </DropdownItem>
              <React.Fragment key={"remove-fragment"}>
                {!isReadOnly && (
                  <>
                    <Divider component="li" key="separator-2" />
                    <DropdownItem
                      style={{ minWidth: "240px" }}
                      icon={<TrashIcon />}
                      onClick={() => {
                        if (isReadOnly) {
                          return;
                        }

                        editItemDefinition(dataType.itemDefinition["@_id"]!, (_, items) => {
                          items?.splice(dataType.index, 1);
                        });
                        dmnEditorStoreApi.setState((state) => {
                          state.dataTypesEditor.activeItemDefinitionId =
                            dataType.parentId ?? state.dmn.model.definitions.itemDefinition?.[0]?.["@_id"];
                        });
                      }}
                    >
                      {i18n.dataTypes.remove}
                    </DropdownItem>
                  </>
                )}
              </React.Fragment>
            </DropdownList>
          </Dropdown>
        </FlexItem>
      </Flex>
      {/* This padding was necessary because PF4 has a @media query that doesn't run inside iframes, for some reason. */}
      <PageSection style={{ padding: "24px" }} variant="light">
        <TextArea
          isDisabled={isReadOnly}
          key={dataType.itemDefinition["@_id"]}
          value={dataType.itemDefinition.description?.__$$text}
          onChange={(_event, val) => changeDescription(val)}
          placeholder={i18n.propertiesPanel.descriptionPlaceholder}
          resizeOrientation={"vertical"}
          aria-label={"Data type description"}
        />
        <br />
        <Divider inset={{ default: "insetMd" }} />
        <br />
        <Switch
          label={i18n.dataTypes.isCollection}
          isChecked={!!dataType.itemDefinition["@_isCollection"]}
          onChange={(_event, val) => toggleCollection(val)}
          isDisabled={isReadOnly}
        />
        <br />
        <br />
        <Switch
          label={i18n.dataTypes.isStruct}
          isChecked={isStruct(dataType.itemDefinition)}
          onChange={(_event, val) => toggleStruct(val)}
          isDisabled={isReadOnly}
        ></Switch>
        <br />
        <br />
        <Divider inset={{ default: "insetMd" }} />
        <br />
        {!isStruct(dataType.itemDefinition) && (
          <>
            <Title size={"md"} headingLevel="h4">
              Type
            </Title>
            <TypeRefSelector
              heightRef={dmnEditorRootElementRef}
              isDisabled={isReadOnly}
              typeRef={resolvedTypeRef}
              onChange={changeTypeRef}
              removeDataTypes={[dataType]}
            />
            <br />
            <br />
            {dataType.itemDefinition["@_isCollection"] === true ? (
              <>
                <Flex direction={{ default: "row" }} alignItems={{ default: "alignItemsCenter" }}>
                  <Title size={"md"} headingLevel="h4">
                    {i18n.dataTypes.collectionConstraint}
                  </Title>
                  <Popover
                    showClose={false}
                    isVisible={isCollectionConstraintPopoverOpen}
                    shouldClose={() => setIsCollectionConstraintPopoverOpen(false)}
                    headerContent={i18n.dataTypes.collectionConstrainsTypeConstraint}
                    headerIcon={<InfoAltIcon />}
                    headerComponent="h1"
                    bodyContent={
                      <I18nWrappedTemplate
                        text={i18n.dataTypes.dmnTypeConstraintText}
                        interpolationMap={{
                          typeConstraint: <b>{i18n.dataTypes.typeConstraint}</b>,
                          lineBreak: <br />,
                        }}
                      />
                    }
                  >
                    <InfoAltIcon
                      onMouseEnter={() => setIsCollectionConstraintPopoverOpen(true)}
                      onMouseLeave={() => setIsCollectionConstraintPopoverOpen(false)}
                    />
                  </Popover>
                </Flex>
                <ConstraintsFromTypeConstraintAttribute
                  isReadOnly={isReadOnly}
                  itemDefinition={dataType.itemDefinition}
                  editItemDefinition={editItemDefinition}
                  defaultsToAllowedValues={false}
                />
                <br />
                <br />
                <Flex direction={{ default: "row" }} alignItems={{ default: "alignItemsCenter" }}>
                  <Title size={"md"} headingLevel="h4">
                    {i18n.dataTypes.collectionItemConstraint}
                  </Title>
                  <Popover
                    showClose={false}
                    isVisible={isCollectionItemConstraintPopoverOpen}
                    shouldClose={() => setIsCollectionItemConstraintPopoverOpen(false)}
                    headerContent={i18n.dataTypes.collectionItemConstraintAllowedValues}
                    headerIcon={<InfoAltIcon />}
                    headerComponent="h1"
                    bodyContent={
                      <I18nWrappedTemplate
                        text={i18n.dataTypes.dmnTypeConstraintText}
                        interpolationMap={{
                          typeConstraint: <b>{i18n.dataTypes.allowedValues}</b>,
                          lineBreak: <br />,
                        }}
                      />
                    }
                  >
                    <InfoAltIcon
                      onMouseEnter={() => setIsCollectionItemConstraintPopoverOpen(true)}
                      onMouseLeave={() => setIsCollectionItemConstraintPopoverOpen(false)}
                    />
                  </Popover>
                </Flex>
                <Alert variant="warning" isInline isPlain title={i18n.dataTypes.deprecated}>
                  <p>{i18n.dataTypes.creatingConstraints}</p>
                </Alert>
                <br />

                <ConstraintsFromAllowedValuesAttribute
                  isReadOnly={isReadOnly}
                  itemDefinition={dataType.itemDefinition}
                  editItemDefinition={editItemDefinition}
                />
              </>
            ) : (
              <>
                <Title size={"md"} headingLevel="h4">
                  {i18n.dataTypes.constraints}
                </Title>
                <ConstraintsFromTypeConstraintAttribute
                  isReadOnly={isReadOnly}
                  itemDefinition={dataType.itemDefinition}
                  editItemDefinition={editItemDefinition}
                  defaultsToAllowedValues={true}
                />
              </>
            )}
          </>
        )}
        {isStruct(dataType.itemDefinition) && (
          <ItemComponentsTable
            isReadOnly={isReadOnly}
            addItemComponent={addItemComponent}
            allDataTypesById={allDataTypesById}
            parent={dataType}
            editItemDefinition={editItemDefinition}
            dropdownOpenFor={dropdownOpenFor}
            setDropdownOpenFor={setDropdownOpenFor}
          />
        )}
      </PageSection>
    </>
  );
}
