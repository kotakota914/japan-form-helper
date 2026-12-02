// 文字の種類を変換する関数をまとめたファイル。
// どの関数も「文字列を受け取って、変換した文字列を返す」だけで、ブラウザの機能は使わない。
// そのため、ページの中(page.js)でもテスト(Node.js)でも同じものが動く。

// 半角カナと全角カナの対応表。同じ位置にある文字どうしが対応する。
const HALF_KANA =
  '｡｢｣､･ｦｧｨｩｪｫｬｭｮｯｰｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝﾞﾟ';
const FULL_KANA =
  '。「」、・ヲァィゥェォャュョッーアイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン゛゜';

// 濁点(゛)・半濁点(゜)がつく文字の対応表。例: VOICED['カ'] は 'ガ'。
// Unicode(文字に番号を振った規格)では「カ」の次が「ガ」、「ハ」の次が「バ」、その次が「パ」
// という並びになっているので、文字の番号に 1 や 2 を足して作っている。
const VOICED = { ウ: 'ヴ', ワ: 'ヷ', ヲ: 'ヺ' };
const SEMI_VOICED = {};
for (const ch of 'カキクケコサシスセソタチツテトハヒフヘホ') {
  VOICED[ch] = String.fromCharCode(ch.charCodeAt(0) + 1);
}
for (const ch of 'ハヒフヘホ') {
  SEMI_VOICED[ch] = String.fromCharCode(ch.charCodeAt(0) + 2);
}

// 全角カナ → 半角カナ の対応表。濁点つきは2文字になる(例: 'ガ' → 'ｶﾞ')。
const TO_HALF_KANA = {};
for (let i = 0; i < FULL_KANA.length; i++) TO_HALF_KANA[FULL_KANA[i]] = HALF_KANA[i];
for (const base of Object.keys(VOICED)) TO_HALF_KANA[VOICED[base]] = TO_HALF_KANA[base] + 'ﾞ';
for (const base of Object.keys(SEMI_VOICED)) TO_HALF_KANA[SEMI_VOICED[base]] = TO_HALF_KANA[base] + 'ﾟ';
TO_HALF_KANA['゙'] = 'ﾞ'; // 前の文字に重ねて表示される「結合用」の濁点
TO_HALF_KANA['゚'] = 'ﾟ'; // 同じく結合用の半濁点

// ハイフンとして入力されがちな、見た目のよく似た記号。
// (全角ハイフン「－」は下の toHalfWidth で英数字と同じ規則によって変換される)
const HYPHEN_LIKE = '‐‑‒–—―−';

const isDigit = (ch) => ch !== undefined && /[0-9０-９]/.test(ch);
const isKana = (ch) => ch !== undefined && /[ぁ-ゖァ-ヺｦ-ﾟ]/.test(ch);

// 半角カナ → 全角カナ。例: 'ﾔﾏﾀﾞ' → 'ヤマダ'
// 半角では「ﾀ」と「ﾞ」が別々の文字なので、次の文字を見て1文字にまとめる。
function halfKanaToFull(text) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const index = HALF_KANA.indexOf(text[i]);
    if (index === -1) {
      out += text[i];
      continue;
    }
    let full = FULL_KANA[index];
    const next = text[i + 1];
    if (next === 'ﾞ' && VOICED[full]) {
      full = VOICED[full];
      i++; // 濁点の分を読み飛ばす
    } else if (next === 'ﾟ' && SEMI_VOICED[full]) {
      full = SEMI_VOICED[full];
      i++;
    }
    out += full;
  }
  return out;
}

// 全角カナ → 半角カナ。例: 'ヤマダ' → 'ﾔﾏﾀﾞ'(「ヶ」など半角に無い文字はそのまま残す)
function fullKanaToHalf(text) {
  let out = '';
  for (const ch of text) out += TO_HALF_KANA[ch] || ch;
  return out;
}

// ひらがな → カタカナ。Unicode ではカタカナがひらがなのちょうど 0x60(96)番うしろに並んでいる。
function hiraganaToKatakana(text) {
  return text.replace(/[ぁ-ゖゝゞ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60));
}

// カタカナ → ひらがな。長音「ー」はどちらでも同じ文字なので変えない。
function katakanaToHiragana(text) {
  return text.replace(/[ァ-ヶヽヾ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

// 全角 → 半角(英字・数字・記号・スペース・ハイフン類)。かなや漢字は変えない。
function toHalfWidth(text) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const code = ch.charCodeAt(0);
    if (code >= 0xff01 && code <= 0xff5e) {
      // 全角の「！」〜「～」は、半角の「!」〜「~」のちょうど 0xFEE0 番うしろに並んでいる。
      out += String.fromCharCode(code - 0xfee0);
    } else if (ch === '　') {
      out += ' '; // 全角スペース
    } else if (HYPHEN_LIKE.includes(ch)) {
      out += '-';
    } else if (ch === '〜') {
      out += '~'; // 波ダッシュ「〜」
    } else if (ch === 'ー' && isHyphenContext(text, i)) {
      out += '-';
    } else {
      out += ch;
    }
  }
  return out;
}

// 長音「ー」をハイフンのつもりで入力したとみなせるか。
// 「０９０ー１２３４」のように数字にはさまれた場合だけ true。「センター１」の長音は残す。
function isHyphenContext(text, i) {
  if (isDigit(text[i - 1])) return true;
  return isDigit(text[i + 1]) && !isKana(text[i - 1]);
}

// 半角 → 全角(英字・数字・記号・スペース・半角カナ)。
function toFullWidth(text) {
  let out = '';
  for (const ch of halfKanaToFull(text)) {
    const code = ch.charCodeAt(0);
    if (code >= 0x21 && code <= 0x7e) out += String.fromCharCode(code + 0xfee0);
    else if (ch === ' ') out += '　';
    else out += ch;
  }
  return out;
}

const spacesToFullWidth = (text) => text.replace(/ /g, '　');

// 変換の種類(kind)と、その中身。画面のボタンや右クリックメニューの1項目が1つに対応する。
const CONVERTERS = {
  half: toHalfWidth,
  full: toFullWidth,
  // フリガナ欄は全角スペースしか受け付けないことが多いので、スペースも全角にそろえる。
  katakana: (text) => spacesToFullWidth(hiraganaToKatakana(halfKanaToFull(text))),
  hiragana: (text) => spacesToFullWidth(katakanaToHiragana(halfKanaToFull(text))),
  // 先に英数字を半角にしてから、かなを半角カナにする。
  halfKana: (text) => fullKanaToHalf(hiraganaToKatakana(toHalfWidth(text))),
  // 「半角カナは使えません」とだけ書かれた欄のための、いちばん控えめな変換。
  noHalfKana: halfKanaToFull,
};

// kind で指定した種類に変換する。知らない kind のときは何も変えない。
function convertText(kind, text) {
  const converter = CONVERTERS[kind];
  return converter ? converter(String(text)) : String(text);
}
