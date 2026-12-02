// 裏方(サービスワーカー)。右クリックメニューを用意し、選ばれたら変換を実行する。
// 常に動き続けるわけではなく、下のイベントが起きたときだけ Chrome に起こされる。
importScripts('shared.js');

const MENU_PREFIX = 'jfh-';

// 入力欄を右クリックしたときだけ出るメニューを作る(contexts: ['editable'] がその指定)。
// 作り直すたびに重複しないよう、いったん全部消してから登録する。
function createMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_PREFIX + 'root',
      title: chrome.i18n.getMessage('menuRoot'),
      contexts: ['editable'],
    });
    for (const kind of MANUAL_KINDS) {
      chrome.contextMenus.create({
        id: MENU_PREFIX + kind,
        parentId: MENU_PREFIX + 'root',
        title: chrome.i18n.getMessage('menu_' + kind),
        contexts: ['editable'],
      });
    }
  });
}

chrome.runtime.onInstalled.addListener(createMenus); // インストール・更新されたとき
chrome.runtime.onStartup.addListener(createMenus); // Chrome を起動したとき

// メニューの項目が選ばれたら、右クリックされた欄があるフレームの中で変換する。
// メニューを選ぶ操作によって、そのタブに限った一時的な許可(activeTab)が与えられる。
chrome.contextMenus.onClicked.addListener((info, tab) => {
  const kind = String(info.menuItemId).slice(MENU_PREFIX.length);
  if (!tab || !MANUAL_KINDS.includes(kind)) return;
  callPage(tab.id, [info.frameId || 0], 'convertFocused', kind).catch((error) => {
    console.warn(error); // ブラウザの設定画面など、拡張が動けないページでは失敗する
  });
});
