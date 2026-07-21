// 指定した kind のイベントを指定リレーから削除する (NIP-09 削除リクエストを publish)
//
// 使い方:
//   1. .env.example を .env にコピーし、NOSTR_NCRYPTSEC に NIP-49 暗号化秘密鍵 (ncryptsec1...) を設定
//   2. npm install
//   3. node delete-events.js --kind=7 --dry-run   # まず対象件数を確認 (例: kind:7 = リアクション)
//   4. node delete-events.js --kind=7             # 実際に削除リクエストを送信 (確認プロンプトあり)
//
// --kind はカンマ区切りで複数指定可能 (例: --kind=6,16 でリポスト2種類をまとめて削除)

import { RELAYS, SimplePool, loadSecretKey, readLine, chunk } from "./lib/common.js";
import { finalizeEvent, getPublicKey } from "nostr-tools/pure";

// 1つの削除イベント(kind:5)に含める e タグの最大数。
// 大量の reference を1イベントに詰め込むとリレーに拒否されることがあるためバッチ分割する。
const BATCH_SIZE = 300;

const DRY_RUN = process.argv.includes("--dry-run");
const YES = process.argv.includes("--yes");

function parseKinds() {
  const arg = process.argv.find((a) => a.startsWith("--kind="));
  if (!arg) {
    throw new Error(
      "--kind=<番号> を指定してください (例: --kind=7 でリアクション, --kind=6,16 でリポスト)"
    );
  }
  const kinds = arg
    .slice("--kind=".length)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const n = Number(s);
      if (!Number.isInteger(n) || n < 0) throw new Error(`不正な kind: ${s}`);
      return n;
    });
  if (kinds.length === 0) throw new Error("--kind に有効な値がありません");
  return kinds;
}

async function main() {
  const kinds = parseKinds();
  const secretKey = await loadSecretKey();
  const pubkey = getPublicKey(secretKey);
  console.log(`公開鍵: ${pubkey}`);
  console.log(`対象 kind: ${kinds.join(", ")}`);

  const pool = new SimplePool();

  console.log(`\n${RELAYS.length} 件のリレーから対象イベントを取得中...`);
  const events = await pool.querySync(RELAYS, { kinds, authors: [pubkey] }, { maxWait: 8000 });

  const seen = new Map(); // id -> kind
  for (const e of events) seen.set(e.id, e.kind);
  const items = [...seen.entries()].map(([id, kind]) => ({ id, kind }));

  console.log(`削除対象のイベント: ${items.length} 件`);

  if (items.length === 0) {
    console.log("削除対象がありません。終了します。");
    pool.close(RELAYS);
    return;
  }

  if (DRY_RUN) {
    console.log("\n--dry-run が指定されているため、削除リクエストは送信しません。");
    for (const { id, kind } of items) console.log(` - [kind:${kind}] ${id}`);
    pool.close(RELAYS);
    return;
  }

  if (!YES) {
    const answer = await readLine(
      `\n${items.length} 件のイベント (kind: ${kinds.join(", ")}) を削除します。よろしいですか? (yes と入力): `
    );
    if (answer.trim().toLowerCase() !== "yes") {
      console.log("キャンセルしました。");
      pool.close(RELAYS);
      return;
    }
  }

  const batches = chunk(items, BATCH_SIZE);
  console.log(`\n${batches.length} 件の削除イベント(kind:5)を作成して送信します...`);

  for (const [i, batch] of batches.entries()) {
    const tags = batch.map(({ id }) => ["e", id]);
    const kindsInBatch = [...new Set(batch.map(({ kind }) => kind))];
    for (const k of kindsInBatch) tags.push(["k", String(k)]);

    const deletionEvent = finalizeEvent(
      {
        kind: 5,
        created_at: Math.floor(Date.now() / 1000),
        tags,
        content: "delete events",
      },
      secretKey
    );

    console.log(`\n[${i + 1}/${batches.length}] 削除イベント ${deletionEvent.id} (${batch.length} 件参照) を送信中...`);
    const results = await Promise.allSettled(pool.publish(RELAYS, deletionEvent));

    results.forEach((r, idx) => {
      const url = RELAYS[idx];
      if (r.status === "fulfilled") {
        console.log(`  ✓ ${url}`);
      } else {
        console.log(`  ✗ ${url}: ${r.reason}`);
      }
    });
  }

  console.log("\n完了しました。リレーが NIP-09 に対応していれば該当イベントは削除されます。");
  console.log("対応していないリレーでは削除リクエストが無視される場合があります。");

  pool.close(RELAYS);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("エラー:", err.message);
    process.exit(1);
  });
