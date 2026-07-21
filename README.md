# nostr-delete

指定した Nostr リレーに残っている、自分のイベント(リアクション・リポスト・通常投稿など)を [NIP-09](https://github.com/nostr-protocol/nips/blob/master/09.md) の削除リクエストで削除するための CLI ツールです。

## できること

- `list-events.js` — 指定した公開鍵がリレーに残しているイベントを kind ごとに集計して一覧表示(読み取り専用、秘密鍵不要)
- `delete-events.js` — 指定した kind のイベントをまとめて削除
- `delete-event-by-id.js` — `id` または `nevent1...` で指定した特定の1件だけを削除(削除前に author が自分の公開鍵と一致するか確認)

対象リレーは [lib/common.js](lib/common.js) の `RELAYS` に固定で定義されています。必要に応じて編集してください。

## 注意事項(必ず読んでください)

- NIP-09 の削除リクエストは「お願い」であり保証ではありません。対応していないリレーでは無視されます。
- ここで指定したリレー以外(他のリレー、他クライアントのキャッシュ、アーカイブサービスなど)に残っているコピーは削除できません。
- 一度送信した削除リクエストは取り消せません。実行前に必ず `--dry-run` で対象件数・内容を確認してください。
- `kind:0`(プロフィール)・`kind:3`(フォローリスト)・`kind:10002`(リレーリスト)などは「置換可能イベント」で、削除するとアカウントの表示設定やフォロー関係そのものが空になります。取り扱いには注意してください。

## セットアップ

```bash
npm install
cp .env.example .env
```

`.env` に [NIP-49](https://github.com/nostr-protocol/nips/blob/master/49.md) 形式で暗号化した秘密鍵(`ncryptsec1...`)を設定します。平文の `nsec` をファイルに保存することは避けてください。

```
NOSTR_NCRYPTSEC=ncryptsec1...
```

`ncryptsec` をまだ持っていない場合は、既存の `nsec` から生成できます(例: [nak](https://github.com/fiatjaf/nak) を使う場合 `nak key encrypt <nsec>`)。

削除系のスクリプトを実行すると、その都度パスワードの入力を求められ、その場で復号して利用します(鍵は保存されません)。

## 使い方

### 1. 何が残っているか調べる(秘密鍵不要)

```bash
node list-events.js --pubkey=npub1...
# もしくは hex 形式
node list-events.js --pubkey=<64桁hex>
```

kind ごとの件数一覧が表示されます。

### 2. kind を指定してまとめて削除

```bash
# まず件数を確認(送信しない)
node delete-events.js --kind=7 --dry-run

# 実行(確認プロンプトあり)
node delete-events.js --kind=7
```

`--kind` はカンマ区切りで複数指定できます。

```bash
node delete-events.js --kind=6,16   # リポスト (kind:6, kind:16)
```

よく使う組み合わせは npm script として登録済みです。

```bash
npm run delete-reactions -- --dry-run   # kind:7 (リアクション)
npm run delete-reactions

npm run delete-reposts -- --dry-run     # kind:6,16 (リポスト)
npm run delete-reposts
```

### 3. 特定の1件だけ削除

```bash
node delete-event-by-id.js --nevent=nevent1... --dry-run
node delete-event-by-id.js --id=<64桁hex> --dry-run

# 確認できたら --dry-run を外して実行
node delete-event-by-id.js --nevent=nevent1...
```

イベントの author が、指定した秘密鍵から導出される公開鍵と一致しない場合は自動的に中止されます。

## 共通オプション

すべての削除系コマンドで以下のオプションが使えます。

| オプション | 説明 |
|---|---|
| `--dry-run` | 削除リクエストを送信せず、対象件数・内容の確認のみ行う |
| `--yes` | 確認プロンプト(`yes` 入力)をスキップする |

## 動作環境

- Node.js 18 以上
- 依存パッケージ: [nostr-tools](https://github.com/nbd-wtf/nostr-tools), [ws](https://github.com/websockets/ws), [dotenv](https://github.com/motdotla/dotenv)
