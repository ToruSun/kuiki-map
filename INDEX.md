# INDEX.md — どこに何があるか（索引）

全部のファイルを読まなくても、直す場所を見つけるための索引です。決まりは `CLAUDE.md`、全体の説明は `README.md`。
ファイルを足す・役割が変わったときは、ここも1行直す（`node tools/index-check.mjs` で、載っていないファイルが分かる）。

## 探し方のこつ
- 大きいファイル（`app.js`・`gas/Code.gs`・`schedule.js`・`i18n-es.js`・`gaibu.js`）は全部読まず、下の「中の区切り」の見出しを `grep -n` でさがして、その前後だけ読む
- 画面の文から探すとき：日本語の文で `grep -rn '文' *.js index.html`。スペイン語の訳は `i18n-es*.js`
- サーバーの受け口から探すとき：下の「サーバーの action」の表 → そのファイルで `grep -n "'action名'"`
- データの項目（`D().dnc` など）から探すとき：`grep -n 'D()\.dnc' *.js`

## 画面（いちばん上・GitHub Pages）

### 土台
| ファイル | 役割 |
|---|---|
| `index.html` | 画面の骨組み（HTML・CSS）と `<script>` の読み込み順。版 `app-version` |
| `app-head.js` | 骨組みの前に動かすもの（ほかのサイトに埋め込まれたら出さない） |
| `app.js` | アプリの本体（約1.8万行）：データ・通信・地図・家と記録・区域カード・係の画面など。版 `APP_JS_VER` と `CHANGELOG` |
| `config.js` | 会衆ごとの設定（サーバーの URL・会衆の範囲・市町村など）。会衆ごとの違いはここだけ |
| `sw.js` | 圏外でも開けるしくみ（Service Worker）。版 `APP_CACHE`、ファイル名の一覧 `APP_NAMES` |
| `i18n.js` | 言語の切りかえ（画面の日本語を辞書で置きかえる） |
| `i18n-es.js` | スペイン語の辞書（本体） |
| `i18n-es-*.js` | スペイン語の辞書の足し分（ファイル名が、どの機能の文か：chizu・guruchu・houkoku・joukyou・kaizen・kyoukai・meibo・osusume・shikai・shinai・tenken・tokubetsu） |

### 機能ごと（だれでも使う）
| ファイル | 役割 |
|---|---|
| `schedule.js` | 追加機能（第1〜6弾）：期限の見張り・区域をもらうのおすすめ順・集まりの予定・使い方の説明 など。「区域をもらう」の一覧（`openRequestSheet`）：チェックでまとめてえらぶ（`reqSel`。地図の matome.js と共通、［決める］は `mtConfirm`）・さがす（番号・名前・字）・絞り込みのシート（`openReqFilter`・`reqF`。町は区域の字 `t.aza` から）。係の画面「区域」の一覧のさがす・絞り込み（`openAdFilter`・`adF`）・並べ方（`adTerrOrder`・親番号でまとめる `adTerrGrp`。app.js の `renderTerrList` が使う）・親番号でたたむ（状態が全部同じ親番号は1行 `.tfold`。ひらいているか `adFoldOpen`・見せ方 `paintFold`・［すべてひらく］）も同じ部品で。□でえらんで貸し出す（`adSel`・`paintSel`。［貸し出す］は matome.js の `mtLendIds`） |
| `kantan.js` | 簡単モード（シニア向けの大きい文字・ボタン） |
| `tsuzuki.js` | 途中で返された区域を、次の人が「続きから」回る |
| `kangaeru.js` | おすすめタブ（完了のあとの留守宅・近くの数軒）と「自分で考える奉仕」 |
| `chizu.js` | 標準地図・目印（会館・学校など。登録は区域係） |
| `tochi-kugiri.js` | 土地の区切り（法務省の筆の線）を地図と S-12 に出す。地番の数字は出さない |
| `chizu-okuru.js` | 区域カードの地図を印刷する・PDF や画像で送る（回る範囲を渡された人は、その範囲だけの地図も）。フォルダの中のカードをまとめて（`openFolderSend`） |
| `issho.js` | 一緒に回る人：自分の区域の中の家のない所を押すと下の帯（名前を並べて×で外す・＋ 加える・QRで渡す・範囲を分ける）、区域カードの［QRで受け取る］のカメラ・4けたの番号（サーバーは `gas/issho.gs`。読み取りは `vendor/jsqr-1.4.0`） |
| `warifuri.js` | ［司会をはじめる］＝区域カードを配る（監督・司会者。奉仕を始めるときの今日の割りふり）：配る区域をえらぶ → 今日来た人をえらぶ（どちらも飛ばさず、前にえらんだ分にチェックを付けて出す。このスマホだけ）→ 組の作り方をえらぶ（`openHow`。なぞる `drawNazo`・`traceOn`／席をうめる `drawSeki`。「名前で加える」の入力欄を押すと、今日来た人に入っていない人が名前の順に出て、えらんで足す `bindAdd`（前に加えた名簿にない人 `guests` は、このスマホだけ）。使いくらべて、どちらかに決める予定）→ 組ごと地図か一覧で区域に置く（`tapTerr`。押したまま動かす `moveTo`：区域の組はふだん組ごと、押してえらんだ組は1人ずつ。下の帯を押す・帯で離すと区域から外す。席をうめるでは `moveSeat`。［組を直す］は前の組をつくる画面へ）→［これで配る］で今日回る人 `t.helpers` にまとめて入れる（`give`。それまでは下書き＝このスマホだけ） |
| `folder.js` | 集まりごとのフォルダ（付箋）：人ごとの持ち物（`D().folders`・サーバーは `gas/Code.gs` の `ruleFolder_`）。自分のカードも今日の司会で預かったカードもはさめる・作る・書きかえる・消す・地図／リストで区域を入れる・フォルダごとの［人を割りふる］。前の版（区域の `fai`）から移す。区域係から届いたフォルダ（`fr:'k'`）の知らせと［フォルダごと区域係に返す］（いつもの返す画面を1枚ずつ続けて出す）。司会をフォルダごと受け取ると、司会の人の側にも同じ付箋のフォルダ（`lf`＝持ち主。app.js の `takeLeadFolder` が `folLeadCopy` を呼ぶ）を作り、自分のフォルダと同じに使える：［フォルダごと返す］・司会が終わって空になると消える。フォルダごと返すときは、もともとの中身（`lo`。サーバーが付け、本人は変えられない）と今をくらべて確かめる画面で知らせる（`retNotes`） |
| `tanomu.js` | フォルダを渡す（司会をたのむ。フォルダの［渡す］）：今日だけ・日をえらぶ（日と人の行を並べ、日はカレンダーで1日だけか範囲。集まりの予定の日は、はじめから入る）・「渡しています」の札・知らせ。データは区域の `asks`。決まりは app.js の `leadStart`・`leadAt`・`leadMay`（グループ奉仕用の区域は、同じグループの人だけ。サーバーは `leadMay_`）、サーバーは `gas/Code.gs` の `leadAt_`・`askByHolder_`・`askByLeader_`。カードの［渡す］は `watasu.js` |
| `watasu.js` | グループの人に区域を渡す（カードの［渡す］。［今日だけ］は `openHelpers`、［日をえらぶ］はここの `openPass`）・「渡しています」の札・渡された人のカードと返す・知らせ。データは区域の `pass`。決まりは app.js の `passOf`・`canPass`、サーバーは `gas/Code.gs` の `passAt_`・`passNext_`。人を加えられる人（担当者・今の司会・渡された人）：app.js の `canAdd`・`canSplit`、サーバーは `helpersMay_` |
| `matome.js` | 地図でいくつも区域をえらんで、まとめて受け取る・係に頼む（「区域をもらう」の［地図でえらぶ］。リストでえらんだ区域を引きつぐ。リストの［決める］も同じ確かめの画面（`mtConfirm`）。えらべる区域だけ・札と線は返却からの日数の色（だれでも回れる区域と同じ緑）・急ぎ・★おすすめ・多いときは親の番号の丸。係に頼む区域は同じまとめ番号 `bt` の申し込み：サーバーは `gas/Code.gs` の `ruleRequest_`・`pendingBatches_`、係の「今日の対応」では1つのかたまり（schedule.js の `todayItems`））。区域係の［地図でまとめて貸し出す］（`#adLendMany`）：同じ地図でえらんで1人に貸し出し（区域の一覧の□でえらんだときは、地図なしで同じ画面：`mtLendIds`）、付箋（folder.js の `folNote`）を書けば相手のフォルダ（`fr:'k'` 区域係から。サーバーは `ruleFolder_`）に入れて届ける。まとめた申し込みを貸し出すと本人の「区域係から」のフォルダ（`fk`＋bt。schedule.js の `kakariFolderAdd`）に入る |
| `heya-wake.js` | 回る範囲を集合住宅の部屋ごとに分ける |
| `nozoku.js` | 受け取る前に、地図で場所を見る |
| `naoshi.js` | まちがえた記録の直し方・二世帯住宅 |
| `chui.js` | 注意（！）の印（`D().caution`） |
| `daredemo.js` | だれでも回れる特別区域（`special.open`） |
| `apt-wizard.js` | 「アパートだった」→ 候補えらびと階・部屋の入力 |
| `houkoku.js` | 奉仕報告を S21 に送る（サーバーは `gas/s21.gs`） |
| `iken.js` | こまったこと・提案を送る（サーバーは `gas/iken.gs`） |
| `douga.js` | 上の帯の「ヘルプ」と、使い方の動画の一覧・再生（動画は `douga/`） |

### 区域係の画面
| ファイル | 役割 |
|---|---|
| `torikomi.js` | 係の画面「区域」タブの切りかえ「編集」（`adPane` が `make`・`#adMakePane` に `paint` で描く）：区域の線を引く・直す・消す、ファイルからの取り込み、書き出し、特別区域をつくる、建物のタグ。ほかの画面からは `torikomi.open()` でこのタブへ |
| `kyoukai.js` | 区域の線を直す（形・となりに合わせる・分ける など） |
| `michi.js` | 道で囲む（道の真ん中に線を引く。データは `osm/roads.json`） |
| `kml-koushin.js` | マイマップ（KML）で区域と尊重・注意を新しくする（全部置きかえ） |
| `kml-kakidashi.js` | 区域の線を KMZ・KML に書き出す |
| `shirushi.js` | 印だけの取り込み（尊重・注意・訪問しない・外国語）。サーバーは `gas/marks-in.gs` |
| `kyohi.js` | 係の画面の「尊重」（一覧・取り込み・住所しらべ） |
| `gaikokugo.js` | 外国語の家（`D().langs`）の一覧 |
| `gaibu.js` | 集合住宅の一覧と外の一覧の取り込み（サーバーは `gas/gaibu.gs`）。一覧は係の画面「区域」タブの切りかえ「集合住宅」（`adPane` が `apt`・`#adAptPane`）に `draw` で描く。app.js の `renderAdmin` が `paint` を呼ぶ。`open()`／`render()` は「一覧へもどる」（下から出ている画面を閉じ、このタブへ。`st.restore` の所へ）。建物の画面などは今までどおり下から出る画面。めったに使わないもの（まとめて結ぶ・外す、取り込みの鍵）は「⋯ そのほか」（`openMore`） |
| `apt-import.js` | アパートの登録（リセット・③ CSV/KML の取り込み） |
| `apt-heya.js` | ④ 旧区域カードの部屋を入れる |
| `tokubetsu.js` | 特別区域を決めた件数ずつのカードに分ける |
| `tags.js` | 建物のタグ（作る・名前を変える・消す。`D().settings.htags`） |
| `guruchu.js` | グループの中心（地図に置く点） |
| `meibo.js` | 名簿（PDF）から人とグループを更新（サーバーは `gas/meibo.gs`） |
| `joukyou-graph.js` | 状況の「区域カードと留守宅カード」の数え方 |
| `kimari.js` | 設定タブの「区域の決まり」の整理 |
| `help.js` | 設定の「？」の説明の文（日本語・スペイン語） |
| `tesuto.js` | テストの記録をまとめて消す（サーバーは `gas/kuiki-maintenance.gs` の `wipeTest_`） |
| `nafuda.js` | 名札：同じパソコンの同じブラウザで使う人を切りかえる（`?u=2〜9`。保存場所の分け方は `app.js` の `SLOT`・`slotSpace`。空の名札の画面は `slotEmpty`） |

### app.js の中の区切り
`/* ---------- 見出し ---------- */` の形。`grep -n '^/\* -----* 見出し' app.js` で行が分かる。主なもの（ほぼ上から順）：
- 時間帯・試作データ・保存・本番：通信・共通リンク・はじめての読み込み
- 記録の索引・尊重の印（`D().dnc`）・集まりの分担・区域の判定・建物のタグ・特別区域の目印
- 更新のお知らせ・新しい版があるか・確認の画面・下から出る画面
- 地図・地図の回転・向いている方角・確かめていない結びつき・一緒に回る人・地図をタグでしぼる
- 回る範囲を分ける・えんぴつ・地図から範囲を直す（札・範囲の中を押す→下の帯・中の家に輪：partFocus）・家・部屋の記録・記録のあと・家の削除の申請
- 再訪問のメモ・メモの端末どうしの同期・メモを外に残す・再訪問の受け持ち
- 集合住宅：建物の編集・部屋のまとめて削除・続けて入力・部屋の名前を直す・家を追加
- 区域の線引き・PDF のカード・マイマップから区域を取り込む・エクセルから区域と家を取り込む・家の場所を直す・特別区域
- 区域カード画面・申し込み・受け取り・今日の司会（`leadAny`・`leadOf`。フォルダごと・先の日の司会 `takeLeadFolder`、持ち主への知らせ `leadNoticeHtml`）・区域の返却・記録の少ない正式返却
- 留守宅カード・留守宅訪問のルール・返却後の留守宅カード・留守宅カードの地図
- おすすめ画面・再訪問を地図で見る・現在地の青い点・表示の設定・検証用のダミーデータ・QR コード
- 係の画面（スマホの承認と共通リンク・係の画面・CSV を読む・世代の割合・年齢データ・動作の速さ）
- 区域割り当ての記録（S-13）：表と印刷（`s13Rows`・`printS13`）・親番号でまとめる（`s13Group`。枝番の記録が全部同じなら1行、ちがえば枝番ごと・［ひらく］［たたむ］）・1区域の記録（`openS13Edit`。たたんだ親番号は枝番すべてをまとめて）
- 奉仕タイマー・今日の奉仕時間・日本の祝日・目標と計画・奉仕報告・毎日のひと言・カレンダー
- 再訪問の約束・ホームのおすすめ・今日やること・集まりの予定・人とグループ・引き継ぎを待つ家・再訪問の印の掃除
- 画面の切りかえ・ボタンの動き・2つ以上のタブを開いたとき

## サーバー（`gas/`・Apps Script）
| ファイル | 役割 |
|---|---|
| `Code.gs` | 本体（約4400行）：`doPost` の受け付け・読み込み（load）・同期（sync）・変更の記録・招待コード・人の追加など。いちばん先に入れる |
| `gaibu.gs` | 外の一覧の取り込みと集合住宅の一覧（`gb_*`） |
| `marks-in.gs` | 印の一覧のスプレッドシートからの取り込み（`mk_*`） |
| `s13-in.gs` | S-13（区域割り当ての記録）を外の表から取り込む（`s13_sync`） |
| `house-snap.gs` | 家と記録の「まとめた一覧」（はじめての読み込みを速く） |
| `issho.gs` | 一緒に回る人を QR・番号で渡す（`tg_issue`・`tg_take`。合いことばはキャッシュに10分だけ） |
| `memo.gs` | 再訪問メモの端末どうしの同期 |
| `landmarks.gs` | 地図の目印 |
| `meibo.gs` | 名簿から人とグループをまとめて更新（`user_bulk`） |
| `iken.gs` | こまったこと・提案（`iken_*`） |
| `s21.gs` | 奉仕報告を S21 に送る（`s21_*`） |
| `kuiki-maintenance.gs` | スプレッドシートの大きさの点検と整理・テストの記録を消す（`wipeTest_`） |
| `backup.gs` | 毎週の自動バックアップ |
| `pdf-backup.gs` | 紙の予備（S-12・S-13 の PDF）をドライブに保存 |
| `import.gs` | 家の一括削除・地図データから仮の家 |
| `gsi.gs` | 国土地理院の建築物から仮の家 |
| `plateau.gs` | PLATEAU の建物から仮の家・仮の印の種類を直す |
| `aza.gs` | 区域と字（あざ）の対応を調べる（年齢データ用） |
| `AgeAuto.gs` | 年齢データの自動取り込み（BODIK） |
| `sankouzu.gs` | 市町村の地番参考図の線（`tks`）と住所の位置（`tks_find`） |
| `sankouzu-build.gs` | 地番参考図（SHP）から線のデータを作る（メニュー） |
| `weather.gs` | 雨の日を知らせる（load・sync の返事に `wx`） |
| `appsscript.json` | Apps Script の設定 |

### サーバーの action（`Code.gs` の `doPost` から）
| action | 書いてある所 | だれが |
|---|---|---|
| `load`・`sync` | `Code.gs` | ログインした人 |
| `join_status`・`join_scan`・`join_hint`・`home_claim`・`home_code` | `Code.gs` | 登録の前後 |
| `user_set`・`user_add`・`user_link`・`user_yomi` | `Code.gs` | 区域係 |
| `user_bulk` | `meibo.gs` | 区域係 |
| `devices`・`device_decide`・`join_reset`・`reassign`・`geocode`・`ops*` | `Code.gs` | 区域係など |
| `gb_sync`・`gb_push` | `gaibu.gs` | 取り込みの鍵 |
| `gb_list`・`gb_link`・`gb_tmp_link`・`gb_pos`・`gb_edit`・`gb_same`・`gb_add`・`gb_del`・`gb_bk`・`gb_src_del`・`gb_key`・`gb_key_del`・`gb_near`・`gb_pull`・`gb_tag` | `gaibu.gs` | 区域係（`gb_near`・`gb_tmp_link`・`gb_pull` はだれでも） |
| `mk_sync` | `marks-in.gs` | 取り込みの鍵 |
| `mk_list`・`mk_src_del` | `marks-in.gs` | 区域係 |
| `s13_sync` | `s13-in.gs` | 取り込みの鍵 |
| `tg_issue`・`tg_take` | `issho.gs` | 区域の担当者・今日の司会（出す）／ログインした人（受け取る） |
| `memo_key`・`memo_sync` | `memo.gs` | ログインした人 |
| `tks`・`tks_find` | `sankouzu.gs` | ログインした人・区域係 |
| `lm_pull`・`lm_save`・`lm_del` | `landmarks.gs` | ログインした人・区域係 |
| `iken_*` | `iken.gs` | 決まりによる |
| `s21_*` | `s21.gs` | 奉仕時間を使う人・区域係 |
| `wipe_test` | `kuiki-maintenance.gs` | 区域係 |
| PDF の受け取り | `pdf-backup.gs`（`pdfBackupPost_`） | ロボット |

## データ・道具・自動実行
| 場所 | 中身 |
|---|---|
| `chiban/` | 地番の地図（法務省・AIGID・CC BY）。市町村コードのフォルダごと。作り方は `tools/chiban-build.py`・`tools/chiban-sources.txt` |
| `osm/buildings.json`・`osm/roads.json` | OpenStreetMap の建物・道（ODbL）。`tools/osm-buildings.py`・`tools/osm-roads.py` |
| `plateau/buildings.json` | PLATEAU の建物。`tools/plateau-buildings.py` |
| `douga/` | 使い方の動画（mp4・表紙） |
| `tools/douga-seisaku/` | 使い方の動画の作り方（撮影・声・組み立て） |
| `tools/douga-test.mjs` | 「ヘルプ」と動画の試験 |
| `vendor/` | 外の部品（Leaflet・JSZip・pdf.js・polygon-clipping・SheetJS・jsQR） |
| `tools/moj-chiban.py` | 法務省の地図 XML から地番の表を作る |
| `tools/sankouzu-build.py` | 地番参考図（SHP）から線のデータ（手元版） |
| `tools/kami-yobi.mjs` | 紙の予備（S-12・S-13 の PDF）を作るロボット |
| `tools/index-check.mjs` | この索引に載っていないファイルを出す |
| `.github/workflows/` | 自動実行：`gas-deploy.yml`（サーバーを入れる）・`chiban.yml`・`osm-buildings.yml`・`osm-roads.yml`・`plateau-buildings.yml`・`kami-yobi.yml` |
