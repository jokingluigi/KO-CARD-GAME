import assert from "node:assert/strict";
import { test, mock } from "node:test";
import { defaultObserverConfig } from "@workspace/cosmetics";
test("관찰자 설정 저장·재읽기·충돌·롤백·종류 격리·사용 중 삭제 보호", async () => {
  const rows = new Map<string, any>(),
    objects = new Map<string, Buffer>();
  let failInsert = false;
  const database: any = {
    select: () => ({
      from: () => ({
        where: (where: any) => ({
          limit: async () =>
            rows.has(where.value) ? [rows.get(where.value)] : [],
        }),
      }),
    }),
    execute: async () => {},
    insert: () => ({
      values: (record: any) => ({
        onConflictDoUpdate: async () => {
          if (failInsert) throw Error("transaction failure");
          rows.set(record.id, record);
        },
      }),
    }),
    delete: () => ({
      where: async (where: any) => {
        rows.delete(where.value);
      },
    }),
    transaction: async (fn: any) => fn(database),
  };
  mock.module("@workspace/db", {
    namedExports: { db: database, gameMediaTable: { id: "id" } },
  });
  mock.module("drizzle-orm", {
    namedExports: {
      eq: (_field: any, value: any) => ({ value }),
      sql: (parts: any, ...args: any[]) => ({ parts, args }),
    },
  });
  mock.module("./object-storage.ts", {
    namedExports: {
      BackgroundImageStorage: class {
        async save(path: string, buffer: Buffer) {
          objects.set(path, buffer);
        }
        async download(path: string) {
          const buffer = objects.get(path);
          return buffer ? { buffer } : null;
        }
        async remove(path: string) {
          objects.delete(path);
        }
      },
    },
  });
  const service = await import("./observer-media");
  assert.deepEqual(
    (await service.readObserverConfig()).config,
    defaultObserverConfig(),
  );
  const config = defaultObserverConfig();
  config.reactions.startled.imageId = "image";
  rows.set("image", {
    id: "image",
    mediaType: "OBSERVER_ART",
    assetId: "/objects/uploads/game-backgrounds/image.png",
    assetUrl: "/api/storage/image.png",
  });
  await service.saveObserverConfig(config, null);
  const first = await service.readObserverConfig();
  assert.equal(first.config.reactions.startled.imageId, "image");
  assert.equal(rows.get("battle-observer-config").enabled, false);
  first.config.name = "changed";
  assert.equal((await service.readObserverConfig()).config.name, "관찰자");
  await assert.rejects(service.removeObserverImage("image"), /사용 중/);
  await assert.rejects(
    service.saveObserverConfig(config, null),
    service.ObserverConflict,
  );
  assert.equal(objects.size, 1);
  failInsert = true;
  await assert.rejects(
    service.saveObserverConfig(config, first.revision),
    /transaction failure/,
  );
  failInsert = false;
  assert.equal(objects.size, 1);
  const bad = defaultObserverConfig();
  bad.reactions.impressed.imageId = "foreign";
  await assert.rejects(
    service.saveObserverConfig(bad, first.revision),
    /등록된 관찰자/,
  );
  assert.equal(objects.size, 1);
  await service.saveObserverConfig(defaultObserverConfig(), first.revision);
  assert.equal(objects.size, 1);
  await service.removeObserverImage("image");
  assert.ok(!rows.has("image"));
  rows.set("battle-observer-config", {
    mediaType: "OBSERVER_CONFIG",
    assetId: "https://foreign.invalid/data.json",
  });
  await assert.rejects(service.readObserverConfig(), /파일 경로/);
  mock.restoreAll();
});
