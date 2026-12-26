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
#

set -euo pipefail

# Release script for Apache KIE Tools — builds and optionally releases all components
# under a single unified build.
#
# Usage:
#   ./release-all.sh <version>            # dry run (build only, nothing published)
#   ./release-all.sh <version> --rc       # build + collect Apache RC artifacts
#   ./release-all.sh <version> --publish  # build + publish to all public registries
#
# Optional flags:
#   --skip-build           Skip pnpm build:prod (use existing dist/ output)
#   --upload-url <url>     GitHub Release upload URL (required by --publish for binary assets)
#   --registry <url>       Container registry (default: docker.io/apache)
#   --git-ref <ref>        Git reference for source tarball (default: HEAD)
#
# Credentials (required only for --publish, sourced from env):
#   NPM_TOKEN, VSCE_PAT,
#   CHROME_CLIENT_ID, CHROME_CLIENT_SECRET, CHROME_REFRESH_TOKEN, CHROME_KIE_EDITORS_EXTENSION_ID,
#   DOCKER_USERNAME, DOCKER_PASSWORD,
#   HELM_REGISTRY (default: docker.io/apache), HELM_USERNAME (optional), HELM_PASSWORD (optional),
#   GITHUB_TOKEN

export KIE_TOOLS_BUILD__runLinters=false
export KIE_TOOLS_BUILD__runTests=false
export KIE_TOOLS_BUILD__runEndToEndTests=false

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

# ---------------------------------------------------------------------------
# Argument parsing
# ---------------------------------------------------------------------------
VERSION="${1:-}"
PUBLISH=false
RC_MODE=false
SKIP_BUILD=false
UPLOAD_URL=""
REGISTRY="docker.io/apache"
GIT_REF="HEAD"

shift || true
while [[ $# -gt 0 ]]; do
    case $1 in
        --publish)     PUBLISH=true;        shift ;;
        --rc)          RC_MODE=true;        shift ;;
        --skip-build)  SKIP_BUILD=true;     shift ;;
        --upload-url)  UPLOAD_URL="${2:-}";  shift 2 ;;
        --registry)    REGISTRY="${2:-}";   shift 2 ;;
        --git-ref)     GIT_REF="${2:-}";    shift 2 ;;
        *)
            echo "Unknown option: $1"
            echo "Usage: $0 <version> [--publish] [--rc] [--skip-build] [--upload-url <url>] [--registry <url>] [--git-ref <ref>]"
            exit 1
            ;;
    esac
done

if [[ -z "${VERSION}" ]]; then
    echo "Usage: $0 <version> [--publish] [--rc] [--skip-build] [--upload-url <url>] [--registry <url>]"
    echo "Example: $0 10.2.0 --rc"
    echo "Example: $0 10.2.0 --publish"
    exit 1
fi

if [[ "${PUBLISH}" == "true" && -z "${UPLOAD_URL}" ]]; then
    echo "ERROR: --upload-url is required when --publish is specified."
    exit 1
fi

if [[ "${RC_MODE}" == "true" || "${PUBLISH}" == "true" ]]; then
    export KIE_TOOLS_BUILD__strictBundleLicenses=true
fi

# Production defaults for Chrome extension and Online Editor builds
export CHROME_EXTENSION__routerTargetOrigin="${CHROME_EXTENSION__routerTargetOrigin:-https://apache.github.io}"
export CHROME_EXTENSION__routerRelativePath="${CHROME_EXTENSION__routerRelativePath:-incubator-kie-kogito-online/chrome-extension/${VERSION}}"
export CHROME_EXTENSION__manifestFile="${CHROME_EXTENSION__manifestFile:-manifest.prod.json}"
export CHROME_EXTENSION__onlineEditorUrl="${CHROME_EXTENSION__onlineEditorUrl:-https://apache.github.io/incubator-kie-kogito-online}"

export ONLINE_EDITOR__buildInfo="${ONLINE_EDITOR__buildInfo:-${VERSION}}"
export ONLINE_EDITOR__extendedServicesCompatibleVersion="${ONLINE_EDITOR__extendedServicesCompatibleVersion:-${VERSION}}"
export ONLINE_EDITOR__corsProxyUrl="${ONLINE_EDITOR__corsProxyUrl:-https://cors-proxy-kie-sandbox.rhba-0ad6762cc85bcef5745bb684498c2436-0000.us-south.containers.appdomain.cloud}"
export ONLINE_EDITOR__quarkusAcceleratorGitRepoUrl="${ONLINE_EDITOR__quarkusAcceleratorGitRepoUrl:-https://github.com/apache/incubator-kie-sandbox-quarkus-accelerator.git}"
export ONLINE_EDITOR__quarkusAcceleratorGitRef="${ONLINE_EDITOR__quarkusAcceleratorGitRef:-${VERSION}}"
export ONLINE_EDITOR__devDeploymentBaseImageRegistry="${ONLINE_EDITOR__devDeploymentBaseImageRegistry:-docker.io}"
export ONLINE_EDITOR__devDeploymentBaseImageAccount="${ONLINE_EDITOR__devDeploymentBaseImageAccount:-apache}"
export ONLINE_EDITOR__devDeploymentBaseImageName="${ONLINE_EDITOR__devDeploymentBaseImageName:-incubator-kie-sandbox-dev-deployment-base}"
export ONLINE_EDITOR__devDeploymentBaseImageTag="${ONLINE_EDITOR__devDeploymentBaseImageTag:-${VERSION}}"
export ONLINE_EDITOR__devDeploymentDmnFormWebappImageRegistry="${ONLINE_EDITOR__devDeploymentDmnFormWebappImageRegistry:-docker.io}"
export ONLINE_EDITOR__devDeploymentDmnFormWebappImageAccount="${ONLINE_EDITOR__devDeploymentDmnFormWebappImageAccount:-apache}"
export ONLINE_EDITOR__devDeploymentDmnFormWebappImageName="${ONLINE_EDITOR__devDeploymentDmnFormWebappImageName:-incubator-kie-sandbox-dev-deployment-dmn-form-webapp}"
export ONLINE_EDITOR__devDeploymentDmnFormWebappImageTag="${ONLINE_EDITOR__devDeploymentDmnFormWebappImageTag:-${VERSION}}"
export ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageRegistry="${ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageRegistry:-docker.io}"
export ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageAccount="${ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageAccount:-apache}"
export ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageName="${ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageName:-incubator-kie-sandbox-dev-deployment-quarkus-blank-app}"
export ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageTag="${ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageTag:-${VERSION}}"

ARTIFACTS_DIR="${REPO_ROOT}/release-artifacts"

echo "=========================================="
echo "KIE Tools Release"
echo "Version:    ${VERSION}"
echo "RC mode:    ${RC_MODE}"
echo "Publish:    ${PUBLISH}"
echo "Skip build: ${SKIP_BUILD}"
echo "Registry:   ${REGISTRY}"
echo "=========================================="

cd "${REPO_ROOT}"
# GitHub Pages publishes loose files, so prebuilt editors bypass the archive checks.
if [[ "${PUBLISH}" == "true" && "${SKIP_BUILD}" == "true" ]]; then
    for dir in packages/online-editor/dist packages/chrome-extension-pack-kogito-kie-editors/dist; do
        [[ -d "$dir" ]] || continue
        if grep -rH --include='*.js.LICENSE.txt' '^KIE-MISSING-LICENSE: ' "$dir"; then
            exit 1
        fi
    done
fi
if [[ "${SKIP_BUILD}" == "false" ]]; then
    echo ""
    echo "--- Bumping workspace version to ${VERSION} ---"
    pnpm update-version-to "${VERSION}"
    pnpm update-kogito-version-to --maven "${VERSION}"
    pnpm update-stream-name-to "${VERSION}"
fi

# ---------------------------------------------------------------------------
# Helper: sign and upload a single asset to a GitHub Release
# ---------------------------------------------------------------------------
upload_github_asset() {
    local file="$1"
    local asset_name="$2"
    local content_type="${3:-application/octet-stream}"
    if [[ ! -f "${file}" ]]; then
        echo "  SKIP  ${asset_name} (file not found)"
        return
    fi
    echo "  UPLOAD  ${asset_name}"
    curl -sSf \
        -H "Authorization: token ${GITHUB_TOKEN}" \
        -H "Content-Type: ${content_type}" \
        --data-binary "@${file}" \
        "${UPLOAD_URL}?name=${asset_name}"
}

# ---------------------------------------------------------------------------
# Helpers: LICENSE / NOTICE / DISCLAIMER for convenience binaries
# One NOTICE (root NOTICE) and one shared license inventory (BINARY-LICENSE-APPENDIX.txt). build-legal.js writes
# Apache License + only the inventory sections that apply to an artifact. Select them per call with
# LEGAL_PROFILE (see build-legal.js). The default is the Apache License alone.
# The container images get the same files at build time (the `copy:legal` script of each *-image package).
# ---------------------------------------------------------------------------
LEGAL_DIR="$(mktemp -d)"
legal_dir() {
    local p="${LEGAL_PROFILE:-}" d
    d="${LEGAL_DIR}/${p:-root}"
    [[ -f "${d}/LICENSE" ]] || node "${SCRIPT_DIR}/build-legal.js" "${d}" "${p}"
    echo "${d}"
}

# Copies LICENSE, NOTICE and DISCLAIMER into a directory. Optional 2nd arg: sub-directory name inside it.
# KEEP_EXISTING_LICENSE=true: keep a LICENSE already shipped by the package (it can carry its own third-party
# copyright, e.g. @kie-tools-core/monaco-editor). pnpm may also copy the repository LICENSE into a package.
add_legal_to_dir() {
    local dir="$1" sub="${2:-}"
    [[ -n "${sub}" ]] && { dir="${dir}/${sub}"; mkdir -p "${dir}"; }
    if [[ "${KEEP_EXISTING_LICENSE:-false}" != "true" || ! -f "${dir}/LICENSE" ]] ||
        cmp -s "${dir}/LICENSE" "${REPO_ROOT}/LICENSE"; then
        cp "$(legal_dir)/LICENSE" "${dir}/LICENSE"
    fi
    cp "$(legal_dir)/NOTICE" "$(legal_dir)/DISCLAIMER" "${dir}/"
}

# Adds LICENSE, NOTICE and DISCLAIMER at the root of an existing .zip file.
add_legal_to_zip() {
    zip -q -j "$1" "$(legal_dir)/LICENSE" "$(legal_dir)/NOTICE" "$(legal_dir)/DISCLAIMER"
}

# Adds LICENSE, NOTICE and DISCLAIMER to a .tar.gz/.tgz. Optional 2nd arg: sub-directory inside the archive.
add_legal_to_targz() {
    local archive="$1" sub="${2:-}"
    local tmp entries=() entry vsix
    tmp="$(mktemp -d)"
    tar -xzf "${archive}" -C "${tmp}"
    add_legal_to_dir "${tmp}" "${sub}"
    # Preserve custom package licenses (e.g. Monaco) and point to bundled dependency terms.
    if [[ -d "${tmp}/package/dist" ]] && ! grep -Fq '.js.LICENSE.txt' "${tmp}/package/LICENSE" &&
        [[ -n "$(find "${tmp}/package/dist" -name '*.js.LICENSE.txt' -print -quit)" ]]; then
        printf '\nFor bundled JavaScript dependencies, see the *.js.LICENSE.txt files alongside the bundles.\n' >> "${tmp}/package/LICENSE"
    fi
    # pnpm also ships the original VSIX under package/dist. Give it the same files as the standalone VSIX.
    for vsix in "${tmp}"/package/dist/*.vsix; do
        if [[ -f "${vsix}" ]]; then add_legal_to_vsix "${vsix}"; fi
    done
    # Repack with top-level names (no leading "./"): `npm publish` cannot read tarballs that
    # have a "./" entry (fails with ENOENT package.json).
    for entry in "${tmp}"/* "${tmp}"/.[!.]*; do
        [[ -e "${entry}" ]] && entries+=("$(basename "${entry}")")
    done
    tar -czf "${archive}" -C "${tmp}" "${entries[@]}"
    rm -rf "${tmp}"
}

# Adds LICENSE.txt, NOTICE.txt and DISCLAIMER to extension/ inside a .vsix (replaces the plain Apache LICENSE).
add_legal_to_vsix() {
    local vsix="$1" tmp
    tmp="$(mktemp -d)"
    mkdir -p "${tmp}/extension"
    cp "$(legal_dir)/LICENSE" "${tmp}/extension/LICENSE.txt"
    cp "$(legal_dir)/NOTICE" "${tmp}/extension/NOTICE.txt"
    cp "$(legal_dir)/DISCLAIMER" "${tmp}/extension/DISCLAIMER"
    (cd "${tmp}" && zip -q "${vsix}" extension/LICENSE.txt extension/NOTICE.txt extension/DISCLAIMER)
    bash "${SCRIPT_DIR}/verify-bundle-licenses.sh" "${vsix}"
    rm -rf "${tmp}"
}

# Use the same component inventory when a VS Code extension is also distributed on npm.
extension_profile() {
    case "$1" in
        extended-services-vscode-extension) echo ext ;;
        drl-vscode-extension) echo drl ;;
        dmn-vscode-extension) echo js,elk,codicons ;;
        bpmn-vscode-extension|pmml-vscode-extension) echo js,codicons ;;
        # Extension packs reference the individual editors without embedding them.
        *) echo "" ;;
    esac
}

add_legal_to_npm_package() {
    local tgz="$1" name profile
    name="$(tar -xzOf "${tgz}" package/package.json | jq -er '.name')"
    case "${name}" in
        @kie-tools/dmn-editor-standalone) profile=js,elk,codicons ;;
        @kie-tools/bpmn-editor-standalone) profile=js,codicons ;;
        @kie-tools/runtime-tools-management-console-webapp) profile=js,fontawesome,lightningfs ;;
        @kie-tools/runtime-tools-process-dev-ui-webapp) profile=js,fontawesome,codicons ;;
        @kie-tools/xml-parser-ts-codegen) profile=xml ;;
        @kie-tools/uniforms-patternfly-form-wrapper) profile=uniforms ;;
        @kie-tools/bpmn-editor) profile=typeahead ;;
        *) profile="$(extension_profile "${name}")" ;;
    esac
    if [[ -n "${profile}" ]]; then
        LEGAL_PROFILE="${profile}" add_legal_to_targz "${tgz}" package
    else
        KEEP_EXISTING_LICENSE=true add_legal_to_targz "${tgz}" package
    fi
}

# Packs every public workspace package into <dest_dir> (*.tgz) and adds LICENSE, NOTICE and DISCLAIMER
# under package/ in each tarball. Used for both the RC zip and publishing,
# so that the tarballs published to the registry carry the same legal files.
pack_public_npm_packages_with_legal() {
    local dest_dir="$1" pub_filter
    mkdir -p "${dest_dir}"
    pub_filter=$(pnpm -r exec bash -c \
        'if [[ $(jq -r ".private" package.json) != "true" ]]; then echo "-F $(jq -r ".name" package.json)"; fi')
    pnpm ${pub_filter} exec bash -c "pnpm pack --pack-destination ${dest_dir}"
    for tgz in "${dest_dir}"/*.tgz; do
        add_legal_to_npm_package "${tgz}"
    done
    bash "${SCRIPT_DIR}/verify-npm-licenses.sh" "${dest_dir}"
}

# ---------------------------------------------------------------------------
# 1. NPM packages
# ---------------------------------------------------------------------------
release_npm_packages() {
    echo ""
    echo "--- NPM packages ---"

    if [[ "${SKIP_BUILD}" == "false" ]]; then
        echo "Building public NPM packages..."
        local filter
        filter=$(pnpm -r exec bash -c \
            'if [[ $(jq -r ".private" package.json) != "true" ]]; then echo "-F $(jq -r ".name" package.json)..."; fi')
        pnpm ${filter} build:prod
    fi

    if [[ "${RC_MODE}" == "true" ]]; then
        local tmp_dir="${ARTIFACTS_DIR}/npm-packages-tmp"
        local zip_file="apache-kie-${VERSION}-incubating-tools-npm-packages.zip"
        mkdir -p "${ARTIFACTS_DIR}"
        pack_public_npm_packages_with_legal "${tmp_dir}"
        (cd "${tmp_dir}" && zip -r "${ARTIFACTS_DIR}/${zip_file}" .)
        LEGAL_PROFILE=npm add_legal_to_zip "${ARTIFACTS_DIR}/${zip_file}"
        rm -rf "${tmp_dir}"
        echo "RC artifact: ${ARTIFACTS_DIR}/${zip_file}"
    fi

    if [[ "${PUBLISH}" == "true" ]]; then
        if [[ -z "${NPM_TOKEN:-}" ]]; then
            echo "ERROR: NPM_TOKEN is required for publishing npm packages"
            return 1
        fi
        local npmrc_tmp
        npmrc_tmp=$(mktemp)
        trap "rm -f '${npmrc_tmp}'" EXIT
        echo "//registry.npmjs.org/:_authToken=${NPM_TOKEN}" > "${npmrc_tmp}"
        export NPM_CONFIG_USERCONFIG="${npmrc_tmp}"

        # Publish the same tarballs that carry LICENSE, NOTICE and DISCLAIMER (a plain `pnpm publish` would
        # omit the disclaimer and package-specific terms).
        local publish_dir
        publish_dir="$(mktemp -d)"
        pack_public_npm_packages_with_legal "${publish_dir}"
        for tgz in "${publish_dir}"/*.tgz; do
            local PKG_NAME
            PKG_NAME=$(tar -xzOf "${tgz}" package/package.json | jq -r ".name")
            if ! npm view "${PKG_NAME}@${VERSION}" name --userconfig "${npmrc_tmp}" &>/dev/null; then
                echo "Publishing ${PKG_NAME}@${VERSION}"
                npm publish "${tgz}" --access public --userconfig "${npmrc_tmp}"
            else
                echo "Skipping ${PKG_NAME}@${VERSION} (already published)"
            fi
        done
        rm -rf "${publish_dir}"
        rm -f "${npmrc_tmp}"
        trap - EXIT
        echo "NPM packages published."
    fi
}

# ---------------------------------------------------------------------------
# 2. Chrome extensions
# ---------------------------------------------------------------------------
release_chrome_extensions() {
    echo ""
    echo "--- Chrome extensions ---"

    if [[ "${SKIP_BUILD}" == "false" ]]; then
        echo "Building Chrome extensions..."
        pnpm -F "chrome-extension-pack-kogito-kie-editors..." build:prod
    fi

    local kie_editors_zip
    kie_editors_zip=$(find "packages/chrome-extension-pack-kogito-kie-editors/dist" \
        -maxdepth 1 -name "chrome_extension_kogito_kie_editors_*.zip" 2>/dev/null | head -1 || true)
    if [[ -z "${kie_editors_zip}" ]]; then
        echo "ERROR: chrome_extension_kogito_kie_editors_*.zip not found — was the build successful?"
        return 1
    fi

    # The copies in ARTIFACTS_DIR carry LICENSE, NOTICE and DISCLAIMER; --publish uploads them to the Chrome Web Store.
    local chrome_zip="${ARTIFACTS_DIR}/apache-kie-${VERSION}-incubating-business-automation-chrome-extension.zip"
    if [[ "${RC_MODE}" == "true" || "${PUBLISH}" == "true" ]]; then
        mkdir -p "${ARTIFACTS_DIR}"
        cp "${kie_editors_zip}" "${chrome_zip}"
        # The extension ZIP only bundles the content script (no elkjs, PatternFly or fonts: those are in the editors ZIP).
        LEGAL_PROFILE=chrome add_legal_to_zip "${chrome_zip}"
        bash "${SCRIPT_DIR}/verify-bundle-licenses.sh" "${chrome_zip}"
    fi

    if [[ "${RC_MODE}" == "true" ]]; then
        local tmp_kie="${ARTIFACTS_DIR}/kie-editors-tmp"
        mkdir -p "${tmp_kie}"
        [[ -d "packages/chrome-extension-pack-kogito-kie-editors/dist/fonts" ]] && cp -r packages/chrome-extension-pack-kogito-kie-editors/dist/fonts "${tmp_kie}/"
        cp packages/chrome-extension-pack-kogito-kie-editors/dist/*-envelope.* "${tmp_kie}/" 2>/dev/null || true
        LEGAL_PROFILE=js,elk,codicons add_legal_to_dir "${tmp_kie}"
        (cd "${tmp_kie}" && zip -r \
            "${ARTIFACTS_DIR}/apache-kie-${VERSION}-incubating-business-automation-chrome-extension-editors.zip" .)
        bash "${SCRIPT_DIR}/verify-bundle-licenses.sh" "${ARTIFACTS_DIR}/apache-kie-${VERSION}-incubating-business-automation-chrome-extension-editors.zip"
        rm -rf "${tmp_kie}"
        echo "RC artifacts created in: ${ARTIFACTS_DIR}"
    fi

    if [[ "${PUBLISH}" == "true" ]]; then
        if [[ -z "${CHROME_CLIENT_ID:-}" || -z "${CHROME_CLIENT_SECRET:-}" || -z "${CHROME_REFRESH_TOKEN:-}" ]]; then
            echo "ERROR: CHROME_CLIENT_ID, CHROME_CLIENT_SECRET, and CHROME_REFRESH_TOKEN are required"
            return 1
        fi

        local token_res
        token_res=$(curl -sSf -X POST "https://oauth2.googleapis.com/token" \
            -d "client_id=${CHROME_CLIENT_ID}" \
            -d "client_secret=${CHROME_CLIENT_SECRET}" \
            -d "refresh_token=${CHROME_REFRESH_TOKEN}" \
            -d "grant_type=refresh_token")
        local access_token
        access_token=$(echo "${token_res}" | jq -r '.access_token // empty')

        if [[ -z "${access_token}" ]]; then
            echo "ERROR: Failed to obtain Chrome Web Store OAuth token: ${token_res}"
            return 1
        fi

        _chrome_upload() {
            local ext_id="$1" zip="$2"
            local res state
            res=$(curl -sSf -X PUT \
                "https://www.googleapis.com/upload/chromewebstore/v1.1/items/${ext_id}" \
                -H "Authorization: Bearer ${access_token}" \
                -H "x-goog-api-version:2" \
                -T "${zip}")
            state=$(echo "${res}" | jq -r '.uploadState // empty')
            if [[ "${state}" != "SUCCESS" ]]; then
                echo "ERROR: Chrome Web Store upload failed for ${ext_id}: ${res}"
                return 1
            fi
        }
        _chrome_publish() {
            local ext_id="$1"
            local res pub_status
            res=$(curl -sSf -X POST \
                "https://www.googleapis.com/chromewebstore/v1.1/items/${ext_id}/publish" \
                -H "Authorization: Bearer ${access_token}" \
                -H "x-goog-api-version:2" \
                -H "Content-Length: 0")
            pub_status=$(echo "${res}" | jq -r '.status[0] // .status // empty')
            if [[ "${pub_status}" != "OK" && "${pub_status}" != "PUBLISHED_WITH_FRICTION_WARNING" ]]; then
                echo "ERROR: Chrome Web Store publish failed for ${ext_id}: ${res}"
                return 1
            fi
        }

        if [[ -n "${CHROME_KIE_EDITORS_EXTENSION_ID:-}" ]]; then
            _chrome_upload "${CHROME_KIE_EDITORS_EXTENSION_ID}" "${chrome_zip}"
            _chrome_publish "${CHROME_KIE_EDITORS_EXTENSION_ID}"
            echo "Chrome extension published."
        else
            echo "WARN: CHROME_KIE_EDITORS_EXTENSION_ID not set — skipping Chrome publish"
        fi
    fi
}

# ---------------------------------------------------------------------------
# 3. VSCode extensions
# ---------------------------------------------------------------------------
release_vscode() {
    echo ""
    echo "--- VSCode extensions ---"

    declare -A EXTENSIONS=(
        ["bpmn-vscode-extension"]="bpmn-vscode-extension"
        ["dmn-vscode-extension"]="dmn-vscode-extension"
        ["drl-vscode-extension"]="drl-vscode-extension"
        ["pmml-vscode-extension"]="pmml-vscode-extension"
        ["vscode-extension-kogito-bundle"]="kogito-bundle-vscode-extension"
        ["vscode-extension-kie-ba-bundle"]="business-automation-bundle-vscode-extension"
        ["extended-services-vscode-extension"]="extended-services-vscode-extension"
    )

    if [[ "${SKIP_BUILD}" == "false" ]]; then
        local filter=""
        for ext in "${!EXTENSIONS[@]}"; do filter="${filter} -F ${ext}..."; done
        echo "Building VSCode extensions..."
        pnpm ${filter} build:prod
    fi

    # The copies in ARTIFACTS_DIR carry LICENSE, NOTICE and DISCLAIMER; --publish publishes and uploads these copies.
    if [[ "${RC_MODE}" == "true" || "${PUBLISH}" == "true" ]]; then
        mkdir -p "${ARTIFACTS_DIR}"
        for ext in "${!EXTENSIONS[@]}"; do
            local suffix="${EXTENSIONS[$ext]}"
            local vsix
            vsix=$(find "packages/${ext}" -maxdepth 2 -name "*.vsix" 2>/dev/null | head -1 || true)
            if [[ -n "${vsix}" ]]; then
                local dest="${ARTIFACTS_DIR}/apache-kie-${VERSION}-incubating-${suffix}.vsix"
                echo "  COPY  $(basename "${dest}")"
                cp "${vsix}" "${dest}"
                LEGAL_PROFILE="$(extension_profile "${ext}")" add_legal_to_vsix "${dest}"
            else
                echo "  SKIP  ${ext} (no .vsix found)"
            fi
        done
        echo "VSIX files in: ${ARTIFACTS_DIR}/"
    fi

    if [[ "${PUBLISH}" == "true" ]]; then
        if [[ -z "${VSCE_PAT:-}" ]]; then
            echo "ERROR: VSCE_PAT is required for publishing VSCode extensions"
            return 1
        fi
        echo "Publishing to VSCode Marketplace..."
        for ext in "${!EXTENSIONS[@]}"; do
            local artifact="${ARTIFACTS_DIR}/apache-kie-${VERSION}-incubating-${EXTENSIONS[$ext]}.vsix"
            if [[ -f "${artifact}" ]]; then
                echo "  Publishing: ${artifact}"
                npx vsce publish --packagePath "${artifact}" --pat "${VSCE_PAT}"
            fi
        done
        echo "VSCode extensions published."
    fi

    if [[ "${PUBLISH}" == "true" && -n "${UPLOAD_URL:-}" && -n "${GITHUB_TOKEN:-}" ]]; then
        echo "Uploading .vsix files to GitHub Release..."
        for ext in "${!EXTENSIONS[@]}"; do
            local artifact="${ARTIFACTS_DIR}/apache-kie-${VERSION}-incubating-${EXTENSIONS[$ext]}.vsix"
            if [[ -f "${artifact}" ]]; then
                # Keep the asset name of the .vsix built by vsce (e.g. dmn-vscode-extension-<version>.vsix).
                local original_vsix
                original_vsix=$(find "packages/${ext}" -maxdepth 2 -name "*.vsix" | head -1)
                upload_github_asset "${artifact}" "$(basename "${original_vsix}")" "application/zip"
            fi
        done
    fi
}

# Helper: succeeds if both paths are on the same filesystem (GNU stat, BSD fallback).
same_filesystem() {
    local dev_a dev_b
    dev_a="$(stat -c %d "$1" 2>/dev/null || stat -f %d "$1")"
    dev_b="$(stat -c %d "$2" 2>/dev/null || stat -f %d "$2")"
    [[ "${dev_a}" == "${dev_b}" ]]
}

# Helper: image builds hard-link the Maven repo (`cp -al`), which fails across filesystems; if ~/.m2 is on another
# one, seed a repo inside the workspace and point Maven to it via MAVEN_OPTS.
ensure_m2_on_workspace_filesystem() {
    local default_repo
    default_repo="$(mvn help:evaluate -Dexpression=settings.localRepository -q -DforceStdout \
        -f "${REPO_ROOT}/packages/maven-base/empty-pom.xml" 2>/dev/null | tail -n 1 | tr -d '\r' || true)"

    if [[ -z "${default_repo}" || ! -d "${default_repo}" ]]; then
        return 0
    fi

    if same_filesystem "${default_repo}" "${REPO_ROOT}"; then
        return 0
    fi

    local workspace_repo="${REPO_ROOT}/node_modules/.cache/m2-repository"
    echo "Maven local repository '${default_repo}' is on a different filesystem than '${REPO_ROOT}'."
    echo "Hard links are not possible across filesystems. Using '${workspace_repo}' as the Maven local repository."
    mkdir -p "${workspace_repo}"
    cp -a "${default_repo}/." "${workspace_repo}/"
    export MAVEN_OPTS="${MAVEN_OPTS:-} -Dmaven.repo.local=${workspace_repo}"
}

# ---------------------------------------------------------------------------
# 4. Container images
# ---------------------------------------------------------------------------
release_container_images() {
    echo ""
    echo "--- Container images ---"

    declare -A IMAGES=(
        ["cors-proxy"]="packages/cors-proxy-image:incubator-kie-cors-proxy"
        ["sandbox-webapp"]="packages/kie-sandbox-webapp-image:incubator-kie-sandbox-webapp"
        ["sandbox-extended-services"]="packages/kie-sandbox-extended-services-image:incubator-kie-sandbox-extended-services"
        ["sandbox-dev-deployment-base"]="packages/dev-deployment-base-image:incubator-kie-sandbox-dev-deployment-base"
        ["sandbox-dev-deployment-dmn-form-webapp"]="packages/dev-deployment-dmn-form-webapp-image:incubator-kie-sandbox-dev-deployment-dmn-form-webapp"
        ["sandbox-dev-deployment-quarkus-blank-app"]="packages/dev-deployment-quarkus-blank-app-image:incubator-kie-sandbox-dev-deployment-quarkus-blank-app"
        ["kogito-management-console"]="packages/kogito-management-console:incubator-kie-kogito-management-console"
    )

    export KIE_TOOLS_BUILD__buildContainerImages=true

    if [[ "${SKIP_BUILD}" == "false" ]]; then
        if ! docker info &>/dev/null; then
            echo "WARN: Docker is not running — skipping container image build"
            return 0
        fi
        ensure_m2_on_workspace_filesystem
        echo "Building container images..."
        for artifact_name in "${!IMAGES[@]}"; do
            local mapping="${IMAGES[$artifact_name]}"
            local pkg_path="${mapping%%:*}"
            if [[ ! -d "${pkg_path}" ]]; then
                echo "ERROR: Image package directory ${pkg_path} not found"
                return 1
            fi
            local pkg_name
            pkg_name=$(node -p "require('./${pkg_path}/package.json').name" 2>/dev/null || basename "${pkg_path}")
            echo "  BUILD  ${artifact_name} (${pkg_name})"
            pnpm --filter "${pkg_name}..." build:prod
        done
    else
        if ! docker info &>/dev/null; then
            echo "SKIP: Docker is not running — cannot save container image tarballs with --skip-build"
            return 0
        fi
    fi

    local output_dir="${ARTIFACTS_DIR}"
    [[ "${RC_MODE}" == "true" ]] && mkdir -p "${output_dir}"

    echo "Tagging images..."
    for artifact_name in "${!IMAGES[@]}"; do
        local mapping="${IMAGES[$artifact_name]}"
        local pkg_path="${mapping%%:*}"
        local image_name="${mapping##*:}"
        if [[ ! -d "${pkg_path}" ]]; then
            echo "ERROR: Image package directory ${pkg_path} not found"
            return 1
        fi
        local target_image="${REGISTRY}/${image_name}:${VERSION}"

        # Resolve built image from local docker daemon
        local source_image=""
        for candidate in \
            "docker.io/apache/${image_name}:${VERSION}" \
            "apache/${image_name}:${VERSION}" \
            "${image_name}:${VERSION}"; do
            if docker image inspect "${candidate}" &>/dev/null; then
                source_image="${candidate}"
                break
            fi
        done

        if [[ -n "${source_image}" ]]; then
            docker tag "${source_image}" "${target_image}"
        else
            echo "  WARN  could not find local image for ${artifact_name} (${image_name})"
        fi

        if [[ "${RC_MODE}" == "true" ]]; then
            if docker image inspect "${target_image}" &>/dev/null; then
                local tarball="${output_dir}/apache-kie-${VERSION}-incubating-${artifact_name}-image.tar.gz"
                echo "  SAVE  ${tarball}"
                docker save "${target_image}" | gzip > "${tarball}"
            else
                echo "ERROR: Image ${target_image} not found locally for RC export"
                return 1
            fi
        fi
    done

    if [[ "${PUBLISH}" == "true" ]]; then
        if [[ -z "${DOCKER_USERNAME:-}" || -z "${DOCKER_PASSWORD:-}" ]]; then
            echo "ERROR: DOCKER_USERNAME and DOCKER_PASSWORD are required for publishing container images"
            return 1
        fi
        echo "Pushing images to ${REGISTRY}..."
        echo "${DOCKER_PASSWORD}" | docker login "$(echo "${REGISTRY}" | cut -d/ -f1)" \
            -u "${DOCKER_USERNAME}" --password-stdin
        for artifact_name in "${!IMAGES[@]}"; do
            local mapping="${IMAGES[$artifact_name]}"
            local image_name="${mapping##*:}"
            local full_image="${REGISTRY}/${image_name}:${VERSION}"
            echo "  PUSH  ${full_image}"
            docker push "${full_image}"
        done
        docker logout "$(echo "${REGISTRY}" | cut -d/ -f1)"
        echo "Container images pushed."
    fi
}

# ---------------------------------------------------------------------------
# 5. Helm charts
# ---------------------------------------------------------------------------
release_helm_charts() {
    echo ""
    echo "--- Helm charts ---"

    if ! command -v helm &>/dev/null; then
        echo "WARN: helm not found — skipping Helm chart release"
        return 0
    fi

    declare -A CHARTS=(
        ["sandbox-helm-chart"]="packages/kie-sandbox-helm-chart"
        ["runtime-tools-console-helm-chart"]="packages/runtime-tools-consoles-helm-chart"
    )

    local output_dir="${ARTIFACTS_DIR}"
    mkdir -p "${output_dir}"

    local helm_tmp_pkg
    helm_tmp_pkg=$(mktemp -d)
    trap "rm -rf ${helm_tmp_pkg}" EXIT

    echo "Packaging Helm charts..."
    for slug in "${!CHARTS[@]}"; do
        local chart_pkg="${CHARTS[$slug]}"
        [[ -d "${chart_pkg}" ]] || { echo "ERROR: Helm chart directory ${chart_pkg} not found"; return 1; }

        local chart_yaml=""
        for candidate in "${chart_pkg}/src/Chart.yaml" "${chart_pkg}/Chart.yaml"; do
            [[ -f "${candidate}" ]] && { chart_yaml="${candidate}"; break; }
        done
        [[ -z "${chart_yaml}" ]] && { echo "ERROR: Chart.yaml not found in ${chart_pkg}"; return 1; }

        local chart_dir
        chart_dir="$(dirname "${chart_yaml}")"
        local chart_name
        chart_name=$(grep '^name:' "${chart_yaml}" | head -1 | awk '{print $2}' | tr -d '"'"'")
        local tmp_dir
        tmp_dir=$(mktemp -d)
        cp -r "${chart_dir}/." "${tmp_dir}/chart"
        add_legal_to_dir "${tmp_dir}/chart"
        sed -i.bak "s/^version:.*/version: ${VERSION}/" "${tmp_dir}/chart/Chart.yaml"
        sed -i.bak "s/^appVersion:.*/appVersion: \"${VERSION}\"/" "${tmp_dir}/chart/Chart.yaml"
        rm -f "${tmp_dir}/chart/Chart.yaml.bak"
        helm package "${tmp_dir}/chart" --destination "${helm_tmp_pkg}"
        rm -rf "${tmp_dir}"

        local found=""
        if [[ -n "${chart_name}" && -f "${helm_tmp_pkg}/${chart_name}-${VERSION}.tgz" ]]; then
            found="${helm_tmp_pkg}/${chart_name}-${VERSION}.tgz"
        else
            found=$(find "${helm_tmp_pkg}" -maxdepth 1 -name "*-${VERSION}.tgz" | head -1)
        fi
        if [[ -n "${found}" ]]; then
            cp "${found}" "${output_dir}/apache-kie-${VERSION}-incubating-${slug}.tar.gz"
            echo "  DONE  ${output_dir}/apache-kie-${VERSION}-incubating-${slug}.tar.gz"
        else
            echo "ERROR: Failed to package helm chart for ${slug}"
            return 1
        fi
    done

    if [[ "${PUBLISH}" == "true" ]]; then
        local helm_reg="${HELM_REGISTRY:-docker.io/apache}"
        if [[ -z "${helm_reg}" ]]; then
            echo "ERROR: HELM_REGISTRY is required for publishing Helm charts"
            return 1
        fi
        if [[ -n "${HELM_USERNAME:-}" && -n "${HELM_PASSWORD:-}" ]]; then
            echo "${HELM_PASSWORD}" | helm registry login "$(echo "${helm_reg}" | cut -d/ -f1)" \
                --username "${HELM_USERNAME}" --password-stdin
        fi
        for tgz in "${helm_tmp_pkg}"/*-"${VERSION}".tgz; do
            if [[ -f "${tgz}" ]]; then
                echo "  PUSH  ${tgz} -> oci://${helm_reg}"
                helm push "${tgz}" "oci://${helm_reg}"
            fi
        done
        echo "Helm charts pushed."
    fi
    rm -rf "${helm_tmp_pkg}"
    trap - EXIT
}

# ---------------------------------------------------------------------------
# 6. GitHub Pages / webapp / accelerator
# ---------------------------------------------------------------------------
release_github_pages() {
    echo ""
    echo "--- GitHub Pages / webapp / accelerator ---"

    if [[ "${SKIP_BUILD}" == "false" ]]; then
        echo "Building online-editor, chrome-extension-pack-kogito-kie-editors, kie-sandbox-accelerator-quarkus..."
        export ONLINE_EDITOR__buildInfo="${ONLINE_EDITOR__buildInfo:-${VERSION}}"
        export ONLINE_EDITOR__extendedServicesCompatibleVersion="${ONLINE_EDITOR__extendedServicesCompatibleVersion:-${VERSION}}"
        export ONLINE_EDITOR__corsProxyUrl="${ONLINE_EDITOR__corsProxyUrl:-https://cors-proxy-kie-sandbox.rhba-0ad6762cc85bcef5745bb684498c2436-0000.us-south.containers.appdomain.cloud}"
        export ONLINE_EDITOR__quarkusAcceleratorGitRepoUrl="${ONLINE_EDITOR__quarkusAcceleratorGitRepoUrl:-https://github.com/apache/incubator-kie-sandbox-quarkus-accelerator.git}"
        export ONLINE_EDITOR__quarkusAcceleratorGitRef="${ONLINE_EDITOR__quarkusAcceleratorGitRef:-${VERSION}}"
        export ONLINE_EDITOR__devDeploymentBaseImageRegistry="${ONLINE_EDITOR__devDeploymentBaseImageRegistry:-docker.io}"
        export ONLINE_EDITOR__devDeploymentBaseImageAccount="${ONLINE_EDITOR__devDeploymentBaseImageAccount:-apache}"
        export ONLINE_EDITOR__devDeploymentBaseImageName="${ONLINE_EDITOR__devDeploymentBaseImageName:-incubator-kie-sandbox-dev-deployment-base}"
        export ONLINE_EDITOR__devDeploymentBaseImageTag="${ONLINE_EDITOR__devDeploymentBaseImageTag:-${VERSION}}"
        export ONLINE_EDITOR__devDeploymentDmnFormWebappImageRegistry="${ONLINE_EDITOR__devDeploymentDmnFormWebappImageRegistry:-docker.io}"
        export ONLINE_EDITOR__devDeploymentDmnFormWebappImageAccount="${ONLINE_EDITOR__devDeploymentDmnFormWebappImageAccount:-apache}"
        export ONLINE_EDITOR__devDeploymentDmnFormWebappImageName="${ONLINE_EDITOR__devDeploymentDmnFormWebappImageName:-incubator-kie-sandbox-dev-deployment-dmn-form-webapp}"
        export ONLINE_EDITOR__devDeploymentDmnFormWebappImageTag="${ONLINE_EDITOR__devDeploymentDmnFormWebappImageTag:-${VERSION}}"
        export ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageRegistry="${ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageRegistry:-docker.io}"
        export ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageAccount="${ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageAccount:-apache}"
        export ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageName="${ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageName:-incubator-kie-sandbox-dev-deployment-quarkus-blank-app}"
        export ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageTag="${ONLINE_EDITOR__devDeploymentQuarkusBlankAppImageTag:-${VERSION}}"
        pnpm \
            -F "@kie-tools/online-editor..." \
            -F "@kie-tools/chrome-extension-pack-kogito-kie-editors..." \
            -F "@kie-tools/kie-sandbox-accelerator-quarkus..." \
            build:prod
    fi

    if [[ "${RC_MODE}" == "true" ]]; then
        mkdir -p "${ARTIFACTS_DIR}"
        for src_path_suffix in \
            "packages/online-editor/dist:apache-kie-${VERSION}-incubating-sandbox-webapp.zip" \
            "packages/kie-sandbox-accelerator-quarkus/dist:apache-kie-${VERSION}-incubating-sandbox-accelerator-quarkus.zip"
        do
            local src="${REPO_ROOT}/${src_path_suffix%%:*}"
            local zip_name="${src_path_suffix##*:}"
            if [[ -d "${src}" ]]; then
                echo "  ZIP  ${zip_name}"
                (cd "${src}" && zip -r "${ARTIFACTS_DIR}/${zip_name}" .)
                if [[ "${zip_name}" == *sandbox-webapp.zip ]]; then
                    LEGAL_PROFILE=js,elk,codicons,lightningfs add_legal_to_zip "${ARTIFACTS_DIR}/${zip_name}"
                    bash "${SCRIPT_DIR}/verify-bundle-licenses.sh" "${ARTIFACTS_DIR}/${zip_name}"
                else
                    add_legal_to_zip "${ARTIFACTS_DIR}/${zip_name}"
                fi
            else
                echo "  SKIP  ${zip_name} (${src} not found)"
            fi
        done
        echo "RC artifacts in: ${ARTIFACTS_DIR}"
    fi

    if [[ "${PUBLISH}" == "true" ]]; then
        if [[ -z "${GITHUB_TOKEN:-}" ]]; then
            echo "ERROR: GITHUB_TOKEN is required for publishing to GitHub Pages"
            return 1
        fi

        local kogito_online_repo="https://github.com/apache/incubator-kie-kogito-online.git"
        local accelerator_repo="https://github.com/apache/incubator-kie-sandbox-quarkus-accelerator.git"
        local tmp_dir
        tmp_dir=$(mktemp -d)
        trap "rm -rf ${tmp_dir}" EXIT

        # Write a credential store file so the token is never exposed on the
        # command line (avoids leaking it via process listings or CI log echoing).
        local git_cred_file="${tmp_dir}/.git-credentials"
        echo "https://x-token:${GITHUB_TOKEN}@github.com" > "${git_cred_file}"
        chmod 600 "${git_cred_file}"
        local git_auth=(-c "credential.helper=store --file=${git_cred_file}")

        git "${git_auth[@]}" clone --branch gh-pages --depth 1 "${kogito_online_repo}" "${tmp_dir}/kogito-online"
        (
            cd "${tmp_dir}/kogito-online"
            git config user.email "asf-ci-kie@jenkins.kie.apache.org"
            git config user.name "Apache KIE Release Bot"
            git config credential.helper "store --file=${git_cred_file}"

            local online_dist="${REPO_ROOT}/packages/online-editor/dist"
            if [[ ! -d "${online_dist}" ]]; then
                echo "ERROR: packages/online-editor/dist not found"
                return 1
            fi
            local chrome_dist="${REPO_ROOT}/packages/chrome-extension-pack-kogito-kie-editors/dist"

            # Exclude .git so subsequent git operations in this subshell are not broken.
            find . -maxdepth 1 ! -name '.' ! -name '.git' ! -name 'dev' ! -name 'editors' ! -name 'standalone' \
                ! -name 'chrome-extension' ! -name '.nojekyll' ! -name 'CNAME' -exec rm -rf {} +

            local editors_dir="editors/${VERSION}"
            rm -rf "${editors_dir}" && mkdir -p "${editors_dir}"
            rm -rf editors/latest && ln -s "${VERSION}" editors/latest
            cp -r "${online_dist}/." .
            LEGAL_PROFILE=js,elk,codicons,lightningfs add_legal_to_dir .

            if [[ -d "${chrome_dist}" ]]; then
                local chrome_dir="chrome-extension/${VERSION}"
                rm -rf "${chrome_dir}" && mkdir -p "${chrome_dir}"
                cp -r "${chrome_dist}/fonts" "${chrome_dir}/" 2>/dev/null || true
                cp "${chrome_dist}"/*-envelope.* "${chrome_dir}/" 2>/dev/null || true
                LEGAL_PROFILE=js,elk,codicons add_legal_to_dir "${chrome_dir}"
            fi
            git add .
            git commit -m "Deploy ${VERSION} (Online Editor + Chrome Extension editors)" \
                || echo "  (nothing to commit)"
            git push origin gh-pages
        )
        echo "Pushed to GitHub Pages."

        local accel_content="${REPO_ROOT}/packages/kie-sandbox-accelerator-quarkus/dist/git-repo-content"
        if [[ -d "${accel_content}" ]]; then
            git "${git_auth[@]}" clone --depth 1 "${accelerator_repo}" "${tmp_dir}/accelerator"
            (
                cd "${tmp_dir}/accelerator"
                git config user.email "asf-ci-kie@jenkins.kie.apache.org"
                git config user.name "Apache KIE Release Bot"
                git config credential.helper "store --file=${git_cred_file}"
                git checkout --orphan "${VERSION}"
                # Remove all working-tree files carried over from the clone so the
                # orphan branch contains only the intended accelerator content.
                git rm -rf . --quiet 2>/dev/null || true
                cp -r "${accel_content}/." .
                add_legal_to_dir .
                git add .
                git commit -m "Apache KIE Sandbox Quarkus Accelerator ${VERSION}"
                git tag "${VERSION}"
                git push origin "refs/heads/${VERSION}:refs/heads/${VERSION}" "refs/tags/${VERSION}:refs/tags/${VERSION}"
            )
            echo "Pushed accelerator to tag ${VERSION}."
        fi
    fi
}

# ---------------------------------------------------------------------------
# 7. dev-deployment-upload-service
# ---------------------------------------------------------------------------
release_dev_deployment_upload_service() {
    echo ""
    echo "--- dev-deployment-upload-service ---"

    if [[ "${SKIP_BUILD}" == "false" ]]; then
        echo "Building dev-deployment-upload-service..."
        DDUS_VERSION="${VERSION}" pnpm -F "@kie-tools/dev-deployment-upload-service..." build:prod
    fi

    local dist="${REPO_ROOT}/packages/dev-deployment-upload-service/dist"
    if [[ ! -d "${dist}" ]]; then
        echo "ERROR: packages/dev-deployment-upload-service/dist not found"
        return 1
    fi

    declare -A PLATFORM_MAP=(
        ["dev-deployment-upload-service-darwin-arm64-${VERSION}.tar.gz"]="apache-kie-${VERSION}-incubating-sandbox-dev-deployment-upload-service-macOS-arm64.tar.gz"
        ["dev-deployment-upload-service-darwin-amd64-${VERSION}.tar.gz"]="apache-kie-${VERSION}-incubating-sandbox-dev-deployment-upload-service-macOS-x86.tar.gz"
        ["dev-deployment-upload-service-linux-arm64-${VERSION}.tar.gz"]="apache-kie-${VERSION}-incubating-sandbox-dev-deployment-upload-service-linux-arm64.tar.gz"
        ["dev-deployment-upload-service-linux-amd64-${VERSION}.tar.gz"]="apache-kie-${VERSION}-incubating-sandbox-dev-deployment-upload-service-linux-x86.tar.gz"
        ["dev-deployment-upload-service-windows-amd64-${VERSION}.tar.gz"]="apache-kie-${VERSION}-incubating-sandbox-dev-deployment-upload-service-windows-x86.tar.gz"
    )

    # The copies in ARTIFACTS_DIR carry LICENSE, NOTICE and DISCLAIMER; --publish uploads these copies.
    if [[ "${RC_MODE}" == "true" || "${PUBLISH}" == "true" ]]; then
        mkdir -p "${ARTIFACTS_DIR}"
        for src_name in "${!PLATFORM_MAP[@]}"; do
            local rc_name="${PLATFORM_MAP[$src_name]}"
            if [[ -f "${dist}/${src_name}" ]]; then
                cp "${dist}/${src_name}" "${ARTIFACTS_DIR}/${rc_name}"
                LEGAL_PROFILE=go add_legal_to_targz "${ARTIFACTS_DIR}/${rc_name}"
                echo "  COPY  ${rc_name}"
            else
                echo "ERROR: Artifact ${dist}/${src_name} not found"
                return 1
            fi
        done
        echo "Artifacts in: ${ARTIFACTS_DIR}"
    fi

    if [[ "${PUBLISH}" == "true" ]]; then
        if [[ -z "${GITHUB_TOKEN:-}" || -z "${UPLOAD_URL:-}" ]]; then
            echo "ERROR: GITHUB_TOKEN and --upload-url are required for publishing dev-deployment-upload-service"
            return 1
        fi
        for src_name in "${!PLATFORM_MAP[@]}"; do
            local artifact="${ARTIFACTS_DIR}/${PLATFORM_MAP[$src_name]}"
            # getDevDeploymentUploadService.sh downloads "<src_name>" and verifies it against "<src_name>.sha256",
            # so the assets keep their original names and the checksum is recomputed for the repacked tarball.
            local sha256_file="${artifact}.sha256"
            if command -v sha256sum &>/dev/null; then
                sha256sum "${artifact}" | awk '{print $1}' > "${sha256_file}"
            else
                shasum -a 256 "${artifact}" | awk '{print $1}' > "${sha256_file}"
            fi
            upload_github_asset "${artifact}" "${src_name}" "application/gzip"
            upload_github_asset "${sha256_file}" "${src_name}.sha256" "text/plain"
        done
        echo "dev-deployment-upload-service binaries uploaded."
    fi
}

# ---------------------------------------------------------------------------
# 8. Source tarball (always created; no --publish step)
# ---------------------------------------------------------------------------
release_source_tarball() {
    echo ""
    echo "--- Source tarball ---"
    # Contains both incubator-kie and incubator-kie-tools; incubator-kie uses the same ref unless KIE_GIT_REF/KIE_REPO are set.
    "${SCRIPT_DIR}/create-source-tarball.sh" "${VERSION}" \
        --git-ref "${GIT_REF}" \
        --output-dir "${ARTIFACTS_DIR}"
}

# ---------------------------------------------------------------------------
# Run all release steps
# ---------------------------------------------------------------------------
FAILED=()
run_step() {
    local name="$1" fn="$2"
    local status=0
    # Run the step as a standalone command (not as part of an `||`/`&&`/`if` list), otherwise bash
    # ignores `set -e` inside it and a failed command in the middle of a step would go unnoticed.
    set +e
    (
        set -euo pipefail
        "${fn}"
    )
    status=$?
    set -e

    if [[ ${status} -eq 0 ]]; then
        echo "✅ ${name} — OK"
    else
        echo "❌ ${name} — FAILED (exit code ${status})"
        FAILED+=("${name}")
    fi
}

run_step "npm-packages"                    release_npm_packages
run_step "chrome-extensions"               release_chrome_extensions
run_step "vscode"                          release_vscode
run_step "container-images"               release_container_images
run_step "helm-charts"                    release_helm_charts
run_step "github-pages"                   release_github_pages
run_step "dev-deployment-upload-service"  release_dev_deployment_upload_service
run_step "source-tarball"                 release_source_tarball

echo ""
echo "=========================================="
echo "Release Summary"
echo "=========================================="
if [[ ${#FAILED[@]} -eq 0 ]]; then
    echo "✅ All components completed successfully!"
    [[ "${RC_MODE}" == "true" || "${PUBLISH}" == "true" ]] && echo "Artifacts in: ${ARTIFACTS_DIR}"
    exit 0
else
    echo "❌ Failed components:"
    for c in "${FAILED[@]}"; do echo "  - ${c}"; done
    exit 1
fi
