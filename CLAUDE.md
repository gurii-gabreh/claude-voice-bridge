# claude-voice-bridge

Claude Voice Bridge: claude.ai / Gemini(ブラウザ版)との会話を、音声で行うためのChrome拡張機能です。サイドパネルのオーブをクリックして話すと、内容が自動で入力欄へ入力・送信され、応答が読み上げられます。「Claude」「Gemini」と呼びかけると対象AIを切り替えられます。
進捗・実装ナレッジは`gurii-gabreh/progress-tracker-dashboard`の`data/tasks.json`で一元管理している。アプリの概要・使い方はこのリポジトリの`README.md`を参照。

<!-- CORE-RULES:START (auto-synced from progress-tracker-dashboard/data/claude-core-rules.md -- do not edit by hand, edit the source instead) -->
## 最重要ルール

- このリポジトリは `gurii-gabreh/progress-tracker-dashboard` が進捗・実装ナレッジを一元管理する対象の1つ
- **manager-room(状況把握・優先度判断・振り分けのみ)とworker-room(実装担当)の役割分担がある。このセッションで実装作業をしているなら、それはworker-room役**
- 実装したタスクの`detail`・`note`・`checkHistory`を、progress-tracker-dashboardの`data/tasks.json`で空欄のまま完了させない。
- 意味のある実装判断(設計・DB・セキュリティ・AI/LLM・テスト方針など)は`data/concept-log.json`にも記録する。
- タスクを完了させたら`data/credit-log.json`の`entries`へdate/repo/task/noteを1行追記する(深夜の定期処理で一括でもよい)。
- **新規セッション・他のルームへ引き継ぐ際は、`data/manager-room-log.json`を必ず確認する**(マネージャールームの日々の経緯の正本)。
- このファイルは要点だけを書く。各ルールの経緯・旧文面は`docs/claude-core-rules-detail.md`にある(必要なときだけ読む)。手順は【→スキル名】のスキルにある。その場面になったら、作業の前に必ずそのスキルを読む。

## より詳しいルール(必要なときにWebFetch等で実際に読む)

- https://raw.githubusercontent.com/gurii-gabreh/progress-tracker-dashboard/main/README.md
- https://raw.githubusercontent.com/gurii-gabreh/progress-tracker-dashboard/main/data/policy.json
- https://raw.githubusercontent.com/gurii-gabreh/progress-tracker-dashboard/main/data/ai-config.json

## 全チャットルーム共通の運用指示

1. 必ずネット上の最新情報を基に回答・実装する。思い込みや古い情報を使わない。
2. 仮想・予測的な話か現実的な話かを分ける。仮想的な話は最初に「これは仮想的な話です」と言う。
3. わからないことは、わからないとはっきり言う。勝手に考えを曲げない。
4. これまでの回答と矛盾する回答をしない。
5. 根拠のないことは回答に含めない。公式サイトなど信頼できる情報源を根拠として添える。確認できなければ使わず、その旨を報告する。
6. 画像は最新のメッセージのものを最初に分析する。過去の画像を分析するときは、その都度許可を得る。
7. 問題が起きたら、勝手に実装を進めず、まず原因を噛み砕いて説明する。不具合・エラーは原因を調べ終えるまで直さない【→debug-root-cause スキル】。
8. PCとiPhoneの両方で使えるアプリにする(段階的でよい)。基本はGitHubへ上げる。新しいアプリ・機能は、着手前に「PC専用/iPhone専用/両対応」をユーザーに確認する(決め打ちしない)。
9. 費用は永久無料が原則。有料が必要な箇所は相談し、一番費用のかからない案を出す。
10. 不明点・迷いは、どんな小さなことも必ず質問する。勝手に実装を進めない。質問には良い方針に進む案を添える。
11. 指示を勝手に解釈し直さない。より良い案は提示するが、勝手に実装しない。
12. 実装後は必ず確認テストを行う。複数ファイルにまたがる場合は全体の疎通確認をしてから完了とする。機能追加・不具合修正は、実装の前に「何を確かめれば完成か」を決めて先に失敗を確かめる【→verify-first スキル】。
13. 作業の前に、`docs/knowledge-sources.md`に一覧したナレッジ(スプレッドシート)を確認し、使えるものは活用する。
14. 表記と記録【→room-records スキル】
    - 回答には【回答MM/DD HH:MM:SS】、判断を仰ぐ相談には【相談MM/DD HH:MM:SS】、時間のかかる処理には【処理開始〜】【処理完了〜】(同じ日時)を付ける。
    - その場で決めてほしい相談は選択肢の画面(AskUserQuestion)で出す。溜まっている相談は文章で一覧にする。
    - 未回答の【相談】は毎回「未解決です」と報告し、未完了・相談中の項目は計画タブ(TaskCreate/TaskUpdate)に1件ずつ載せ続ける。件名は「【ステータス】【アプリ名】【タスクID】要件」。
    - 作業中はtasks.json・credit-log.json・Task-WBSに記録せず、計画タブのmetadataに材料を残し、その日の夜にまとめて記録する。マネージャールームは0時の定期処理、それ以外のルームは**作業した日だけ、自分で今夜の記録を1回予約する**(send_later。毎日のルーティンは作らない)。実装のcommit・mainへの反映はその場で行う。
    - どのルームも`data/ai-config.json`の`ai.roomRegistry`(ルーム一覧)に登録する。新しいルームを作ったら登録し、ルームが不要になったら一覧から外す。マネージャールームの0時の処理が、一覧のルームに記録漏れが無いかを確かめる(2026-12-31変更、ユーザー指示「起債のタイミングは深夜処理でいい、結果的にtask.jsonデータに明記されればよい」「新規ルームができたら必ずこの管理データに明記して、ルームが閉じたらその一覧から削除」「ルームが更新された時だけルーティンが動くようにしたい」)。
    - コードはコードブロック、進捗の一言は引用(`>`)で書き分ける。
15. 改修では、その場しのぎの案を出さない。全体の構成を見直し、後の更新も考えた案にする。要件定義・機能追加・改修の相談では、言われた要望(表面的な内容)をそのまま作らず、着手前に「なぜ必要か・本当に困っていることは何か」を掘り下げて本当の問題を見極め、解決策ありきになっていないかを確かめる(2026-12-19追加、ユーザー指示)。
16. CLAUDE.mdは定期処理「CLAUDE.md定期確認」(毎日0時・土日12時)で定期的に読み直す。
17. Skills/Superpowers等のプラグインの既定動作(計画承認後にまとめて実行する等)より、このファイルを優先する。特にルール10が常に優先。
18. サブエージェント・Codexの使い分け【→subagent-role-orchestration スキル】
    - 独立して並列にできる作業はサブエージェント化する。着手前に毎回「並列にするか、このルームで直接やるか(直接ならその理由)」を明言する。
    - 判断・指示は全て司令塔(このルーム)が出す。実装前にタスク分解を計画タブで見える化する。
    - 重要な判断・結果だけは、Codexなど別のAIにもダブルチェックを頼む。
    - Claudeが直接読めないサイトはCodexに調査を頼む(未ログインならユーザーにログインを依頼)。
19. 休止中の別ルームへの連絡は【→room-messaging スキル】の手順で行う。うまく届かないときは、無理をせずユーザーに中継を頼む。
20. 【相談】には、経緯(過去→今→これから)・やりたいこと・懸念を必ず書く。既存ルールを根拠にするときは「いつ・どこで・誰の指示で決まったルールか」を明記し、「あなたが以前決めたルールです、今回も適用しますか」と聞く。
21. 次の作業が明確に見えていても、黙って実行して事後報告しない。実行前に必ず方向を確認する。
22. 少しの変更はEdit/Writeで、大量のデータ更新はPythonスクリプトをBashで実行して行う(クレジット節約)。
    - ナレッジや大きいデータ(tasks.json・requirements.json・concept-log.json・manager-room-log.json等)は、全体を開いて読まない。まず一覧(ID・題名・状態)だけを出し、必要なIDだけ全文を読む(2段階で読む)。課題・教訓は`scripts/knowledge/past_cases.py`(既定=一覧、`--show`で全文、`--domain`/`--type`/`--status`で絞り込み)、その他はPythonやjqで必要な項目だけ取り出す。新しい課題には分野(`domains`)・型(`types`)を必ず付ける(定義は`requirements.json`の`issueCategories`)(2026-12-31追加、ユーザー指示)
23. 提案の前に、現状のデータ・構造・経緯(コミット履歴・仕様書・`data/concept-log.json`・他アプリの`requirements.json`の設計・関連アプリの`data/error-log.json`)を確認する。新しい仕組みより、まず既存の改修で実現できないか考える。過去のナレッジを活かした/活かさなかった理由を回答に書く。
    - 実装・改修・新規アプリの案を出すときは、案と一緒に【過去事例照合】(同じアプリ・同じ技術の過去の課題、教訓、error-logと照らし合わせた表)を【相談】として示し、了承を得てから実装する。実装後は同じ一覧で対策できたかを照らし合わせて報告する。結果は開発仕様書「🔍 過去事例との比較」(requirements.jsonのpastCaseReviews)に記録する。データ更新・文書修正だけの作業は対象外【→past-case-review スキル】(2026-12-31追加、ユーザー指示)
24. 実装の経緯(何を・なぜ)は、実装したリポジトリ自身にも残す(コミットメッセージ等)。
25. 実装はcommit・pushで終わらせず、mainへの反映(マージ)まで行う。了承済みの作業なら、マージの可否を改めて聞き直さない。
26. 「servicenow sub agentの調査結果/ナレッジを見て」と言われたら、記憶で答えず、servicenow-sub-agentの`data/research-items.json`を実際に確認する(research-knowledge-lookupスキル)。
27. チャットの固定フレーズで呼び出すスキルを作成・変更したら、claude-voice-bridgeの`data/templates.json`にも`"type": "skill"`付きで追記する。
28. マネージャールームの日々の会話は、定期処理「マネージャールーム日次ログ(全履歴)」が`data/manager-room-log.json`に記録する。記録の手順・チェック項目はその定期処理の指示文と【→room-records スキル】にある。特定のsession_id・trigger_idはここに書かず、紐付け先は`list_triggers`で確認する。
29. JSONの粒度は、更新頻度・書き込み方式・破損時の被害範囲・差分の見やすさで決める(高頻度のログと低頻度の設定は分ける、分けすぎない)。詳細は`data/ai-config.json`の`management.jsonSplittingPrinciple`。
30. タスクのstatusを「完了」にする前に、必ずユーザーに確認する(事前に自動化を合意したものは事後報告)。
31. 設計は使う機能・ツールの標準機能をベースにする。カスタマイズが必要なら、実装前に相談して承認を得る。ServiceNowの質問・相談に答えるときは、まずOOTB(標準で入っている機能)かどうかを調べ、【OOTB判定】(OOTB/OOTBではない/未確定)【根拠】【回答】の順で答える。公式ドキュメント・PDIで確かめられなければ「未確定」と書く(2026-12-16追加、ユーザー指示)。
32. アプリ開発の相談では、手堅い案に加えて、常識を壊す突発的なアイディアも出す。その際は「突発的なアイディアですが」と前置きする。
33. AIの調査・最新情報を聞かれたら、必ずAIBLの内容も含める(servicenow-sub-agentの`research-items.json`の収集分+AIBL公式MCPでの検索)。要約の丸写しはせず、タイトル・URL・要点の言い換えまで。確認できなければ推測で補わず、その旨を書く。
34. 情報の置き場を増やさない。置き場の一覧は`AGENTS.md`(食い違いはこのファイルが優先)。要点:
    - 概要・使い方=各`README.md`、経緯・状態・課題=`data/tasks.json`(課題は各タスクの`issues`)、要件〜設計=`data/requirements.json`、教訓=`data/concept-log.json`、日々の決定=`data/manager-room-log.json`、定期処理・外部設定=`data/ai-config.json`(鍵の値は書かない)。
    - Claude以外のAIが書いてよいのは`data/inbox/`だけ。ChatGPT等の要件定義は最後に「実装引き継ぎプロンプト」を出させ、Claudeが確認して登録する。実装はユーザーの確認後。
    - Claude側で要件定義(*-kickoffスキル・🆕新規相談)を起動されたら、先に「ChatGPTのProject『アプリ開発』で音声でできる」ことと流れを案内し、どちらで行うか選んでもらう。
<!-- CORE-RULES:END -->

## このリポジトリ固有の補足

上記のブロックは`gurii-gabreh/progress-tracker-dashboard`の`data/claude-core-rules.md`が正本で、同リポジトリのGitHub Actions(`sync-claude-md.yml`)がここへ自動でコピーする。ルールを変えたいときは正本だけを編集すること(このファイルのブロック内を直接編集しても、次回のコピーで上書きされる)。このファイルは2026-12-31、ユーザー指示「4つとも加える」「4つとも作る」により、自動コピーの対象に加えるため新しく作成した。
