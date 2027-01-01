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

import { Dropdown, DropdownItem, DropdownList } from "@patternfly/react-core/dist/js/components/Dropdown";
import { MenuToggle, MenuToggleAction } from "@patternfly/react-core/dist/js/components/MenuToggle";
import * as React from "react";
import { useCallback, useRef, useState } from "react";
import { useOnlineI18n } from "../../i18n";
import { useDevDeployments } from "../../devDeployments/DevDeploymentsContext";
import { useDevDeploymentsDeployDropdownItems } from "../../devDeployments/DevDeploymentsDeployDropdownItems";
import { useDmnRunnerDispatch, useDmnRunnerState } from "../../dmnRunner/DmnRunnerContext";
import { FeatureDependentOnExtendedServices } from "../../extendedServices/FeatureDependentOnExtendedServices";
import { DependentFeature, useExtendedServices } from "../../extendedServices/ExtendedServicesContext";
import { ExtendedServicesStatus } from "../../extendedServices/ExtendedServicesStatus";
import { DmnRunnerMode } from "../../dmnRunner/DmnRunnerStatus";
import { ActiveWorkspace } from "@kie-tools-core/workspaces-git-fs/dist/model/ActiveWorkspace";
import { ListIcon } from "@patternfly/react-icons/dist/js/icons/list-icon";
import { TableIcon } from "@patternfly/react-icons/dist/js/icons/table-icon";
import { Divider } from "@patternfly/react-core/dist/js/components/Divider";
import { WorkspaceFile } from "@kie-tools-core/workspaces-git-fs/dist/context/WorkspacesContext";
import { DownloadIcon } from "@patternfly/react-icons/dist/js/icons/download-icon";
import { UploadIcon } from "@patternfly/react-icons/dist/js/icons/upload-icon";
import { DeleteDropdownWithConfirmation } from "../DeleteDropdownWithConfirmation";
import { useDmnRunnerPersistenceDispatch } from "../../dmnRunnerPersistence/DmnRunnerPersistenceDispatchContext";
import { DmnRunnerProviderActionType } from "../../dmnRunner/DmnRunnerTypes";
import { PanelId, useEditorDockContext } from "../EditorPageDockContextProvider";
import { Switch } from "@patternfly/react-core/dist/js/components/Switch";

interface Props {
  workspace: ActiveWorkspace | undefined;
  workspaceFile: WorkspaceFile;
}

export function ExtendedServicesButtons(props: Props) {
  const { i18n } = useOnlineI18n();
  const extendedServices = useExtendedServices();
  const devDeployments = useDevDeployments();
  const { onTogglePanel, onOpenPanel } = useEditorDockContext();
  const { isExpanded, mode, isStrictMode } = useDmnRunnerState();
  const { setDmnRunnerMode, setDmnRunnerContextProviderState, setIsStrictMode } = useDmnRunnerDispatch();
  const devDeploymentsDropdownItems = useDevDeploymentsDeployDropdownItems(props.workspace);
  const { onDeleteDmnRunnerPersistenceJson, onDownloadDmnRunnerPersistenceJson, onUploadDmnRunnerPersistenceJson } =
    useDmnRunnerPersistenceDispatch();
  const downloadDmnRunnerInputsRef = useRef<HTMLAnchorElement>(null);
  const uploadDmnRunnerInputsRef = useRef<HTMLInputElement>(null);

  const toggleDmnRunnerDrawer = useCallback(() => {
    if (extendedServices.status === ExtendedServicesStatus.RUNNING) {
      if (mode === DmnRunnerMode.TABLE) {
        onTogglePanel(PanelId.DMN_RUNNER_TABLE);
        return;
      }
      setDmnRunnerContextProviderState({ type: DmnRunnerProviderActionType.TOGGLE_EXPANDED });
      return;
    }
    extendedServices.setInstallTriggeredBy(DependentFeature.DMN_RUNNER);
    extendedServices.setModalOpen(true);
  }, [setDmnRunnerContextProviderState, extendedServices, mode, onTogglePanel]);

  const [runModeOpen, setRunModeOpen] = useState<boolean>(false);

  const handleDmnRunnerInputsDownload = useCallback(async () => {
    if (downloadDmnRunnerInputsRef.current) {
      const fileBlob = await onDownloadDmnRunnerPersistenceJson(props.workspaceFile);
      if (fileBlob) {
        downloadDmnRunnerInputsRef.current.download = props.workspaceFile.name.split(".")[0] + ".json";
        downloadDmnRunnerInputsRef.current.href = URL.createObjectURL(fileBlob);
        downloadDmnRunnerInputsRef.current?.click();
      }
    }
  }, [props.workspaceFile, onDownloadDmnRunnerPersistenceJson]);

  const handleDmnRunnerInputsUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        onUploadDmnRunnerPersistenceJson(props.workspaceFile, file);
      }
    },
    [onUploadDmnRunnerPersistenceJson, props.workspaceFile]
  );

  return (
    <>
      <Dropdown
        onSelect={() => devDeployments.setDeployDropdownOpen(false)}
        onOpenChange={devDeployments.setDeployDropdownOpen}
        toggle={(toggleRef) => (
          <MenuToggle
            ref={toggleRef}
            id="dmn-dev-deployment-dropdown-button"
            onClick={() => devDeployments.setDeployDropdownOpen(!devDeployments.isDeployDropdownOpen)}
            isExpanded={devDeployments.isDeployDropdownOpen}
            data-testid="dmn-dev-deployment-button"
          >
            Deploy
          </MenuToggle>
        )}
        isOpen={devDeployments.isDeployDropdownOpen}
        popperProps={{ position: "right" }}
      >
        <DropdownList>{devDeploymentsDropdownItems}</DropdownList>
      </Dropdown>
      {"  "}
      {props.workspaceFile.extension === "dmn" && (
        <>
          <FeatureDependentOnExtendedServices isLight={true} position="top">
            <Dropdown
              onSelect={() => setRunModeOpen(!runModeOpen)}
              onOpenChange={setRunModeOpen}
              toggle={(toggleRef) => (
                <MenuToggle
                  ref={toggleRef}
                  splitButtonOptions={{
                    items: [
                      <MenuToggleAction
                        key={"dmn-runner-run-button"}
                        id="dmn-runner-button"
                        onClick={toggleDmnRunnerDrawer}
                        className={isExpanded ? "pf-m-active" : ""}
                        data-testid={"dmn-runner-button"}
                      >
                        {i18n.terms.run}
                      </MenuToggleAction>,
                    ],
                    variant: "action",
                  }}
                  isExpanded={runModeOpen}
                  onClick={() => setRunModeOpen((prev) => !prev)}
                />
              )}
              isOpen={runModeOpen}
            >
              <DropdownList>
                <DropdownItem
                  key={"form-view"}
                  component={"button"}
                  icon={<ListIcon />}
                  onClick={() => {
                    if (extendedServices.status === ExtendedServicesStatus.RUNNING) {
                      setDmnRunnerMode(DmnRunnerMode.FORM);
                      setDmnRunnerContextProviderState({
                        type: DmnRunnerProviderActionType.DEFAULT,
                        newState: { isExpanded: true },
                      });
                    }
                  }}
                >
                  As Form
                </DropdownItem>
                <DropdownItem
                  key={"table-view"}
                  component={"button"}
                  icon={<TableIcon />}
                  onClick={() => {
                    if (extendedServices.status === ExtendedServicesStatus.RUNNING) {
                      setDmnRunnerMode(DmnRunnerMode.TABLE);
                      onOpenPanel(PanelId.DMN_RUNNER_TABLE);
                      setDmnRunnerContextProviderState({
                        type: DmnRunnerProviderActionType.DEFAULT,
                        newState: { isExpanded: true },
                      });
                    }
                  }}
                >
                  As Table
                </DropdownItem>
                <React.Fragment key={"dmn-runner-mode"}>
                  <Divider component="li" />
                  <DropdownItem key={"strict-mode"} component={"button"} className={"strict-mode-check"}>
                    <div onClick={(e) => e.stopPropagation()}>
                      <Switch
                        id="validation-mode"
                        label={"Strict"}
                        isChecked={isStrictMode}
                        isDisabled={false}
                        onChange={(e, val) => {
                          if (extendedServices.status === ExtendedServicesStatus.RUNNING) {
                            setIsStrictMode(val);
                          }
                        }}
                      />
                    </div>
                  </DropdownItem>
                </React.Fragment>
                <React.Fragment key={"dmn-runner-inputs"}>
                  <Divider component="li" />
                  <DropdownItem
                    component={"button"}
                    icon={<DownloadIcon />}
                    onClick={() => handleDmnRunnerInputsDownload()}
                  >
                    Download inputs
                  </DropdownItem>
                </React.Fragment>
                <DropdownItem
                  key={"dmn-runner--upload-inputs"}
                  component={"button"}
                  icon={<UploadIcon />}
                  onClick={() => uploadDmnRunnerInputsRef.current?.click()}
                >
                  Load inputs
                </DropdownItem>
                <React.Fragment key={"dmn-runner--delete-inputs"}>
                  <Divider component="li" />
                  <DropdownItem component={"div"} style={{ padding: "4px" }}>
                    <DeleteDropdownWithConfirmation
                      onDelete={() => {
                        setDmnRunnerContextProviderState({
                          type: DmnRunnerProviderActionType.DEFAULT,
                          newState: { currentInputIndex: 0 },
                        });
                        onDeleteDmnRunnerPersistenceJson(props.workspaceFile);
                      }}
                      item={`Delete DMN Runner inputs`}
                      label={" Delete inputs"}
                      isHoverable={false}
                    />
                  </DropdownItem>
                </React.Fragment>
              </DropdownList>
            </Dropdown>
          </FeatureDependentOnExtendedServices>
          <a ref={downloadDmnRunnerInputsRef} />
          <input
            ref={uploadDmnRunnerInputsRef}
            type="file"
            style={{ display: "none" }}
            onChange={handleDmnRunnerInputsUpload}
            accept={".json"}
            onClick={(event: React.MouseEvent<HTMLInputElement>) => {
              event.currentTarget.value = "";
            }}
          />
        </>
      )}
    </>
  );
}
