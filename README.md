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

2026-08-22 に同梱fixtureを headless（標準security設定、ローカルfile access緩和フラグなし）で実測しました。

| 項目 | Chrome 151.0.7922.170 | Edge 151.0.4129.101 | Firefox 154.0 |
|---|---|---|---|
| `file:` iframe load | 成功 | 成功 | 成功 |
| `contentDocument` / 親からDOM操作 | **失敗**: `SecurityError`、origin `"null"` のcross-origin frame accessをblock | **失敗**: Chromeと同じ `SecurityError` | **失敗**: `SecurityError: Permission denied to access property "document" on cross-origin object` |
| fixture 1枚目の表示 | 成功 | 成功 | 成功 |
| relative asset | HTMLロードは確認。2枚目へのDOM navigation不能のため画像の画面確認は未実施 | 同左 | 同左 |
| `window.open` / 双方向`postMessage` | headless試験では未実施（ユーザー操作・popup設定を要する） | 同左 | 同左 |
| Fullscreen | headless試験では未実施（ユーザー操作を要する） | 同左 | 同左 |

この結果により、対象3ブラウザの標準設定ではPhase 1のiframe表示は成功する一方、直接DOM方式はPhase 1で技術的にblockされることが判明しました。そのため、そのDOMに依存するnavigation・現在slide矩形・annotation・Presenter表示同期のend-to-end完了条件はこの起動方式では満たせません。コードは直接アクセスが許可される環境向けのPoCとして可能な範囲まで実装してありますが、製品化には下記のiframe-side runtime方式が必須です。特に「iframe表示成功」は「DOMアクセス成功」を意味しません。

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
