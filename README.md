# Marp Presenter

Marp CLIの`--template bare`出力をファイルから読み込み、自前のページ操作、Presenter View、Highlighterを提供するプレゼンテーションツールです。Web serverは不要で、単一HTMLを`file://`から直接実行できます。

## 実行方法

1. 配布用の`dist/marp-presenter.html`を、対象のMarp bare HTML（例: `slides.html`）と同じディレクトリへ配置します。
2. 配置した`marp-presenter.html`をブラウザで`file://`として開きます。
3. **Open Marp HTML**を押します。
4. 同じディレクトリにあるMarp bare HTMLを選択します。
5. スライドが表示されたら、`P`でPresenter popupを開けます。

読み込み後のAudienceはスライド専用表示になります。別のHTMLへ読み替える場合はAudienceページを再読み込みし、File Pickerから選び直してください。

## Marp HTMLの作成

次のコマンドでbare HTMLを作成します。

```sh
marp --template bare slides.md -o slides.html
```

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

この配置では、読み込み後の`./images/photo.png`が`marp-presenter.html`から見ても同じ画像を指します。`marp-presenter.html`と`slides.html`を別directoryへ置くと表示できません。

## ショートカット

| キー | 動作 |
|---|---|
| `P` | Presenter Viewをpopupで開く |
| `←` / `→` | 前 / 次のスライド |
| `Ctrl+I` | このWindowのHighlighterをON |
| `Ctrl+P` | このWindowのPenをON |
| `Esc` | このWindowの描画toolをOFF |
| `E` / `Ctrl+M` | 全ink消去・相手Windowにも同期 |

描画toolの選択はAudience / Presenterで独立しており同期しません。描いたInkと現在ページは同期されます。

## Presenter View

Presenter Viewには、経過時間、次のスライド、前後移動とページ番号、描画toolの設定を表示します。HighlighterとPenのcontrolは縦並びで常時表示され、それぞれの**Use**ボタンで有効化します。Highlighterは太さ、color picker、黄色・明るい緑・水色・オレンジのpresetを、Penは太さとcolor pickerを設定できます。選択した種類、太さ、色は、それ以降に描くInkへ適用され、Audienceにも同じ見た目で同期されます。

**Slide overview**は押すたびに`2×2`、`4×4`、`5×5`へ切り替わり、Audience Viewも同じ一覧表示になります。一覧内のスライドを選ぶか、**Return to presentation**を押すと両方のViewが通常表示へ戻ります。

## 利用上の制約

- 入力HTML内のscriptは実行しません。このためscript依存のMarp拡張は動作しません。
- 相対assetは選択したMarp HTMLではなく、実行中の`marp-presenter.html`を基準に解決されます。
- `data:` URIなどで埋め込まれたassetは利用できます。
- annotationの永続化、Undo / Redo、exportはありません。
- eraser、speaker notesはありません。

開発、ビルド、設計、テストの情報は[DEVELOPMENT.md](./DEVELOPMENT.md)を参照してください。
