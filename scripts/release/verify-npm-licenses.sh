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

# Check the tarballs that will be published. pnpm can substitute a workspace LICENSE during packing.
set -euo pipefail
for archive in "${1:?Expected the directory containing packed npm tarballs}"/*.tgz; do
    bash "$(dirname "$0")/verify-bundle-licenses.sh" "$archive"
    entries=$(tar -tzf "$archive")
    fail() { echo "ERROR: $archive: $1" >&2; exit 1; }
    for file in LICENSE NOTICE DISCLAIMER; do
        grep -Fxq "package/$file" <<< "$entries" || fail "missing package/$file"
    done
    license=$(tar -xzOf "$archive" package/LICENSE)
    [[ -n "$license" ]] || fail "empty LICENSE"
    if [[ "$entries" == *package/dist/*.js.LICENSE.txt* && "$license" != *".js.LICENSE.txt"* ]]; then
        fail "LICENSE does not reference the bundled JavaScript terms"
    fi
    [[ "$license" != *"packages/dmn-editor-standalone/tests-e2e/"* ]] || fail "inherited source inventory"
    [[ "$entries" != *jdk-classfile-backport*.jar* ]] || fail "unexpected ArC build-time dependency"
    if grep -Eq '^package/src/schemas/(bpmn|dmn)-[^/]+/.*[.]xsd$' <<< "$entries"; then
        fail "bundled OMG schemas"
    fi

    case "$entries" in
        *extended-services-java/quarkus-run.jar*) required="Saxon-HE" ;;
        *drools-lsp-server-jar-with-dependencies.jar*) required="Eclipse LSP4J" ;;
        *dist/uniforms/utils.js*) required="Vazco" ;;
        *src/typeaheadSelect/TypeaheadSelect.tsx*) required="PatternFly React typeahead" ;;
        *src/schemas/xsd/XSD.xsd*) required="w3.org/copyright" ;;
        *) continue ;;
    esac
    [[ "$license" == *"$required"* ]] || fail "missing $required attribution"
done
