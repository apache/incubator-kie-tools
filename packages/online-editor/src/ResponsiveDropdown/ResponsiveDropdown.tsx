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

import React, { useRef } from "react";
import { Dropdown, DropdownList, DropdownProps } from "@patternfly/react-core/dist/js/components/Dropdown";
import { Menu, MenuContent } from "@patternfly/react-core/dist/js/components/Menu";

import { useWindowSizeRelationToBreakpoint } from "./hooks";
import { ResponsiveDropdownContext } from "./ResponsiveDropdownContext";
import { ResponsiveDropdownModal } from "./ResponsiveDropdownModal";
import { Breakpoint, RelationToBreakpoint } from "../responsiveBreakpoints/ResponsiveBreakpoints";

export interface ResponsiveDropdownProps extends Omit<DropdownProps, "toggle" | "title"> {
  /** Dropdown toggle. Must be a renderer function which forwards the given toggle ref. */
  toggle: (toggleRef: React.RefObject<any>) => React.ReactNode;
  /** Array of nodes that will be rendered in the dropdown Menu list */
  dropdownItems?: React.ReactNode[];
  /** Breakpoint from which the dropdown should turn into a Modal */
  switchingBreakpoint?: Breakpoint;
  /** Function callback to close the dropdown */
  onClose?: () => void;
  /** Dropdown/Modal title */
  title?: string;
}

export function ResponsiveDropdown({
  switchingBreakpoint,
  onClose,
  title,
  dropdownItems,
  children,
  toggle,
  popperProps,
  ...dropdownProps
}: React.PropsWithChildren<ResponsiveDropdownProps>) {
  const isModal = useWindowSizeRelationToBreakpoint(switchingBreakpoint || "sm") === RelationToBreakpoint.Below;
  const toggleRef = useRef<any>(null);

  const content = (
    <>
      {dropdownItems && <DropdownList>{dropdownItems}</DropdownList>}
      {children}
    </>
  );

  return (
    <ResponsiveDropdownContext.Provider value={{ isModal }}>
      {isModal ? (
        <>
          {toggle(toggleRef)}
          <ResponsiveDropdownModal isOpen={dropdownProps.isOpen} onClose={onClose} title={title}>
            <Menu isPlain={true} onSelect={dropdownProps.onSelect} style={{ width: "100%" }}>
              <MenuContent>{content}</MenuContent>
            </Menu>
          </ResponsiveDropdownModal>
        </>
      ) : (
        <Dropdown {...dropdownProps} toggle={toggle} popperProps={{ appendTo: document.body, ...popperProps }}>
          {content}
        </Dropdown>
      )}
    </ResponsiveDropdownContext.Provider>
  );
}
