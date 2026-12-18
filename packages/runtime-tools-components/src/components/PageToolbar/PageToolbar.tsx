/**
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
import React, { useState } from "react";
import { Dropdown, DropdownItem, DropdownList } from "@patternfly/react-core/dist/js/components/Dropdown";
import { MenuToggle } from "@patternfly/react-core/dist/js/components/MenuToggle";
import { Divider } from "@patternfly/react-core/dist/js/components/Divider";
import { Toolbar, ToolbarGroup, ToolbarItem } from "@patternfly/react-core/dist/js/components/Toolbar";
import { Avatar } from "@patternfly/react-core/dist/js/components/Avatar";
import accessibleStyles from "@patternfly/react-styles/css/utilities/Accessibility/accessibility";
import { css } from "@patternfly/react-styles";

import AboutModalBox from "../AboutModalBox/AboutModalBox";
import userImage from "../../static/avatar.svg";
import {
  ANONYMOUS_USER,
  LogoutUserContext,
  supportsLogout,
  AppContext,
  useKogitoAppContext,
} from "../../contexts/KogitoAppContext";
import { OUIAProps, componentOuiaProps } from "../../ouiaTools";

const PageToolbar: React.FunctionComponent<OUIAProps> = ({ ouiaId, ouiaSafe }) => {
  const [isDropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [modalToggle, setmodalToggle] = useState<boolean>(false);

  const context: AppContext = useKogitoAppContext();

  const handleAboutModalToggle = () => {
    setmodalToggle(!modalToggle);
  };

  const onDropdownToggle = (_isDropdownOpen: boolean | ((prevState: boolean) => boolean)) => {
    setDropdownOpen(_isDropdownOpen);
  };

  const onDropdownSelect = () => {
    setDropdownOpen(!isDropdownOpen);
  };

  const getUserName = () => {
    if (context) {
      if (context.getCurrentUser() === ANONYMOUS_USER) {
        return "Anonymous";
      }
      return context.getCurrentUser().id;
    }
    return "Anonymous";
  };

  const handleLogout = () => {
    if (supportsLogout(context.userContext)) {
      const logout: LogoutUserContext = context.userContext as LogoutUserContext;
      logout.logout();
    }
  };

  const userDropdownItems: React.ReactElement[] = [];

  userDropdownItems.push(
    <DropdownItem key={userDropdownItems.length} onClick={handleAboutModalToggle}>
      About
    </DropdownItem>
  );

  if (supportsLogout(context.userContext)) {
    userDropdownItems.push(<Divider component="li" key={userDropdownItems.length} />);
    userDropdownItems.push(
      <DropdownItem key={userDropdownItems.length} onClick={handleLogout}>
        Log out
      </DropdownItem>
    );
  }

  return (
    <React.Fragment>
      <AboutModalBox isOpenProp={modalToggle} handleModalToggleProp={handleAboutModalToggle} />
      <Toolbar {...componentOuiaProps(ouiaId, "page-toolbar", ouiaSafe)} className="page--toolbar">
        <ToolbarGroup align={{ default: "alignRight" }}>
          <ToolbarItem className={css(accessibleStyles.screenReader, accessibleStyles.visibleOnMd)}>
            <Dropdown
              isPlain
              popperProps={{ position: "right" }}
              onSelect={onDropdownSelect}
              onOpenChange={onDropdownToggle}
              isOpen={isDropdownOpen}
              toggle={(toggleRef) => (
                <MenuToggle
                  ref={toggleRef}
                  isExpanded={isDropdownOpen}
                  onClick={() => onDropdownToggle(!isDropdownOpen)}
                  icon={<Avatar src={userImage} alt="User Avatar" />}
                  data-testid={"pageToolbar-dropdown"}
                >
                  {getUserName()}
                </MenuToggle>
              )}
            >
              <DropdownList>{userDropdownItems}</DropdownList>
            </Dropdown>
          </ToolbarItem>
        </ToolbarGroup>
      </Toolbar>
    </React.Fragment>
  );
};

export default PageToolbar;
