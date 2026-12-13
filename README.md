# セキュア構成図シミュレーター

JSONで定義した構成図と攻撃シナリオをステップ再生し、「どこから侵入し、どの経路で、何に到達し、どの対策で断ち切るか」を視覚的に学ぶ静的Webアプリです。

公開URL：https://shotakawakubo.github.io/secure-diagram-sim/

現在は **Phase 2**：F-01〜F-14（用語集、講師モード、学習記録のエクスポート/インポート、オフライン対応、シナリオ作成画面を含む）とシナリオ70本（テーマA〜E 各14本。うち上級が各2本）と用語集142語。

勉強会で使う講師向けの手順は [docs/instructor-guide.md](docs/instructor-guide.md)、画面からシナリオを作る手順は [docs/scenario-editor-guide.md](docs/scenario-editor-guide.md) を参照してください。

| 画面 | パス |
| --- | --- |
| ホーム（シナリオ一覧） | `#/` |
| シナリオ再生 | `#/scenario/:id`（`?step=N` で N 番目のステップから、`&presenter=1` で講師モードで開く） |
| 結果 | `#/scenario/:id/result` |
| 用語集 | `#/glossary`（`?q=VPN` で検索語を指定） |
| 要点まとめ（基本の心得10か条とシナリオ別のポイント） | `#/keypoints`（`?q=報告` で検索語を指定） |
| シナリオ作成・作成ガイド | `#/editor`・`#/guide`（**現在は停止中**。`src/config.ts` の `EDITOR_ENABLED` を `true` にすると戻る） |
| 設定 | `#/settings` |

操作：「次へ/戻る」または ←/→ キーでステップ移動。構成図の機器や線を選ぶと詳細が出ます。拡大は ＋／－ ボタンか Ctrl＋ホイール。

## 最近のセキュリティニュース

ホーム画面の上部に、最近のセキュリティニュースを表示します（開くたびに最新の一覧を読み込みます）。

- CI の `npm run news`（`scripts/fetch-news.ts`）が、公開されている RSS（IPA・JPCERT/CC・Security NEXT）からタイトル・リンク・日付だけを集めて `news.json` を作ります。記事の本文は保存せず、各サイトへリンクします。
- ワークフローは3時間ごとにも定期実行され、ニュースを更新して公開し直します。
- 取得に失敗した提供元は、公開中の `news.json` の分を引き継ぎます（ビルドは止めません）。
- 提供元は `src/lib/news.ts` の `NEWS_SOURCES` で変えられます。
- `public/news.json` はリポジトリには入れません。手元で見るときは `npm run news` を実行してください。

## 開発

```sh
npm install
npm run dev        # 開発サーバー
npm run ci         # CIと同じ検証一式（型・リント・スキーマ・シナリオ検証・テスト・ビルド）
```

| コマンド | 内容 |
| --- | --- |
| `npm run schema` | `src/types/scenario.ts` から `schema/*.schema.json` を生成する（型を変えたら実行してコミット） |
| `npm run index` | `public/scenarios/` のファイルから一覧 `index.json` を作り直す（CIでも毎回実行） |
| `npm run news` | 最近のセキュリティニュース `public/news.json` を集める（CIでも毎回実行。ネットワークが必要） |
| `npm run validate` | `public/scenarios/` の全シナリオをスキーマと整合性ルールで検証する |
| `npm run test` | Vitest |

## シナリオの追加

- **画面から**（現在は作成画面を停止中）：作成画面（`#/editor`）で作ってダウンロードし、GitHub の `public/scenarios/` に置くだけです。一覧（`index.json`）はCIが作り直します。手順は [docs/scenario-editor-guide.md](docs/scenario-editor-guide.md)。
- **ファイルを直接書く場合**：`public/scenarios/<ID>.json` または `<ID>-<英小文字>.json` を作り（型は [src/types/scenario.ts](src/types/scenario.ts)）、`npm run index && npm run validate` が error 0 になることを確認する。

アプリ本体の改修は不要です。

### 検証されるルール

- スキーマ：必須項目、未定義プロパティの禁止、ステップ種別ごとの項目
- ID：一意であること、`edges[].from/to`・`highlight`・`blocksEdgeIds`・`mitigatesStepIds`・`quizId`・`countermeasureIds` の参照先が実在すること
- 構成図：ノードの `zoneId` が実在し、座標がそのゾーン内にあること
- ステップ：Level の昇順、`levels` と一致、攻撃ステップは経路エッジを持つ
- 対策：テーマE以外は全 attack ステップがいずれかの対策で断ち切られるか、`residualRisk` で防げないことを明示する
- ミニ問題：正解が選択肢・ノードに実在する、並べ替えの正解が items と過不足なく対応する
- 文面：「完全に防げる」等の表現を禁止。初学者60字・深掘り120字の目安超過は warning
- 1ファイル 100KB 以下、index.json と本体の id/タイトル等が一致、未登録ファイルがない

## 方針

- 架空の構成のみ。実在の社内構成・IPアドレス・ホスト名は含めない。
- 攻撃手順は概念レベルにとどめ、悪用できるコマンド・ツール操作・エクスプロイトコードは載せない。
- 外部へのデータ送信なし。本番ビルドは CSP で自ホスト以外の読込を禁止する。
