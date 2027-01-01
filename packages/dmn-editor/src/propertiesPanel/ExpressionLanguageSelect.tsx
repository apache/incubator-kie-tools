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
import { useState, useRef, useMemo, useCallback } from "react";
import { Select, SelectList, SelectOption } from "@patternfly/react-core/dist/js/components/Select";
import { MenuToggle } from "@patternfly/react-core/dist/js/components/MenuToggle";
import {
  TextInputGroup,
  TextInputGroupMain,
  TextInputGroupUtilities,
} from "@patternfly/react-core/dist/js/components/TextInputGroup";
import { Button } from "@patternfly/react-core/dist/js/components/Button";
import { TimesIcon } from "@patternfly/react-icons/dist/js/icons/times-icon";
import { useSettings } from "../settings/DmnEditorSettingsContext";
import { useDmnEditorI18n } from "../i18n";

export function ExpressionLangaugeSelect({
  OnClear,
  onSelect,
  allLanguages,
  selections,
}: {
  OnClear: () => void;
  onSelect?: (event: any, value: string) => void;
  allLanguages: string[];
  selections: string;
}) {
  const [isExpressionLanguageSelectOpen, setExpressionLanguageSelectOpen] = useState(false);
  const [inputValue, setInputValue] = useState(selections ?? "");
  const [filterValue, setFilterValue] = useState("");

  const settings = useSettings();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const { i18n } = useDmnEditorI18n();

  const CREATE_NEW = "<create-new>";

  // Keep inputValue in sync with selections from parent
  React.useEffect(() => {
    setInputValue(selections ?? "");
    setFilterValue("");
  }, [selections]);

  const selectOptions = useMemo(() => {
    if (!filterValue) {
      return allLanguages;
    }
    const filtered = allLanguages.filter((lang) => lang.toLowerCase().includes(filterValue.toLowerCase()));
    return filtered;
  }, [allLanguages, filterValue]);

  const showCreateOption = useMemo(() => {
    const trimmed = filterValue.trim();
    return trimmed.length > 0 && !allLanguages.some((lang) => lang.toLowerCase() === trimmed.toLowerCase());
  }, [allLanguages, filterValue]);

  const onSelectHandler = useCallback(
    (
      _event: React.MouseEvent<Element, MouseEvent> | React.ChangeEvent<Element> | undefined,
      value: string | number | undefined
    ) => {
      setExpressionLanguageSelectOpen(false);
      setFilterValue("");
      if (value === CREATE_NEW) {
        const trimmed = filterValue.trim();
        if (trimmed) {
          onSelect?.(_event as any, trimmed);
          setInputValue(trimmed);
        }
      } else if (value) {
        onSelect?.(_event as any, value as string);
        setInputValue(value as string);
      }
    },
    [filterValue, onSelect]
  );

  const onOpenChange = useCallback(
    (isOpen: boolean) => {
      setExpressionLanguageSelectOpen(isOpen);
      if (!isOpen) {
        setInputValue(selections ?? "");
        setFilterValue("");
      }
    },
    [selections]
  );

  const onClearButtonClick = useCallback(() => {
    OnClear();
    setInputValue("");
    setFilterValue("");
  }, [OnClear]);

  return (
    <Select
      isOpen={isExpressionLanguageSelectOpen}
      selected={selections}
      onSelect={onSelectHandler}
      onOpenChange={onOpenChange}
      toggle={{
        toggleRef,
        toggleNode: (
          <MenuToggle
            ref={toggleRef}
            variant="typeahead"
            isFullWidth
            isDisabled={settings.isReadOnly}
            isExpanded={isExpressionLanguageSelectOpen}
            onClick={() => {
              const nextOpen = !isExpressionLanguageSelectOpen;
              setExpressionLanguageSelectOpen(nextOpen);
              if (!nextOpen) {
                setInputValue(selections ?? "");
                setFilterValue("");
              }
            }}
          >
            <TextInputGroup isPlain isDisabled={settings.isReadOnly}>
              <TextInputGroupMain
                value={inputValue}
                placeholder={i18n.propertiesPanel.expressionLangPlaceholder}
                onClick={() => {
                  if (!isExpressionLanguageSelectOpen) {
                    setExpressionLanguageSelectOpen(true);
                  }
                }}
                onChange={(_e, v) => {
                  setInputValue(v);
                  setFilterValue(v);
                  if (!isExpressionLanguageSelectOpen) {
                    setExpressionLanguageSelectOpen(true);
                  }
                }}
                autoComplete="off"
                role="combobox"
                isExpanded={isExpressionLanguageSelectOpen}
                aria-label={"Expression language"}
              />
              {(inputValue || "").trim() !== "" && (
                <TextInputGroupUtilities>
                  <Button
                    variant="plain"
                    onClick={onClearButtonClick}
                    aria-label="Clear input value"
                    isDisabled={settings.isReadOnly}
                  >
                    <TimesIcon aria-hidden />
                  </Button>
                </TextInputGroupUtilities>
              )}
            </TextInputGroup>
          </MenuToggle>
        ),
      }}
    >
      <SelectList>
        {selectOptions.map((language: string) => (
          <SelectOption key={language} value={language}>
            {language}
          </SelectOption>
        ))}
        {showCreateOption && (
          <SelectOption key="create-new" value={CREATE_NEW}>
            {`Create "${filterValue.trim()}"`}
          </SelectOption>
        )}
      </SelectList>
    </Select>
  );
}
