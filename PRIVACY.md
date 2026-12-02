# Privacy Policy — Japan Form Helper

Effective date: December 2, 2026

[日本語は下にあります](#プライバシーポリシー日本語)

## Summary

Japan Form Helper does not save what you type and does not send it to the developer or to any third party. It has no servers, no analytics, and no ads.

## What data the extension handles

When you click **Fix fields on this page**, or choose a conversion from the right-click menu or the popup, the extension reads the following from the tab you are looking at:

- the text in the page's text fields (`<input>` and `<textarea>`)
- the labels, notes, placeholders and attributes around those fields, to work out which kind of characters each field asks for

It then writes the converted text back into those fields.

The extension reads a page only at the moment you click, and only that tab. It never reads password inputs, and it never changes fields that look like a PIN, a security code or a one-time code. It does not read your browsing history.

## Where the data is kept

Nowhere permanent. To let you undo a change, the text a field had before the conversion is kept in the memory of that page and shown in the popup. It disappears when the page is reloaded or closed. The extension does not use Chrome's extension storage, cookies, or any other storage.

## How the data is used

Only to convert the characters in the fields and to show you the list of changes.

## What the extension does not do

- It does not transmit any data to the developer or to third parties.
- It does not sell or share data.
- It does not use analytics, tracking, or advertising.
- It does not load or run code from the internet.
- It does not submit forms.

## Permissions

| Permission | Purpose |
|---|---|
| `activeTab` | Temporary access to the current tab, only when you click the extension icon or its right-click menu. |
| `scripting` | Run the bundled conversion code in that tab. |
| `contextMenus` | Add the conversion items to the right-click menu of text fields. |

The extension requests no host permissions and has no standing access to any website.

## Changes to this policy

Changes will be published in this file. The history is public in the repository.

## Contact

Open an issue at https://github.com/kotakota914/japan-form-helper/issues

---

# プライバシーポリシー(日本語)

施行日:2026年12月2日

## 概要

Japan Form Helper は、入力した内容を保存せず、開発者にも第三者にも送信しません。サーバー、アクセス解析、広告はいずれも使っていません。

## 拡張が扱うデータ

**このページの入力欄を直す** を押したとき、または右クリックメニューやポップアップから変換を選んだとき、表示中のタブから次の情報を読み取ります。

- ページのテキスト入力欄(`<input>` と `<textarea>`)に入力されている文字
- 各欄が求めている文字の種類を判断するための、欄のまわりのラベル、注意書き、placeholder、属性

そのうえで、変換した文字をその欄に書き戻します。

ページを読むのは、ボタンやメニューを押した瞬間の、そのタブだけです。パスワード欄は読みません。暗証番号、セキュリティコード、ワンタイムコードらしい欄は変更しません。閲覧履歴は読み取りません。

## データの保持場所

恒久的な保存場所はありません。変更を元に戻せるように、変換前の文字をそのページのメモリ上に保持し、ポップアップに表示します。ページを再読み込みするか閉じると消えます。Chrome の拡張用保存領域、Cookie、その他の保存の仕組みは使いません。

## データの利用目的

入力欄の文字を変換することと、変更の一覧を表示することだけに使います。

## 行わないこと

- 開発者や第三者へのデータ送信は行いません。
- データの販売や共有は行いません。
- アクセス解析、追跡、広告は使いません。
- インターネット上のコードを読み込んで実行することはありません。
- フォームの送信は行いません。

## 権限

| 権限 | 目的 |
|---|---|
| `activeTab` | 拡張のアイコンか右クリックメニューを押したときに限り、表示中のタブに一時的にアクセスするため。 |
| `scripting` | そのタブで、同梱の変換用コードを実行するため。 |
| `contextMenus` | テキスト入力欄の右クリックメニューに変換の項目を追加するため。 |

サイトへのアクセス権限(ホスト権限)は要求しません。どの Web サイトにも常時アクセスできません。

## ポリシーの変更

変更はこのファイルで公開します。変更履歴はリポジトリで誰でも確認できます。

## 連絡先

https://github.com/kotakota914/japan-form-helper/issues に Issue を作成してください。
