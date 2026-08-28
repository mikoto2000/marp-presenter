# Development Guide

Marp Presenterの開発者向け情報です。利用方法は[README.md](./README.md)を参照してください。

## 単一HTMLのビルド

```sh
npm run build
```

開発コードは`src/*.js`、`styles.css`、`index.html`に分割したままテストします。ビルドはそれらをインライン化した`dist/marp-presenter.html`を生成し、`LICENSE`全文とアプリバージョンを先頭のHTMLコメントへ埋め込みます。通常ビルドは`package.json`の`version`、Release buildはタグ名を使用します。`dist/`は生成物のためGit管理対象外です。配布・実行に必要なプレゼンツール本体はこのHTML 1枚だけです。選択して読み込むMarp bare HTMLは別ファイルです。

## Fixture

`fixture/slides.html`は`fixture/slides.md`から、ローカルのMarp CLIで実際に生成した3枚のbare HTMLです。

```sh
marp --template bare fixture/slides.md -o fixture/slides.html
```

## Release

`v`で始まるタグをpushすると、`.github/workflows/release.yml`がテストとビルドを実行します。対応するGitHub Releaseがなければ自動作成し、`dist/marp-presenter.html`をRelease assetとして添付します。既存assetがある場合は置き換えます。

```sh
git tag v1.0.0
git push origin v1.0.0
```

## Architecture

- `MarpDocumentAdapter`: `DOMParser`による解析、bare HTML検証、slide/styleのimportと再ロードcleanup
- `EmbeddedSlideAdapter`: Shadow DOM内slide list、現在slide、表示切替、表示矩形
- `PresentationController`: 0-based page state、境界制限
- `AnnotationModel` / `AnnotationRenderer`: 正規化stroke、generation、canvas全面再描画
- `sync.js`: namespace・schema検証付き`postMessage` protocol
- `app.js`: File input、Presenter lifecycle、Pointer Events、rAF batching、fullscreen/resize

## HTML解析とDOM/CSS import

選択した`File`を`File.text()`で読み、`DOMParser.parseFromString(source, "text/html")`へ渡します。現行Marp CLIのbare出力に合わせ、`body > svg[data-marpit-svg]`をslideとして認識します。互換性のため`.marpit > svg[data-marpit-svg]`も認識します。任意の`section`があるだけのHTMLは受理しません。

slideは`document.importNode(sourceSlide, true)`でcloneし、`slide-root`のopen Shadow DOMへ追加します。入力documentのnodeを移動しません。読み直し時は`replaceChildren()`で旧slideと旧styleを破棄し、page、ink、Highlighter modeを初期状態へ戻します。

入力HTMLの全`style` textを新しい管理対象`style` elementへコピーします。Shadow DOM内へ限定するため、bare HTMLに含まれる`body, html`などのglobal selectorがツールUIを汚染しません。runtime側のshell styleでSVGをpresentation領域へaspect ratioを保って収めます。

## scriptを実行しない措置

入力HTML全体を現在documentへ挿入せず、検証済みslide SVGとstyle textだけを明示的にimportします。slide clone内に`script`があった場合も挿入前に削除します。入力HTML側のscript elementはimport対象外です。

`eval`、`new Function`、dynamic script生成は使用しません。そのためMarp bare HTMLに含まれるauto-scaling等の補助scriptも実行されません。v1は固定サイズのSVG viewBoxをhost側でscaleします。

## Presenter Viewと同期

Audienceが`window.open()`を`popup=yes`、初期最大1280×720で呼び出し、その子Window参照を保持します。Presenterは`window.opener`を使用します。両側とも同じ`marp-presenter.html` runtimeを利用し、iframeは使用しません。

Presenterの`presenter-ready`に対し、Audienceは`presentation-load`（presentation IDと元のMarp HTML source）、続いて`state-sync`（page index、strokes、generation）を送ります。Presenterはsourceを同じadapterで再解析し、現在・次スライド用の独立したShadow DOMへDOM/CSSを再構築します。同じpresentation IDの重複loadは無視し、generation driftを防ぎます。

protocolは`slide-change`、`overview-change`、`stroke-start`、`stroke-points`、`stroke-end`、`clear`、`state-sync`、`presentation-load`、`presenter-ready`を扱い、すべて`source: "marp-presentation-poc"`を持ちます。`overview-change`は一覧の列数（`2`、`4`、`5`、通常表示へ戻る`0`）を同期します。通常originでは明示originを使い、`location.protocol === "file:"`のときだけ送信先`"*"`を使用します。その場合も既知の`event.source`、`event.origin === "null"`、namespace、schemaを検証します。Presenterはsource受信まで`presenter-ready`を再送します。BroadcastChannelは使用しません。

## Drawing tool internals

Pointer EventsとPointer Captureを使用します。描画開始は`currentSlideElement.getBoundingClientRect()`内に限定し、開始後にpointerが外へ出てもstrokeを継続します。canvas描画はslide矩形でclipします。

pointはslide矩形基準の`0..1`へ正規化し、線幅もslide widthに対するratioで保持します。表示サイズが異なっても同じ位置へ再投影されます。canvas bitmapは状態にせず、resize、fullscreen、page変更時にstroke modelから全面再描画します。

各strokeは`tool`（`highlighter`または`pen`）、色、相対線幅を保持します。Highlighterは半透明、Penは不透明で描画します。描画中のpointは`requestAnimationFrame`ごとにまとめて送ります。stroke IDは`crypto.randomUUID()`を優先します。Clearは単調増加generationを持ち、古いpending pointを拒否します。Inkはpresentation全体で共有し、page変更では消去しません。

## テスト

```sh
npm test
```

Node標準test runnerで、単一HTML build、File.text、Marp検証、DOM clone、script除外、slide/style cleanup、実Marp fixture構造、navigation境界、overview、timer、shortcut、座標往復、relative width、色、resize再投影、stroke lifecycle、Clear generation、message schema、remote dispatch、Presenter reconnectをテストします。

手動確認項目:

- fixture選択後に`Loaded 3 Marp slides`と表示される
- `←` / `→`で3枚を移動できる
- Presenter popupと双方向同期
- Presenterのtimer、next preview、controller、Highlighter設定、overview切替・復帰
- 両Windowからの描画、Clear、close/reopen
- `P`とボタンからのPresenter popup起動

## 残課題

- Marp CLIの出力構造変更時はadapter更新が必要です。
- 補助scriptを意図的に実行しないため、scriptによるauto-scaling/custom element機能は対象外です。
- CSSはShadow DOMで隔離しますが、themeがdocument-level環境を前提とする場合は互換性確認が必要です。
- 製品化時はprotocol version、より厳密なstate schema、browser matrix E2E、入力sanitization方針が必要です。
