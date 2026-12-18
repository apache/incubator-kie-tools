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

import React, { useCallback } from "react";
import { Select, SelectList, SelectOption, SelectPopperProps } from "@patternfly/react-core/dist/js/components/Select";
import { MenuToggle, MenuToggleElement } from "@patternfly/react-core/dist/js/components/MenuToggle";
import { MenuFooter } from "@patternfly/react-core/dist/js/components/Menu";
import { useAuthSessionsDispatch, useAuthSessions } from "../AuthSessionsContext";
import { useMemo, useState } from "react";
import { Button, ButtonVariant } from "@patternfly/react-core/dist/js/components/Button";
import { PlusIcon } from "@patternfly/react-icons/dist/js/icons/plus-icon";
import { ExclamationCircleIcon } from "@patternfly/react-icons/dist/js/icons/exclamation-circle-icon";
import { UserIcon } from "@patternfly/react-icons/dist/js/icons/user-icon";
import { Flex, FlexItem } from "@patternfly/react-core/dist/js/layouts/Flex";
import { Tooltip } from "@patternfly/react-core/dist/js/components/Tooltip";
import { AuthSessionStatus, getAuthSessionDisplayInfo } from "../AuthSessionApi";
import { useRoutes } from "../../navigation/Hooks";
import { useNavigate } from "react-router";

export type AuthSessionSelectProps = {
  isPlain: boolean;
  position?: SelectPopperProps["position"];
  menuAppendTo?: SelectPopperProps["appendTo"];
};

export function AuthSessionSelect({ isPlain, position, menuAppendTo }: AuthSessionSelectProps) {
  const [isAuthSessionSelectorOpen, setAuthSessionSelectorOpen] = useState(false);
  const { authSessions } = useAuthSessions();
  const { setIsNewAuthSessionModalOpen } = useAuthSessionsDispatch();
  const { currentAuthSession, onSelectAuthSession } = useAuthSessions();
  const routes = useRoutes();
  const navigate = useNavigate();

  const isWarning = !currentAuthSession; // no authSession selected

  const unfilteredItems = useMemo(() => {
    return [...authSessions.values()].map((authSession) => {
      return {
        authSession,
        status: authSession.status,
      };
    });
  }, [authSessions]);

  const onSelect = useCallback(
    (e: React.MouseEvent<Element, MouseEvent> | undefined, value: string | number | undefined) => {
      e?.stopPropagation();
      setAuthSessionSelectorOpen(false);
      if (!value) {
        return;
      }

      const selectedAuthSession = authSessions.get(value as string);
      if (selectedAuthSession) {
        onSelectAuthSession?.(selectedAuthSession);
      }
    },
    [authSessions, onSelectAuthSession]
  );

  return (
    <Select
      isOpen={isAuthSessionSelectorOpen}
      selected={currentAuthSession?.id}
      onSelect={onSelect}
      onOpenChange={setAuthSessionSelectorOpen}
      popperProps={{ position, appendTo: menuAppendTo ?? "inline", minWidth: "400px" }}
      maxMenuHeight={"400px"}
      toggle={(toggleRef: React.Ref<MenuToggleElement>) => (
        <MenuToggle
          ref={toggleRef}
          icon={<UserIcon />}
          variant={isPlain && !isWarning ? "plainText" : "default"}
          status={isWarning ? "warning" : undefined}
          isExpanded={isAuthSessionSelectorOpen}
          onClick={() => setAuthSessionSelectorOpen((prev) => !prev)}
          className={`kogito-management-console__auth-session-select ${isPlain ? "kie-tools--masthead-hoverable-dark" : ""}`}
          style={{ minWidth: "400px" }}
        >
          {currentAuthSession?.id ?? "Select connected runtime"}
        </MenuToggle>
      )}
    >
      <Button
        style={{ width: "100%", textAlign: "left" }}
        onClick={() => {
          navigate(routes.home.path({}));
        }}
        variant={ButtonVariant.link}
      >
        Manage...
      </Button>
      <div style={{ boxShadow: "var(--pf-v5-global--BoxShadow--sm-top)", marginTop: "8px", height: "8px" }} />
      <SelectList>
        {unfilteredItems.map((item) => (
          <SelectOption
            key={item.authSession.id}
            value={item.authSession.id}
            isDisabled={item.authSession.status === AuthSessionStatus.INVALID}
            className={
              item.authSession.status === AuthSessionStatus.INVALID
                ? "kogito-management-console__auth-session-select-disabled"
                : ""
            }
            description={
              <div>
                <i>{item.authSession.runtimeUrl}</i>
              </div>
            }
          >
            <Flex justifyContent={{ default: "justifyContentSpaceBetween" }}>
              <FlexItem>{getAuthSessionDisplayInfo(item.authSession).userFriendlyName}</FlexItem>
              {item.authSession.status === AuthSessionStatus.INVALID && (
                <FlexItem style={{ zIndex: 99999 }}>
                  <InvalidAuthSessionIcon />
                </FlexItem>
              )}
            </Flex>
          </SelectOption>
        ))}
      </SelectList>
      <MenuFooter>
        <Button
          variant={ButtonVariant.link}
          style={{ width: "100%", textAlign: "left", padding: "0" }}
          icon={<PlusIcon />}
          onClick={() => {
            setIsNewAuthSessionModalOpen(true);
          }}
        >
          Connect to a runtime...
        </Button>
      </MenuFooter>
    </Select>
  );
}

export function InvalidAuthSessionIcon() {
  return (
    <Tooltip
      position={"bottom"}
      content={"Could not authenticate using this session. Its Token was probably revoked, or expired."}
    >
      <>
        <ExclamationCircleIcon style={{ color: "var(--pf-v5-global--palette--red-100)" }} />
      </>
    </Tooltip>
  );
}
