// アイコンをクリックしたときに開く小窓(ポップアップ)の動き。
// 実際の変換はページの中(page.js)で行い、ここでは命令を送って結果を表示するだけ。

// 表示する文言は _locales フォルダから、ブラウザの言語に合うものを取り出す。
const t = (key, values) => chrome.i18n.getMessage(key, values);

// 手動変換のボタンに添える変換例。言葉を知らなくても、見れば何が起きるか分かるようにする。
const EXAMPLES = {
  half: 'Ａ１ → A1',
  full: 'A1 → Ａ１',
  katakana: 'あ → ア',
  hiragana: 'ア → あ',
  halfKana: 'ガ → ｶﾞ',
};

const fixButton = document.getElementById('fix');
const statusText = document.getElementById('status');
const fixHint = document.getElementById('fix-hint');
const changesSection = document.getElementById('changes');
const undoAllButton = document.getElementById('undo-all');
const list = document.getElementById('list');
const kindButtons = document.getElementById('kinds');

let tabId = null;
// 元に戻せる変換の一覧を、フレーム(ページの中に埋め込まれた別ページ)ごとに覚えておく。
const changesByFrame = new Map();

// 一覧の1行を作る。
// 欄の名前や入力内容は Web ページから来た文字なので、innerHTML ではなく textContent で入れる
// (HTML として解釈させないことで、悪意のある文字列が混ざっても実行されない)。
function createRow(frameId, change) {
  const row = document.createElement('li');

  const label = document.createElement('span');
  label.className = 'label';
  label.textContent = change.label || t('unnamedField');

  const kind = document.createElement('span');
  kind.className = 'kind';
  kind.textContent = t('kind_' + change.kind);

  const before = document.createElement('span');
  before.className = 'before';
  before.textContent = change.before;

  const arrow = document.createElement('span');
  arrow.className = 'arrow';
  arrow.textContent = '→';

  const after = document.createElement('span');
  after.className = 'after';
  after.textContent = change.after;

  const values = document.createElement('span');
  values.className = 'values';
  values.append(before, arrow, after);

  const undoButton = document.createElement('button');
  undoButton.type = 'button';
  undoButton.className = 'undo';
  undoButton.textContent = t('undo');
  undoButton.setAttribute('aria-label', `${t('undo')}: ${label.textContent}`);
  undoButton.addEventListener('click', () => undo([frameId], 'undo', change.id));

  row.append(label, kind, values, undoButton);
  return row;
}

function renderList() {
  const rows = [];
  for (const [frameId, changes] of changesByFrame) {
    for (const change of changes) rows.push(createRow(frameId, change));
  }
  list.replaceChildren(...rows);
  changesSection.hidden = rows.length === 0;
  fixHint.hidden = rows.length > 0;
}

// ページに命令を送り、返ってきた「元に戻せる変換の一覧」で表示を更新する。
// 拡張が動けないページ(ブラウザの設定画面など)では失敗するので、その旨を表示する。
async function send(frameIds, command, arg, inject = true) {
  try {
    const replies = await callPage(tabId, frameIds, command, arg, inject);
    for (const reply of replies) changesByFrame.set(reply.frameId, reply.changes || []);
    renderList();
    return replies;
  } catch (error) {
    console.warn(error);
    statusText.textContent = t('readError');
    return null;
  }
}

// フレームごとの返事に入っている数(確認した欄の数など)を合計する。
const total = (replies, key) => replies.reduce((sum, reply) => sum + (reply[key] || 0), 0);

async function fixPage() {
  fixButton.disabled = true;
  const replies = await send(null, 'convertPage');
  fixButton.disabled = false;
  if (!replies) return;
  const checked = total(replies, 'checked');
  const fixed = total(replies, 'fixed');
  if (checked === 0) statusText.textContent = t('noFields');
  else if (fixed === 0) statusText.textContent = t('nothingToFix', [String(checked)]);
  else if (fixed === 1) statusText.textContent = t('fixedOne', [String(checked)]);
  else statusText.textContent = t('fixedMany', [String(fixed), String(checked)]);
}

async function undo(frameIds, command, arg) {
  const replies = await send(frameIds, command, arg);
  if (!replies) return;
  statusText.textContent = total(replies, 'undone') > 0 ? t('undone') : t('undoSkipped');
}

async function convertFocused(kind) {
  const replies = await send(null, 'convertFocused', kind);
  if (!replies) return;
  // フレームが複数あるときは、いちばん意味のある返事を1つ選んで表示する。
  const order = ['done', 'same', 'sensitive', 'none'];
  const best = order.find((focus) => replies.some((reply) => reply.focus === focus)) || 'none';
  const messages = { done: 'focusDone', same: 'focusSame', sensitive: 'focusSensitive', none: 'focusNone' };
  statusText.textContent = t(messages[best]);
}

// HTML 側で data-i18n="キー" と書いた要素に、対応する文言を流し込む。
for (const element of document.querySelectorAll('[data-i18n]')) {
  element.textContent = t(element.dataset.i18n);
}

// 手動変換のボタンを、種類の数だけ作る。
for (const kind of MANUAL_KINDS) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'kind-button';
  const name = document.createElement('span');
  name.textContent = t('kind_' + kind);
  const example = document.createElement('span');
  example.className = 'example';
  example.textContent = EXAMPLES[kind];
  button.append(name, example);
  button.addEventListener('click', () => convertFocused(kind));
  kindButtons.append(button);
}

fixButton.addEventListener('click', fixPage);
undoAllButton.addEventListener('click', () => undo(null, 'undoAll'));

// ポップアップを開いたとき、このページで前に行った変換がまだ残っていれば一覧に出す。
// (ポップアップはページをクリックすると閉じるので、開き直しても元に戻せるようにするため)
// ここではファイルを送り込まず、すでに読み込み済みのページに尋ねるだけにしている。
async function start() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  tabId = tab.id;
  try {
    const replies = await callPage(tabId, null, 'report', null, false);
    for (const reply of replies) changesByFrame.set(reply.frameId, reply.changes || []);
  } catch (error) {
    // 拡張が動けないページ。ボタンを押したときに案内を出すので、ここでは何もしない。
  }
  renderList();
}

start();
