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
import {
  Select,
  SelectGroup,
  SelectList,
  SelectOption,
  SelectPopperProps,
} from "@patternfly/react-core/dist/js/components/Select";
import { MenuToggle, MenuToggleElement } from "@patternfly/react-core/dist/js/components/MenuToggle";
import { MenuFooter } from "@patternfly/react-core/dist/js/components/Menu";
import { AuthProviderIcon } from "../authProviders/AuthProviderIcon";
import { useAuthSession, useAuthSessions } from "./AuthSessionsContext";
import { AuthProvider, AuthProviderGroup } from "../authProviders/AuthProvidersApi";
import { useEffect, useMemo, useState } from "react";
import { ValidatedOptions } from "@patternfly/react-core/dist/js/helpers";
import { Button, ButtonVariant } from "@patternfly/react-core/dist/js/components/Button";
import PlusIcon from "@patternfly/react-icons/dist/js/icons/plus-icon";
import { Divider } from "@patternfly/react-core/dist/js/components/Divider";
import { AccountsDispatchActionKind, useAccountsDispatch } from "../accounts/AccountsContext";
import ExclamationCircleIcon from "@patternfly/react-icons/dist/js/icons/exclamation-circle-icon";
import { Flex, FlexItem } from "@patternfly/react-core/dist/js/layouts/Flex";
import { Tooltip } from "@patternfly/react-core/dist/js/components/Tooltip";
import { Text, TextContent, TextVariants } from "@patternfly/react-core/dist/js/components/Text";
import { AuthSession, AuthSessionStatus, AUTH_SESSION_NONE } from "./AuthSessionApi";
import { v4 as uuid } from "uuid";
import { useAuthProviders } from "../authProviders/AuthProvidersContext";
import { ReAuthenticateButton } from "./ReAuthenticateHelper";

export type AuthSessionSelectItem = {
  groupLabel: string;
  authSession: AuthSession;
  authProvider: AuthProvider | undefined;
};

export type AuthSessionSelectGroup = {
  label: string;
  hidden: boolean;
};

export type AuthSessionSelectFilter = (
  authSessions: Array<{
    authSession: AuthSession;
    authProvider: AuthProvider | undefined;
    status: AuthSessionStatus | undefined;
  }>
) => {
  groups: AuthSessionSelectGroup[];
  items: Array<AuthSessionSelectItem>;
};

export function AuthSessionSelect(props: {
  authSessionId: string | undefined;
  setAuthSessionId: React.Dispatch<React.SetStateAction<string | undefined>>;
  isPlain: boolean;
  title: string;
  position?: "right" | "left";
  filter: AuthSessionSelectFilter;
  menuAppendTo?: SelectPopperProps["appendTo"];
  showOnlyThisAuthProviderGroupWhenConnectingToNewAccount: AuthProviderGroup | undefined;
}) {
  const [isAuthSessionSelectorOpen, setAuthSessionSelectorOpen] = useState(false);
  const [showMore, setShowMore] = useState(false);

  const { authSessions, authSessionStatus } = useAuthSessions();
  const authProviders = useAuthProviders();

  const { authSession } = useAuthSession(props.authSessionId);
  const accountsDispatch = useAccountsDispatch();

  const selectedAuthSessionId = useMemo(() => {
    if (props.authSessionId && !authSession) {
      return "Authentication expired"; // authSession doesn't exist anymore
    } else if (!props.authSessionId) {
      return "Select authentication"; // no authSession selected
    } else if (authSession) {
      return props.authSessionId;
    }
  }, [authSession, props.authSessionId]);

  const validated = useMemo(() => {
    if (props.authSessionId && !authSession) {
      return ValidatedOptions.warning; // authSession doesn't exist anymore
    } else if (!props.authSessionId) {
      return ValidatedOptions.warning; // no authSession selected
    } else if (authSession) {
      return ValidatedOptions.default;
    }
  }, [authSession, props.authSessionId]);

  const unfilteredItems = useMemo(() => {
    return [AUTH_SESSION_NONE, ...authSessions.values()].map((authSession) => {
      return {
        authSession,
        authProvider: authProviders.find(({ id }) => authSession.type !== "none" && id === authSession.authProviderId),
        status: authSessionStatus.get(authSession.id),
      };
    });
  }, [authProviders, authSessionStatus, authSessions]);

  const { filteredItemsByGroup, groups } = useMemo(() => {
    const filtered = props.filter?.(unfilteredItems);

    const filteredItemsByGroup = (filtered?.items ?? []).reduce((acc, auth) => {
      return acc.set(auth.groupLabel, [...(acc.get(auth.groupLabel) ?? []), auth]);
    }, new Map<string, AuthSessionSelectItem[]>());

    return { filteredItemsByGroup, groups: filtered?.groups };
  }, [props, unfilteredItems]);

  const toggleContent = useMemo(() => {
    if (!props.authSessionId || !authSession) {
      return selectedAuthSessionId;
    }
    const authProvider = unfilteredItems.find((item) => item.authSession.id === authSession.id)?.authProvider;
    const label =
      authSession.type === "none"
        ? AUTH_SESSION_NONE.login
        : authSession.type === "git"
          ? authSession.login
          : authSession.namespace;
    return (
      <>
        <AuthProviderIcon authProvider={authProvider} size="md" />
        &nbsp;&nbsp;
        {label}
      </>
    );
  }, [authSession, props.authSessionId, selectedAuthSessionId, unfilteredItems]);

  // Always start the Select with showMore = false.
  useEffect(() => {
    if (!isAuthSessionSelectorOpen) {
      setShowMore(false);
    }
  }, [isAuthSessionSelectorOpen]);

  const showedGroups = groups?.filter((s) => !s.hidden);
  const shouldShowGroups = showMore || (showedGroups?.length ?? 0) > 1;

  return (
    <Select
      isOpen={isAuthSessionSelectorOpen}
      selected={selectedAuthSessionId}
      onSelect={(e, value) => {
        e?.stopPropagation();
        props.setAuthSessionId(value as string);
        setAuthSessionSelectorOpen(false);
      }}
      onOpenChange={setAuthSessionSelectorOpen}
      popperProps={{
        position: props.position,
        appendTo: props.menuAppendTo ?? "inline",
        minWidth: "300px",
      }}
      maxMenuHeight={"300px"}
      isScrollable={true}
      toggle={(toggleRef: React.Ref<MenuToggleElement>) => (
        <MenuToggle
          ref={toggleRef}
          isFullWidth={true}
          variant={props.isPlain && validated === ValidatedOptions.default ? "plainText" : "default"}
          status={validated === ValidatedOptions.warning ? "warning" : undefined}
          isExpanded={isAuthSessionSelectorOpen}
          onClick={() => setAuthSessionSelectorOpen((prev) => !prev)}
          className={props.isPlain ? "kie-tools--masthead-hoverable" : ""}
          style={{ minWidth: "300px" }}
        >
          {toggleContent}
        </MenuToggle>
      )}
    >
      {filteredItemsByGroup.size > 0 && (
        <TextContent style={{ fontStyle: "italic", padding: "8px", opacity: "0.8" }}>
          <Text component={TextVariants.small}>{props.title}</Text>
        </TextContent>
      )}

      {[...filteredItemsByGroup.entries()].flatMap(([groupLabel, items]) => {
        // The selected item should always be rendered as an option.
        if (
          !items.find((a) => a.authSession.id === props.authSessionId) &&
          groups?.find(({ label }) => label === groupLabel)?.hidden &&
          !showMore
        ) {
          return [];
        }

        const options = intercalate(
          (id) => <Divider key={`${id}-divider`} component="li" inset={{ default: "insetMd" }} />,
          items.flatMap(({ authSession, authProvider }) => {
            // The selected item should always be rendered as an option.
            if (
              authSession.id !== props.authSessionId &&
              groups?.find(({ label }) => label === groupLabel)?.hidden &&
              !showMore
            ) {
              return [];
            }
            const isInvalidSession = authSessionStatus.get(authSession.id) === AuthSessionStatus.INVALID;
            if (authSession.type === "none") {
              return [
                <SelectOption key={AUTH_SESSION_NONE.id} value={AUTH_SESSION_NONE.id} description={<i>{}</i>}>
                  <AuthProviderIcon authProvider={undefined} size="md" />
                  &nbsp;&nbsp;
                  {AUTH_SESSION_NONE.login}
                </SelectOption>,
              ];
            }

            if (authSession.type === "git") {
              return [
                <SelectOption key={authSession.id} value={authSession.id} description={<i>{authProvider?.name}</i>}>
                  <Flex justifyContent={{ default: "justifyContentSpaceBetween" }}>
                    <FlexItem>
                      <AuthProviderIcon authProvider={authProvider} size="md" />
                      &nbsp;&nbsp;
                      {authSession.login}
                    </FlexItem>
                    {authSessionStatus.get(authSession.id) === AuthSessionStatus.INVALID && (
                      <FlexItem style={{ zIndex: 99999 }}>
                        <InvalidAuthSessionIcon />
                      </FlexItem>
                    )}
                  </Flex>
                </SelectOption>,
                ...(isInvalidSession
                  ? [
                      <li role="none" key={`reauth-${authSession.id}`}>
                        <ReAuthenticateButton authSession={authSession} />
                      </li>,
                    ]
                  : []),
              ];
            }

            if (authSession.type === "openshift" || authSession.type === "kubernetes") {
              return [
                <SelectOption key={authSession.id} value={authSession.id} description={<i>{authProvider?.name}</i>}>
                  <Flex justifyContent={{ default: "justifyContentSpaceBetween" }}>
                    <FlexItem>
                      <AuthProviderIcon authProvider={authProvider} size="md" />
                      &nbsp;&nbsp;
                      {authSession.namespace}
                    </FlexItem>
                    {authSessionStatus.get(authSession.id) === AuthSessionStatus.INVALID && (
                      <FlexItem style={{ zIndex: 99999 }}>
                        <InvalidAuthSessionIcon />
                      </FlexItem>
                    )}
                  </Flex>
                </SelectOption>,
                ...(isInvalidSession
                  ? [
                      <li role="none" key={`reauth-${authSession.id}`}>
                        <ReAuthenticateButton authSession={authSession} />
                      </li>,
                    ]
                  : []),
              ];
            }

            return [];
          })
        );

        return shouldShowGroups
          ? [
              <SelectGroup
                key={groupLabel}
                label={groupLabel}
                style={{ boxShadow: "var(--pf-v5-global--BoxShadow--sm-top)", marginTop: "8px" }}
              >
                <SelectList>{options}</SelectList>
              </SelectGroup>,
            ]
          : [
              <div
                key={`${groupLabel}-separator`}
                style={{ boxShadow: "var(--pf-v5-global--BoxShadow--sm-top)", marginTop: "8px", height: "8px" }}
              />,
              <SelectList key={`${groupLabel}-list`}>{options}</SelectList>,
            ];
      })}

      <MenuFooter>
        {showedGroups?.length !== groups?.length && (
          <>
            <Button
              variant={ButtonVariant.link}
              isInline={true}
              onClick={(e) => {
                e.stopPropagation();
                setShowMore((prev) => !prev);
              }}
            >
              Show {showMore ? "less" : "more"}
            </Button>
            <Divider style={{ margin: "16px 0" }} />
          </>
        )}
        <Button
          variant={ButtonVariant.link}
          isInline={true}
          icon={<PlusIcon />}
          onClick={() =>
            accountsDispatch({
              kind: AccountsDispatchActionKind.SELECT_AUTH_PROVIDER,
              authProviderGroup: props.showOnlyThisAuthProviderGroupWhenConnectingToNewAccount,
              onNewAuthSession: (newAuthSession) => props.setAuthSessionId(newAuthSession.id),
            })
          }
        >
          Connect to an account...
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

export function intercalate<T>(divider: (id: string) => T, arr: T[]) {
  const ret: T[] = [];

  let index = 0;
  for (const elem of arr) {
    if (index === 0) {
      ret.push(elem);
    } else {
      ret.push(divider(uuid()));
      ret.push(elem);
    }

    index++;
  }

  return ret;
}
