# ねこのむれづくり（neko-murezukuri-2）

猫の種類をそろえて「むれ」をつくる区画わけパズル（全 100 面・ワールドなし）。上下左右につながった K 匹で K 種類が 1 匹ずつ入ったものが「むれ」。盤の全部の猫をどれかのむれに入れたらクリア。仕様・検証は README.md。全アプリ共通の進め方は C:\claude\CLAUDE.md。ねこのむれづくり（neko-murezukuri、数字のむれ）の UI・素材を流用して作った別ゲーム。

- dev サーバーのポートは **5432**（`npm run dev`。strictPort）。
- ヘッダー・シート・ホームは shared-ui（`src/styles/shared/`・`src/ui/shared/` は生成物。直接編集しない）。
- 面は `npm run levels`（引数なし = 5 面ずつの区間を 10 並列で作って `src/levels.json` へ。約 8 分。環境変数に依存しない固定コマンド）。設計図は `scripts/plan.ts`、候補は `scripts/gen-core.ts`。パラメータを変えたら `npm test`（audit）を必ず流す。
- 論理は `src/logic.ts`（実装 A: 手筋の推論 + 深さ優先）、独立の検算は `scripts/audit.ts`（実装 B: むれを列挙して全探索）。
- 手筋は 4 段: ここしか ない / かずが あわない / のこされる ねこ / かりおき（`RULE_NAME`）。
- タッチ判定は純粋関数 `src/ui/touch.ts`。測定は `scripts/touch-sim.ts`（純粋・基準つき）と `scripts/touch-audit.mjs`（ブラウザ）。
- 保存キーの接頭辞は `murezukuri2:`（v2。面の ID は通し番号 "1"〜"100"）。公開は `npm run deploy`（gh-pages）。
- 絵（猫の顔・むれ・あな）は ChatGPT が描いた透明 PNG（`assets-src/`。git 管理外）。SVG で描き直さない。`npm run art`（`scripts/slice-art.mjs`）で `src/art/*.webp` に切り出し、盤の小さな絵は `?inline` で埋め込む（`src/ui/images.ts`）。アイコンは `npm run icons`。盤の色のかたまり・種類のしるし（● ▲ ■ ◆）だけがコード（`src/ui/draw.ts`）。
- BGM は にゃんどくと同じ Suno の曲（`src/assets/bgm/main.mp3`）。`src/ui/sfx.ts` の BGM 部分が <audio> でループ（音量 0.1、初回の操作で開始、タブが隠れたら停止）。設定シートで入切、保存キー `murezukuri2:bgm`（効果音の `murezukuri2:sfx` とは別）。
- ゲームは必ず `?mute` を付けて開く（音の自動テスト用）。
