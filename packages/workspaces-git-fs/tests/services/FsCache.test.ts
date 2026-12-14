/** @jest-environment node */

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

import git from "isomorphic-git";
import { FsCache } from "../../src/services/FsCache";

const S_IFDIR = 0o040000;
const S_IFREG = 0o100000;
const S_IFLNK = 0o120000;

function createErrnoError(errno: number) {
  return { errno, message: "FS error" };
}

function setupMockEmscriptenFs(args: {
  readFile?: (path: string, options?: { encoding?: string }) => Uint8Array | string;
  stat?: (path: string) => { ino: number; mode: number; size: number; mtime: number; ctime: number };
  lstat?: (path: string) => { ino: number; mode: number; size: number; mtime: number; ctime: number };
  symlink?: (target: string, path: string) => void;
}) {
  const defaultThrowEnoent = () => {
    throw createErrnoError(44);
  };

  const mockFs = {
    mkdir: jest.fn(),
    mount: jest.fn(),
    unmount: jest.fn(),
    rmdir: jest.fn(),
    unlink: jest.fn(),
    rename: jest.fn(),
    writeFile: jest.fn(),
    readdir: jest.fn(() => [".", ".."]),
    readlink: jest.fn(),
    symlink: jest.fn(args.symlink),
    chmod: jest.fn(),
    readFile: jest.fn(args.readFile ?? defaultThrowEnoent),
    stat: jest.fn(args.stat ?? defaultThrowEnoent),
    lstat: jest.fn(args.lstat ?? args.stat ?? defaultThrowEnoent),
    isDir: (mode: number) => (mode & 0o170000) === S_IFDIR,
    isFile: (mode: number) => (mode & 0o170000) === S_IFREG,
    isLink: (mode: number) => (mode & 0o170000) === S_IFLNK,
  };

  const mockIdbfs = {
    syncfs: jest.fn((_mount: { mountpoint: string }, _mode: boolean, callback: () => void) => {
      callback();
    }),
  };

  (globalThis as any).FS = mockFs;
  (globalThis as any).IDBFS = mockIdbfs;

  return { mockFs, mockIdbfs };
}

describe("FsCache :: WASI error translation", () => {
  afterEach(() => {
    delete (globalThis as any).FS;
    delete (globalThis as any).IDBFS;
    jest.restoreAllMocks();
  });

  it.each([
    [20, "EEXIST"],
    [31, "EISDIR"],
    [44, "ENOENT"],
    [54, "ENOTDIR"],
    [55, "ENOTEMPTY"],
    [73, "ETIMEDOUT"],
    [999, "UNKNOWN"],
  ])("should translate WASI errno %i to Node error code %s", async (errno: number, expectedCode: string) => {
    setupMockEmscriptenFs({
      readFile: (path: string) => {
        if (path.endsWith("schema.json")) {
          throw createErrnoError(44);
        }
        throw createErrnoError(errno);
      },
    });

    const fsCache = new FsCache();
    const fs = await fsCache.getOrLoadFs("/workspace");

    await expect(fs.promises.readFile("/workspace/target")).rejects.toMatchObject({
      id: "readFile",
      code: expectedCode,
    });
  });

  it("should allow isomorphic-git resolveRef to fall through when probing a directory ref (EISDIR)", async () => {
    const commitOid = "a".repeat(40);
    const files: Record<string, string> = {
      "/workspace/.git/refs/remotes/origin/HEAD": "ref: refs/remotes/origin/main\n",
      "/workspace/.git/refs/remotes/origin/main": `${commitOid}\n`,
    };
    const dirs = new Set([
      "/workspace/.git",
      "/workspace/.git/refs",
      "/workspace/.git/refs/remotes",
      "/workspace/.git/refs/remotes/origin",
    ]);

    setupMockEmscriptenFs({
      readFile: (path: string, options?: { encoding?: string }) => {
        if (dirs.has(path)) {
          throw createErrnoError(31);
        }
        if (path in files) {
          return options?.encoding === "utf8" ? files[path] : Buffer.from(files[path], "utf8");
        }
        throw createErrnoError(44);
      },
      stat: (path: string) => {
        if (dirs.has(path)) {
          return { ino: 1, mode: S_IFDIR | 0o755, size: 0, mtime: 0, ctime: 0 };
        }
        if (path in files) {
          return { ino: 2, mode: S_IFREG | 0o644, size: files[path].length, mtime: 0, ctime: 0 };
        }
        throw createErrnoError(44);
      },
    });

    const fsCache = new FsCache();
    const fs = await fsCache.getOrLoadFs("/workspace");

    const resolvedOid = await git.resolveRef({
      fs,
      dir: "/workspace",
      ref: "origin",
    });

    expect(resolvedOid).toBe(commitOid);
  });

  it("should surface NotFoundError (not UNKNOWN) when isomorphic-git resolveRef probes a directory ref with no target", async () => {
    const dirs = new Set(["/workspace/.git", "/workspace/.git/refs", "/workspace/.git/refs/heads/feature"]);

    setupMockEmscriptenFs({
      readFile: (path: string) => {
        if (dirs.has(path)) {
          throw createErrnoError(31);
        }
        throw createErrnoError(44);
      },
      stat: (path: string) => {
        if (dirs.has(path)) {
          return { ino: 1, mode: S_IFDIR | 0o755, size: 0, mtime: 0, ctime: 0 };
        }
        throw createErrnoError(44);
      },
    });

    const fsCache = new FsCache();
    const fs = await fsCache.getOrLoadFs("/workspace");

    await expect(
      git.resolveRef({
        fs,
        dir: "/workspace",
        ref: "feature",
      })
    ).rejects.toThrow(git.Errors.NotFoundError);
  });
});

describe("FsCache :: stat and lstat with symlinks", () => {
  afterEach(() => {
    delete (globalThis as any).FS;
    delete (globalThis as any).IDBFS;
    jest.restoreAllMocks();
  });

  function setupSymlinkToDirFs() {
    const dirStat = { ino: 10, mode: S_IFDIR | 0o755, size: 0, mtime: 0, ctime: 0 };
    const linkStat = { ino: 20, mode: S_IFLNK | 0o777, size: 8, mtime: 0, ctime: 0 };

    setupMockEmscriptenFs({
      stat: (path: string) => {
        if (path === "/outside" || path === "/workspace/linkdir") {
          return dirStat;
        }
        throw createErrnoError(44);
      },
      lstat: (path: string) => {
        if (path === "/outside") {
          return dirStat;
        }
        if (path === "/workspace/linkdir") {
          return linkStat;
        }
        throw createErrnoError(44);
      },
    });
  }

  it("should distinguish lstat from stat on a symlinked directory when lstat is called first", async () => {
    setupSymlinkToDirFs();
    const fsCache = new FsCache();
    const fs = await fsCache.getOrLoadFs("/workspace");

    const lstatRes = await fs.promises.lstat("/workspace/linkdir");
    expect(lstatRes.isSymbolicLink()).toBe(true);
    expect(lstatRes.isDirectory()).toBe(false);
    expect(lstatRes.isFile()).toBe(false);

    const statRes = await fs.promises.stat("/workspace/linkdir");
    expect(statRes.isSymbolicLink()).toBe(false);
    expect(statRes.isDirectory()).toBe(true);
    expect(statRes.isFile()).toBe(false);
  });

  it("should not poison schema with target mode when stat is called before lstat on a symlinked directory", async () => {
    setupSymlinkToDirFs();
    const fsCache = new FsCache();
    const fs = await fsCache.getOrLoadFs("/workspace");

    const statRes = await fs.promises.stat("/workspace/linkdir");
    expect(statRes.isSymbolicLink()).toBe(false);
    expect(statRes.isDirectory()).toBe(true);

    const lstatRes = await fs.promises.lstat("/workspace/linkdir");
    expect(lstatRes.isSymbolicLink()).toBe(true);
    expect(lstatRes.isDirectory()).toBe(false);
  });

  it("should support creating and lstat-ing a dangling symlink while stat rejects with ENOENT", async () => {
    const links = new Map<string, string>();
    const linkStat = { ino: 30, mode: S_IFLNK | 0o777, size: 11, mtime: 0, ctime: 0 };

    setupMockEmscriptenFs({
      symlink: (target: string, path: string) => {
        links.set(path, target);
      },
      stat: () => {
        throw createErrnoError(44);
      },
      lstat: (path: string) => {
        if (links.has(path)) {
          return linkStat;
        }
        throw createErrnoError(44);
      },
    });

    const fsCache = new FsCache();
    const fs = await fsCache.getOrLoadFs("/workspace");

    await fs.promises.symlink("nonexistent", "/workspace/dangling", undefined);

    const lstatRes = await fs.promises.lstat("/workspace/dangling");
    expect(lstatRes.isSymbolicLink()).toBe(true);
    expect(lstatRes.isDirectory()).toBe(false);
    expect(lstatRes.isFile()).toBe(false);

    await expect(fs.promises.stat("/workspace/dangling")).rejects.toMatchObject({
      id: "stat",
      code: "ENOENT",
    });
  });
});
