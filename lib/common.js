import "dotenv/config";
import readline from "node:readline";
import { WebSocket } from "ws";
import { useWebSocketImplementation, SimplePool } from "nostr-tools/pool";
import * as nip49 from "nostr-tools/nip49";

useWebSocketImplementation(WebSocket);

export const RELAYS = [
  "wss://relay.damus.io",
  "wss://nos.lol",
  "wss://relay.nostr.band",
  "wss://relay.snort.social",
  "wss://yabu.me",
  "wss://r.kojira.io",
  "wss://relay-jp.nostr.wirednet.jp",
  "wss://relay.nostr.wirednet.jp",
];

export { SimplePool };

export function readHiddenLine(promptText) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    process.stdout.write(promptText);

    let muted = false;
    const originalWrite = rl._writeToOutput;
    rl._writeToOutput = (str) => {
      if (!muted) originalWrite.call(rl, str);
    };

    rl.question("", (answer) => {
      rl.history = rl.history.slice(1);
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });

    muted = true;
  });
}

export function readLine(promptText) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(promptText, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

export async function loadSecretKey() {
  const ncryptsec = process.env.NOSTR_NCRYPTSEC;
  if (!ncryptsec) {
    throw new Error("環境変数 NOSTR_NCRYPTSEC が設定されていません (.env を確認してください)");
  }
  const password = await readHiddenLine("秘密鍵のパスワードを入力してください: ");
  try {
    return nip49.decrypt(ncryptsec, password);
  } catch (err) {
    throw new Error(`秘密鍵の復号に失敗しました (パスワード間違いの可能性): ${err.message}`);
  }
}

export function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
