/*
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

const { env } = require("./env");
const { setupMavenConfigFile, setPomProperty, buildTailFromPackageJsonDependencies } = require(".");

setupMavenConfigFile(
  `
    -Drevision=${env.mavenBase.version}
    -Dmaven.repo.local.tail=${buildTailFromPackageJsonDependencies()}
`
);

if (env.properties.setKogitoVersion.skip !== "true") {
  setPomProperty({
    key: "version.org.kie.kogito",
    value: env.versions.kogito,
  });
}

if (env.properties.setQuarkusVersion.skip !== "true") {
  setPomProperty({
    key: "version.quarkus",
    value: env.versions.quarkus,
  });
}

// pnpm isolated mode does not create a self-referential symlink in
// packages/maven-base/node_modules/@kie-tools/maven-base/ because a package
// cannot declare itself as a dependency. maven-artifact-plugin's check-buildplan
// goal looks for not-reproducible-plugins.properties via that path. Create the
// symlink manually so the path resolves correctly.
const path = require("path");
const fs = require("fs");
const selfLink = path.join(__dirname, "node_modules", "@kie-tools", "maven-base");
if (!fs.existsSync(selfLink)) {
  fs.mkdirSync(path.dirname(selfLink), { recursive: true });
  fs.symlinkSync(__dirname, selfLink);
}
