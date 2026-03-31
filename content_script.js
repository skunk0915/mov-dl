// ダウンロード済みのURLを追跡
const downloadedUrls = new Set();

// 現在の連番
let currentSequence = 1;

// 初期化完了フラグ
let initialized = false;

// URLを正規化（クエリパラメータを除外して基本URLのみ取得）
function normalizeUrl(url) {
  try {
    const urlObj = new URL(url);
    // クエリパラメータとフラグメントを除外
    return urlObj.origin + urlObj.pathname;
  } catch (e) {
    console.error('[Video Downloader] URL正規化失敗:', e);
    return url;
  }
}

// ストレージから既存のダウンロード履歴と連番を読み込み
function loadFromStorage() {
  chrome.storage.local.get(['downloadedUrls', 'videoSequence'], (result) => {
    downloadedUrls.clear(); // 既存のものをクリア
    if (result.downloadedUrls) {
      result.downloadedUrls.forEach(url => downloadedUrls.add(url));
    }
    if (result.videoSequence) {
      currentSequence = result.videoSequence;
    } else {
      currentSequence = 1; // 存在しない場合は1にリセット
    }
    initialized = true;
    console.log('[Video Downloader] 初期化完了 - 現在の連番:', currentSequence);
    console.log('[Video Downloader] ダウンロード済みURL数:', downloadedUrls.size);
  });
}

loadFromStorage();

// ストレージの変更を監視
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local') {
    // 全てクリアされた、またはdownloadedUrls/videoSequenceが削除・変更された場合
    if (!changes.downloadedUrls || !changes.videoSequence) {
       // 全クリアの場合は個別プロパティがundefinedになることがあるため、再読み込み
       loadFromStorage();
    }
  }
});

// 5桁の連番ファイル名を生成
function getSequentialFilename() {
  const sequenceStr = String(currentSequence).padStart(5, '0');
  const filename = `${sequenceStr}.mp4`;

  console.log('[Video Downloader] 連番ファイル名生成:', filename);

  // 連番をインクリメント
  currentSequence++;

  // ストレージに保存
  chrome.storage.local.set({
    videoSequence: currentSequence
  });

  return filename;
}

// videoタグをチェックしてダウンロード
function checkAndDownloadVideos() {
  // 初期化完了まで待つ
  if (!initialized) {
    return;
  }

  const videos = document.querySelectorAll('video');

  videos.forEach((video) => {
    // srcまたはcurrentSrcから動画URLを取得
    const videoUrl = video.currentSrc || video.src;

    if (!videoUrl || videoUrl === '') {
      // sourceタグもチェック
      const sources = video.querySelectorAll('source');
      sources.forEach((source) => {
        const sourceUrl = source.src;
        if (sourceUrl) {
          const normalizedUrl = normalizeUrl(sourceUrl);
          if (!downloadedUrls.has(normalizedUrl)) {
            processVideoUrl(sourceUrl, normalizedUrl);
          }
        }
      });
      return;
    }

    // URLを正規化してチェック
    const normalizedUrl = normalizeUrl(videoUrl);

    // すでにダウンロード済みの場合はスキップ
    if (downloadedUrls.has(normalizedUrl)) {
      return;
    }

    processVideoUrl(videoUrl, normalizedUrl);
  });
}

// 動画URLを処理してダウンロード
function processVideoUrl(videoUrl, normalizedUrl) {
  // データURLやblobは除外
  if (videoUrl.startsWith('data:') || videoUrl.startsWith('blob:')) {
    console.log('[Video Downloader] データURL/Blob URLはスキップ:', videoUrl);
    return;
  }

  // 正規化URLで再度チェック（念のため二重チェック）
  if (downloadedUrls.has(normalizedUrl)) {
    console.log('[Video Downloader] 既にダウンロード済み（スキップ）:', normalizedUrl);
    return;
  }

  // ダウンロードリクエストを送る前にURLを記録（重複防止）
  downloadedUrls.add(normalizedUrl);

  // ストレージに保存
  chrome.storage.local.set({
    downloadedUrls: Array.from(downloadedUrls)
  });

  const filename = getSequentialFilename();

  console.log('[Video Downloader] 動画を検出:', videoUrl);
  console.log('[Video Downloader] 正規化URL:', normalizedUrl);
  console.log('[Video Downloader] ファイル名:', filename);

  // background.jsにダウンロードリクエストを送信
  chrome.runtime.sendMessage({
    action: 'download',
    url: videoUrl,
    filename: filename
  }, (response) => {
    if (response && response.success) {
      console.log('[Video Downloader] ダウンロード開始成功:', filename);
    } else {
      console.error('[Video Downloader] ダウンロード失敗:', response?.error);
      // ダウンロード失敗時はURLを削除（再試行可能にする）
      downloadedUrls.delete(normalizedUrl);
      chrome.storage.local.set({
        downloadedUrls: Array.from(downloadedUrls)
      });
    }
  });
}

// 1秒おきにvideoタグをチェック
setInterval(checkAndDownloadVideos, 1000);

// 初回実行
checkAndDownloadVideos();

console.log('Video Downloader: 動画の監視を開始しました');
