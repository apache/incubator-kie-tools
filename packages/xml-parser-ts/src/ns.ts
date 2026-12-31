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

export function getNsDeclarationPropName({
  namespace,
  atInstanceNs,
  fallingBackToNs,
}: {
  namespace: string;
  atInstanceNs: Map<string, string>;
  fallingBackToNs: Map<string, string>;
}): "@_xmlns" | `@_xmlns:${string}` {
  let instanceNsKey = atInstanceNs.get(namespace);
  if (instanceNsKey === undefined) {
    instanceNsKey = fallingBackToNs.get(namespace);
    if (instanceNsKey === undefined) {
      throw new Error(`DMN MARSHALLER: Can't find namespace declaration for '${namespace}'`);
    }

    // Never replace an existing binding. Pick another free prefix when the preferred one is taken.
    if (atInstanceNs.get(instanceNsKey)) {
      const prefix = getAvailableNsPrefix(instanceNsKey.slice(0, -1), (candidate) => atInstanceNs.has(`${candidate}:`));
      instanceNsKey = `${prefix}:`;
    }
  }

  if (instanceNsKey === "") {
    return "@_xmlns";
  } else {
    return `@_xmlns:${instanceNsKey.split(":")[0]}`;
  }
}

/**
 * Returns the first free namespace prefix derived from `preferredPrefix` by appending a number.
 * E.g. "kie" => "kie1", "kie2", ...
 * The default (empty) prefix falls back to "ns1", "ns2", ...
 */
export function getAvailableNsPrefix(preferredPrefix: string, isTaken: (prefix: string) => boolean): string {
  const base = preferredPrefix || "ns";
  let i = 1;
  while (isTaken(`${base}${i}`)) {
    i++;
  }
  return `${base}${i}`;
}
