# Marp Presenter PoC

Marp CLI の `--template bare` 出力を `file://` iframe に読み込み、Marp をレンダラーとしてだけ使うプレゼンテーション PoC です。ページ操作、Presenter View、正規化座標の蛍光ペン、`postMessage` 同期をホスト側で実装しています。バックエンドは不要です。

## 起動方法

1. `index.html` を Chrome / Edge / Firefox で `file://` として開きます。
2. Marp bare HTML の絶対 `file://` URLを入力して **Open** を押します。まず `fixture/slides.html` を利用できます。
3. 状態欄が `DOM access OK (3 slides)` になったことを確認します。
4. **Open Presenter View** はブラウザのユーザー操作内で別ウィンドウを開きます。ポップアップが拒否された場合は、このファイルに対して許可してください。

Marp HTML の生成例:

```sh
marp --template bare slides.md -o slides.html
```

生成物の相対URLは iframe 内のHTMLを基準に解決されます。Blobへの変換やscriptの再評価は行いません。

## 操作

| キー | 動作 |
|---|---|
| `P` | Presentation mode ON/OFF（可能なら Fullscreen API） |
| `←` / `→` | 前 / 次のスライド |
| `Ctrl+I` | このウィンドウだけの Highlighter ON/OFF |
| `Ctrl+M` | 全ink消去、相手にも同期（モードは維持） |

入力欄などの編集可能要素にフォーカスがある間、ショートカットは奪いません。描画はスライド内でのみ開始でき、開始後は Pointer Capture により外へ出ても継続します。描画点と線幅はスライド矩形に対して正規化され、canvas はモデルから毎回再描画されます。

## 構成

- `MarpDocumentAdapter`: iframe DOM へのアクセス、top-level `section` の検出、表示切替
- `PresentationController`: 0-basedページ状態、範囲制限、presentation mode
- `AnnotationModel` / `AnnotationRenderer`: strokeモデル、座標変換、clip、resize再描画
- `app.js`: Pointer Events、rAF単位のpoint送信、window lifecycle、ショートカット
- `sync.js`: namespace付きメッセージ検証とprotocol dispatch

Audience が `window.open()` の戻り値、Presenter が `window.opener` を保持します。同期対象はページ、stroke、clearで、Highlighter ON/OFFは同期しません。Presenterの `presenter-ready` とiframeロード後のstate syncにより再接続時も復元します。Clearは単調増加 `generation` を持ち、古いgenerationのpointを拒否します。

## `file://` とブラウザ互換性

`file:` の同一オリジン判定はWeb標準上実装依存であり、多くの現行ブラウザは各ローカルファイルを **opaque origin** として扱います。同じディレクトリでも親から `iframe.contentDocument` / `contentWindow.document` を読む操作が `SecurityError`、またはアクセス不能なdocumentとして失敗する可能性があります。PoCはload時に直接アクセスを試し、結果を画面へ `DOM access OK` / `DOM access failed: SecurityError ...` と表示します。回避用フラグを前提にしません。

| 項目 | Chrome | Edge | Firefox |
|---|---|---|---|
| `file:` iframe load / relative asset | 通常ロード可能。ただしローカルファイル設定に依存 | Chromium系のためChrome相当 | 通常ロード可能。設定に依存 |
| `contentDocument` / 親からDOM操作 | opaque origin扱いでは拒否され得る | Chrome相当 | file originの分離規則により拒否され得る |
| `window.open` | ユーザー操作なら可。popup設定依存 | 同左 | 同左 |
| `postMessage` | opaque origin間でも送信可 | 同左 | 同左 |
| Fullscreen | `P` のユーザー操作から要求。拒否時CSS表示へfallback | 同左 | 同左 |

この表は仕様・既知の実装制約に基づく期待値で、この作業環境では3ブラウザの手動実測を完了していません。リリース判断には下記チェックリストで各バージョンを実測し、結果とバージョンを追記してください。特に「iframe表示成功」は「DOMアクセス成功」を意味しません。

`postMessage` は通常originなら明示的な `location.origin` を使用します。`file:` は送信先がopaque originで厳密な `targetOrigin` を指定できないため、その場合に限り `"*"` を使い、受信側で既知の `Window` (`event.source`)・`event.origin === "null"`・namespace・message schemaをすべて検証します。

### 手動確認

各ブラウザで fixture を開き、(1) 3スライドと相対SVG、(2) 状態欄のDOMアクセス結果、(3) 左右移動、(4) Presenter起動と双方向ページ同期、(5) 両側からの描画とサイズ違いでの位置、(6) Clearと再接続、(7) fullscreen入退場を確認してください。

DOMアクセスが拒否されるブラウザではnavigationとannotationのスライド矩形取得が成立しないため、PoCの主要機能は利用できません。製品化時の推奨構成は、Marp HTML生成時に同梱する iframe-side runtime が同一document内でMarp DOMを操作し、host runtimeとは検証済み `postMessage` protocolだけで通信する方式です。

```text
Host runtime ⇅ postMessage ⇅ iframe-side runtime → Marp DOM
```

またはローカルHTTPサーバー/desktop applicationの明示的なorigin管理へ移行します。

## テスト

```sh
npm test
```

Node標準test runnerのみを使い、navigation境界、ショートカット、座標往復、stroke lifecycle、Clear generation、protocol validation、remote dispatch、reconnect stateをテストします。実ブラウザの `file:` security policy、popup、Fullscreen、相対assetは自動テストで偽装せず手動対象としています。

## PoCとして残る点

- bare HTMLのtop-level `section` をslideとみなす小さなadapterであり、将来のMarp DOM変更時はadapterだけを更新します。
- 同時Clearの完全な分散競合解決はせず、generationによる「観測した新しいClear優先」です。
- annotationsはpresentation全体の一時メモリで、slide切替では消えず、永続化・Undo・exportはありません。
- productionではiframe-side runtimeまたは管理されたHTTP/custom protocol、protocol version、より厳密なschema、CSP、ブラウザmatrixのCIが必要です。
