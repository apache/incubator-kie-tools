/*
 * Adapted from pathToName in uniforms-bridge-json-schema.
 * Copyright (c) 2016-2019 Vazco
 * MIT License. See LICENSE.
 */

export function dataPathToFormFieldPath(path: string) {
  path = path.startsWith("/")
    ? path.replace(/\//g, ".").replace(/~0/g, "~").replace(/~1/g, "/")
    : path
        .replace(/\[('|")(.+?)\1\]/g, ".$2")
        .replace(/\[(.+?)\]/g, ".$1")
        .replace(/\\'/g, "'");
  return path.slice(1);
}
