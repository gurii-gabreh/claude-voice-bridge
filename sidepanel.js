// Claude Voice Bridge — side panel script
// マイクの音声認識・応答の読み上げはここで行い、実際のページ操作(入力欄への
// 流し込み・送信・応答テキストの取得)はcontent.js側へメッセージで依頼する。
//
// v0.6.0: claude.ai / Gemini の2サイト対応。「Claude」「Gemini」と呼びかけると
// 対象AIが切り替わり、そのまま会話モードへ入る(キーワード待ち受け→会話の2フェーズ)。

(function () {
  "use strict";

  const radarCanvas = document.getElementById("radar");
  const radarCtx = radarCanvas.getContext("2d");
  const telemetryTL = document.getElementById("telemetry-tl");
  const telemetryBL = document.getElementById("telemetry-bl");
  const statusEl = document.getElementById("status");
  const stateTagEl = document.getElementById("state-tag");
  const logEl = document.getElementById("log");
  const selInput = document.getElementById("sel-input");
  const selSend = document.getElementById("sel-send");
  const selMessage = document.getElementById("sel-message");
  const phraseEditorEl = document.getElementById("phrase-editor");
  const phraseSaveBtn = document.getElementById("phrase-save");
  const micPermissionBtn = document.getElementById("mic-permission-btn");
  const modeClaudeBtn = document.getElementById("mode-claude-btn");
  const modeGeminiBtn = document.getElementById("mode-gemini-btn");
  const extractRoomBtn = document.getElementById("extract-room-btn");
  const syncGithubBtn = document.getElementById("sync-github-btn");
  const loadTrackerJsonBtn = document.getElementById("load-tracker-json-btn");
  const panelTabVoiceBtn = document.getElementById("panel-tab-voice");
  const panelTabListBtn = document.getElementById("panel-tab-list");
  const panelTabDesignBtn = document.getElementById("panel-tab-design");
  const panelTabPromptBtn = document.getElementById("panel-tab-prompt");
  const voiceModePanelEl = document.getElementById("voice-mode-panel");
  const listModePanelEl = document.getElementById("list-mode-panel");
  const designModePanelEl = document.getElementById("design-mode-panel");
  const promptModePanelEl = document.getElementById("prompt-mode-panel");
  const actionRowEl = document.getElementById("action-row-wrap");
  const rateSliderEl = document.getElementById("rate-slider");
  const rateValueEl = document.getElementById("rate-value");
  const voiceSelectEl = document.getElementById("voice-select");
  const infoModalBtn = document.getElementById("info-modal-btn");
  const infoModalOverlayEl = document.getElementById("info-modal-overlay");
  const infoModalCloseBtn = document.getElementById("info-modal-close");
  const topTabCommandsBtn = document.getElementById("top-tab-commands");
  const topViewCommandsEl = document.getElementById("top-view-commands");
  const topTabInfoBtn = document.getElementById("top-tab-info");
  const topTabJournalBtn = document.getElementById("top-tab-journal");
  const topViewInfoEl = document.getElementById("top-view-info");
  const topViewJournalEl = document.getElementById("top-view-journal");

  micPermissionBtn.addEventListener("click", () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("permission.html") });
  });

  // ---- 使用方法・JSON管理方法モーダル ----
  // 2026-09-27追加、ユーザー指示「サイドアプリの管理方法は、右上にボタンを作り
  // それをクリックしたらモーダルを出し、そこに今の折りたたみ仕様を表示させる
  // ようにしろ」。純粋な読み物系(❓使用方法・📦タスク一覧のJSON管理方法)のみ対象。
  function openInfoModal() {
    infoModalOverlayEl.classList.add("open");
  }
  function closeInfoModal() {
    infoModalOverlayEl.classList.remove("open");
  }
  infoModalBtn.addEventListener("click", openInfoModal);
  infoModalCloseBtn.addEventListener("click", closeInfoModal);
  infoModalOverlayEl.addEventListener("click", (e) => {
    if (e.target === infoModalOverlayEl) closeInfoModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && infoModalOverlayEl.classList.contains("open")) closeInfoModal();
  });

  // ---- 対象AI(claude / gemini)のモード管理 ----
  const SITE_ORIGINS = { claude: "https://claude.ai/", gemini: "https://gemini.google.com/" };
  const SITE_LABELS = { claude: "claude.ai", gemini: "Gemini" };
  const MODE_COLORS = { claude: "217, 119, 87", gemini: "138, 180, 248" };
  // キーワード待ち受け中に拾う語(誤検出を避けるため日英どちらでも判定できるようにしてある)
  const KEYWORD_PATTERNS = {
    claude: [/クロード/, /claude/i],
    gemini: [/ジェミナイ/, /ジェミニ/, /gemini/i],
  };

  let mode = "claude";

  function detectKeywordMode(transcript) {
    for (const key of Object.keys(KEYWORD_PATTERNS)) {
      if (KEYWORD_PATTERNS[key].some((re) => re.test(transcript))) return key;
    }
    return null;
  }

  function updateModeUI() {
    modeClaudeBtn.classList.toggle("active", mode === "claude");
    modeGeminiBtn.classList.toggle("active", mode === "gemini");
  }

  function setMode(newMode) {
    if (newMode !== "claude" && newMode !== "gemini") return;
    mode = newMode;
    updateModeUI();
    chrome.storage.local.set({ cvb_mode: mode });
  }

  modeClaudeBtn.addEventListener("click", () => setMode("claude"));
  modeGeminiBtn.addEventListener("click", () => setMode("gemini"));

  // ---- パネル切り替え(ボイスモード / 一覧モード / 基本設計モード) ----
  // 2026-09-13追加、ユーザー指示「ボイスモードと一覧モードは、上部タブにより
  // 切り替えられるようにしろ」。2026-09-27追加、Knowledge-Dashboard版に続く
  // claude-voice-bridge自身の「📐 基本設計」タブを3つ目のモードとして追加。
  function setPanelMode(panel) {
    // 2026-11-21: タスク抽出(一覧)は非表示にしたため、一覧が指定されたらボイスへ切り替える
    // (以前の起動時に「一覧」を最後に開いていた場合の保存値にも対応)。
    if (panel === "list") panel = "voice";
    const isVoice = panel === "voice";
    const isList = panel === "list";
    const isDesign = panel === "design";
    const isPrompt = panel === "prompt";
    panelTabVoiceBtn.classList.toggle("active", isVoice);
    panelTabListBtn.classList.toggle("active", isList);
    panelTabDesignBtn.classList.toggle("active", isDesign);
    panelTabPromptBtn.classList.toggle("active", isPrompt);
    voiceModePanelEl.style.display = isVoice ? "flex" : "none";
    listModePanelEl.style.display = isList ? "flex" : "none";
    designModePanelEl.style.display = isDesign ? "flex" : "none";
    promptModePanelEl.style.display = isPrompt ? "flex" : "none";
    // 2026-09-27変更、ユーザー指示「タスク更新ボタンは処理ログの上に表示にして」:
    // #action-rowを#list-mode-panelの外(処理ログより上の共通領域)へ移したため、
    // 表示/非表示はここで一覧モードかどうかに応じて切り替える。カード枠(#action-row-wrap)
    // ごと切り替えるため、中の#action-rowはCSS側で常時flexのままにしてある。
    // 基本設計・プロンプト生成モードは抽出/同期/読込のいずれとも無関係のため、一覧モードの時だけ表示。
    // 2026-11-21: タスク抽出のボタン列は常に非表示(処理は残す)。
    actionRowEl.style.display = "none";
    chrome.storage.local.set({ cvb_panel_mode: panel });
  }
  panelTabVoiceBtn.addEventListener("click", () => setPanelMode("voice"));
  panelTabListBtn.addEventListener("click", () => setPanelMode("list"));
  panelTabDesignBtn.addEventListener("click", () => setPanelMode("design"));
  panelTabPromptBtn.addEventListener("click", () => setPanelMode("prompt"));

  // ---- 最上位タブ(AI開発情報一覧 / ジャーナル面談) ----
  // 2026-09-27追加(CVB-002)、ユーザー指示「一番上にタブを作り、AI開発情報一覧と
  // ジャーナル面談で分ける構成にしたい」。上のsetPanelMode()(一覧/ボイス/基本設計)は
  // 「AI開発情報一覧」タブの中の、もう1階層下のタブとしてそのまま残る。
  // 2026-11-21変更: 「⌨️ コマンド一覧」(commands)を左端に追加し、3タブ構成にした。
  function setTopTab(tab) {
    const isCommands = tab === "commands";
    const isInfo = tab === "info";
    const isJournal = tab === "journal";
    topTabCommandsBtn.classList.toggle("active", isCommands);
    topTabInfoBtn.classList.toggle("active", isInfo);
    topTabJournalBtn.classList.toggle("active", isJournal);
    topViewCommandsEl.style.display = isCommands ? "flex" : "none";
    topViewInfoEl.style.display = isInfo ? "flex" : "none";
    topViewJournalEl.style.display = isJournal ? "flex" : "none";
    chrome.storage.local.set({ cvb_top_tab: tab });
  }
  topTabCommandsBtn.addEventListener("click", () => setTopTab("commands"));
  topTabInfoBtn.addEventListener("click", () => setTopTab("info"));
  topTabJournalBtn.addEventListener("click", () => setTopTab("journal"));

  // ---- claude-voice-bridge専用のGAS中継(gas/README.md参照) ----
  // GitHubのdata/tracker.json・data/knowledge-log.jsonへの書き込みを担う。
  // study-appのGAS_URLとは別の、この拡張機能専用のGASプロジェクトのURLを設定する。
  // 2026-09-13追加、ユーザー指示。
  const CVB_GAS_URL = 'https://script.google.com/macros/s/AKfycbwo94DdC2eg0LFpfISBtca7gfZt0CuUnI4fb7apfxE2mP256AAD39S_6NxyzGrL6ps/exec'; // 2026-09-18デプロイ

  // 「🔍 ルームタスク一覧を抽出」ボタン1回分の抽出結果を、data/knowledge-log.jsonへ
  // 1件だけ追記する(要約せず全文。「次同じようなことや開発に活かしたい、無駄な
  // 確認や実績としてナレッジ化しておきたい」というユーザー指示)。CVB_GAS_URLが
  // 未設定の間は何もしない。音声応答(Voiceモード)・常時監視からは呼ばない
  // (ユーザー指示「Voiceモードは今まで通りに」「音声は除外してよい」)。
  async function syncKnowledgeToGithub(text, source) {
    if (!CVB_GAS_URL) return;
    const entry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      ts: Date.now(),
      room: source,
      text,
    };
    try {
      const res = await fetch(CVB_GAS_URL, {
        method: "POST",
        body: JSON.stringify({ action: "saveKnowledge", entry }),
      });
      const json = await res.json();
      if (json.status !== "ok") console.warn("[cvb-panel] ナレッジのGitHub同期エラー:", json.message);
    } catch (e) {
      console.warn("[cvb-panel] ナレッジのGitHub同期エラー(通信失敗):", e);
    }
  }

  // ---- ルームタスク監査(room-task-auditスキル、AI直接確認方式) ----
  // 2026-09-13大幅改修: 【相談NNN】等のマーカー正規表現スキャンは完全廃止した
  // (ユーザー指摘: AI側がタグを付け忘れるため信頼できない)。代わりに、ボタンを
  // 押すとチャット入力欄へ固定フレーズを送信し、AI自身にこのルームを直接読み返させて
  // 未解決の相談・未完了作業を判定させる。
  // これは通常の会話ターンとして送受信される(音声モードと同じ送信の仕組みを
  // 流用するだけで、別料金のAPIは呼ばない。通常のClaude Code利用量として消費される)。
  //
  // 2026-09-13追記(不具合修正): 当初は"/room-task-audit"(先頭が"/")を送信していたが、
  // claude.ai/codeの入力欄は先頭が"/"だとClaude Code側の組み込みスラッシュコマンド/
  // スキル選択ポップアップ(候補一覧のドロップダウン)を開く仕様になっており、
  // execCommand("insertText")で流し込んだ直後にこのポップアップが開いてしまい、
  // 送信ボタンクリックやEnterキーがポップアップの選択操作に奪われて実際には
  // メッセージが送信されない(抽出ボタンを押しても応答が来ず固まる)不具合があった。
  // そのため先頭に"/"を置かない、スキル名を平文で明示する言い回しに変更した
  // (Skillツールは「ユーザーが名前を明示した場合」もスラッシュ無しの呼び出しとして
  // 有効なため、この言い回しでも同じスキルが呼び出される)。
  // 2026-09-13追記: ルーム上でこの自動送信メッセージだと一目で分かるよう、
  // 先頭に固定マーカー「【ルームタスク抽出】」を付ける(ユーザー指示)。
  const AUDIT_TRIGGER_TEXT = "【ルームタスク抽出】room-task-auditスキルを呼び出して実行してください。";
  let pendingAuditRequest = false;

  // room-task-auditスキルの出力([ROOM-TASK-AUDIT-START]...[ROOM-TASK-AUDIT-END])を
  // パースする。フォーマットが想定と違えばnullを返す(スキルが呼ばれなかった、
  // 応答が途中で切れた等)。
  // 2026-10-17追加: 引用フィールドの前後に残る引用符(直線"・曲線""・シングル'/''
  // いずれか)を取り除く。区切り自体はもう引用符に依存していないため、ここでの
  // 除去に失敗しても項目の分割には影響しない(表示上の見た目だけの問題になる)。
  function stripQuotes(s) {
    return (s || "").trim().replace(/^["'“‘]+|["'”’]+$/g, "");
  }

  function parseAuditResponse(text) {
    const block = (text || "").match(/\[ROOM-TASK-AUDIT-START\]([\s\S]*?)\[ROOM-TASK-AUDIT-END\]/);
    if (!block) return null;
    const body = block[1].trim();
    if (!body || body.includes("未解決の項目はありません")) return [];
    // 2026-09-19修正: 以前はbody.split(/\r?\n/)で行ごとに区切ってから各行に1回だけ
    // マッチさせていたが、ページ上のMarkdown番号付きリストをtextContentで抽出すると
    // <li>要素間に必ずしも改行文字が入らず、複数件が1行に連結されてしまうことがあり、
    // その場合match()(gフラグ無し)は最初の1件しか拾えず「4件あるのに1件しか
    // 出ない」不具合が起きていた。改行の有無に依存しないよう、本文全体に対して
    // グローバル検索で全件抽出する方式に変更。
    // 2026-09-27追加、ユーザー指示: manager-room上では複数アプリの話がランダムに
    // 出てくるため、各項目がどのリポジトリの話かをroom-task-auditが「リポジトリ」
    // フィールドとして付与する(room-task-audit SKILL.md参照)。旧形式(このフィールドが
    // 無い監査結果)との後方互換のため、このグループ自体は任意(?:...)?にしている。
    // 2026-09-29追加、ユーザー指摘「ステータスはユーザーが対応中なのかAIが対応中なのか
    // わかりやすくして」: 「担当」フィールド(ユーザー/AI)を追加(room-task-audit
    // SKILL.md参照)。旧形式(このフィールドが無い監査結果)との後方互換のため任意(?:...)?。
    // 2026-10-17修正(不具合対応): 以前は引用フィールドを"(.*?)"という直線二重引用符
    // 固定のパターンで区切っていたが、claude.aiのMarkdown描画がタイポグラフィ変換で
    // 直線引用符(")を曲線引用符("")へ置き換えることがあり、その場合このリテラルが
    // 一致せず、内容側の遅延マッチ(.+?)が次の項目以降まで際限なく伸び続けて
    // 複数項目が1項目に併合される不具合が実機で発生した(ユーザー報告、サイドパネルの
    // タスク一覧で複数項目のはずが1行にまとまって見える)。引用文字の種類に依存しない
    // よう、区切りを直線引用符ではなく次の「|」(不確実の前)に変更し、前後の引用符
    // (直線・曲線・シングル問わず)は抽出後にstripQuotes()で取り除く。
    const itemRe = /種別:\s*(相談|未完了作業)\s*\|\s*(?:担当:\s*(ユーザー|AI)\s*\|\s*)?(?:リポジトリ:\s*(.+?)\s*\|\s*)?内容:\s*(.+?)\s*\|\s*引用:\s*(.+?)\s*\|\s*不確実:\s*(はい|いいえ)/g;
    const items = [];
    let m;
    while ((m = itemRe.exec(body)) !== null) {
      const summary = m[4].trim();
      // 2026-09-25追加、ユーザー指示: タスクIDの実体を【タスクID:回答MM/DD HH:MM:SS-N】
      // という書式に変更(以前は表示順の連番のみだったが、監査のたびに振り直される
      // ため、ページ内検索用のキーとしては監査結果自身の回答タイムスタンプ+行番号を
      // 使う方式にした)。内容(summary)の末尾に埋め込まれているこのマーカーを
      // ここで抜き出し、ページ内ジャンプ検索用のキーとして別途保持する。旧形式
      // (【タスクID:N】、数字のみ)しか含まれていない古い監査結果と後方互換を保つため、
      // 見つからない場合はnullのままにし、呼び出し側で表示順の連番にフォールバックする。
      const taskIdMatch = summary.match(/【タスクID:(.+?)】/);
      items.push({
        kind: m[1],
        // 担当が明記されていない旧形式は、相談=ユーザー、未完了作業=AI(従来の
        // 「作業中」表示と同じ意味)にフォールバックする。
        assignee: m[2] || (m[1] === "相談" ? "ユーザー" : "AI"),
        repo: m[3] ? m[3].trim() : null,
        summary,
        quote: stripQuotes(m[5]),
        uncertain: m[6] === "はい",
        taskIdMarker: taskIdMatch ? taskIdMatch[1] : null,
      });
    }
    return items;
  }

  // 2026-09-27変更、ユーザー指摘「次のボタンはユーザー側のタイミングで押すから
  // 確認しなくて良い。最初のボタンを押したら、次のボタンを出すだけでいい」への対応。
  // 経緯: 当初(2026-09-26)は抽出→同期→読込を自動で数珠つなぎにしていたが、AIの
  // 応答完了判定(README既知の制約、700ms無変化ヒューリスティック)が長い応答の
  // 途中で誤って完了と判定すると、まだ生成中の不完全な内容のまま同期・読込まで
  // 自動で進んでしまう不具合があった。そこで一旦「AIの応答が実際に届いてから次の
  // ボタンを表示する」方式にしたが、これも結局システム側が完了を判定しようとする
  // 点は変わらず、ユーザーからは「その判定(確認)自体が要らない。ボタンを押したら
  // 即座に次のボタンを出すだけでよく、実際にいつ押すかはユーザー自身が画面を見て
  // 判断する」との指摘を受けた。よって、各ボタンはクリックした瞬間に次のボタンへ
  // 切り替え、処理(AIへの問い合わせ/GitHub同期/GitHub読み込み)の完了を待たずに
  // 進める(fire-and-forget)。処理結果は処理ログにその都度反映されるのみとする。
  async function handleAuditResponse(text, source) {
    const items = parseAuditResponse(text);
    if (items === null) {
      setStatus("監査結果の解析に失敗しました(想定した形式で応答されませんでした)", "error");
      return;
    }
    window.TrackerStore.setItems(items, source);
    if (items.length > 0) {
      setStatus(`${SITE_LABELS[mode]}: 未解決の項目を${items.length}件検出しました`);
    } else {
      setStatus(`${SITE_LABELS[mode]}: 未解決の項目はありませんでした`);
    }
  }

  // 2026-09-27追加: 抽出→同期→読込の3ステップのうち、今どれを表示すべきかを切り替える。
  // 全て終わったら最初の抽出ボタンへ戻る(ユーザー指示「すべて終わったら最初の
  // 抽出ボタンを表示して」)。
  function showUpdateStep(step) {
    // 2026-09-27変更、ユーザー指摘「AIが回答作成中で抽出できなかったら、抽出だけ
    // するボタンを設けて」への対応。以前は同期・読込ステップの間、抽出ボタンを
    // 隠していたため、抽出がうまくいかなかった(例: 送信は成功したがAIが別の
    // 回答作成中だった等)ことに気づいても、その場で再抽出できなかった。
    // 「🔍 タスク一覧を抽出」は常に表示し、いつでも押し直せるようにする(押すと
    // 同期・読込ボタンは一旦隠れ、同期ステップから仕切り直しになる)。
    extractRoomBtn.hidden = false;
    syncGithubBtn.hidden = step !== "sync";
    loadTrackerJsonBtn.hidden = step !== "load";
  }

  // 「🔍 ルームタスク一覧を抽出」ボタン: 2つの処理を行う。
  // (1) 生の内容(要約せず全文)をRoomLogStore・ナレッジログへ記録(従来通り、
  //     「実際にやり取りした内容をナレッジとして残したい」というユーザー指示のため)。
  // (2) room-task-auditスキルをこのルーム上で起動し、AI自身に未解決項目を判定させる
  //     (新方式。結果はcvb-response-ready経由で非同期に届く)。
  extractRoomBtn.addEventListener("click", async () => {
    const tabId = await getActiveTabId();
    if (!tabId) {
      setStatus(`${SITE_LABELS[mode]}のタブを開いて、アクティブにしてください`, "error");
      return;
    }

    // 2026-09-27変更、ユーザー指示: AIの応答完了を待たず、押した時点で次のボタンへ
    // 切り替える。「タスクの回答が来たらボタンを押してください」という注意文言で、
    // いつ押すべきかはユーザー自身の判断に委ねる。
    showUpdateStep("sync");
    setStatus(`${SITE_LABELS[mode]}: ルームを確認中です。タスクの回答が来たら「☁️ タスク一覧→JSONへ同期」を押してください`);

    // (1) 生ログ・ナレッジ化(失敗しても致命的ではないので、失敗時はwarnのみ)
    try {
      const res = await chrome.tabs.sendMessage(tabId, { type: "cvb-extract-room-text" });
      if (res && res.ok && res.text) {
        const source = { mode, title: res.title || "", url: res.url || "" };
        window.RoomLogStore.append({ text: res.text, source: "manual-extract", mode });
        syncKnowledgeToGithub(res.text, source);
      }
    } catch (e) {
      console.warn("[cvb-panel] 生ログ抽出に失敗:", e);
    }

    // (2) AIへ直接確認を依頼
    pendingAuditRequest = true;
    try {
      const res = await chrome.tabs.sendMessage(tabId, { type: "cvb-send-text", text: AUDIT_TRIGGER_TEXT });
      if (!res || !res.ok) {
        // 送信そのものが失敗した場合(応答待ちのヒューリスティックとは別の、
        // その場で分かる確実な失敗)のみ、最初のボタンへ戻す。
        pendingAuditRequest = false;
        showUpdateStep("extract");
        if (res && res.reason === "busy") {
          // ボイスモードが会話中(応答待ち)の場合、監査を同時に送ると応答を取り違える
          // ため送信自体を見送っている(2026-09-13追加、content.jsのsendInFlightガード)。
          setStatus(`${SITE_LABELS[mode]}: ボイスモードが会話の応答待ち中のため、少し待ってから抽出し直してください`, "error");
        } else {
          setStatus("入力欄が見つかりませんでした。手動セレクタ設定を確認してください", "error");
        }
      }
      // res.ok===trueの場合、結果はcvb-response-ready(onMessageリスナー)で処理される
    } catch (e) {
      pendingAuditRequest = false;
      showUpdateStep("extract");
      setStatus(`${SITE_LABELS[mode]}のタブをリロードしてください(拡張機能更新後は毎回タブの再読み込みが必要です)`, "error");
    }
  });

  // ---- トラッカーのGitHub同期 ----
  // その時点のトラッカー全体をdata/tracker.json(claude-voice-bridgeリポジトリ)へ
  // 上書き保存する。自動同期はしない(常時監視で頻繁に更新されるたびcommitすると
  // 履歴が大量になるため)。2026-09-13追加、ユーザー指示。
  // 2026-09-27変更、ユーザー指示「次のボタンはユーザー側のタイミングで押すから
  // 確認しなくて良い。最初のボタンを押したら、次のボタンを出すだけでいい」
  // (「３番目のボタンも同様の表示でよい」で📥ボタンにも同じ方針を確認済み)。
  // 処理の成否に関わらず、クリックした時点で次のボタンへ切り替える。
  async function syncTrackerToGithub() {
    if (!CVB_GAS_URL) {
      setStatus("GitHub同期は未設定です(gas/README.mdの手順でデプロイしてください)", "error");
      return false;
    }
    setStatus("GitHubへ同期中です。完了したら「📥 JSONから一覧を読み込む」を押してください");
    try {
      const res = await fetch(CVB_GAS_URL, {
        method: "POST",
        body: JSON.stringify({ action: "saveTracker", tracker: window.TrackerStore.getData() }),
      });
      const json = await res.json();
      if (json.status === "ok") {
        setStatus("GitHubへ同期しました");
        return true;
      }
      setStatus(`GitHub同期エラー: ${json.message || "不明なエラー"}`, "error");
      return false;
    } catch (e) {
      setStatus("GitHub同期エラー(通信失敗)", "error");
      return false;
    }
  }
  syncGithubBtn.addEventListener("click", () => {
    showUpdateStep("load");
    syncTrackerToGithub();
  });

  // 「📥 JSONから一覧を読み込む」処理: 2026-09-13追加、ユーザー指示。
  // 経緯: ブラウザ側の自動抽出(ページのDOM構造を推測して応答を捕まえる仕組み)は
  // claude.ai/code側の表示変更に弱く、繰り返し誤抽出が発生していた。一方でAI
  // (Claude)がこのルームを直接確認してdata/tracker.json(claude-voice-bridge
  // リポジトリ)へ書き込む経路は確実に機能していたため、ブラウザの自動抽出とは
  // 独立に、GitHub上のdata/tracker.jsonを直接fetchして一覧に反映するだけの
  // 処理を追加した(読み取り専用・認証不要、publicリポジトリのraw contentを
  // 取得するだけ)。2026-09-26変更: ボタン単体は非表示にし、syncTrackerToGithubと
  // 同様にチェーンから呼べる関数として切り出した。
  const TRACKER_JSON_RAW_URL =
    "https://raw.githubusercontent.com/gurii-gabreh/claude-voice-bridge/main/data/tracker.json";
  // 2026-09-18追加、ユーザー指示「JSONから一覧を取得を押すと定例文も更新できるように。
  // 新規のスキルが追加された時に定例文に追加してほしい」。定例文の正本
  // (data/templates.json)も同じ処理で一緒に取得・反映する(操作を分けず1回で
  // 両方最新化できるようにするため)。
  const TEMPLATES_JSON_RAW_URL =
    "https://raw.githubusercontent.com/gurii-gabreh/claude-voice-bridge/main/data/templates.json";
  async function loadTrackerJsonAndTemplates() {
    setStatus("GitHub上のJSONを読み込み中…");
    let trackerCount = null;
    let templatesUpdated = false;
    try {
      const res = await fetch(`${TRACKER_JSON_RAW_URL}?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) {
        setStatus(`トラッカーJSONの取得に失敗しました(HTTP ${res.status})`, "error");
        return false;
      }
      let json = await res.json();
      let items = json.items || [];
      // 2026-09-26追加、2026-10-05強化: README既知の制約(「☁️ 同期」直後に「📥 読み込み」を
      // 行うと、raw.githubusercontent.com側への反映の遅れでごく稀に空として読み込まれる)への
      // 対策。当初は「2秒待って1回だけ再取得」だったが、手順通り各ステップの完了表示を
      // 待ってから進めても空になる事例が報告されたため、反映遅延がそれより長いケースが
      // あると判断し、2秒・4秒・6秒と間隔を空けながら最大3回まで再取得するよう強化した
      // (手動で「📥」を単独で押した場合も同じ経路を通るため安全)。
      if (items.length === 0) {
        const retryDelaysMs = [2000, 4000, 6000];
        for (let i = 0; i < retryDelaysMs.length && items.length === 0; i++) {
          setStatus(`GitHub上のJSONを読み込み中…(反映待ち、再試行${i + 1}/${retryDelaysMs.length})`);
          await new Promise((r) => setTimeout(r, retryDelaysMs[i]));
          const retryRes = await fetch(`${TRACKER_JSON_RAW_URL}?t=${Date.now()}`, { cache: "no-store" });
          if (retryRes.ok) {
            const retryJson = await retryRes.json();
            if ((retryJson.items || []).length > 0) {
              json = retryJson;
              items = retryJson.items;
            }
          }
        }
      }
      window.TrackerStore.loadFromGithubItems(items);
      trackerCount = items.filter((i) => (i.status || "active") !== "done").length;
    } catch (e) {
      console.log("[cvb-panel] トラッカーJSONの読み込みに失敗:", e);
      setStatus("トラッカーJSONの読み込みに失敗しました(通信エラー)", "error");
      return false;
    }
    try {
      const tRes = await fetch(`${TEMPLATES_JSON_RAW_URL}?t=${Date.now()}`, { cache: "no-store" });
      if (tRes.ok) {
        const tJson = await tRes.json();
        if (Array.isArray(tJson.templates) && tJson.templates.length) {
          // 2026-09-27変更: ボタン一覧の再描画はwidget-phrases.html/widget-skill-phrases.html
          // 側がchrome.storage.onChangedを監視して自分で行うため、ここではstorageへの
          // 保存とeditorの更新だけでよい。
          await chrome.storage.local.set({ cvb_templates: tJson.templates });
          phraseEditorEl.value = templatesToText(tJson.templates);
          templatesUpdated = true;
        }
      } else {
        console.log("[cvb-panel] 定例文JSONの取得に失敗:", tRes.status);
      }
    } catch (e) {
      // 定例文の更新はトラッカー読み込みの成否に影響しないので、失敗してもwarnのみ
      console.log("[cvb-panel] 定例文JSONの読み込みに失敗:", e);
    }
    setStatus(
      `GitHub上のJSONから読み込みました(未完了${trackerCount}件${templatesUpdated ? "、定例文も更新" : ""})。更新が完了しました`
    );
    return true;
  }
  // 2026-09-27変更、ユーザー指示「３番目のボタンも同様の表示でよい」: 読込の完了を
  // 待たず、クリックした時点で最初の抽出ボタンへ戻す(一連の更新はここで一周する)。
  // 2026-11-21追加: 定例文(data/templates.json)だけを読み込む。⌨️コマンド一覧タブのボタン用。
  // 処理内容はloadTrackerJsonAndTemplates()の定例文部分と同じ。
  const commandsStatusEl = document.getElementById("commands-status");
  async function loadTemplatesOnly() {
    commandsStatusEl.textContent = "読み込み中…";
    try {
      const tRes = await fetch(`${TEMPLATES_JSON_RAW_URL}?t=${Date.now()}`, { cache: "no-store" });
      if (!tRes.ok) { commandsStatusEl.textContent = `読み込みに失敗しました(HTTP ${tRes.status})`; return false; }
      const tJson = await tRes.json();
      if (!Array.isArray(tJson.templates) || !tJson.templates.length) { commandsStatusEl.textContent = "定例文が空でした(変更なし)"; return false; }
      await chrome.storage.local.set({ cvb_templates: tJson.templates });
      phraseEditorEl.value = templatesToText(tJson.templates);
      commandsStatusEl.textContent = `最新の定例文を読み込みました(${tJson.templates.length}件)`;
      return true;
    } catch (e) {
      console.log("[cvb-panel] 定例文JSONの読み込みに失敗:", e);
      commandsStatusEl.textContent = "読み込みに失敗しました(通信エラー)";
      return false;
    }
  }
  // 2026-11-21追加(CVB-004): Claude Codeの「計画」欄の件名を読み込み、ボタンとして並べる。
  // 読み込むたびに前回分を削除して丸ごと置き換える(ユーザー指示)。完了の項目は除く。
  const planButtonsEl = document.getElementById("plan-buttons");
  const planEmptyEl = document.getElementById("plan-empty");
  // 2026-11-22追加、ユーザー指示「ステータス順でまとめてから、タスクID順で」: 件名は
  // 「【ステータス】【アプリ名】【タスクID】要件」の書式(claude-core-rules.mdルール14の4)。
  // 1つ目の【】でステータス順にまとめ、同じステータス内は3つ目の【】のタスクID順
  // (接頭字のアルファベット順→番号順、【ID未採番】や書式外は最後)。同順位は元の並びを保つ。
  const PLAN_STATUS_ORDER = ["相談", "承認待ち", "あなたの作業", "あなたの確認", "確認待ち", "保留"];
  function parsePlanSubject(text) {
    const tags = (String(text || "").match(/【[^】]*】/g) || []).map((s) => s.slice(1, -1));
    const status = tags[0] || "";
    const st = PLAN_STATUS_ORDER.indexOf(status);
    const idm = /([A-Za-z]+)-(\d+)/.exec(tags[2] || "");
    return { statusRank: st === -1 ? PLAN_STATUS_ORDER.length : st, prefix: idm ? idm[1].toUpperCase() : null, num: idm ? Number(idm[2]) : 0 };
  }
  function sortPlanItems(list) {
    return list
      .map((it, i) => ({ it, i, k: parsePlanSubject(it.text) }))
      .sort((a, b) => {
        if (a.k.statusRank !== b.k.statusRank) return a.k.statusRank - b.k.statusRank;
        if (!a.k.prefix !== !b.k.prefix) return a.k.prefix ? -1 : 1;
        if (a.k.prefix && b.k.prefix && a.k.prefix !== b.k.prefix) return a.k.prefix < b.k.prefix ? -1 : 1;
        if (a.k.num !== b.k.num) return a.k.num - b.k.num;
        return a.i - b.i;
      })
      .map((x) => x.it);
  }
  function renderPlanItems(items) {
    planButtonsEl.innerHTML = "";
    // 完了の項目は除外する(ユーザー指示「完了は除外することできる?」)。状態の文字は
    // 「未完了」以外に「完了」「完了済み」等の可能性があるため、「完了」を含み「未完了」ではないものを除く。
    const isDone = (st) => /完了|completed/i.test(st || "") && !/未完了/.test(st || "");
    const list = sortPlanItems((items || []).filter((it) => !isDone(it.status)));
    planEmptyEl.style.display = list.length ? "none" : "block";
    if (!list.length && items) planEmptyEl.textContent = "未完了の計画はありません(または読み取れませんでした)。";
    list.forEach((it) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "phrase-btn";
      btn.textContent = it.text;
      btn.title = it.text;
      btn.addEventListener("click", async () => {
        const tabId = await getActiveTabId();
        if (!tabId) { commandsStatusEl.textContent = "Claudeのタブを開いて、アクティブにしてください"; return; }
        try {
          const res = await chrome.tabs.sendMessage(tabId, { type: "cvb-insert-text", text: it.text });
          if (!res || !res.ok) commandsStatusEl.textContent = "入力欄が見つかりませんでした";
        } catch (e) {
          commandsStatusEl.textContent = "ページとの通信に失敗しました(ページを再読み込みしてください)";
        }
      });
      planButtonsEl.appendChild(btn);
    });
  }
  async function loadPlanItems() {
    const tabId = await getActiveTabId();
    if (!tabId) return "Claudeのタブがアクティブでないため、計画は読み込めませんでした";
    try {
      const res = await chrome.tabs.sendMessage(tabId, { type: "cvb-extract-plan-items" });
      if (!res || !res.ok) return "計画の欄が見つかりませんでした(右の「計画」欄を開いてから押してください)";
      await chrome.storage.local.remove("cvb_plan_items");
      await chrome.storage.local.set({ cvb_plan_items: res.items });
      renderPlanItems(res.items);
      return `計画${planButtonsEl.children.length}件`;
    } catch (e) {
      return "ページとの通信に失敗しました(ページを再読み込みしてください)";
    }
  }
  // 2026-11-21追加、ユーザー選択「最後の状態を覚える」: ⌨️コマンド一覧タブ内の折りたたみ
  // (📋計画のタスク・📌定例文・🔧スキル呼び出し文言)の開閉状態を保存し、次回開いた時に復元する。
  (async () => {
    const blocks = Array.from(document.querySelectorAll("#top-view-commands details.collapsible-block"));
    let saved = {};
    try { saved = (await chrome.storage.local.get("cvb_commands_open")).cvb_commands_open || {}; } catch (e) {}
    blocks.forEach((d, i) => {
      const key = d.id || `block${i}`;
      if (key in saved) d.open = !!saved[key];
      d.addEventListener("toggle", () => {
        saved[key] = d.open;
        chrome.storage.local.set({ cvb_commands_open: saved }).catch(() => {});
      });
    });
  })();
  chrome.storage.local.get("cvb_plan_items").then((st) => { if (st && st.cvb_plan_items) renderPlanItems(st.cvb_plan_items); });
  // 2026-12-06追加、ユーザー指示「task.jsonから取得するボタンを分けて作って」: progress-tracker-dashboardの
  // data/tasks.json(正本)から未完了タスクを読み、アプリ(repo)ごとの折りたたみで並べる。押すと
  // 「【状態】【アプリ】【タスクID】件名」を入力欄へ挿入する(計画のタスクと同じ動き)。
  const PTD_TASKS_RAW_URL = "https://raw.githubusercontent.com/gurii-gabreh/progress-tracker-dashboard/main/data/tasks.json";
  const ptdTasksListEl = document.getElementById("ptd-tasks-list");
  const ptdTasksEmptyEl = document.getElementById("ptd-tasks-empty");
  function extractOpenTasks(json) {
    const out = [];
    const walk = (arr) => (arr || []).forEach((t) => {
      const st = String(t.status || "");
      if (t.id && !/^(完了|中止|スキップ)/.test(st)) {
        out.push({ id: t.id, repo: t.repo || "不明", status: st || "未設定", title: t.title || t.task || "" });
      }
      walk(t.subtasks);
    });
    walk(json && json.tasks);
    const key = (id) => { const m = /^([A-Za-z]+)-(\d+)/.exec(id); return m ? [m[1], Number(m[2])] : [id, 0]; };
    out.sort((a, b) => { const x = key(a.id), y = key(b.id); return x[0] === y[0] ? x[1] - y[1] : (x[0] < y[0] ? -1 : 1); });
    return out;
  }
  function renderPtdTasks(list) {
    ptdTasksListEl.innerHTML = "";
    ptdTasksEmptyEl.style.display = list && list.length ? "none" : "block";
    if (list && !list.length) ptdTasksEmptyEl.textContent = "未完了のタスクはありません。";
    const byRepo = {};
    (list || []).forEach((t) => { (byRepo[t.repo] = byRepo[t.repo] || []).push(t); });
    Object.keys(byRepo).sort().forEach((repo) => {
      const d = document.createElement("details");
      d.className = "collapsible-block";
      const sm = document.createElement("summary");
      sm.className = "collapsible-summary";
      sm.textContent = `${repo}(${byRepo[repo].length}件)`;
      const body = document.createElement("div");
      body.className = "collapsible-body";
      body.style.cssText = "display:flex;flex-direction:column;gap:6px;";
      byRepo[repo].forEach((t) => {
        const text = `【${t.status}】【${t.repo}】【${t.id}】${t.title}`;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "phrase-btn";
        btn.textContent = text;
        btn.title = text;
        btn.addEventListener("click", async () => {
          const tabId = await getActiveTabId();
          if (!tabId) { commandsStatusEl.textContent = "Claudeのタブを開いて、アクティブにしてください"; return; }
          try {
            const res = await chrome.tabs.sendMessage(tabId, { type: "cvb-insert-text", text });
            if (!res || !res.ok) commandsStatusEl.textContent = "入力欄が見つかりませんでした";
          } catch (e) {
            commandsStatusEl.textContent = "ページとの通信に失敗しました(ページを再読み込みしてください)";
          }
        });
        body.appendChild(btn);
      });
      d.appendChild(sm);
      d.appendChild(body);
      ptdTasksListEl.appendChild(d);
    });
  }
  async function loadPtdTasks() {
    commandsStatusEl.textContent = "tasks.jsonを読み込み中…";
    try {
      const res = await fetch(`${PTD_TASKS_RAW_URL}?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) { commandsStatusEl.textContent = `tasks.jsonの読み込みに失敗しました(HTTP ${res.status})`; return; }
      const list = extractOpenTasks(await res.json());
      await chrome.storage.local.set({ cvb_ptd_open_tasks: list });
      renderPtdTasks(list);
      document.getElementById("ptd-tasks-block").open = true;
      commandsStatusEl.textContent = `tasks.jsonの未完了を読み込みました(${list.length}件)`;
    } catch (e) {
      console.log("[cvb-panel] tasks.jsonの読み込みに失敗:", e);
      commandsStatusEl.textContent = "tasks.jsonの読み込みに失敗しました(通信エラー)";
    }
  }
  chrome.storage.local.get("cvb_ptd_open_tasks").then((st) => { if (st && st.cvb_ptd_open_tasks) renderPtdTasks(st.cvb_ptd_open_tasks); });
  document.getElementById("load-ptd-tasks-btn").addEventListener("click", loadPtdTasks);
  document.getElementById("load-templates-json-btn").addEventListener("click", async () => {
    const okT = await loadTemplatesOnly();
    const tMsg = commandsStatusEl.textContent;
    const pMsg = await loadPlanItems();
    commandsStatusEl.textContent = `${tMsg} / ${pMsg}`;
  });

  loadTrackerJsonBtn.addEventListener("click", () => {
    showUpdateStep("extract");
    loadTrackerJsonAndTemplates();
  });

  // テンプレートは { label, text } の配列。textは複数行の長文も可。
  // エディタ上では "---" だけの行で区切り、各ブロックの1行目をlabel、
  // 残りをtextとして扱う(長いテンプレートも「ごろっと」登録できるようにするため)。
  const DEFAULT_TEMPLATES = [
    { label: "役割・基本ルールを確認", text: "まずdata/claude-core-rules.mdを読んでから回答してください。" },
    { label: "仮想的な話であることを明示", text: "これは仮想的な話です。" },
    { label: "根拠を明示させる", text: "根拠となる情報を明示した上で回答してください。" },
    // 2026-09-18追加、ユーザー指示: room-task-auditスキルの起動フレーズを定例文にも
    // 登録する。「🔍 抽出」ボタンは自動送信するが、こちらは入力欄に入れるだけで
    // 送信はしない(定例文ボタン共通の仕様。文言を確認・編集してから自分で送りたい場合用)。
    // AUDIT_TRIGGER_TEXTと同じ文言にすること(値を変えたら両方直す)。
    { label: "ルームタスク監査を呼び出す(送信はしない)", text: "【ルームタスク抽出】room-task-auditスキルを呼び出して実行してください。", type: "skill" },
  ];
  // 注意: 既にcvb_templates(ユーザーがカスタマイズ済みの定例文)がchrome.storage.localに
  // 保存されている場合、上記DEFAULT_TEMPLATESの追加分はそちらに上書きされ表示されない
  // (下の initTemplates 参照)。その場合は「定例文を編集」から手動で追記が必要。

  // ラベル行の末尾に " [skill]" が付いている場合、type: "skill"(別の折りたたみ
  // 「🔧 スキル呼び出し文言」に表示)として扱う(2026-09-19追加、ユーザー指示
  // 「スキルの文言については、別の折りたたみにしろ」)。手動編集(テキストエリア)
  // でもこのマーカーを付ければスキル側に振り分けられる。
  const SKILL_LABEL_SUFFIX = " [skill]";

  function parseTemplatesText(raw) {
    const lines = raw.split("\n");
    const blocks = [];
    let current = [];
    for (const line of lines) {
      if (line.trim() === "---") {
        blocks.push(current);
        current = [];
      } else {
        current.push(line);
      }
    }
    blocks.push(current);
    return blocks
      .map((blockLines) => blockLines.join("\n").trim())
      .filter(Boolean)
      .map((block) => {
        const blockLines = block.split("\n");
        let label = blockLines[0].trim();
        const text = blockLines.slice(1).join("\n").trim() || label;
        let type;
        if (label.endsWith(SKILL_LABEL_SUFFIX)) {
          label = label.slice(0, -SKILL_LABEL_SUFFIX.length).trim();
          type = "skill";
        }
        return type ? { label, text, type } : { label, text };
      });
  }

  function templatesToText(templates) {
    return templates
      .map((t) => `${t.label}${t.type === "skill" ? SKILL_LABEL_SUFFIX : ""}\n${t.text}`)
      .join("\n---\n");
  }

  // ---- 状態管理 ----
  // active: オーブが起動中(true)か停止中(false)か
  // phase: "keyword"(キーワード待ち受け中) | "conversation"(本格的な聞き取り中)
  let active = false;
  let phase = "keyword";
  let recognizing = false;
  let recognition = null;
  let restartTimer = null;
  const RESTART_DELAY_MS = 350;

  // 音声認識の再開は必ずこの関数経由にする。エラー直後に間を置かずrecognition.start()を
  // 呼ぶと、ブラウザがマイクを解放し切る前の再開衝突で即座に"aborted"エラーとなり、
  // 再開→即エラー→再開…の無限ループになる不具合があったため、必ず一定時間空ける。
  function scheduleRestart(fn, delayMs) {
    if (restartTimer) clearTimeout(restartTimer);
    restartTimer = setTimeout(() => {
      restartTimer = null;
      if (active) fn();
    }, delayMs != null ? delayMs : RESTART_DELAY_MS);
  }

  // ---- HUD風ビジュアル(近未来のトラッキングHUD演出。見た目のみで機能には影響しない) ----
  const STATE_COLORS = {
    idle: "111, 147, 168",
    listening: "46, 204, 113",
    speaking: "41, 121, 255",
    keyword: "41, 230, 255",
    error: "231, 76, 60",
  };
  let visualState = "idle";

  // テレメトリー表示用(SYSTEM/MODEL/VOICE/SESSION/TOKENS/EST. COST/FPSおよび
  // LAT/LON/ALT/HDG)は、参考にした演出動画の雰囲気に寄せた**装飾目的のダミー表示**。
  // LAT/LON/ALT/HDGは実際のGeolocationは一切使わず(manifest.jsonにgeolocation権限も
  // 無い)、時間に応じて緩やかに揺れるだけの架空の値。FPSのみ実際の描画フレームレート。
  // TOKENSは送受信したテキストの文字数からの粗い概算(目安表示)。
  const sessionStartMs = Date.now();
  let estTokens = 0;
  let fps = 0;
  let lastFrameTs = null;
  let telemetryTick = 0;

  function formatSession() {
    const s = Math.floor((Date.now() - sessionStartMs) / 1000);
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  }

  function currentVoiceLabel() {
    if (!selectedVoiceName) return "SYSTEM DEFAULT";
    return selectedVoiceName.length > 18 ? selectedVoiceName.slice(0, 18) + "…" : selectedVoiceName;
  }

  function updateTelemetry(t) {
    const pseudoLat = 35.0 + Math.sin(t / 9000) * 0.4;
    const pseudoLon = 139.0 + Math.cos(t / 11000) * 0.4;
    const pseudoAlt = 1200 + Math.sin(t / 5000) * 80;
    const pseudoHdg = (t / 50) % 360;
    telemetryTL.innerHTML =
      `SYSTEM: <b>ONLINE</b><br>` +
      `MODEL: <b>${mode.toUpperCase()}</b><br>` +
      `VOICE: <b>${currentVoiceLabel()}</b><br>` +
      `SESSION: <b>${formatSession()}</b><br>` +
      `TOKENS: <b>~${estTokens}</b><br>` +
      `EST. COST: <b>$0.00</b><br>` +
      `FPS: <b>${fps.toFixed(0)}</b>`;
    telemetryBL.innerHTML =
      `LAT: <b>${pseudoLat.toFixed(4)}</b><br>` +
      `LON: <b>${pseudoLon.toFixed(4)}</b><br>` +
      `ALT: <b>${pseudoAlt.toFixed(0)}m</b><br>` +
      `HDG: <b>${pseudoHdg.toFixed(0)}°</b>`;
  }

  function drawRadar(t) {
    if (lastFrameTs != null) {
      const dt = t - lastFrameTs;
      if (dt > 0) fps = fps * 0.9 + (1000 / dt) * 0.1;
    }
    lastFrameTs = t;

    const w = radarCanvas.width;
    const h = radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const glowActive = visualState === "listening" || visualState === "speaking";
    const color = STATE_COLORS[visualState] || STATE_COLORS.idle;
    const modeColor = MODE_COLORS[mode];
    const baseR = Math.min(w, h) / 2 - 10;

    radarCtx.clearRect(0, 0, w, h);

    // 最外周: 目盛り付きのダイヤルリング(モードカラーで着色し、今どちらのAIが
    // 対象かを視覚的にも示す)
    radarCtx.save();
    radarCtx.translate(cx, cy);
    radarCtx.strokeStyle = `rgba(${modeColor}, 0.5)`;
    radarCtx.lineWidth = 1;
    radarCtx.beginPath();
    radarCtx.arc(0, 0, baseR, 0, Math.PI * 2);
    radarCtx.stroke();
    const tickCount = 48;
    for (let i = 0; i < tickCount; i++) {
      const angle = (i / tickCount) * Math.PI * 2;
      const long = i % 4 === 0;
      const r0 = baseR - (long ? 8 : 4);
      radarCtx.strokeStyle = `rgba(${modeColor}, ${long ? 0.65 : 0.3})`;
      radarCtx.beginPath();
      radarCtx.moveTo(Math.cos(angle) * r0, Math.sin(angle) * baseR);
      radarCtx.lineTo(Math.cos(angle) * baseR, Math.sin(angle) * baseR);
      radarCtx.moveTo(Math.cos(angle) * r0, Math.sin(angle) * r0);
      radarCtx.lineTo(Math.cos(angle) * baseR, Math.sin(angle) * baseR);
      radarCtx.stroke();
    }
    radarCtx.restore();

    // 回転する破線リング(状態色)
    radarCtx.save();
    radarCtx.translate(cx, cy);
    radarCtx.rotate((t / (glowActive ? 4000 : 14000)) % (Math.PI * 2));
    radarCtx.strokeStyle = `rgba(${color}, 0.6)`;
    radarCtx.lineWidth = 1;
    radarCtx.setLineDash([4, 7]);
    radarCtx.beginPath();
    radarCtx.arc(0, 0, baseR * 0.85, 0, Math.PI * 2);
    radarCtx.stroke();
    radarCtx.restore();

    // 内側の固定リング
    radarCtx.setLineDash([]);
    radarCtx.strokeStyle = `rgba(${color}, 0.32)`;
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, baseR * 0.62, 0, Math.PI * 2);
    radarCtx.stroke();

    // レーダースイープ(会話モードでのみくっきり、待ち受け中は控えめ)
    const sweepSpeed = phase === "conversation" ? 1800 : 5000;
    const sweepAngle = (t / sweepSpeed) % (Math.PI * 2);
    radarCtx.save();
    radarCtx.beginPath();
    radarCtx.moveTo(cx, cy);
    radarCtx.arc(cx, cy, baseR * 0.85, sweepAngle - 0.5, sweepAngle);
    radarCtx.closePath();
    radarCtx.fillStyle = `rgba(${color}, 0.12)`;
    radarCtx.fill();
    radarCtx.restore();

    // 中心の発光コア(状態に応じて脈動)
    const pulse = glowActive ? (Math.sin(t / 220) + 1) / 2 : 0.14;
    const coreR = baseR * (0.2 + pulse * 0.13);
    const grad = radarCtx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 2.6);
    grad.addColorStop(0, `rgba(${color}, 0.9)`);
    grad.addColorStop(0.5, `rgba(${color}, 0.22)`);
    grad.addColorStop(1, `rgba(${color}, 0)`);
    radarCtx.fillStyle = grad;
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, coreR * 2.6, 0, Math.PI * 2);
    radarCtx.fill();

    // 周回する粒子(2層)
    [{ n: 8, r: 0.92, speed: 1300, size: 1.6 }, { n: 5, r: 0.5, speed: -2100, size: 1.2 }].forEach((layer) => {
      for (let i = 0; i < layer.n; i++) {
        const angle = (i / layer.n) * Math.PI * 2 + t / (glowActive ? layer.speed : layer.speed * 4);
        const r = baseR * layer.r;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        radarCtx.fillStyle = `rgba(${color}, ${0.4 + 0.35 * Math.sin(t / 300 + i)})`;
        radarCtx.beginPath();
        radarCtx.arc(x, y, layer.size, 0, Math.PI * 2);
        radarCtx.fill();
      }
    });

    telemetryTick++;
    if (telemetryTick % 6 === 0) updateTelemetry(t);

    requestAnimationFrame(drawRadar);
  }
  requestAnimationFrame(drawRadar);

  function setStatus(text, cls) {
    statusEl.textContent = text;
    stateTagEl.classList.remove("listening", "speaking", "error", "keyword");
    if (cls) stateTagEl.classList.add(cls);
    visualState = cls || "idle";
    stateTagEl.textContent = (cls || "idle").toUpperCase();
  }

  function addLog(role, text) {
    const item = document.createElement("div");
    item.className = `log-item ${role}`;
    const icon = role === "user" ? "🗣" : role === "gemini" ? "✨" : "🤖";
    item.textContent = `${icon} ${text}`;
    logEl.appendChild(item);
    logEl.scrollTop = logEl.scrollHeight;
  }

  async function getActiveTabId() {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    if (!tab || !tab.url || !tab.url.startsWith(SITE_ORIGINS[mode])) {
      return null;
    }
    return tab.id;
  }

  async function sendTextToPage(text) {
    const tabId = await getActiveTabId();
    console.log("[cvb-panel] sendTextToPage mode=", mode, "tabId=", tabId, "text=", text);
    if (!tabId) {
      setStatus(`${SITE_LABELS[mode]}のタブを開いて、アクティブにしてください`, "error");
      return false;
    }
    try {
      const res = await chrome.tabs.sendMessage(tabId, { type: "cvb-send-text", text });
      console.log("[cvb-panel] cvb-send-text の応答:", res);
      if (!res || !res.ok) {
        if (res && res.reason === "busy") {
          // 監査ボタン(一覧モード)とボイスモードの会話ターンが同時に走らないための
          // ガード(2026-09-13追加)。この状態はエラーではなく単なる一時待ちなので、
          // errorスタイルにはしない。
          setStatus("他の送信が応答待ち中のため少し待ってから再度お試しください", "listening");
        } else {
          setStatus("入力欄が見つかりませんでした。下の手動セレクタ設定を確認してください", "error");
        }
        return false;
      }
      return true;
    } catch (e) {
      console.log("[cvb-panel] cvb-send-text 送信失敗:", e);
      // "Could not establish connection..."は、拡張機能を更新/再読み込みした後に
      // 対象タブ自体をリロードしていない場合に必ず出る(content.jsが未注入のため)。
      setStatus(`${SITE_LABELS[mode]}のタブをリロード(F5)してください(拡張機能更新後は毎回タブの再読み込みが必要です)`, "error");
      return false;
    }
  }

  // ---- 相談・処理タスクの見逃し防止トラッカー ----
  // CLAUDE.mdルール14の【相談NNN】【処理開始NNN】【処理完了NNN】マーカーの検出・
  // 状態管理(データ)はtracker-store.js(TrackerStore)側に分離した。
  // 2026-09-27変更、ユーザー指示「タスク一覧のみを1つのウィジェットにしたい」:
  // 表示(表・絞り込み・クリックジャンプ・コピー・除外)はwidget-tasks.html
  // (widget-tasks.js)へ切り出し、サイドパネル本体からはiframeで呼び出すだけにした。
  // ここ(sidepanel.js)には、抽出トリガー(action-row)とGitHub同期・読み込みのみ残す。

  // 2026-09-27追加: ウィジェットiframe(タスク一覧・定例文・スキル呼び出し文言)は
  // 内容量に応じて高さが変わるため、各ウィジェット(widget-common.jsのreportHeightToParent)
  // からpostMessageで届く高さをそのままiframeへ反映する。
  window.addEventListener("message", (event) => {
    if (!event.data || event.data.type !== "cvb-widget-resize") return;
    const frames = document.querySelectorAll("iframe.widget-frame");
    for (const frame of frames) {
      if (frame.contentWindow === event.source) {
        frame.style.height = `${event.data.height}px`;
        break;
      }
    }
  });

  // content.jsからの「応答が準備できた」通知を待つ
  chrome.runtime.onMessage.addListener((msg) => {
    console.log("[cvb-panel] onMessage受信:", msg.type, msg);
    if (msg.type === "cvb-response-ready") {
      const responseText = msg.text || "(応答テキストを取得できませんでした)";
      if (pendingAuditRequest) {
        // room-task-auditスキルへの問い合わせの返信。通常のログ表示・読み上げは
        // せず、監査結果のパース・トラッカー更新だけを行う(2026-09-13追加)。
        pendingAuditRequest = false;
        handleAuditResponse(responseText, { mode, title: msg.title || "", url: msg.url || "" });
        return;
      }
      addLog(mode, responseText);
      // マーカーの有無に関わらず、捕捉できた発言は全文をJSONに逐次追記して残す
      // (2026-09-12、ユーザー指示「全て拾え」)。
      window.RoomLogStore.append({ text: responseText, source: "active", mode });
      estTokens += Math.round(responseText.length / 4);
      speak(responseText, () => {
        if (active) {
          phase = "keyword";
          scheduleRestart(enterKeywordWait);
        } else {
          setStatus("停止中(オーブをクリックして開始)");
        }
      });
    } else if (msg.type === "cvb-passive-message") {
      // 声で操作していない別タブ(workerルーム等)からの常時監視による通知。
      // ログ表示・読み上げはしないが、全文のJSON記録(RoomLogStore)には使う
      // (2026-09-12、ユーザー指示「マーカーの有無に関わらず全て拾え」)。
      // マーカー正規表現によるトラッカー検出は2026-09-13に廃止済み(room-task-audit
      // スキルへ一本化。このメッセージ自体はトラッカーには使わない)。
      window.RoomLogStore.append({ text: msg.text || "", source: "passive", title: msg.title || "", url: msg.url || "" });
    }
  });

  // ---- 読み上げ(速度・音声の選択に対応) ----
  let rate = 1.0;
  let voices = [];
  let selectedVoiceName; // undefined = 未初期化(初回起動時の自動選定トリガー), "" = システム標準

  function speak(text, onDone) {
    console.log("[cvb-panel] speak() text=", JSON.stringify(text), "rate=", rate, "voice=", selectedVoiceName);
    if (!text) {
      onDone && onDone();
      return;
    }
    setStatus("読み上げ中…", "speaking");
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "ja-JP";
    utter.rate = rate;
    if (selectedVoiceName) {
      const v = voices.find((v) => v.name === selectedVoiceName);
      if (v) utter.voice = v;
    }
    utter.onend = () => {
      console.log("[cvb-panel] speak() onend");
      onDone && onDone();
    };
    utter.onerror = (e) => {
      console.log("[cvb-panel] speak() onerror", e.error);
      onDone && onDone();
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  }

  function loadVoices() {
    voices = window.speechSynthesis.getVoices();
    populateVoiceSelect();
  }
  if ("speechSynthesis" in window) {
    window.speechSynthesis.onvoiceschanged = loadVoices;
    loadVoices();
  }

  function populateVoiceSelect() {
    if (!voices.length) return;
    voiceSelectEl.innerHTML = "";
    const defaultOpt = document.createElement("option");
    defaultOpt.value = "";
    defaultOpt.textContent = "システム標準";
    voiceSelectEl.appendChild(defaultOpt);
    voices.forEach((v) => {
      const opt = document.createElement("option");
      opt.value = v.name;
      const quality = /enhanced|natural|premium|neural/i.test(v.name) ? " ★高品質" : "";
      opt.textContent = `${v.name} (${v.lang})${quality}`;
      voiceSelectEl.appendChild(opt);
    });

    if (selectedVoiceName === undefined) {
      // 初回起動時のみ: 利用可能な範囲で高品質な日本語音声があれば初期選択にする
      const preferred =
        voices.find((v) => /^ja/i.test(v.lang) && /enhanced|natural|premium|neural/i.test(v.name)) ||
        voices.find((v) => /enhanced|natural|premium|neural/i.test(v.name));
      selectedVoiceName = preferred ? preferred.name : "";
      chrome.storage.local.set({ cvb_voice_name: selectedVoiceName });
    }
    voiceSelectEl.value = voices.some((v) => v.name === selectedVoiceName) ? selectedVoiceName : "";
  }

  voiceSelectEl.addEventListener("change", () => {
    selectedVoiceName = voiceSelectEl.value;
    chrome.storage.local.set({ cvb_voice_name: selectedVoiceName });
  });

  rateSliderEl.addEventListener("input", () => {
    rate = parseFloat(rateSliderEl.value);
    rateValueEl.textContent = rate.toFixed(1) + "x";
    chrome.storage.local.set({ cvb_rate: rate });
  });

  // ---- 音声認識: 共通ヘルパー ----
  function createRecognition() {
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor) {
      setStatus("このブラウザは音声認識に対応していません", "error");
      return null;
    }
    const r = new Ctor();
    r.lang = "ja-JP";
    r.continuous = false;
    r.interimResults = false;
    r.maxAlternatives = 1;
    return r;
  }

  function handlePermissionError() {
    active = false;
    setOrbActive(false);
    setStatus("マイクが許可されていません。下の「マイクの許可ページを開く」から許可してください", "error");
    micPermissionBtn.style.display = "block";
  }

  // ---- フェーズ1: キーワード待ち受け(軽量ループ) ----
  // 「Claude」「Gemini」のどちらかが聞こえるまで、短い認識セッションを繰り返す。
  function enterKeywordWait() {
    if (!active) return;
    phase = "keyword";
    setStatus("待ち受け中: 「Claude」または「Gemini」と話しかけてください", "keyword");
    listenForKeyword();
  }

  function listenForKeyword() {
    if (!active || phase !== "keyword") return;
    if (window.speechSynthesis.speaking) {
      // 読み上げ中にマイクが自分の声を拾わないよう待つ(フィードバックループ防止)
      scheduleRestart(listenForKeyword, 300);
      return;
    }
    recognition = createRecognition();
    if (!recognition) return;
    recognizing = true;
    micPermissionBtn.style.display = "none";

    let handled = false;

    recognition.onresult = (event) => {
      handled = true;
      const transcript = event.results[0][0].transcript;
      console.log("[cvb-panel] keyword onresult:", transcript);
      recognizing = false;
      const matched = detectKeywordMode(transcript);
      if (matched) {
        setMode(matched);
        addLog("user", transcript);
        enterConversation();
      } else if (active) {
        scheduleRestart(listenForKeyword);
      }
    };

    recognition.onerror = (event) => {
      console.log("[cvb-panel] keyword onerror:", event.error);
      recognizing = false;
      if (event.error === "no-speech" || event.error === "aborted") {
        handled = true;
        if (active && phase === "keyword") scheduleRestart(listenForKeyword);
        return;
      }
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        handled = true;
        handlePermissionError();
        return;
      }
      setStatus(`音声認識エラー: ${event.error}`, "error");
    };

    recognition.onend = () => {
      recognizing = false;
      if (!handled && active && phase === "keyword") {
        scheduleRestart(listenForKeyword);
      }
    };

    recognition.start();
  }

  // ---- フェーズ2: 通常の会話モード(実際に発話内容を聞き取って送信) ----
  function enterConversation() {
    if (!active) return;
    phase = "conversation";
    listenOnce();
  }

  function listenOnce() {
    if (!active || phase !== "conversation") return;
    if (window.speechSynthesis.speaking) {
      console.log("[cvb-panel] listenOnce: 読み上げ中のためスキップ");
      return; // フィードバックループ防止
    }
    recognition = createRecognition();
    if (!recognition) return;
    recognizing = true;
    micPermissionBtn.style.display = "none";
    setStatus("聞いています…", "listening");
    console.log("[cvb-panel] listenOnce: recognition.start()");

    // onresult/onerrorのどちらかで既に後続処理(再開 or 停止)を決めた場合はtrueにする。
    // falseのままonendを迎えたら「エラーも結果も無いまま終了」という想定外パターンなので、
    // 会話モード中なら明示的に再開する(でないとマイクが無言のまま止まって見える)。
    let handled = false;

    recognition.onresult = async (event) => {
      handled = true;
      const transcript = event.results[0][0].transcript;
      console.log("[cvb-panel] onresult:", transcript);
      recognizing = false;
      addLog("user", transcript);
      estTokens += Math.round(transcript.length / 4);
      setStatus("送信中…");
      const ok = await sendTextToPage(transcript);
      if (!ok && active) {
        scheduleRestart(listenOnce);
      }
      // ok === true の場合、応答はcvb-response-readyメッセージを待って処理する
      // (受信後、フェーズはkeyword待ち受けへ戻る。上のonMessageリスナー参照)
    };

    recognition.onerror = (event) => {
      console.log("[cvb-panel] onerror:", event.error);
      recognizing = false;
      if (event.error === "no-speech" || event.error === "aborted") {
        handled = true;
        if (active && phase === "conversation") scheduleRestart(listenOnce);
        return;
      }
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        handled = true;
        handlePermissionError();
        return;
      }
      // それ以外のエラーは一旦表示するが、handledはtrueにしない(onendでの
      // 再開判断に委ねる。会話モード中なら止まりきりにしない)
      setStatus(`音声認識エラー: ${event.error}`, "error");
    };

    recognition.onend = () => {
      console.log("[cvb-panel] onend recognizing=false active=", active, "phase=", phase, "handled=", handled);
      recognizing = false;
      if (!handled && active && phase === "conversation") {
        console.log("[cvb-panel] onend: 未処理のまま終了したため再開します");
        scheduleRestart(listenOnce);
      }
    };

    recognition.start();
  }

  // ---- オーブの起動/停止 ----
  function setOrbActive(isActive) {
    radarCanvas.setAttribute("aria-pressed", String(isActive));
  }

  function startAll() {
    active = true;
    setOrbActive(true);
    enterKeywordWait();
  }

  function stopAll() {
    active = false;
    setOrbActive(false);
    if (restartTimer) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
    if (recognition && recognizing) recognition.abort();
    window.speechSynthesis.cancel();
    setStatus("停止中(オーブをクリックして開始)");
  }

  function toggleOrb() {
    if (active) stopAll();
    else startAll();
  }

  radarCanvas.addEventListener("click", toggleOrb);
  radarCanvas.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleOrb();
    }
  });

  // ---- 手動セレクタ設定のUI配線 ----
  async function sendSelectorUpdate(key, value) {
    const tabId = await getActiveTabId();
    if (!tabId) return;
    chrome.tabs.sendMessage(tabId, { type: "cvb-set-selector", key, value }).catch(() => {});
  }

  selInput.addEventListener("change", () => sendSelectorUpdate("cvb_input_selector", selInput.value));
  selSend.addEventListener("change", () => sendSelectorUpdate("cvb_send_selector", selSend.value));
  selMessage.addEventListener("change", () => sendSelectorUpdate("cvb_message_selector", selMessage.value));

  async function loadExistingSelectors() {
    const tabId = await getActiveTabId();
    if (!tabId) return;
    try {
      const res = await chrome.tabs.sendMessage(tabId, { type: "cvb-get-selectors" });
      if (res) {
        selInput.value = res.input || "";
        selSend.value = res.send || "";
        selMessage.value = res.message || "";
      }
    } catch (e) {
      // 対象タブがまだ無い/読み込み中の場合は無視
    }
  }

  // ---- 定例文ボタン ----
  // 2026-09-27変更、ユーザー指示「スキル呼び出し文言と定例文も同じ様にウィジェット
  // 管理として」: ボタン一覧の描画・クリックでの入力欄への反映は
  // widget-phrases.html/widget-skill-phrases.html(widget-phrase-buttons.js)へ切り出した。
  // このページ(サイドパネル本体)はcvb_templatesの読み込み・編集(textarea)・保存
  // だけを担当する。保存時のchrome.storage.local.set()がchrome.storage.onChangedを
  // 発火させ、各ウィジェット側が自動的に再描画する。

  async function loadTemplates() {
    const stored = await chrome.storage.local.get("cvb_templates");
    const templates = stored.cvb_templates && stored.cvb_templates.length
      ? stored.cvb_templates
      : DEFAULT_TEMPLATES;
    phraseEditorEl.value = templatesToText(templates);
  }

  phraseSaveBtn.addEventListener("click", async () => {
    const templates = parseTemplatesText(phraseEditorEl.value);
    await chrome.storage.local.set({ cvb_templates: templates });
  });

  // ---- 初期化 ----
  async function init() {
    const stored = await chrome.storage.local.get([
      "cvb_mode", "cvb_rate", "cvb_voice_name", "cvb_panel_mode", "cvb_top_tab",
    ]);
    if (stored.cvb_mode === "claude" || stored.cvb_mode === "gemini") mode = stored.cvb_mode;
    updateModeUI();
    // 2026-09-27変更、ユーザー指示「defaultは一覧側を押している状態にして」:
    // 初回起動(cvb_panel_mode未設定)時のデフォルトをボイスから一覧へ変更。
    // 2026-09-27追加: 「📐 基本設計」モード追加に伴い、有効な3値のいずれかを
    // そのまま復元し、未設定・不正値の場合のみ一覧をデフォルトにする。
    const validModes = ["voice", "list", "design", "prompt"];
    setPanelMode(validModes.includes(stored.cvb_panel_mode) ? stored.cvb_panel_mode : "voice");
    // 2026-09-27追加(CVB-002): 最上位タブ(AI開発情報一覧/ジャーナル面談)も同様に復元。
    // 2026-11-21変更: 開いた時は常に⌨️コマンド一覧を最初に表示する(ユーザー選択)。
    setTopTab("commands");
    showUpdateStep("extract"); // 起動時は常に最初のステップから

    // 2026-09-27変更: このページ自体はもうタスク一覧を描画しない(widget-tasks.html側の
    // 役目)が、syncTrackerToGithub()がgetData()で最新のトラッカーをGitHubへ送るため、
    // このページ自身のTrackerStoreインスタンスも読み込んでおく必要がある。
    await window.TrackerStore.load();
    await window.RoomLogStore.load();

    rate = typeof stored.cvb_rate === "number" ? stored.cvb_rate : 1.0;
    rateSliderEl.value = String(rate);
    rateValueEl.textContent = rate.toFixed(1) + "x";

    selectedVoiceName = stored.cvb_voice_name; // undefinedなら初回起動時の自動選定へ
    if (voices.length) populateVoiceSelect();

    loadExistingSelectors();
    loadTemplates();
    setStatus("停止中(オーブをクリックして開始)");
  }

  init();
})();
