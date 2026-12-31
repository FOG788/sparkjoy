# SparkJoy

静的サイトとして動作するエディターです。音声再生は `sound-player.js`、セッション管理は `session-core.js` に分けています。

## ローカルで試す

```bash
python -m http.server 4173 --bind 0.0.0.0
# ブラウザで http://localhost:4173/index.html
```

## 補足

- これは静的配信なので、ビルド手順は不要です。
- `sounds/` 配下もそのまま配信されます。

## テスト

```bash
node --check session-core.js
node --check app.js
node --check sound-player.js
node --test
```

## スクリーンショット取得メモ（開発向け）

- UI確認時は `4173` 番ポートで配信すると安定します（`8000` は環境によって競合し、白画面/404になる場合があります）。
- 本文に入力して砂の流れを確認します。`#hourglassWidget.webgl-ready` では `#hourglass3dCanvas` が表示され、WebGL非対応時は `#hourglassCanvas` に切り替わります。
