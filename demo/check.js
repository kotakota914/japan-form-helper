// 見本フォーム(form.html)を #check 付きで開いたときだけ読み込まれる確認用スクリプト。
// 拡張がページに送り込むのと同じ3つのファイルを読み込み、ボタン1回分の変換を実行して、
// 各欄の値が data-expect に書いた期待どおりになったかを照合する。
// 結果はページ下部の <pre id="check-result"> に書き出す。

(async function () {
  // 拡張本体のファイルを順番に読み込む。
  for (const file of ['../convert.js', '../detect.js', '../page.js']) {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = file;
      script.onload = resolve;
      script.onerror = () => reject(new Error('読み込めません: ' + file));
      document.head.append(script);
    });
  }

  const lines = [];
  let failures = 0;
  const check = (ok, message) => {
    if (!ok) failures++;
    lines.push((ok ? 'ok   ' : 'FAIL ') + message);
  };

  // 確かめる対象は、フォーム内の値を持つ欄すべて(パスワード欄や hidden も含む)。
  const fields = [...document.querySelectorAll('#sample-form input, #sample-form textarea')];
  const initial = new Map(fields.map((el) => [el, el.value]));
  const nameOf = (el) => el.name || el.id;

  // 1. ボタン1回分の変換
  const reply = jfhRun('convertPage');
  for (const el of fields) {
    const expected = el.dataset.expect !== undefined ? el.dataset.expect : initial.get(el);
    const verb = el.dataset.expect !== undefined ? '変換される' : '変わらない';
    check(el.value === expected, `${nameOf(el)}: ${verb} → 「${el.value}」`);
  }
  const expectedCount = fields.filter((el) => el.dataset.expect !== undefined).length;
  check(reply.fixed === expectedCount, `変換した欄の数: ${reply.fixed}(期待 ${expectedCount})`);
  check(reply.changes.length === expectedCount, `元に戻せる変換の一覧: ${reply.changes.length} 件`);

  // 2. React と同じ仕組みの欄で、アプリ側が覚えている値も更新されたか
  await new Promise((resolve) => setTimeout(resolve, 0));
  const state = document.getElementById('react-state');
  check(state.textContent === state.dataset.expectState, `React 風の欄の内部の値: 「${state.textContent}」`);
  check(document.getElementById('react-like').value === 'USER01', 'React 風の欄が元の値に巻き戻されていない');

  // 3. フォームを勝手に送信していないか
  check(submitCount === 0, `フォームの送信回数: ${submitCount}`);

  // 4. 2回目を実行しても、もう変わる欄はない
  check(jfhRun('convertPage').fixed === 0, '2回目の実行では何も変わらない');

  // 5. 利用者が変換後に書き直した欄は、元に戻す対象から外れる
  const zip2 = document.querySelector('[name="zip2"]');
  zip2.value = '9999';
  const undone = jfhRun('undoAll');
  check(zip2.value === '9999', '書き直した欄は上書きしない');
  check(undone.undone === expectedCount - 1, `元に戻した欄の数: ${undone.undone}`);
  for (const el of fields) {
    if (el !== zip2) check(el.value === initial.get(el), `${nameOf(el)}: 元に戻る`);
  }
  check(undone.changes.length === 0, '元に戻したあとは一覧が空になる');
  zip2.value = initial.get(zip2);

  // 6. カーソルのある欄だけを変換する(右クリックメニューやポップアップのボタンに当たる)
  const memo = document.getElementById('memo');
  memo.focus();
  check(jfhRun('convertFocused', 'full').focus === 'done', '手動: 備考欄を全角に変換できる');
  check(memo.value === 'よろしく　オネガイ　します　ＡＢＣ　１２３', `手動: 備考欄 → 「${memo.value}」`);
  memo.setSelectionRange(0, 4);
  jfhRun('convertFocused', 'katakana');
  check(memo.value.startsWith('ヨロシク　オネガイ　します'), `手動: 選択した部分だけ変換 → 「${memo.value}」`);
  jfhRun('undoAll');
  check(memo.value === initial.get(memo), '手動の変換も元に戻せる');

  const password = document.getElementById('password');
  password.focus();
  check(jfhRun('convertFocused', 'half').focus === 'sensitive', '手動: パスワード欄は断る');
  check(password.value === initial.get(password), '手動: パスワード欄は変わらない');
  const pin = document.getElementById('pin');
  pin.focus();
  check(jfhRun('convertFocused', 'half').focus === 'sensitive', '手動: 暗証番号の欄は断る');
  document.querySelector('button[type="submit"]').focus();
  check(jfhRun('convertFocused', 'half').focus === 'none', '手動: 入力欄以外では何もしない');
  check(submitCount === 0, `最後まで送信していない: ${submitCount}`);

  // 最後にもう一度変換して、スクリーンショットに「変換後」の状態が写るようにしておく。
  document.activeElement.blur();
  jfhRun('convertPage');

  const result = document.getElementById('check-result');
  result.hidden = false;
  result.dataset.failures = String(failures);
  result.textContent =
    (failures === 0 ? `ALL PASSED (${lines.length} checks)` : `${failures} FAILED`) + '\n' + lines.join('\n');
})().catch((error) => {
  const result = document.getElementById('check-result');
  result.hidden = false;
  result.dataset.failures = 'error';
  result.textContent = 'ERROR ' + (error.stack || error);
});
