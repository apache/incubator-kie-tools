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
import { useState } from "react";
import { MenuToggle, MenuToggleElement } from "@patternfly/react-core/dist/js/components/MenuToggle";
import { Select, SelectList, SelectOption } from "@patternfly/react-core/dist/js/components/Select";

interface GenericSelectorProps {
  id: string;
  items: Array<string | GenericSelectorOption>;
  selection: string | undefined;
  onSelect: (_selection: string) => void;
  isDisabled?: boolean;
}

export const GenericSelector = (props: GenericSelectorProps) => {
  const [isOpen, setOpen] = useState(false);

  const onSelect = (_event: React.MouseEvent<Element, MouseEvent> | undefined, value: string | number | undefined) => {
    props.onSelect(String(value ?? ""));
    setOpen(false);
  };

  return (
    <Select
      className="generic-selector ignore-onclickoutside"
      aria-label="Select"
      onSelect={onSelect}
      selected={props.selection}
      isOpen={isOpen}
      onOpenChange={setOpen}
      popperProps={{ appendTo: () => document.body }}
      toggle={(toggleRef: React.Ref<MenuToggleElement>) => (
        <MenuToggle
          ref={toggleRef}
          aria-label="Select"
          className="generic-selector ignore-onclickoutside"
          onClick={() => setOpen((_isOpen) => !_isOpen)}
          isExpanded={isOpen}
          isDisabled={props.isDisabled ?? false}
          isFullWidth={true}
          ouiaId={props.id}
        >
          {props.selection}
        </MenuToggle>
      )}
    >
      <SelectList id={props.id}>
        {props.items.map((item: string | GenericSelectorOption, index: number) => {
          const value = typeof item === "string" ? item : item.value;
          return (
            <SelectOption
              key={index}
              value={value}
              isDisabled={typeof item === "string" ? false : item.isDisabled}
              data-ouia-component-type="select-option"
            >
              {value}
            </SelectOption>
          );
        })}
      </SelectList>
    </Select>
  );
};

export interface GenericSelectorOption {
  value: string;
  isDisabled?: boolean;
}
