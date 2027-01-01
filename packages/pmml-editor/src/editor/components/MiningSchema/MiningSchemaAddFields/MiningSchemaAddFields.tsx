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
import { useMemo, useRef, useState } from "react";
import { Button } from "@patternfly/react-core/dist/js/components/Button";
import { Chip, ChipGroup } from "@patternfly/react-core/dist/js/components/Chip";
import { MenuToggle, MenuToggleElement } from "@patternfly/react-core/dist/js/components/MenuToggle";
import { Select, SelectList, SelectOption } from "@patternfly/react-core/dist/js/components/Select";
import {
  TextInputGroup,
  TextInputGroupMain,
  TextInputGroupUtilities,
} from "@patternfly/react-core/dist/js/components/TextInputGroup";
import { TimesIcon } from "@patternfly/react-icons/dist/js/icons/times-icon";
import { Split, SplitItem } from "@patternfly/react-core/dist/js/layouts/Split";
import { MiningSchemaOption } from "../MiningSchemaContainer/MiningSchemaContainer";

interface MiningSchemaAddFieldsProps {
  options: MiningSchemaOption[];
  onAdd: (fields: string[]) => void;
  isDisabled: boolean;
}

const MiningSchemaAddFields = ({ options, onAdd, isDisabled }: MiningSchemaAddFieldsProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const textInputRef = useRef<HTMLInputElement>();

  const selectOptions = useMemo(
    () => options.map((option) => ({ value: option.name, disabled: option.isSelected })),
    [options]
  );

  const filteredOptions = useMemo(() => {
    const filter = inputValue.trim().toLowerCase();
    return filter ? selectOptions.filter((option) => option.value.toLowerCase().includes(filter)) : selectOptions;
  }, [selectOptions, inputValue]);

  const onSelect = (
    _event: React.MouseEvent<Element, MouseEvent> | undefined,
    selection: string | number | undefined
  ) => {
    if (selection === undefined) {
      return;
    }
    const value = String(selection);
    setSelected((prev) => (prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]));
  };

  const handleAdd = () => {
    onAdd(selected);
    clearSelection();
  };

  const addAllFields = () => {
    const availableOptions = selectOptions.filter((item) => !item.disabled);
    if (availableOptions.length) {
      onAdd(availableOptions.map((item) => item.value));
    }
  };

  const clearSelection = () => {
    setSelected([]);
    setInputValue("");
    setIsOpen(false);
  };

  const toggle = (toggleRef: React.Ref<MenuToggleElement>) => (
    <MenuToggle
      ref={toggleRef}
      variant="typeahead"
      aria-label="Select fields toggle"
      onClick={() => {
        setIsOpen((prev) => !prev);
        textInputRef.current?.focus();
      }}
      isExpanded={isOpen}
      isDisabled={isDisabled}
      isFullWidth={true}
    >
      <TextInputGroup isPlain={true} isDisabled={isDisabled}>
        <TextInputGroupMain
          value={inputValue}
          onClick={() => setIsOpen(true)}
          onChange={(_event, value) => {
            setInputValue(value);
            setIsOpen(true);
          }}
          id="select-mining-field-select-multi-typeahead-typeahead"
          autoComplete="off"
          innerRef={textInputRef}
          placeholder="Select fields"
          aria-label="Select fields"
          role="combobox"
          isExpanded={isOpen}
          aria-controls="select-mining-field-listbox"
        >
          <ChipGroup aria-label="Current selections">
            {selected.map((item) => (
              <Chip
                key={item}
                onClick={(event) => {
                  event.stopPropagation();
                  onSelect(undefined, item);
                }}
              >
                {item}
              </Chip>
            ))}
          </ChipGroup>
        </TextInputGroupMain>
        <TextInputGroupUtilities {...(selected.length === 0 && !inputValue ? { style: { display: "none" } } : {})}>
          <Button variant="plain" onClick={clearSelection} aria-label="Clear input value">
            <TimesIcon aria-hidden={true} />
          </Button>
        </TextInputGroupUtilities>
      </TextInputGroup>
    </MenuToggle>
  );

  return (
    <section data-ouia-component-id="mining-toolbar">
      <Split hasGutter={true}>
        <SplitItem isFilled={true}>
          <div data-ouia-component-id="select-mining-field">
            <Select
              isOpen={isOpen}
              selected={selected}
              onSelect={onSelect}
              onOpenChange={setIsOpen}
              toggle={toggle}
              popperProps={{ appendTo: "inline" }}
              shouldFocusFirstItemOnOpen={false}
            >
              <SelectList id="select-mining-field-listbox">
                {filteredOptions.length === 0 ? (
                  <SelectOption isDisabled={true}>No results found</SelectOption>
                ) : (
                  filteredOptions.map((option) => (
                    <SelectOption
                      isDisabled={option.disabled}
                      key={option.value}
                      value={option.value}
                      data-ouia-component-id={option.value}
                      data-ouia-component-type="select-option"
                    >
                      {option.value}
                    </SelectOption>
                  ))
                )}
              </SelectList>
            </Select>
          </div>
        </SplitItem>
        <SplitItem>
          <Button variant="primary" onClick={handleAdd} isDisabled={isDisabled} ouiaId="add-mining-field">
            Add Field(s)
          </Button>
        </SplitItem>
        <SplitItem>
          <Button variant="secondary" onClick={addAllFields} isDisabled={isDisabled} ouiaId="add-all-fields">
            Add All Fields
          </Button>
        </SplitItem>
      </Split>
    </section>
  );
};

export default MiningSchemaAddFields;
