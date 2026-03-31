// content_scriptからのメッセージを受信
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'download') {
    const { url, filename } = request;

    console.log('[Video Downloader Background] ダウンロードリクエスト受信');
    console.log('[Video Downloader Background] URL:', url);
    console.log('[Video Downloader Background] ファイル名:', filename);

    // ダウンロードを開始
    chrome.downloads.download({
      url: url,
      filename: filename,
      conflictAction: 'uniquify', // 同名ファイルがある場合は連番を付ける
      saveAs: false // 保存ダイアログを表示しない（自動ダウンロード）
    }, (downloadId) => {
      if (chrome.runtime.lastError) {
        console.error('[Video Downloader Background] ダウンロードエラー:', chrome.runtime.lastError);
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        console.log('[Video Downloader Background] ダウンロード開始成功');
        console.log('[Video Downloader Background] Download ID:', downloadId);
        console.log('[Video Downloader Background] ファイル名:', filename);
        sendResponse({ success: true, downloadId: downloadId });
      }
    });

    // 非同期レスポンスのため true を返す
    return true;
  }
});

// 拡張機能のインストール時
chrome.runtime.onInstalled.addListener(() => {
  console.log('Video Downloader がインストールされました');

  // コンテキストメニューの作成
  chrome.contextMenus.create({
    id: 'reset-download-history',
    title: 'ダウンロード履歴をリセット',
    contexts: ['all']
  });
});

// コンテキストメニューのクリック
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'reset-download-history') {
    chrome.storage.local.clear(() => {
      console.log('[Video Downloader Background] ダウンロード履歴をクリアしました');
    });
  }
});
