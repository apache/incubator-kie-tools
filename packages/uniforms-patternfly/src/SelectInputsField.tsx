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
import { useCallback, useMemo, useState } from "react";
import { Select, SelectList, SelectOption } from "@patternfly/react-core/dist/js/components/Select";
import { MenuToggle, MenuToggleElement } from "@patternfly/react-core/dist/js/components/MenuToggle";
import wrapField from "./wrapField";
import { SelectInputProps } from "./SelectField";

type SelectFieldValue = string | string[];

function SelectInputsField(props: SelectInputProps) {
  const [expanded, setExpanded] = useState<boolean>(false);
  const [selected, setSelected] = useState<SelectFieldValue | undefined>(() => {
    if (props.value === undefined) {
      return [];
    }
    if (props.value === null) {
      return "null";
    }
    if (Array.isArray(props.value)) {
      return [...props.value];
    }
    return props.value;
  });

  // Parses the selection to a string or string[]
  // This prevents a bug where the number 0 can't be selected
  const parseSelection = useCallback(
    (selection: string | number, fieldType: typeof Array): SelectFieldValue => {
      if (fieldType !== Array) {
        return selection !== "" ? `${selection}` : "";
      }

      if (Array.isArray(selected)) {
        if (selected.includes(`${selection}`)) {
          return selected.filter((s) => s !== `${selection}`);
        }
        return [`${selection}`, ...selected];
      }
      return [];
    },
    [selected]
  );

  const handleSelect = useCallback(
    (event?: React.MouseEvent<Element, MouseEvent>, selection?: string | number) => {
      if (selection === undefined) {
        return;
      }
      if (selection === props.placeholder) {
        props.onChange(undefined);
        setSelected([]);
      } else {
        if (selection === "null") {
          props.onChange(null);
          setSelected("null");
        } else {
          const selectedItems = parseSelection(selection, props.fieldType);
          // If the selection is a number we should convert the selectedItems back to a number
          const onChanged =
            typeof selection === "number"
              ? Array.isArray(selectedItems)
                ? selectedItems.map((item) => JSON.parse(item))
                : JSON.parse(selectedItems)
              : selectedItems;
          props.onChange(onChanged);
          setSelected(selectedItems);
        }
      }
      setExpanded(false);
    },
    [parseSelection, props]
  );

  const isOptionSelected = useCallback(
    (value: string | number) => (Array.isArray(selected) ? selected.includes(`${value}`) : selected === `${value}`),
    [selected]
  );

  const selectOptions = useMemo(() => {
    const options: JSX.Element[] = [];
    if (props.placeholder) {
      options.push(
        <SelectOption key={`placeholder ${props.allowedValues!.length}`} value={props.placeholder}>
          {props.placeholder}
        </SelectOption>
      );
    }
    props.allowedValues?.forEach((value) =>
      options.push(
        <SelectOption
          key={value}
          value={value}
          isSelected={isOptionSelected(value)}
          hasCheckbox={props.fieldType === Array}
        >
          {props.transform ? props.transform(value) : `${value}`}
        </SelectOption>
      )
    );
    return options;
  }, [props, isOptionSelected]);

  const toggleText = useMemo(() => {
    if (Array.isArray(selected)) {
      return selected.length > 0 ? selected.join(", ") : props.placeholder;
    }
    return selected ? selected : props.placeholder;
  }, [selected, props.placeholder]);

  return wrapField(
    props as any,
    <div data-testid={"select-inputs-field"} id={props.id}>
      <Select
        isOpen={expanded}
        selected={selected}
        onSelect={handleSelect}
        onOpenChange={setExpanded}
        popperProps={{ direction: props.direction, appendTo: props.menuAppendTo ?? "inline" }}
        toggle={(toggleRef: React.Ref<MenuToggleElement>) => (
          <MenuToggle
            ref={toggleRef}
            isDisabled={props.disabled}
            isExpanded={expanded}
            isFullWidth
            onClick={() => setExpanded((prev) => !prev)}
          >
            {toggleText}
          </MenuToggle>
        )}
      >
        <SelectList>{selectOptions}</SelectList>
      </Select>
    </div>
  );
}

export default SelectInputsField;
