// 特定の1イベントを id (hex) または nevent1... 指定で削除する (NIP-09 削除リクエストを publish)
//
// 使い方:
//   node delete-event-by-id.js --nevent=nevent1... --dry-run
//   node delete-event-by-id.js --id=<64桁hex> --dry-run
//   node delete-event-by-id.js --nevent=nevent1...             # 実際に削除リクエストを送信 (確認プロンプトあり)

import { RELAYS, SimplePool, loadSecretKey, readLine } from "./lib/common.js";
import { finalizeEvent, getPublicKey } from "nostr-tools/pure";
import * as nip19 from "nostr-tools/nip19";

const DRY_RUN = process.argv.includes("--dry-run");
const YES = process.argv.includes("--yes");

function parseTargetId() {
  const idArg = process.argv.find((a) => a.startsWith("--id="));
  const neventArg = process.argv.find((a) => a.startsWith("--nevent="));

  if (idArg) {
    const id = idArg.slice("--id=".length).trim();
    if (!/^[0-9a-f]{64}$/i.test(id)) throw new Error(`不正な id: ${id}`);
    return { id, extraRelays: [] };
  }

  if (neventArg) {
    const nevent = neventArg.slice("--nevent=".length).trim();
    const decoded = nip19.decode(nevent);
    if (decoded.type !== "nevent") throw new Error(`nevent ではありません (type: ${decoded.type})`);
    return { id: decoded.data.id, extraRelays: decoded.data.relays ?? [] };
  }

  throw new Error("--id=<hex> または --nevent=<nevent1...> を指定してください");
}

async function main() {
  const { id, extraRelays } = parseTargetId();
  const secretKey = await loadSecretKey();
  const pubkey = getPublicKey(secretKey);
  console.log(`公開鍵: ${pubkey}`);
  console.log(`対象イベントID: ${id}`);

  const relays = [...new Set([...RELAYS, ...extraRelays])];
  const pool = new SimplePool();

  console.log(`\nイベントを取得中...`);
  const event = await pool.get(relays, { ids: [id] }, { maxWait: 8000 });

  if (!event) {
    console.log("指定したリレー群からイベントを取得できませんでした。id やリレーを確認してください。");
    pool.close(relays);
    return;
  }

  console.log(`\nkind: ${event.kind}`);
  console.log(`author: ${event.pubkey}`);
  console.log(`created_at: ${new Date(event.created_at * 1000).toISOString()}`);
  console.log(`content: ${event.content.slice(0, 200)}${event.content.length > 200 ? "..." : ""}`);

  if (event.pubkey !== pubkey) {
    console.log(
      `\n中止: このイベントの author (${event.pubkey}) が、指定した秘密鍵の公開鍵 (${pubkey}) と一致しません。`
    );
    console.log("自分が作成したイベントでないと削除リクエストは意味を持ちません。");
    pool.close(relays);
    return;
  }

  if (DRY_RUN) {
    console.log("\n--dry-run が指定されているため、削除リクエストは送信しません。");
    pool.close(relays);
    return;
  }

  if (!YES) {
    const answer = await readLine(`\nこのイベント (kind:${event.kind}) を削除します。よろしいですか? (yes と入力): `);
    if (answer.trim().toLowerCase() !== "yes") {
      console.log("キャンセルしました。");
      pool.close(relays);
      return;
    }
  }

  const deletionEvent = finalizeEvent(
    {
      kind: 5,
      created_at: Math.floor(Date.now() / 1000),
      tags: [
        ["e", id],
        ["k", String(event.kind)],
      ],
      content: "delete event",
    },
    secretKey
  );

  console.log(`\n削除イベント ${deletionEvent.id} を送信中...`);
  const results = await Promise.allSettled(pool.publish(relays, deletionEvent));

  results.forEach((r, idx) => {
    const url = relays[idx];
    if (r.status === "fulfilled") {
      console.log(`  ✓ ${url}`);
    } else {
      console.log(`  ✗ ${url}: ${r.reason}`);
    }
  });

  console.log("\n完了しました。リレーが NIP-09 に対応していれば該当イベントは削除されます。");
  console.log("対応していないリレーでは削除リクエストが無視される場合があります。");

  pool.close(relays);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("エラー:", err.message);
    process.exit(1);
  });
