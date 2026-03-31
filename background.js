// content_scriptからのメッセージを受信
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'download') {
    const { url } = request;

    console.log('[Video Downloader Background] ダウンロードリクエスト受信:', url);

    // 非同期でハッシュ計算とダウンロードを実行
    processDownload(url, sendResponse);

    // 非同期レスポンスのため true を返す
    return true;
  }
});

async function processDownload(url, sendResponse) {
  try {
    console.log('[Video Downloader Background] Offscreen Documentに処理を依頼:', url);

    // Offscreen Document を作成してハッシュ計算と URL 生成を依頼
    await ensureOffscreenDocument();
    
    const offscreenResponse = await chrome.runtime.sendMessage({
      type: 'process-video',
      url: url
    });

    if (!offscreenResponse.success) {
      throw new Error(offscreenResponse.error || '不明なエラーが発生しました');
    }

    const { hash, extension, url: blobUrl } = offscreenResponse;
    const filename = `${hash}${extension}`;
    console.log('[Video Downloader Background] 処理完了:', filename);

    // ダウンロード実行
    chrome.downloads.download({
      url: blobUrl,
      filename: filename,
      conflictAction: 'uniquify', 
      saveAs: false
    }, (downloadId) => {
      // ダウンロード開始後にObject URLを解放
      setTimeout(async () => {
        await chrome.runtime.sendMessage({ type: 'revoke-object-url', url: blobUrl });
      }, 20000); // 余裕を持って20秒に設定

      if (chrome.runtime.lastError) {
        console.error('[Video Downloader Background] ダウンロードエラー:', chrome.runtime.lastError);
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        console.log('[Video Downloader Background] ダウンロード開始成功 ID:', downloadId);
        sendResponse({ success: true, downloadId: downloadId, filename: filename });
      }
    });

  } catch (error) {
    console.error('[Video Downloader Background] 処理中にエラーが発生しました:', error);
    sendResponse({ success: false, error: error.message });
  }
}

// Offscreen Document管理用のヘルパー関数
let creatingOffscreen;
async function ensureOffscreenDocument() {
  const existingPath = 'offscreen.html';
  if (await chrome.offscreen.hasDocument()) return;
  
  if (creatingOffscreen) {
    await creatingOffscreen;
  } else {
    creatingOffscreen = chrome.offscreen.createDocument({
      url: existingPath,
      reasons: ['BLOBS'],
      justification: 'Creating Object URL for downloads'
    });
    await creatingOffscreen;
    creatingOffscreen = null;
  }
}

// 拡張機能のインストール時
chrome.runtime.onInstalled.addListener(() => {
  console.log('Video Downloader がインストールされました（ハッシュファイル名版）');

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

