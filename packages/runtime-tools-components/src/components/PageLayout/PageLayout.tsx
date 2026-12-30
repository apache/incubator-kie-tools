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

import { Page, PageSidebar, PageSidebarBody, PageToggleButton } from "@patternfly/react-core/dist/js/components/Page";
import {
  Masthead,
  MastheadBrand,
  MastheadContent,
  MastheadMain,
  MastheadToggle,
} from "@patternfly/react-core/dist/js/components/Masthead";
import BarsIcon from "@patternfly/react-icons/dist/js/icons/bars-icon";
import React, { useEffect, useState, useMemo, useCallback } from "react";
import { componentOuiaProps, ouiaAttribute, OUIAProps } from "../../ouiaTools";
import "../styles.css";
import { Brand } from "@patternfly/react-core/dist/js/components/Brand";
import { BrandContext } from "../../contexts/BrandContext/BrandContext";
import PageToolbar from "../PageToolbar/PageToolbar";

interface IOwnProps {
  children: React.ReactNode;
  BrandSrc?: string;
  PageNav: React.ReactNode;
  pageNavOpen?: boolean;
  BrandAltText?: string;
  BrandClick?: () => void;
  withHeader?: boolean;
}

const PageLayout: React.FC<IOwnProps & OUIAProps> = ({
  children,
  BrandSrc,
  PageNav,
  pageNavOpen,
  BrandAltText,
  BrandClick,
  ouiaId,
  ouiaSafe,
  withHeader,
}) => {
  const pageId = "main-content-page-layout-default-nav";

  const [isNavOpen, setIsNavOpen] = useState(pageNavOpen != undefined ? pageNavOpen : true);

  const onNavToggle = useCallback(() => {
    setIsNavOpen((currentValue) => !currentValue);
  }, []);

  useEffect(() => {
    if (document.getElementById(pageId)) {
      document.getElementById(pageId)?.setAttribute("data-ouia-main", "true");
    }
  });

  const Header = useMemo(() => {
    if (!withHeader || !BrandSrc) {
      return;
    }

    return (
      <Masthead display={{ default: "inline" }} {...ouiaAttribute("data-ouia-header", "true")}>
        <MastheadMain>
          <MastheadToggle>
            <PageToggleButton
              isSidebarOpen={isNavOpen}
              onSidebarToggle={onNavToggle}
              aria-label="Global navigation"
              id="nav-toggle"
            >
              <BarsIcon />
            </PageToggleButton>
          </MastheadToggle>
          <MastheadBrand>
            <Brand src={BrandSrc} alt={BrandAltText ?? ""} onClick={BrandClick} />
          </MastheadBrand>
        </MastheadMain>
        <MastheadContent>
          <BrandContext.Provider
            value={{
              imageSrc: BrandSrc,
              altText: BrandAltText ?? "",
            }}
          >
            <PageToolbar />
          </BrandContext.Provider>
        </MastheadContent>
      </Masthead>
    );
  }, [BrandAltText, BrandClick, BrandSrc, isNavOpen, onNavToggle, withHeader]);

  const Sidebar = (
    <PageSidebar
      isSidebarOpen={isNavOpen}
      theme="dark"
      {...ouiaAttribute("data-ouia-navigation", "true")}
      data-testid="page-sidebar"
    >
      <PageSidebarBody>{PageNav}</PageSidebarBody>
    </PageSidebar>
  );

  return (
    <React.Fragment>
      <Page
        header={Header}
        mainContainerId={pageId}
        sidebar={Sidebar}
        className="kogito-consoles-common--PageLayout"
        {...componentOuiaProps(ouiaId, "page", ouiaSafe)}
      >
        {children}
      </Page>
    </React.Fragment>
  );
};

export default PageLayout;
