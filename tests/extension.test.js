// 自動テスト。実行方法: このフォルダの1つ上(リポジトリの一番上)で `node --test`
// Node.js に最初から入っている機能だけを使うので、追加のインストールは不要。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const readJson = (file) => JSON.parse(read(file));

// convert.js と detect.js はブラウザ用の書き方なので、空の「箱」の中で読み込んで関数を取り出す。
function loadLogic() {
  const box = vm.createContext({});
  vm.runInContext(
    read('convert.js') +
      read('detect.js') +
      '\n;globalThis.api = { HALF_KANA, FULL_KANA, toHalfWidth, toFullWidth, halfKanaToFull,' +
      ' fullKanaToHalf, hiraganaToKatakana, katakanaToHiragana, convertText, guessRule,' +
      ' readText, isSensitive, matchesPattern };',
    box
  );
  return box.api;
}

const logic = loadLogic();
const { convertText, guessRule } = logic;

// 推測の結果(変換の種類)だけを取り出す。値を省いたときは、どの種類にも当てはまる文字列を使う。
const kindOf = (hints, value = 'ａｂｃ１２３ やまだ ﾔﾏﾀﾞ') => guessRule(hints, value).kind;

// ---------- 文字の変換 ----------

test('対応表: 半角カナと全角カナの表は同じ長さで、半角カナは文字番号の順に並んでいる', () => {
  assert.equal(logic.HALF_KANA.length, 63);
  assert.equal(logic.FULL_KANA.length, 63);
  [...logic.HALF_KANA].forEach((ch, i) => assert.equal(ch.charCodeAt(0), 0xff61 + i));
});

test('全角→半角: 数字・英字・記号・スペースを変換し、かなと漢字は変えない', () => {
  assert.equal(logic.toHalfWidth('０１２３４５６７８９'), '0123456789');
  assert.equal(logic.toHalfWidth('ＡＢＣｘｙｚ'), 'ABCxyz');
  assert.equal(logic.toHalfWidth('！＠＃＄％＆（）＊＋，．／：；＜＝＞？［］＿｛｜｝～'), '!@#$%&()*+,./:;<=>?[]_{|}~');
  assert.equal(logic.toHalfWidth('Ａ　Ｂ'), 'A B');
  assert.equal(logic.toHalfWidth('山田たろうヤマダ'), '山田たろうヤマダ');
  assert.equal(logic.toHalfWidth(''), '');
});

test('全角→半角: ハイフンに似た記号を「-」にそろえる', () => {
  // 左から 全角ハイフン、ハイフン、ノンブレークハイフン、数字ダッシュ、エンダッシュ、エムダッシュ、水平線、マイナス
  assert.equal(logic.toHalfWidth('－‐‑‒–—―−'), '--------');
  assert.equal(logic.toHalfWidth('１２３－４５６７'), '123-4567');
  assert.equal(logic.toHalfWidth('1〜5'), '1~5');
});

test('全角→半角: 長音「ー」は数字にはさまれたときだけハイフンとみなす', () => {
  assert.equal(logic.toHalfWidth('０９０ー１２３４ー５６７８'), '090-1234-5678');
  assert.equal(logic.toHalfWidth('１ー２ー３'), '1-2-3');
  assert.equal(logic.toHalfWidth('センター１'), 'センター1'); // 言葉の中の長音は残す
  assert.equal(logic.toHalfWidth('コーポ２ー１０１'), 'コーポ2-101');
  assert.equal(logic.toHalfWidth('らーめん'), 'らーめん');
});

test('半角→全角: 数字・英字・記号・スペース・半角カナをまとめて変換する', () => {
  assert.equal(logic.toFullWidth('ABC xyz 123'), 'ＡＢＣ　ｘｙｚ　１２３');
  assert.equal(logic.toFullWidth('1-2-3'), '１－２－３');
  assert.equal(logic.toFullWidth('!?@#~'), '！？＠＃～');
  assert.equal(logic.toFullWidth('ｻﾝﾌﾟﾙﾋﾞﾙ 101'), 'サンプルビル　１０１');
  assert.equal(logic.toFullWidth('東京都'), '東京都');
});

test('半角カナ→全角カナ: 濁点・半濁点を1文字にまとめる', () => {
  assert.equal(logic.halfKanaToFull('ｶﾞｷﾞｸﾞｹﾞｺﾞ'), 'ガギグゲゴ');
  assert.equal(logic.halfKanaToFull('ｻﾞｼﾞｽﾞｾﾞｿﾞﾀﾞﾁﾞﾂﾞﾃﾞﾄﾞ'), 'ザジズゼゾダヂヅデド');
  assert.equal(logic.halfKanaToFull('ﾊﾞﾋﾞﾌﾞﾍﾞﾎﾞﾊﾟﾋﾟﾌﾟﾍﾟﾎﾟ'), 'バビブベボパピプペポ');
  assert.equal(logic.halfKanaToFull('ｳﾞｧｲｵﾘﾝ'), 'ヴァイオリン');
  assert.equal(logic.halfKanaToFull('ﾜﾞｦﾞ'), 'ヷヺ');
});

test('半角カナ→全角カナ: 長音・小さい文字・記号、合成できない濁点', () => {
  assert.equal(logic.halfKanaToFull('ﾊﾟｰﾃｨｰ'), 'パーティー');
  assert.equal(logic.halfKanaToFull('ｷｬｯｼｭ'), 'キャッシュ');
  assert.equal(logic.halfKanaToFull('｡｢｣､･'), '。「」、・');
  assert.equal(logic.halfKanaToFull('ｱﾞ'), 'ア゛'); // 「ア」に濁点は付けられないので、濁点だけの文字にする
  assert.equal(logic.halfKanaToFull('ﾏﾟ'), 'マ゜');
  assert.equal(logic.halfKanaToFull('ﾞ'), '゛');
  assert.equal(logic.halfKanaToFull('ABC 山田'), 'ABC 山田');
});

test('全角カナ→半角カナ: 濁点つきは2文字に分かれ、往復すると元に戻る', () => {
  assert.equal(logic.fullKanaToHalf('ガッコウ'), 'ｶﾞｯｺｳ');
  assert.equal(logic.fullKanaToHalf('パーティー'), 'ﾊﾟｰﾃｨｰ');
  assert.equal(logic.fullKanaToHalf('ヴァイオリン'), 'ｳﾞｧｲｵﾘﾝ');
  assert.equal(logic.fullKanaToHalf('。「」、・'), '｡｢｣､･');
  assert.equal(logic.fullKanaToHalf('ガ'), 'ｶﾞ'); // 結合用の濁点
  assert.equal(logic.fullKanaToHalf('一ヶ月'), '一ヶ月'); // 半角に無い文字はそのまま
  const all = 'アイウエオガギグゲゴパピプペポァィゥェォャュョッヲンヴー';
  assert.equal(logic.halfKanaToFull(logic.fullKanaToHalf(all)), all);
});

test('ひらがな⇔カタカナ: 小さい文字や「ゔ」も変換し、長音と漢字は変えない', () => {
  assert.equal(logic.hiraganaToKatakana('やまだ たろう'), 'ヤマダ タロウ');
  assert.equal(logic.hiraganaToKatakana('ぁぃぅぇぉっゃゅょゎゔ'), 'ァィゥェォッャュョヮヴ');
  assert.equal(logic.hiraganaToKatakana('らーめん山田'), 'ラーメン山田');
  assert.equal(logic.katakanaToHiragana('ヤマダ タロウ'), 'やまだ たろう');
  assert.equal(logic.katakanaToHiragana('パーティー'), 'ぱーてぃー');
  assert.equal(logic.katakanaToHiragana('ヴ'), 'ゔ');
  assert.equal(logic.katakanaToHiragana('ABC ﾔﾏﾀﾞ'), 'ABC ﾔﾏﾀﾞ'); // 半角カナはここでは変えない
});

test('convertText: 種類ごとの変換(文字種が混在した文字列)', () => {
  const mixed = 'やまだ ﾀﾛｳ ＡＢＣ 123';
  assert.equal(convertText('half', mixed), 'やまだ ﾀﾛｳ ABC 123');
  assert.equal(convertText('full', mixed), 'やまだ　タロウ　ＡＢＣ　１２３');
  assert.equal(convertText('katakana', mixed), 'ヤマダ　タロウ　ＡＢＣ　123');
  assert.equal(convertText('hiragana', mixed), 'やまだ　たろう　ＡＢＣ　123');
  assert.equal(convertText('halfKana', mixed), 'ﾔﾏﾀﾞ ﾀﾛｳ ABC 123');
  assert.equal(convertText('noHalfKana', mixed), 'やまだ タロウ ＡＢＣ 123');
});

test('convertText: 半角カナへの変換は、ひらがな・濁点・長音・全角英数も扱う', () => {
  assert.equal(convertText('halfKana', 'がっこう　パーティー'), 'ｶﾞｯｺｳ ﾊﾟｰﾃｨｰ');
  assert.equal(convertText('halfKana', 'ヤマダ　タロウ'), 'ﾔﾏﾀﾞ ﾀﾛｳ');
  assert.equal(convertText('halfKana', 'サンプル１ー２'), 'ｻﾝﾌﾟﾙ1-2');
});

test('convertText: 2回かけても結果は変わらず、知らない種類では何も変えない', () => {
  const samples = ['やまだ ﾀﾛｳ ＡＢＣ 123', '０９０ー１２３４', 'ｶﾞｯｺｳ　がっこう', '東京都１－２－３'];
  for (const kind of ['half', 'full', 'katakana', 'hiragana', 'halfKana', 'noHalfKana']) {
    for (const sample of samples) {
      const once = convertText(kind, sample);
      assert.equal(convertText(kind, once), once, `${kind}: ${sample}`);
    }
  }
  assert.equal(convertText('unknown', 'ＡＢＣ'), 'ＡＢＣ');
});

// ---------- 求められている種類の推測 ----------

test('推測: ラベルや注意書きに「全角」「半角」と書かれている', () => {
  assert.equal(kindOf({ label: 'お名前(全角)' }), 'full');
  assert.equal(kindOf({ label: 'ご住所', note: '※全角で入力してください' }), 'full');
  assert.equal(kindOf({ label: '電話番号', note: '半角数字のみ' }), 'half');
  assert.equal(kindOf({ label: 'ログインID', placeholder: '半角英数字' }), 'half');
  assert.equal(kindOf({ label: 'ユーザーID（半角英数字６文字以上）' }), 'half'); // かっこや数字が全角でも読める
});

test('推測: フリガナ・ふりがな・カナの書き分け', () => {
  assert.equal(kindOf({ label: 'フリガナ' }), 'katakana');
  assert.equal(kindOf({ label: 'ﾌﾘｶﾞﾅ' }), 'katakana'); // ラベル自体が半角カナで書かれている
  assert.equal(kindOf({ label: 'ふりがな' }), 'hiragana');
  assert.equal(kindOf({ label: 'お名前(カナ)' }), 'katakana');
  assert.equal(kindOf({ label: 'フリガナ', note: '全角カタカナで入力してください' }), 'katakana');
  assert.equal(kindOf({ label: 'ふりがな', note: 'カタカナで入力' }), 'katakana'); // 文字の名前を優先
  assert.equal(kindOf({ label: 'ふりがな', note: '全角ひらがな' }), 'hiragana');
  assert.equal(kindOf({ label: 'よみがな' }), 'hiragana');
  assert.equal(kindOf({ label: '口座名義', note: '半角カナ' }), 'halfKana');
  assert.equal(kindOf({ label: 'フリガナ(半角)' }), 'halfKana');
  assert.equal(kindOf({ label: 'フリガナ', note: '半角英数字は使用できません' }), 'katakana');
});

test('推測: 禁止の書き方(〜不可、〜は使用できません、〜以外)', () => {
  assert.equal(kindOf({ label: 'ご住所', note: '半角不可' }), 'full');
  assert.equal(kindOf({ label: 'ID', note: '全角文字は使用できません。' }), 'half');
  assert.equal(kindOf({ label: 'ID', note: '半角英数字以外は入力できません' }), 'half'); // 二重の否定
  assert.equal(kindOf({ label: '会社名', note: '半角カタカナは使用できません' }), 'noHalfKana');
  assert.equal(kindOf({ label: 'ご住所', note: '全角で入力してください(半角不可)' }), 'full');
  assert.equal(kindOf({ label: 'ID', note: '半角英数字で入力してください全角は使用できません' }), 'half');
  assert.equal(kindOf({ label: 'フリガナ', note: '全角カタカナ（半角カナ不可）' }), 'katakana');
});

test('推測: 英語で書かれた注意書き', () => {
  assert.equal(kindOf({ label: 'Name', note: 'Full-width characters only' }), 'full');
  assert.equal(kindOf({ label: 'Phone', note: 'Half-width numbers' }), 'half');
  assert.equal(kindOf({ label: 'Name (Katakana)' }), 'katakana');
  assert.equal(kindOf({ label: 'Name', note: 'Please use full-width characters, not half-width.' }), 'full');
  assert.equal(kindOf({ label: 'Account holder', note: 'half-width katakana' }), 'halfKana');
  assert.equal(kindOf({ label: 'Phone no (half-width digits)' }), 'half');
});

test('推測: 書かれている内容が食い違うときは変更しない', () => {
  assert.equal(guessRule({ label: 'ニックネーム', note: '全角・半角どちらでも可' }, 'ＡＢＣabc').reason, 'conflict');
  assert.equal(kindOf({ label: 'お名前', note: 'ひらがな または カタカナ' }), null);
  assert.equal(kindOf({ label: 'ふりがな', placeholder: 'フリガナ' }), null);
  assert.equal(kindOf({ label: '住所カナ', note: '全角カナ、半角カナどちらでも可' }), null);
});

test('推測: 手がかりのない欄は変更しない', () => {
  assert.equal(guessRule({ label: 'お名前' }, 'やまだ').reason, 'noHint');
  assert.equal(kindOf({ label: '備考' }), null);
  assert.equal(kindOf({}), null);
  assert.equal(kindOf({ label: '国名', note: 'カナダ' }), null); // 「カナ」を含むだけの言葉
  assert.equal(kindOf({ name: 'kana' }), null); // かなの欄らしいが、ひらがなかカタカナか決められない
  assert.equal(kindOf({ name: 'furigana', id: 'furigana' }), null);
});

test('推測: 弱い手がかり(欄の種類・項目名・name)は、値がそれらしいときだけ使う', () => {
  assert.equal(kindOf({ type: 'tel' }, '０９０ー１２３４ー５６７８'), 'half');
  assert.equal(kindOf({ type: 'email' }, 'ｔａｒｏ＠ｅｘａｍｐｌｅ．ｃｏｍ'), 'half');
  assert.equal(kindOf({ inputmode: 'numeric' }, '１２３'), 'half');
  assert.equal(kindOf({ autocomplete: 'postal-code' }, '１２３－４５６７'), 'half');
  assert.equal(kindOf({ label: '郵便番号' }, '１２３－４５６７'), 'half');
  assert.equal(kindOf({ label: '年齢', note: '数字のみ' }, '２０'), 'half');
  assert.equal(kindOf({ name: 'userTel1' }, '０３'), 'half');
  assert.equal(kindOf({ name: 'zip_code' }, '１２３'), 'half');
  assert.equal(kindOf({ className: 'input zenkaku' }, 'ABC'), 'full');

  assert.equal(guessRule({ label: '電話番号' }, '夜間のみ０９０').reason, 'unsure'); // 番号以外が混ざっている
  assert.equal(kindOf({ name: 'hotel_name' }, 'Ｈｏｔｅｌ'), null); // "tel" を含むだけの名前
  assert.equal(kindOf({ name: 'phonetic_name' }, 'Ｙａｍａｄａ'), null);
  assert.equal(kindOf({ label: 'パスポート番号', name: 'passport_no' }, 'ＴＫ１２３'), null);
});

test('推測: placeholder の入力例に使われている文字を見る', () => {
  assert.equal(kindOf({ placeholder: '例：ヤマダ タロウ' }, 'やまだ たろう'), 'katakana');
  assert.equal(kindOf({ placeholder: '例：やまだ たろう' }, 'ヤマダ タロウ'), 'hiragana');
  assert.equal(kindOf({ placeholder: 'ﾔﾏﾀﾞ ﾀﾛｳ' }, 'ヤマダ タロウ'), 'halfKana');
  assert.equal(kindOf({ placeholder: '例）１２３－４５６７' }, '123-4567'), 'full');
  assert.equal(kindOf({ placeholder: '03-1234-5678' }, '０３ー１２３４ー５６７８'), 'half');
  assert.equal(kindOf({ placeholder: '例：ヤマダ タロウ' }, '山田 たろう'), null); // 値に漢字がある
  assert.equal(kindOf({ placeholder: '山田 太郎' }, 'やまだ たろう'), null); // 漢字の例からは分からない
});

test('推測: pattern 属性に合うようになる変換を選ぶ', () => {
  const rule = guessRule({ label: '会員番号', pattern: '[0-9]{6}' }, '１２３４５６');
  assert.equal(rule.kind, 'half');
  assert.equal(rule.reason, 'pattern');
  assert.equal(kindOf({ pattern: '[ァ-ヶー]+' }, 'やまだ'), 'katakana');
  assert.equal(kindOf({ pattern: '[ぁ-んー]+' }, 'ヤマダ'), 'hiragana');
  assert.equal(kindOf({ pattern: '[^ -~｡-ﾟ]+' }, 'ABC'), 'full');
  assert.equal(kindOf({ pattern: '\\d{3}-\\d{4}' }, '１２３－４５６７'), 'half');
});

test('推測: pattern にすでに合っている値は変更しない', () => {
  assert.equal(guessRule({ pattern: '[0-9０-９]{4}' }, '１２３４').reason, 'patternOk');
  assert.equal(guessRule({ type: 'tel', pattern: '[0-9０-９ー-]+' }, '０９０ー１２３４').reason, 'patternOk');
  // ラベルは「半角」でも、変換すると pattern に合わなくなるなら触らない
  assert.equal(guessRule({ label: '番号(半角)', pattern: '[０-９]+' }, '１２３').reason, 'patternOk');
  // どの変換でも pattern に合わないときは、ラベルの指定に従う
  assert.equal(kindOf({ label: '郵便番号(半角)', pattern: '\\d{7}' }, '１２３－４５６７'), 'half');
  // 壊れた pattern は無視して、ほかの手がかりで判断する
  assert.equal(logic.matchesPattern('[0-9', '1'), null);
  assert.equal(kindOf({ label: '番号(半角)', pattern: '[0-9' }, '１'), 'half');
});

test('推測: パスワードや暗証番号などの欄は、名前やラベルからも見分けて対象外にする', () => {
  const sensitive = [
    { type: 'password' },
    { type: 'text', name: 'password' }, // 「パスワードを表示」で type が text になっている欄
    { type: 'text', id: 'loginPassword' },
    { type: 'text', name: 'pwd' },
    { type: 'text', name: 'user_pin' },
    { type: 'text', autocomplete: 'one-time-code' },
    { type: 'text', autocomplete: 'new-password' },
    { type: 'text', label: 'パスワード(半角英数字)' },
    { type: 'text', label: '暗証番号', note: '半角数字4桁' },
    { type: 'text', label: 'セキュリティコード' },
    { type: 'text', label: 'Security code (CVC)' },
  ];
  for (const hints of sensitive) {
    assert.equal(logic.isSensitive(hints), true, JSON.stringify(hints));
    assert.equal(guessRule(hints, '１２３４').reason, 'sensitive');
  }
  assert.equal(logic.isSensitive({ type: 'text', name: 'passport_no', label: 'パスポート番号' }), false);
  assert.equal(logic.isSensitive({ type: 'text', name: 'shipping', label: 'お届け先' }), false);
});

// ---------- 拡張としての部品 ----------

// shared.js を、偽物の chrome.scripting を置いた箱の中で読み込む。
// frames は { フレーム番号: page.js が読み込み済みか } を表す。
function loadShared(frames, { allFramesFails = false } = {}) {
  const calls = [];
  const chrome = {
    scripting: {
      executeScript: async (details) => {
        calls.push(details);
        if (details.target.allFrames && allFramesFails) throw new Error('Cannot access a frame');
        const ids = details.target.frameIds || (details.target.allFrames ? Object.keys(frames).map(Number) : [0]);
        if (details.files) {
          for (const id of ids) frames[id] = true;
          return ids.map((frameId) => ({ frameId, result: null }));
        }
        return ids.map((frameId) => ({
          frameId,
          result: frames[frameId] ? { command: details.args[0], arg: details.args[1], changes: [] } : null,
        }));
      },
    },
  };
  const box = vm.createContext({ chrome });
  vm.runInContext(read('shared.js') + '\n;globalThis.api = { callPage, PAGE_FILES, MANUAL_KINDS };', box);
  return { ...box.api, calls };
}

test('callPage: まだ読み込んでいないフレームにだけファイルを送り込む', async () => {
  const shared = loadShared({ 0: true, 5: false });
  const replies = await shared.callPage(1, null, 'convertPage');
  assert.deepEqual(replies.map((r) => r.frameId).sort(), [0, 5]);
  const injections = shared.calls.filter((c) => c.files);
  assert.equal(injections.length, 1);
  assert.deepEqual([...injections[0].target.frameIds], [5]);
  assert.deepEqual([...injections[0].files], ['convert.js', 'detect.js', 'page.js']);
});

test('callPage: inject を false にすると、ファイルを送り込まずに尋ねるだけになる', async () => {
  const shared = loadShared({ 0: false });
  const replies = await shared.callPage(1, null, 'report', null, false);
  assert.equal(replies.length, 0);
  assert.equal(shared.calls.filter((c) => c.files).length, 0);
});

test('callPage: 全フレームへの実行に失敗したら、いちばん外側のページだけでやり直す', async () => {
  const shared = loadShared({ 0: false, 7: false }, { allFramesFails: true });
  const replies = await shared.callPage(1, null, 'convertPage');
  assert.deepEqual(replies.map((r) => r.frameId), [0]);
  assert.equal(replies[0].command, 'convertPage');
});

test('callPage: フレームを指定したときは、そのフレームにだけ命令と引数を渡す', async () => {
  const shared = loadShared({ 0: true, 3: true });
  const replies = await shared.callPage(1, [3], 'undo', 42);
  assert.equal(replies.length, 1);
  assert.equal(replies[0].frameId, 3);
  assert.equal(replies[0].arg, 42);
});

test('background: 入力欄用の右クリックメニューを作り、選ばれたフレームで変換を実行する', async () => {
  const menus = [];
  const listeners = {};
  const executed = [];
  const chrome = {
    i18n: { getMessage: (key) => key },
    runtime: {
      onInstalled: { addListener: (fn) => (listeners.installed = fn) },
      onStartup: { addListener: () => {} },
    },
    contextMenus: {
      removeAll: (done) => done(),
      create: (item) => menus.push(item),
      onClicked: { addListener: (fn) => (listeners.clicked = fn) },
    },
    scripting: {
      executeScript: async (details) => {
        executed.push(details);
        return [{ frameId: details.target.frameIds[0], result: { focus: 'done', changes: [] } }];
      },
    },
  };
  const box = vm.createContext({ chrome, console });
  box.importScripts = (file) => vm.runInContext(read(file), box);
  vm.runInContext(read('background.js'), box);

  listeners.installed();
  assert.deepEqual(
    menus.map((m) => m.id),
    ['jfh-root', 'jfh-half', 'jfh-full', 'jfh-katakana', 'jfh-hiragana', 'jfh-halfKana']
  );
  assert.ok(menus.every((m) => m.contexts.length === 1 && m.contexts[0] === 'editable'));

  listeners.clicked({ menuItemId: 'jfh-katakana', frameId: 4 }, { id: 9 });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(executed.length, 1);
  assert.equal(executed[0].target.tabId, 9);
  assert.deepEqual([...executed[0].target.frameIds], [4]);
  assert.deepEqual([...executed[0].args], ['convertFocused', 'katakana']);

  listeners.clicked({ menuItemId: 'jfh-root', frameId: 0 }, { id: 9 }); // 親の項目では何もしない
  listeners.clicked({ menuItemId: 'someone-else', frameId: 0 }, { id: 9 });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(executed.length, 1);
});

test('文言: 英語と日本語でキーがそろい、コードが使うキーはすべて定義されている', () => {
  const en = readJson('_locales/en/messages.json');
  const ja = readJson('_locales/ja/messages.json');
  assert.deepEqual(Object.keys(ja).sort(), Object.keys(en).sort());

  const used = new Set();
  for (const file of ['popup.js', 'popup.html', 'background.js', 'manifest.json']) {
    for (const m of read(file).matchAll(/\bt\('(\w+)'|getMessage\('(\w+)'|data-i18n="(\w+)"|__MSG_(\w+)__|: '(focus\w+)'/g)) {
      used.add(m[1] || m[2] || m[3] || m[4] || m[5]);
    }
  }
  // 'kind_' + 種類、'menu_' + 種類 のように組み立てて使うキー
  const shared = loadShared({});
  for (const kind of shared.MANUAL_KINDS) used.add('kind_' + kind).add('menu_' + kind);
  used.add('kind_noHalfKana');
  used.delete('kind_');
  used.delete('menu_');

  for (const key of used) assert.ok(en[key], `文言がありません: ${key}`);
  for (const key of Object.keys(en)) assert.ok(used.has(key), `使われていない文言です: ${key}`);
});

test('manifest: 参照しているファイルが存在し、説明文はストアの上限(132文字)以内', () => {
  const manifest = readJson('manifest.json');
  const files = [
    ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon),
    manifest.action.default_popup,
    manifest.background.service_worker,
  ];
  for (const file of files) assert.ok(fs.existsSync(path.join(root, file)), `ありません: ${file}`);
  for (const locale of ['en', 'ja']) {
    const description = readJson(`_locales/${locale}/messages.json`).extDescription.message;
    assert.ok(description.length <= 132, `${locale} の説明文が長すぎます(${description.length}文字)`);
  }
});

test('manifest: 権限は3つだけで、サイトへの常時アクセス権限を持たない', () => {
  const manifest = readJson('manifest.json');
  assert.deepEqual(manifest.permissions, ['activeTab', 'scripting', 'contextMenus']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.optional_host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
});

test('約束: 保存・通信・フォーム送信・innerHTML を行うコードが含まれていない', () => {
  const forbidden = [
    /innerHTML|outerHTML|insertAdjacentHTML|document\.write/,
    /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/,
    /chrome\.storage|localStorage|sessionStorage|indexedDB|document\.cookie/,
    /\.submit\s*\(|requestSubmit|\.click\s*\(/,
  ];
  for (const file of ['convert.js', 'detect.js', 'page.js', 'shared.js', 'popup.js', 'background.js']) {
    // コメントは日本語の説明なので除き、実際に動くコードだけを調べる。
    const code = read(file).replace(/\/\/.*$/gm, '');
    for (const pattern of forbidden) {
      assert.ok(!pattern.test(code), `${file} に ${pattern} が含まれています`);
    }
  }
});

test('page.js: 対象にする欄の種類に password が入っていない', () => {
  const types = read('page.js').match(/const TEXT_TYPES = \[(.*?)\]/)[1];
  assert.equal(types, "'text', 'search', 'tel', 'url', 'email'");
});
