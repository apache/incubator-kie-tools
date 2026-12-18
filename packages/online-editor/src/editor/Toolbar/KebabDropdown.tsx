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

import React from "react";
import { Dropdown } from "@patternfly/react-core/dist/js/components/Dropdown";
import { MenuToggle } from "@patternfly/react-core/dist/js/components/MenuToggle";
import EllipsisVIcon from "@patternfly/react-icons/dist/js/icons/ellipsis-v-icon";

export function KebabDropdown(props: {
  id: string;
  items: React.ReactNode[];
  state: [boolean, React.Dispatch<React.SetStateAction<boolean>>];
}) {
  return (
    <Dropdown
      isOpen={props.state[0]}
      isPlain={true}
      popperProps={{ position: "right" }}
      onSelect={() => props.state[1](false)}
      onOpenChange={(isOpen) => props.state[1](isOpen)}
      toggle={(toggleRef) => (
        <MenuToggle
          ref={toggleRef}
          id={props.id}
          variant="plain"
          className={"kie-tools--masthead-hoverable"}
          onClick={() => props.state[1](!props.state[0])}
          isExpanded={props.state[0]}
          ouiaId={props.id}
        >
          <EllipsisVIcon />
        </MenuToggle>
      )}
    >
      {props.items}
    </Dropdown>
  );
}
