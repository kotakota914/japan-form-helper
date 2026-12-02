// ポップアップ(popup.js)と裏方(background.js)の両方から使う共通部品。
// 役目は1つだけ: 開いているタブの中に page.js などを送り込み、命令を実行して返事を受け取る。

// ページの中に送り込むファイル(この順番で読み込まれる)。
const PAGE_FILES = ['convert.js', 'detect.js', 'page.js'];

// 手動で選べる変換の種類。ポップアップのボタンと右クリックメニューで同じ並びを使う。
const MANUAL_KINDS = ['half', 'full', 'katakana', 'hiragana', 'halfKana'];

// この関数だけは「Web ページの中」で実行される(chrome.scripting.executeScript で送り込む)。
// page.js が読み込み済みなら命令を渡し、まだなら null を返して「未読み込み」を知らせる。
function pageEntry(command, arg) {
  return typeof jfhRun === 'function' ? jfhRun(command, arg) : null;
}

// タブの中で executeScript を実行する。frameIds を省くと、ページ内のすべてのフレーム
// (ページの中に埋め込まれた別ページ)が対象になる。
// フレームをまとめて指定して失敗したときは、いちばん外側のページだけでやり直す。
async function executeInTab(tabId, frameIds, details) {
  if (frameIds) {
    return chrome.scripting.executeScript({ target: { tabId, frameIds }, ...details });
  }
  try {
    return await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, ...details });
  } catch (error) {
    return chrome.scripting.executeScript({ target: { tabId }, ...details });
  }
}

// ページに命令を送り、フレームごとの返事を [{ frameId, ...返事 }] の形で返す。
// inject が true なら、page.js などがまだ無いフレームにだけファイルを送り込んでからやり直す。
// (同じファイルを二重に読み込むとエラーになるので、先に「読み込み済みか」を確かめている)
async function callPage(tabId, frameIds, command, arg = null, inject = true) {
  const call = { func: pageEntry, args: [command, arg] };
  let results = await executeInTab(tabId, frameIds, call);
  const missing = results.filter((r) => r.result == null).map((r) => r.frameId);

  if (inject && missing.length > 0) {
    let retried = [];
    try {
      const target = { tabId, frameIds: missing };
      await chrome.scripting.executeScript({ target, files: PAGE_FILES });
      retried = await chrome.scripting.executeScript({ target, ...call });
    } catch (error) {
      // 途中で消えたフレームなどは、あきらめて残りのフレームの結果だけを使う。
      if (missing.length === results.length) throw error;
    }
    results = results.filter((r) => r.result != null).concat(retried);
  }

  return results.filter((r) => r.result != null).map((r) => ({ frameId: r.frameId, ...r.result }));
}
