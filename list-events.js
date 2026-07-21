// 指定した公開鍵が指定リレーに残しているイベントを kind ごとに集計する (読み取り専用、秘密鍵は不要)
//
// 使い方:
//   node list-events.js --pubkey=npub1...
//   node list-events.js --pubkey=<64桁hex>

import { RELAYS, SimplePool } from "./lib/common.js";
import * as nip19 from "nostr-tools/nip19";

const KIND_NAMES = {
  0: "プロフィール (metadata)",
  1: "通常投稿 (short text note)",
  3: "フォローリスト (contacts)",
  4: "暗号化DM (旧NIP-04)",
  5: "削除リクエスト (deletion)",
  6: "リポスト (repost)",
  7: "リアクション (reaction)",
  16: "汎用リポスト (generic repost)",
  1063: "ファイルメタデータ",
  9734: "zap リクエスト",
  9735: "zap レシート",
  10002: "リレーリスト (relay list)",
  30023: "長文記事 (long-form content)",
  30078: "アプリ固有データ",
};

function parsePubkey() {
  const arg = process.argv.find((a) => a.startsWith("--pubkey="));
  if (!arg) throw new Error("--pubkey=<npub1... または hex> を指定してください");
  const value = arg.slice("--pubkey=".length).trim();

  if (/^[0-9a-f]{64}$/i.test(value)) return value;

  const decoded = nip19.decode(value);
  if (decoded.type !== "npub") throw new Error(`npub ではありません (type: ${decoded.type})`);
  return decoded.data;
}

async function main() {
  const pubkey = parsePubkey();
  console.log(`公開鍵: ${pubkey}`);
  console.log(`対象リレー: ${RELAYS.length} 件\n`);

  const pool = new SimplePool();
  console.log("イベントを取得中... (件数によっては時間がかかります)");
  const events = await pool.querySync(RELAYS, { authors: [pubkey] }, { maxWait: 12000 });
  pool.close(RELAYS);

  const uniq = new Map();
  for (const e of events) uniq.set(e.id, e);
  const all = [...uniq.values()];

  if (all.length === 0) {
    console.log("\nこの公開鍵のイベントは見つかりませんでした。");
    return;
  }

  const byKind = new Map();
  for (const e of all) {
    byKind.set(e.kind, (byKind.get(e.kind) ?? 0) + 1);
  }

  const rows = [...byKind.entries()].sort((a, b) => b[1] - a[1]);

  console.log(`\n合計 ${all.length} 件のイベントが見つかりました:\n`);
  console.log("kind".padEnd(8) + "件数".padEnd(8) + "内容");
  console.log("-".repeat(50));
  for (const [kind, count] of rows) {
    const name = KIND_NAMES[kind] ?? "(不明な kind)";
    console.log(String(kind).padEnd(8) + String(count).padEnd(8) + name);
  }

  console.log(
    "\n削除するには: node delete-events.js --kind=<上記のkind番号、カンマ区切り可> --dry-run"
  );
  console.log(
    "注意: kind:0 / kind:3 / kind:10002 はプロフィール・フォロー・リレー設定そのものです。削除するとアカウントの表示や設定が空になります。"
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("エラー:", err.message);
    process.exit(1);
  });
