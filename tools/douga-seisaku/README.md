# 使い方の動画の作り方（douga/ の mp4）

作業は、リポジトリの外のフォルダで行う（撮った画面・声・道具はリポジトリに入れない）。

1. リポジトリのいちばん上で `python3 -m http.server 8765`。作業のフォルダで `MODE=simple node …/capture.js`（shots/）と `MODE=detail node …/capture.js`（shots-detail/）。かんたんとくわしくは、ボタンの名前や場所がちがうので、必ず両方撮る。練習モードの架空のデータだけを使い、見本の区域は会衆の区域と関係のない所（`CENTER`）に置く。地図は OpenStreetMap。押す場所は box.json に入る。Playwright の場所は `PW=` で指定できる
2. `python3 …/koe.py`：原稿（`K`。くわしい表示だけちがう行は `KD`）から声を作る。読みとアクセントはカナで1語ずつ決めてある。VOICEVOX core 0.16.4・辞書・8.vvm（voicevox_vvm 0.16.3）を `tts/` に置く。声は WhiteCUL（ノーマル・23）。画面に「声：VOICEVOX:WhiteCUL」と書く。使う前に、今の利用規約を確かめる。四国めたん・ずんだもんは使わない
3. `python3 …/make_koe.py simple` と `detail`：字幕・指の動き・声を合わせて out/ に mp4 と表紙を作る（ffmpeg・Pillow・BIZ UDPゴシック）。できた mp4 と jpg を `douga/` に入れる

本物の名前・住所・記録は撮らない。画面を変えたら両方の表示を撮り直し、`douga.js` の sec（秒数）も直す。試験は `node tools/douga-test.mjs`。
