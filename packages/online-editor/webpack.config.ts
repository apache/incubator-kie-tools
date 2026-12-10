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

import * as path from "path";
import CopyPlugin from "copy-webpack-plugin";
import { merge } from "webpack-merge";
import HtmlWebpackPlugin from "html-webpack-plugin";
// Resolved through webpack-cli's own module scope so plugins built here come from the exact same
// webpack instance the CLI uses to run the Compiler. pnpm can install more than one physical copy
// of the same webpack version split by peer-dependency signature, and webpack's
// internal `instanceof` checks throw when the plugin and the Compiler differ.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ProvidePlugin, EnvironmentPlugin } = require(
  require.resolve("webpack", { paths: [path.dirname(require.resolve("webpack-cli/package.json"))] })
);
// import { ProvidePlugin, EnvironmentPlugin } from "webpack";
import { defaultEnvJson } from "./build/defaultEnvJson";
import common from "@kie-tools-core/webpack-base/webpack.common.config";
import patternflyBase from "@kie-tools-core/patternfly-base";
import childProcess from "child_process";

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import { env } from "./env";
const buildEnv: any = env; // build-env is not typed

export default async (webpackEnv: any, webpackArgv: any) => {
  const buildInfo = getBuildInfo();
  const [extendedServices_compatibleVersion, extendedServices_defaultContainerPort, extendedServices_imageUrl] =
    getExtendedServicesArgs();

  let lastCommitHash = "";
  try {
    lastCommitHash = childProcess.execSync("git rev-parse --short HEAD").toString().trim();
    JSON.stringify(lastCommitHash);
  } catch (e) {
    lastCommitHash = "not-built-inside-git-root";
  }

  return [
    merge(common(webpackEnv), {
      entry: {
        "workspace/worker/sharedWorker": "./src/workspace/worker/sharedWorker.ts",
      },
      target: "webworker",
      plugins: [
        new ProvidePlugin({
          process: require.resolve("process/browser.js"),
          Buffer: ["buffer", "Buffer"],
        }),
        new CopyPlugin({
          patterns: [
            {
              from: path.join(path.dirname(require.resolve("@kie-tools/emscripten-fs/package.json")), "/dist"),
              to: "workspace/worker",
            },
          ],
        }),
      ],
    }),
    {
      ...merge(common(webpackEnv), {
        entry: {
          index: "./src/index.tsx",
          "bpmn-editor-envelope": "./src/envelope/BpmnEditorEnvelopeApp.ts",
          "new-dmn-editor-envelope": "./src/envelope/NewDmnEditorEnvelopeApp.ts",
          "pmml-envelope": "./src/envelope/PMMLEditorEnvelopeApp.ts",
        },
        plugins: [
          new HtmlWebpackPlugin({
            template: "./static/index.html",
            inject: false,
            minify: false,
          }),
          new EnvironmentPlugin({
            WEBPACK_REPLACE__commitHash: lastCommitHash,
            WEBPACK_REPLACE__buildInfo: buildInfo,
            WEBPACK_REPLACE__extendedServicesCompatibleVersion: extendedServices_compatibleVersion,
            WEBPACK_REPLACE__extendedServicesDefaultContainerPort: extendedServices_defaultContainerPort,
            WEBPACK_REPLACE__extendedServicesImageUrl: extendedServices_imageUrl,
            WEBPACK_REPLACE__quarkusPlatformVersion: buildEnv.versions.quarkus,
            WEBPACK_REPLACE__kogitoRuntimeVersion: buildEnv.versions.kogito,
          }),
          new CopyPlugin({
            patterns: [
              { from: "./static/resources", to: "./resources" },
              { from: "./static/images", to: "./images" },
              { from: "./static/samples", to: "./samples" },
              { from: "./static/dev-deployments", to: "./dev-deployments" },
              { from: "./static/favicon.svg", to: "./favicon.svg" },
              {
                from: "./static/env.json",
                to: "./env.json",
                transform: () => JSON.stringify(defaultEnvJson, null, 2),
              },
              { from: "./static/envelope/pmml-envelope.html", to: "./pmml-envelope.html" },
              { from: "./static/envelope/dmn-envelope.html", to: "./dmn-envelope.html" },
              { from: "./static/envelope/new-dmn-editor-envelope.html", to: "./new-dmn-editor-envelope.html" },
              { from: "./static/envelope/bpmn-editor-envelope.html", to: "./bpmn-editor-envelope.html" },
              {
                from: path.join(path.dirname(require.resolve("@kie-tools/pmml-editor/package.json")), "/static/images"),
                to: "./images",
              },
            ],
          }),
          new ProvidePlugin({
            process: require.resolve("process/browser.js"),
            Buffer: ["buffer", "Buffer"],
          }),
        ],
        resolve: {
          alias: {
            // `react-monaco-editor` points to the `monaco-editor` package by default, therefore doesn't use our minified
            // version. To solve that, we fool webpack, saying that every import for Monaco directly should actually point to
            // `@kie-tools-core/monaco-editor`. This way, everything works as expected.
            "monaco-editor/esm/vs/editor/editor.api": require.resolve("@kie-tools-core/monaco-editor"),
          },
        },
        module: {
          rules: [...patternflyBase.webpackModuleRules],
        },
        ignoreWarnings: [
          {
            // The @kubernetes-models sub-packages source maps are not published, so we need to ignore their warnings for now.
            module: /@kubernetes-models/,
          },
          {
            // The jsonpath-rfc9535 package source maps are not published, so we ignore their warnings.
            module: /jsonpath-rfc9535/,
          },
          {
            // The smtp-address-parser package source maps are not published, so we ignore their warnings.
            module: /smtp-address-parser/,
          },
          {
            // json-schema-ref-parser loads its Node-only modules via dynamic imports that Webpack can't analyze. That code
            // is only used for external $ref resolution, which we disable (`resolve.external: false`), so it's safe to ignore.
            module: /json-schema-ref-parser/,
            message: /Critical dependency: the request of a dependency is an expression/,
          },
        ],
      }),
      devServer: {
        server: buildEnv.onlineEditor.dev.https ? "https" : "http",
        port: buildEnv.onlineEditor.dev.port,
        historyApiFallback: false,
        static: [{ directory: path.join(__dirname, "./dist") }, { directory: path.join(__dirname, "./static") }],
        compress: true,
        client: {
          overlay: false,
        },
        allowedHosts: "all",
      },
    },
  ];
};

function getBuildInfo() {
  const buildInfo = buildEnv.onlineEditor.buildInfo;
  console.info(`Online Editor :: Build info: ${buildInfo}`);
  return buildInfo;
}

function getExtendedServicesArgs() {
  const compatibleVersion = buildEnv.onlineEditor.extendedServices.compatibleVersion;
  const defaultContainerPort = buildEnv.extendedServicesImageEnv.port;
  const imageUrl = buildEnv.onlineEditor.extendedServices.imageUrl;
  console.info("Extended Services :: Compatible version: " + compatibleVersion);
  console.info("Extended Services :: Default container port: " + defaultContainerPort);
  console.info("Extended Services :: Image URL: " + imageUrl);
  return [compatibleVersion, defaultContainerPort, imageUrl];
}
