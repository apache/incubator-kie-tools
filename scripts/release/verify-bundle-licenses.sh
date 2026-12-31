#!/usr/bin/env bash
#
# Licensed to the Apache Software Foundation (ASF) under one or more
# contributor license agreements.  See the NOTICE file distributed with
# this work for additional information regarding copyright ownership.
# The ASF licenses this file to You under the Apache License, Version 2.0
# (the "License"); you may not use this file except in compliance with
# the License.  You may obtain a copy of the License at
#
#      http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

# Check the published files, including nested VSIXs. A banner alone is insufficient.
set -euo pipefail
archive=${1:?Expected a release archive or editor dist directory}
case "$archive" in
    */online-editor/dist) name=online-editor ;;
    */chrome-extension-pack-kogito-kie-editors/dist) name=chrome-editors ;;
    *.tgz) root=package/dist/; name=$(tar -xzOf "$archive" package/package.json | jq -er .name) ;;
    *.vsix) root=extension/dist/; name=$(unzip -p "$archive" extension/package.json | jq -er .name) ;;
    *.zip) root=""; name=$(basename "$archive" .zip) ;;
    *) echo "Unsupported archive: $archive" >&2; exit 1 ;;
esac

read_files() {
    case "$archive" in
        */dist) (cd "$archive" && cat "$@") ;;
        *.tgz) tar -xzOf "$archive" "$@" ;;
        *) unzip -p "$archive" "$@" ;;
    esac
}

# --skip-build can reuse bundles built without the release flag.
case "$archive" in
    */dist) entries=$(cd "$archive" && find . -type f -name '*.js.LICENSE.txt') ;;
    *.tgz) entries=$(tar -tzf "$archive") ;;
    *) entries=$(unzip -Z1 "$archive") ;;
esac
sidecars=()
while IFS= read -r entry; do
    case "$entry" in
        *.js.LICENSE.txt) sidecars+=("$entry") ;;
        *.vsix)
            (
                tmp=$(mktemp -d)
                trap 'rm -rf "$tmp"' EXIT
                read_files "$entry" > "$tmp/${entry##*/}"
                bash "$0" "$tmp/${entry##*/}"
            ) ;;
    esac
done <<< "$entries"
if (( ${#sidecars[@]} )); then
    missing=$(read_files "${sidecars[@]}" | awk '/KIE-MISSING-LICENSE: /')
    if [[ -n "$missing" ]]; then
        echo "ERROR: $archive: $missing" >&2
        exit 1
    fi
fi

require_terms() {
    local file="$1" text marker
    shift
    text=$(read_files "$file")
    for marker in "$@"; do
        if [[ "$text" != *"$marker"* ]]; then
            echo "ERROR: $archive: $file lacks $marker" >&2
            exit 1
        fi
    done
}

case "$name" in
    bpmn-vscode-extension|dmn-vscode-extension|pmml-vscode-extension)
        for bundle in extension extensionWeb; do
            require_terms "${root}extension/$bundle.js.LICENSE.txt" "'isomorphic-git' authors" "Julian Gruber"
        done
        case "$name" in
            dmn-*) require_terms "${root}webview/NewDmnEditorEnvelopeApp.js.LICENSE.txt" "Blue Oak Model License" ;;
            pmml-*) require_terms "${root}webview/PmmlEditorEnvelopeApp.js.LICENSE.txt" "Blue Oak Model License" ;;
        esac ;;
    drl-vscode-extension) require_terms "${root}extension/extension.js.LICENSE.txt" "vscode-languageclient@" "Julian Gruber" ;;
    @kie-tools/dmn-editor-standalone) require_terms "${root}envelope.js.LICENSE.txt" "Blue Oak Model License" ;;
    @kie-tools/bpmn-editor-standalone) require_terms "${root}envelope.js.LICENSE.txt" "Julian Gruber" ;;
    @kie-tools/runtime-tools-process-dev-ui-webapp) require_terms "${root}envelope.js.LICENSE.txt" "js-yaml@" "ajv@" ;;
    @kie-tools/runtime-tools-management-console-webapp)
        require_terms "${root}index.js.LICENSE.txt" "wmhilton" "David Fahlander" "js-yaml@"
        require_terms package/NOTICE "David Fahlander" ;;
    @kie-tools/cors-proxy) require_terms "${root}index.js.LICENSE.txt" "LearnBoost" "Nathan Rajlich" ;;
    @kie-tools-core/monaco-editor) require_terms "${root}standalone/monaco.min.js.LICENSE.txt" "monaco-editor@" ;;
    *-business-automation-chrome-extension) require_terms content_scripts/github.js.LICENSE.txt "Julian Gruber" ;;
    chrome-editors|*-business-automation-chrome-extension-editors)
        require_terms bpmn-envelope.js.LICENSE.txt "Julian Gruber"
        require_terms dmn-envelope.js.LICENSE.txt "Blue Oak Model License"
        require_terms scesim-envelope.js.LICENSE.txt "monaco-editor@" ;;
    online-editor|*-sandbox-webapp)
        require_terms index.js.LICENSE.txt "'isomorphic-git' authors" "PROVIDED BY GARY COURT" "wmhilton" "David Fahlander"
        require_terms bpmn-editor-envelope.js.LICENSE.txt "Julian Gruber"
        require_terms new-dmn-editor-envelope.js.LICENSE.txt "Blue Oak Model License"
        require_terms pmml-envelope.js.LICENSE.txt "Blue Oak Model License"
        require_terms workspace/worker/sharedWorker.js.LICENSE.txt "'isomorphic-git' authors"
        # GitHub Pages adds the generated NOTICE after copying the dist files.
        if [[ "$archive" == *.zip ]]; then require_terms NOTICE "David Fahlander"; fi ;;
esac
