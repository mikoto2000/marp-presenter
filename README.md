# Marp Presenter PoC

Marp CLIの`--template bare`出力をファイルとして読み込み、slide DOMとCSSを自作ツールへ埋め込むプレゼンテーションPoCです。iframe、Web server、Marpの標準プレゼンテーションruntimeは使用しません。

## 実行方法

1. 配布用の`dist/marp-presenter.html`を、対象のMarp bare HTML（例: `slides.html`）と同じディレクトリへ配置します。
2. 配置した`marp-presenter.html`をブラウザで`file://`として開きます。
3. **Open Marp HTML**を押します。
4. 同じディレクトリにあるMarp bare HTMLを選択します。
5. `File.text()`と`DOMParser`で解析されたDOM/CSSが表示され、Audienceのheader/footerは非表示になります。
6. `P`でPresenter popupを開きます。

同梱の`fixture/slides.html`を選ぶと3枚のスライドで確認できます。

スライド読み込み前の画面には、利用可能なキーボードショートカット一覧を表示します。

読み込み後のAudienceはスライド専用表示になります。別のHTMLへ読み替える場合はAudienceページを再読み込みし、File Pickerから選び直してください。Presenterのページ番号footerは維持されます。

## 単一HTMLのビルド

```sh
npm run build
```

開発コードは`src/*.js`、`styles.css`、`index.html`に分割したままテストします。ビルドはそれらをインライン化した`dist/marp-presenter.html`を生成します。配布・実行に必要なプレゼンツール本体はこのHTML 1枚だけです。選択して読み込むMarp bare HTMLは別ファイルです。

## Marp HTMLの作成

```sh
marp --template bare slides.md -o slides.html
```

fixtureは`fixture/slides.md`から、ローカルのMarp CLIで実際に生成したbare HTMLです。

相対画像を利用する場合は、`marp-presenter.html`、生成したMarp HTML、画像directoryを同じ基準directoryへ配置します。

```text
presentation/
├─ marp-presenter.html
├─ slides.md
├─ slides.html
└─ images/
   └─ photo.png
```

Markdownからは通常どおり相対参照します。

```markdown
![Photo](./images/photo.png)
```

この配置では、import後の`./images/photo.png`が`marp-presenter.html`から見ても同じ画像を指します。`marp-presenter.html`と`slides.html`を別directoryへ置くと、選択した`slides.html`の場所は基準にならないため表示できません。

## Shortcut

| キー | 動作 |
|---|---|
| `P` | Presenter Viewをpopupで開く |
| `←` / `→` | 前 / 次のslide |
| `Ctrl+I` | このWindowのHighlighterをON |
| `Esc` | このWindowのHighlighterをOFF |
| `Ctrl+M` | 全ink消去・相手Windowにも同期 |

編集可能要素にフォーカスがある場合はショートカットを処理しません。Highlighter modeはAudience / Presenterで独立しており同期しません。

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

入力HTMLの全`style` textを新しい管理対象`style` elementへコピーします。Shadow DOM内へ限定するため、bare HTMLに含まれる`body, html`などのglobal selectorがツールUIを汚染しません。runtime側の小さなshell styleでSVGをpresentation領域へaspect ratioを保って収めます。

## scriptを実行しない措置

入力HTML全体を現在documentへ挿入せず、検証済みslide SVGとstyle textだけを明示的にimportします。slide clone内に`script`があった場合も挿入前に削除します。入力HTML側のscript elementはimport対象外です。

`eval`、`new Function`、dynamic script生成は使用しません。そのためMarp bare HTMLに含まれるauto-scaling等の補助scriptも実行されません。v1は固定サイズのSVG viewBoxをhost側でscaleします。

## Presenter Viewと同期

Audienceが`window.open()`を`popup=yes`、初期最大1280×720で呼び出し、その子Window参照を保持します。Presenterは`window.opener`を使用します。両側とも同じ`marp-presenter.html` runtimeを利用し、iframeは使用しません。

Presenterの`presenter-ready`に対し、Audienceは`presentation-load`（presentation IDと元のMarp HTML source）、続いて`state-sync`（page index、strokes、generation）を送ります。Presenterはsourceを同じadapterで再解析し、自身のShadow DOMへDOM/CSSを再構築します。同じpresentation IDの重複loadは無視し、generation driftを防ぎます。閉じて開き直した場合も同じ初期同期を行います。

protocolは`slide-change`、`stroke-start`、`stroke-points`、`stroke-end`、`clear`、`state-sync`、`presentation-load`、`presenter-ready`を扱い、すべて`source: "marp-presentation-poc"`を持ちます。通常originでは明示originを使い、`location.protocol === "file:"`のときだけ送信先`"*"`を使用します。その場合も既知の`event.source`、`event.origin === "null"`、namespace、schemaを検証します。Presenterはsource受信まで`presenter-ready`を再送し、起動raceを回避します。BroadcastChannelは使用しません。

## Highlighter

Pointer EventsとPointer Captureを使用します。描画開始は`currentSlideElement.getBoundingClientRect()`内に限定し、開始後にpointerが外へ出てもstrokeを継続します。canvas描画はslide矩形でclipします。

pointはslide矩形基準の`0..1`へ正規化し、線幅もslide widthに対するratioで保持します。表示サイズが異なっても同じ位置へ再投影されます。canvas bitmapは状態にせず、resize、fullscreen、page変更時にstroke modelから全面再描画します。

描画中のpointは`requestAnimationFrame`ごとにまとめて送ります。stroke IDは`crypto.randomUUID()`を優先します。Clearは単調増加generationを持ち、古いpending pointを拒否します。Inkはpresentation全体で共有し、page変更では消去しません。

## 制約

- iframeは使用しません。
- 入力HTML内のscriptは実行しません。このためscript依存のMarp拡張は動作しません。
- 相対assetは選択したMarp HTMLではなく、実行中の`marp-presenter.html`を基準に解決されます。`marp-presenter.html`をMarp HTMLと同じdirectoryへ置けば、両者の`./images/foo.png`が同じ場所を指す構成で画像を表示できます。別directoryに置く場合は利用できません。
- `data:` URIなどでself-contained化されたassetは利用できます。
- annotationの永続化、Undo / Redo、exportはありません。
- normal pen、eraser、色/線幅UI、speaker notes、next preview、timer、overviewはありません。
- File System Access API、directory picker、asset Blob URL rewritingは実装しません。

将来外部assetへ対応する場合は、directory picker、assetのBlob URL化、またはMarp出力のself-contained化を検討します。

## テスト

```sh
npm test
```

Node標準test runnerで、File.text、Marp検証、DOM clone、script除外、slide/style cleanup、実Marp fixture構造、navigation境界、shortcut、座標往復、relative width、resize再投影、stroke lifecycle、Clear generation、message schema、remote dispatch、Presenter source/state reconnectをテストします。

`file://`でアプリshellが起動することは確認済みです。新方式のnative file picker操作はWindows automationの安全機構により今回の自動実測を完了できなかったため、次を手動確認対象としています。

- fixture選択後に`Loaded 3 Marp slides`と表示される
- `←` / `→`で3枚を移動できる
- Presenter popupと双方向同期
- 両Windowからの描画、Clear、close/reopen
- `P`とボタンからのPresenter popup起動

## 残課題

- Marp CLIの出力構造変更時はadapter更新が必要です。
- 補助scriptを意図的に実行しないため、scriptによるauto-scaling/custom element機能は対象外です。
- CSSはShadow DOMで隔離しますが、themeがdocument-level環境を前提とする場合は互換性確認が必要です。
- 製品化時はprotocol version、より厳密なstate schema、browser matrix E2E、入力sanitization方針が必要です。
