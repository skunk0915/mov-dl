// Offscreen Document: DOMが必要な処理（Fetch, Hash計算, Object URL生成）を代行します
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'process-video') {
    processVideo(message.url).then(sendResponse);
    return true; // 非同期レスポンス
  } else if (message.type === 'revoke-object-url') {
    URL.revokeObjectURL(message.url);
    sendResponse({ success: true });
  }
});

async function processVideo(videoUrl) {
  try {
    console.log('[Offscreen] フェッチ開始:', videoUrl);
    const response = await fetch(videoUrl);
    if (!response.ok) throw new Error(`HTTPエラー: ${response.status}`);

    const blob = await response.blob();
    const arrayBuffer = await blob.arrayBuffer();

    // SHA-256ハッシュを計算
    const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

    // 拡張子の判別
    let extension = '.mp4';
    const contentType = response.headers.get('content-type');
    if (contentType) {
      if (contentType.includes('video/webm')) extension = '.webm';
      else if (contentType.includes('video/ogg')) extension = '.ogv';
      else if (contentType.includes('video/mp4')) extension = '.mp4';
    } else {
      const urlMatch = videoUrl.match(/\.([a-z0-9]+)(?:[\?#]|$)/i);
      if (urlMatch) extension = `.${urlMatch[1]}`;
    }

    // ダウンロード用のURLを生成
    const blobUrl = URL.createObjectURL(blob);
    
    console.log('[Offscreen] 処理完了:', hashHex);
    return {
      success: true,
      hash: hashHex,
      extension: extension,
      url: blobUrl
    };

  } catch (error) {
    console.error('[Offscreen] エラー:', error);
    return { success: false, error: error.message };
  }
}
