// Web ページの中で動く部分。convert.js と detect.js のあとに読み込まれる。
// 入力欄を探し、手がかりを集め、値を書き換え、元に戻せるように変換前の値を覚えておく。
//
// 覚えておく場所はこのページのメモリの中だけ。保存も送信もしないので、
// ページを閉じたり再読み込みしたりすると消える。フォームの送信は一切行わない。

// 対象にする入力欄の種類。password はここに入れていないので、値を読むことすらしない。
const TEXT_TYPES = ['text', 'search', 'tel', 'url', 'email'];

// 変換の記録。番号 → { element, before, after, label, kind }
const jfhChanges = new Map();
let jfhNextId = 1;

// 目印の枠線を消すタイマーと、もとの枠線の指定を覚えておく場所。
const jfhFlashes = new WeakMap();

const tidy = (text) => String(text || '').replace(/\s+/g, ' ').trim();

function isTextField(el) {
  if (el.tagName === 'TEXTAREA') return true;
  return el.tagName === 'INPUT' && TEXT_TYPES.includes(el.type);
}

// 利用者が実際に入力できる欄かどうか(無効・読み取り専用・画面に出ていない欄は対象外)。
function isEditable(el) {
  return !el.disabled && !el.readOnly && el.getClientRects().length > 0;
}

// ページ内の入力欄を集める。Web コンポーネント(部品の中に隠れた小さなページ)の中も探す。
function findFields(root, found = []) {
  for (const el of root.querySelectorAll('*')) {
    if (isTextField(el)) found.push(el);
    if (el.shadowRoot) findFields(el.shadowRoot, found);
  }
  return found;
}

// 要素の中の、説明として読める文字だけを取り出す(選択肢やボタンの文字は説明ではないので除く)。
function textOf(node) {
  if (!node) return '';
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue;
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  if (['SCRIPT', 'STYLE', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(node.tagName)) return '';
  let text = '';
  for (const child of node.childNodes) text += textOf(child) + ' ';
  return text;
}

// その入力欄に結び付けられたラベルの文字。
function labelOf(el) {
  const root = el.getRootNode();
  const parts = [];
  for (const label of el.labels || []) parts.push(textOf(label));
  parts.push(el.getAttribute('aria-label'), el.getAttribute('title'));
  for (const id of tidy(el.getAttribute('aria-labelledby')).split(' ')) {
    if (id && root.getElementById) parts.push(textOf(root.getElementById(id)));
  }
  return tidy(parts.join(' '));
}

// container の中の入力欄が、1つの項目を分けたもの(郵便番号の前半と後半、姓と名など)かどうか。
// 欄と欄のあいだの文字が「-」「名」「メイ」のように 3 文字以内なら、同じ項目とみなす。
// 「氏名 [  ] フリガナ [  ]」のように別の項目が並んでいる場合は false になる。
function isSingleItem(container) {
  const fields = [...container.querySelectorAll('input, textarea, select')].filter(
    (field) => field.type !== 'hidden'
  );
  for (let i = 1; i < fields.length; i++) {
    const gap = document.createRange();
    gap.setStartAfter(fields[i - 1]);
    gap.setEndBefore(fields[i]);
    if (tidy(gap.toString()).length > 3) return false;
  }
  return true;
}

// 入力欄のまわりに書かれた注意書きを集める。
// 欄を囲む要素を内側から順に広げていき、別の項目の説明が混ざる手前で止める。
function nearbyText(el) {
  let text = '';
  let node = el.parentElement;
  for (let depth = 0; node && depth < 4; depth++) {
    if (['FORM', 'BODY', 'HTML', 'TABLE', 'TBODY'].includes(node.tagName)) break;
    if (!isSingleItem(node)) break;
    const candidate = tidy(textOf(node));
    if (candidate.length > 150) break;
    text = candidate;
    node = node.parentElement;
  }
  return text + ' ' + headingOf(el);
}

// 表や定義リストで組まれたフォームでは、項目名がとなりの見出しセルに書かれている。
// 例: <tr><th>電話番号</th><td><input></td></tr> の「電話番号」
function headingOf(el) {
  const cell = el.closest('td, dd');
  const heading = cell && cell.previousElementSibling;
  if (!heading || !['TH', 'TD', 'DT'].includes(heading.tagName)) return '';
  const text = tidy(textOf(heading));
  return text.length <= 40 ? text : '';
}

// 推測に使う手がかりを1つにまとめる(形は detect.js の先頭を参照)。
function hintsOf(el) {
  const root = el.getRootNode();
  const described = tidy(el.getAttribute('aria-describedby'))
    .split(' ')
    .map((id) => (id && root.getElementById ? textOf(root.getElementById(id)) : ''));
  return {
    type: el.tagName === 'TEXTAREA' ? 'textarea' : el.type,
    name: el.getAttribute('name') || '',
    id: el.id || '',
    className: typeof el.className === 'string' ? el.className : '',
    autocomplete: el.getAttribute('autocomplete') || '',
    inputmode: el.getAttribute('inputmode') || '',
    pattern: el.getAttribute('pattern') || '',
    placeholder: el.getAttribute('placeholder') || '',
    label: labelOf(el),
    note: tidy(described.join(' ') + ' ' + nearbyText(el)),
  };
}

// ポップアップの一覧に出す、その欄の呼び名。
function displayNameOf(el, hints) {
  const name = hints.label || headingOf(el) || tidy(nearbyText(el)) || hints.placeholder || hints.name || hints.id;
  return name.length > 40 ? name.slice(0, 40) + '…' : name;
}

// 入力欄の値を書き換える。
// React などは el.value = ... という代入を横取りして「自分が知っている値」を更新してしまうため、
// 単純に代入すると、変更に気づかずにあとで元の値へ戻してしまう。
// そこで、ブラウザがもともと持っている書き込み用の関数を直接呼び、
// そのあと「人が入力した」ときと同じ合図(input / change イベント)を送る。
function setFieldValue(el, value) {
  const prototype =
    el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const nativeSetter = Object.getOwnPropertyDescriptor(prototype, 'value').set;
  nativeSetter.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

// どの欄が変わったのか分かるように、1.5 秒だけ青い枠線をつける。
function flash(el) {
  const running = jfhFlashes.get(el);
  const original = running ? running.original : el.style.outline;
  if (running) clearTimeout(running.timer);
  el.style.outline = '2px solid #1a73e8';
  const timer = setTimeout(() => {
    el.style.outline = original;
    jfhFlashes.delete(el);
  }, 1500);
  jfhFlashes.set(el, { original, timer });
}

// 1つの欄の値を before から after に変え、元に戻せるように記録する。
// 変えなかった場合は false を返す。
function applyChange(el, kind, before, after, hints) {
  if (after === before) return false;
  // 半角カナにすると濁点の分だけ文字数が増える。上限を超えるなら変換しない。
  if (el.maxLength > 0 && after.length > el.maxLength) return false;
  setFieldValue(el, after);
  if (el.value === before) return false; // ページ側が変更を受け付けなかった
  flash(el);

  // 同じ欄をつづけて変換したときは、記録を1件にまとめる(「元に戻す」で最初の値に戻る)。
  for (const change of jfhChanges.values()) {
    if (change.element === el && change.after === before) {
      change.after = el.value;
      change.kind = kind;
      return true;
    }
  }
  jfhChanges.set(jfhNextId++, {
    element: el,
    before,
    after: el.value,
    kind,
    label: displayNameOf(el, hints),
  });
  return true;
}

// いま元に戻せる変換の一覧。変換後に利用者が自分で書き直した欄は、一覧から外す。
function listChanges() {
  const list = [];
  for (const [id, change] of jfhChanges) {
    if (!change.element.isConnected || change.element.value !== change.after) {
      jfhChanges.delete(id);
      continue;
    }
    list.push({ id, label: change.label, kind: change.kind, before: change.before, after: change.after });
  }
  return list;
}

// ページ内の入力欄をまとめて変換する(ポップアップのボタンから呼ばれる)。
function convertPage() {
  let checked = 0;
  let fixed = 0;
  for (const el of findFields(document)) {
    if (!isEditable(el) || el.value === '') continue;
    checked++;
    const hints = hintsOf(el);
    const rule = guessRule(hints, el.value);
    if (!rule.kind) continue; // 自信がない欄は変更しない
    if (applyChange(el, rule.kind, el.value, convertText(rule.kind, el.value), hints)) fixed++;
  }
  return { checked, fixed };
}

// いまカーソルがある入力欄を探す。Web コンポーネントの中にある場合は奥までたどる。
function focusedField() {
  let el = document.activeElement;
  while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
  return el;
}

// このフレーム(ページの中に埋め込まれた別ページ)が、カーソルのある場所へ続く道の上にあるか。
// 親ページから見て「カーソルはこのフレームの中」となっていなければ false。
function isOnFocusPath() {
  try {
    for (let w = window; w !== w.top; w = w.parent) {
      const frame = w.frameElement;
      if (frame && frame.ownerDocument.activeElement !== frame) return false;
    }
  } catch (error) {
    // 別サイトのフレームの中からは親ページを調べられない。その場合は確かめずに進む。
  }
  return true;
}

// カーソルがある欄だけを、指定された種類に変換する(右クリックメニューなどから呼ばれる)。
// 欄の中で文字を選択しているときは、選択した部分だけを変換する。
function convertFocused(kind) {
  const el = focusedField();
  if (!el || !isTextField(el) || !isEditable(el) || !isOnFocusPath()) {
    // type="password" の欄にいるときは、中身を見ずに「触れません」とだけ伝える。
    const isPassword = el && el.tagName === 'INPUT' && el.type === 'password';
    return { focus: isPassword ? 'sensitive' : 'none' };
  }
  const hints = hintsOf(el);
  if (isSensitive(hints)) return { focus: 'sensitive' };

  const before = el.value;
  // email など一部の種類の欄では選択位置を取得できず、null になる。
  const start = el.selectionStart;
  const end = el.selectionEnd;
  const hasSelection = start !== null && end !== null && start !== end;
  const after = hasSelection
    ? before.slice(0, start) + convertText(kind, before.slice(start, end)) + before.slice(end)
    : convertText(kind, before);
  if (!applyChange(el, kind, before, after, hints)) return { focus: 'same' };
  return { focus: 'done' };
}

// 記録しておいた変換前の値に戻す。そのあと利用者が書き直していた欄は、上書きしない。
function undoChange(id) {
  const change = jfhChanges.get(id);
  if (!change) return false;
  jfhChanges.delete(id);
  const el = change.element;
  if (!el.isConnected || el.value !== change.after) return false;
  setFieldValue(el, change.before);
  flash(el);
  return true;
}

// 拡張(ポップアップと background.js)からの命令を受け取る、ただ1つの入口。
// 返事にはいつも、いま元に戻せる変換の一覧(changes)を添える。
function jfhRun(command, arg) {
  let reply = {};
  if (command === 'convertPage') reply = convertPage();
  if (command === 'convertFocused') reply = convertFocused(arg);
  if (command === 'undo') reply = { undone: undoChange(arg) ? 1 : 0 };
  if (command === 'undoAll') {
    reply = { undone: [...jfhChanges.keys()].filter((id) => undoChange(id)).length };
  }
  return { ...reply, changes: listChanges() };
}
