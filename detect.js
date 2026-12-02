// 入力欄が「どの種類の文字を求めているか」を、ラベルなどの手がかりから推測する。
// ページ(DOM)には触らず、文字列だけを受け取って判断する関数にしてあるので、
// ブラウザなしでテストできる。convert.js の関数を使う。
//
// 手がかり(hints)の形:
//   { type, name, id, className, autocomplete, inputmode, pattern, placeholder, label, note }
// 返す値の形:
//   { kind: 'half' | 'full' | 'katakana' | 'hiragana' | 'halfKana' | 'noHalfKana' | null,
//     reason: 判断の理由を表す短い名前 }
// kind が null のときは「自信がないので変更しない」という意味。

// 手がかりの文章を比べやすい形にそろえる(半角カナ→全角カナ、全角英数→半角、小文字)。
function normalizeHint(text) {
  return toHalfWidth(halfKanaToFull(String(text || '')))
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

// 文章の中から探す言葉。上にあるものほど先に探し、見つけた部分は消してから次を探す。
// (「全角カナ」を先に見つけておけば、あとで「全角」と「カナ」に二重に数えずに済む)
const TERMS = [
  ['halfKana', /半角\s*(?:カタカナ|カナ|片仮名)|half[- ]?width (?:katakana|kana)/g],
  ['fullKana', /全角\s*(?:カタカナ|カナ|片仮名)|full[- ]?width (?:katakana|kana)/g],
  ['fullHira', /全角\s*(?:ひらがな|かな|平仮名)|full[- ]?width hiragana/g],
  ['full', /全角|full[- ]?width|zenkaku|double[- ]byte/g],
  ['half', /半角|half[- ]?width|hankaku|single[- ]byte/g],
  ['katakana', /カタカナ|片仮名|katakana|カナ(?![ダリル])/g], // 「カナダ」などは除く
  ['hiragana', /ひらがな|平仮名|hiragana/g],
  ['furiKata', /フリガナ|ヨミガナ/g],
  ['furiHira', /ふりがな|よみがな/g],
];

// 「半角は使えません」のように、その文字種を禁止している書き方かどうかを調べる。
// 日本語は言葉のうしろ(「半角不可」)、英語は前(not half-width)に否定が来る。
// 「半角以外は入力できません」は二重の否定なので、結局「半角で」という意味になる。
function isForbidden(text, start, end) {
  // 見るのは同じ文の中だけ。句読点やかっこ、次の「全角」「半角」などが出てきたらそこで区切る。
  const after = text
    .slice(end, end + 40)
    .split(/[、。,.()!?\n・\/]|全角|半角|カタカナ|ひらがな|full[- ]?width|half[- ]?width/)[0];
  const before = text.slice(Math.max(0, start - 30), start).split(/[。.!?;\n]/).pop();
  let flips = 0;
  if (/以外/.test(after)) flips++;
  if (
    /不可|できません|出来ません|できない|いただけません|頂けません|使えません|しないで|ではなく|でなく|禁止|ng/.test(after) ||
    /\b(?:is|are) (?:not|invalid)|\bcannot be|\bcan't be|\bnot (?:allowed|accepted|supported)/.test(after) ||
    /\b(?:not|never|don't|do not|cannot|can't|without|avoid|instead of)\b[^,]*$/.test(before)
  ) {
    flips++;
  }
  return flips === 1;
}

// ラベルや注意書きの文章から、求められている種類を読み取る。
// 返す値: { kind } / { conflict: true }(書かれている内容が食い違う)/ {}(手がかりなし)
function readText(rawText) {
  const text = normalizeHint(rawText);
  let rest = text;
  const wanted = new Set(); // 「〜で入力」と求められているもの
  const forbidden = new Set(); // 「〜は不可」と禁止されているもの
  for (const [name, pattern] of TERMS) {
    for (const match of rest.matchAll(pattern)) {
      const end = match.index + match[0].length;
      (isForbidden(text, match.index, end) ? forbidden : wanted).add(name);
    }
    rest = rest.replace(pattern, (found) => ' '.repeat(found.length));
  }

  const wantsFull = wanted.has('full') || wanted.has('fullKana') || wanted.has('fullHira');
  const wantsHalf = wanted.has('half');

  if (wanted.has('halfKana')) {
    return wantsFull ? { conflict: true } : { kind: 'halfKana' };
  }

  // 文字の名前(カタカナ・ひらがな)は、項目の名前(フリガナ・ふりがな)より優先する。
  // 例:「ふりがな(カタカナで入力)」はカタカナ。
  const katakana = wanted.has('katakana') || wanted.has('fullKana');
  const hiragana = wanted.has('hiragana') || wanted.has('fullHira');
  let script = null;
  if (katakana && hiragana) return { conflict: true };
  if (katakana) script = 'katakana';
  else if (hiragana) script = 'hiragana';
  else if (wanted.has('furiKata') && wanted.has('furiHira')) return { conflict: true };
  else if (wanted.has('furiKata')) script = 'katakana';
  else if (wanted.has('furiHira')) script = 'hiragana';

  if (script === 'katakana') {
    // 「フリガナ(半角)」は半角カナのこと。
    return { kind: wantsHalf && !wantsFull ? 'halfKana' : 'katakana' };
  }
  if (script === 'hiragana') {
    return wantsHalf && !wantsFull ? { conflict: true } : { kind: 'hiragana' };
  }

  if (wantsFull && wantsHalf) return { conflict: true }; // 例:「全角・半角どちらでも可」
  if (wantsFull) return { kind: 'full' };
  if (wantsHalf) return { kind: 'half' };
  if (forbidden.has('half')) return { kind: 'full' }; // 例:「半角不可」
  if (forbidden.has('full')) return { kind: 'half' }; // 例:「全角文字は使用できません」
  if (forbidden.has('halfKana')) return { kind: 'noHalfKana' }; // 例:「半角カナは使用できません」
  return {};
}

// name や id などを単語に分ける。例: codeWords('userTel1') → ['user', 'tel']
function codeWords(...values) {
  return values
    .join(' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
}

// パスワードや暗証番号など、中身に触れてはいけない欄かどうか。
// 「パスワードを表示」ボタンで type が text に変わっている欄も、名前やラベルから見分ける。
function isSensitive(hints) {
  if (String(hints.type || '').toLowerCase() === 'password') return true;
  if (/password|one-time-code|cc-csc/.test(String(hints.autocomplete || '').toLowerCase())) return true;
  const code = [hints.name, hints.id].join(' ').toLowerCase();
  if (/password|passwd|pwd|passcode|passphrase/.test(code)) return true;
  const words = codeWords(hints.name, hints.id);
  if (words.some((w) => /^(?:pass|secret|token|otp|pin|pincode|cvv|cvc|csc|captcha)$/.test(w))) {
    return true;
  }
  const text = normalizeHint([hints.label, hints.note, hints.placeholder].join(' '));
  return /パスワード|暗証|セキュリティコード|認証コード|確認コード|ワンタイム|password|passcode|security code|verification code|\bpin\b|\bcvc\b|\bcvv\b/.test(
    text
  );
}

// placeholder に書かれた入力例(「例:ヤマダ タロウ」など)が、どの文字で書かれているかを見る。
function readSample(placeholder) {
  const sample = String(placeholder || '').replace(/記入例|入力例|例|e\.g\.|ex\.|[:：()（）\s　]/gi, '');
  if (!sample) return null;
  if (/^[ァ-ヶー・]+$/.test(sample)) return 'katakana';
  if (/^[ぁ-ゖー・]+$/.test(sample)) return 'hiragana';
  if (/^[｡-ﾟ]+$/.test(sample)) return 'halfKana';
  if (/[０-９Ａ-Ｚａ-ｚ]/.test(sample) && !/[0-9A-Za-z]/.test(sample)) return 'full';
  if (/^[\x21-\x7e]+$/.test(sample) && /[0-9@]/.test(sample)) return 'half';
  return null;
}

// はっきり書かれてはいないが、欄の性質から見当がつく場合の推測(弱い手がかり)。
function readWeakHints(hints) {
  const type = String(hints.type || '').toLowerCase();
  const inputmode = String(hints.inputmode || '').toLowerCase();
  const autocomplete = String(hints.autocomplete || '').toLowerCase();
  if (['email', 'tel', 'url'].includes(type)) return { kind: 'half', reason: 'type' };
  if (['numeric', 'decimal', 'tel', 'email', 'url'].includes(inputmode)) return { kind: 'half', reason: 'type' };
  if (/(?:^|\s)(?:tel|postal-code|email|url|cc-number|cc-exp|bday)/.test(autocomplete)) {
    return { kind: 'half', reason: 'type' };
  }

  const text = normalizeHint([hints.label, hints.note].join(' '));
  if (/電話|携帯番号|fax|郵便番号|〒|メール|e-?mail|数字|\bphone\b|telephone|postal code|\bzip\b|post ?code|カード番号|card number/.test(text)) {
    return { kind: 'half', reason: 'label' };
  }

  // name / id に含まれる英単語。例: name="tel1"、id="zipCode"
  const words = codeWords(hints.name, hints.id);
  if (words.some((w) => /^(?:tel|phone(?!tic)|mobile|fax|zip|postal|postcode|yubin|e?mail)/.test(w))) {
    return { kind: 'half', reason: 'name' };
  }
  // 入力チェック用のライブラリは class="zenkaku" のような目印を付けることがあるので、class も見る。
  const marks = codeWords(hints.name, hints.id, hints.className);
  if (marks.includes('hankaku')) return { kind: 'half', reason: 'name' };
  if (marks.includes('zenkaku')) return { kind: 'full', reason: 'name' };
  if (marks.includes('katakana')) return { kind: 'katakana', reason: 'name' };
  if (marks.includes('hiragana')) return { kind: 'hiragana', reason: 'name' };

  const sample = readSample(hints.placeholder);
  if (sample) return { kind: sample, reason: 'sample' };
  return null;
}

// 弱い手がかりのときだけ行う確認。入力済みの値そのものが、その種類らしく見えるか。
// 例: 電話番号らしい欄でも、値に漢字が混ざっていたら手を出さない。
function fitsValue(kind, value) {
  if (kind === 'half') return /^[\x20-\x7e]*$/.test(toHalfWidth(value));
  if (kind === 'full') return /^[\x20-\x7e｡-ﾟ！-～　]*$/.test(value);
  return /^[ぁ-ゖァ-ヺー・｡-ﾟ゛゜\s]*$/.test(value); // かなの種類: 値がかなだけでできているか
}

// HTML の pattern 属性(入力できる形を正規表現で決める仕組み)に、値が合っているか。
// 合う: true / 合わない: false / pattern が読めない: null
function matchesPattern(pattern, value) {
  for (const flags of ['v', 'u', '']) {
    try {
      return new RegExp('^(?:' + pattern + ')$', flags).test(value);
    } catch (error) {
      // このフラグでは読めない書き方だったので、次のフラグで試す
    }
  }
  return null;
}

const ALL_KINDS = ['half', 'full', 'katakana', 'hiragana', 'halfKana', 'noHalfKana'];

// ここが入口。手がかりと現在の値から、どの変換をするか(またはしないか)を決める。
function guessRule(hints, value) {
  const none = (reason) => ({ kind: null, reason });
  if (isSensitive(hints)) return none('sensitive');

  const hasPattern = Boolean(hints.pattern) && value !== '';
  const patternOk = hasPattern ? matchesPattern(hints.pattern, value) : null;

  // 1. ラベル・注意書き・placeholder に、はっきり書かれている場合
  const stated = readText([hints.label, hints.note, hints.placeholder].join(' '));
  if (stated.conflict) return none('conflict');
  if (stated.kind) {
    // いまの値がすでに pattern に合っていて、変換するとかえって合わなくなるなら触らない。
    if (patternOk && !matchesPattern(hints.pattern, convertText(stated.kind, value))) {
      return none('patternOk');
    }
    return { kind: stated.kind, reason: 'text' };
  }

  // 2. pattern 属性がある場合: 値がすでに合っていれば何もしない。
  //    合っていなければ、どの変換をすれば合うようになるかを順に試す。
  if (patternOk === true) return none('patternOk');
  if (patternOk === false) {
    for (const kind of ALL_KINDS) {
      const converted = convertText(kind, value);
      if (converted !== value && matchesPattern(hints.pattern, converted)) {
        return { kind, reason: 'pattern' };
      }
    }
  }

  // 3. 弱い手がかりしかない場合: 値がその種類らしく見えるときだけ採用する。
  const weak = readWeakHints(hints);
  if (!weak) return none('noHint');
  return fitsValue(weak.kind, value) ? weak : none('unsure');
}
