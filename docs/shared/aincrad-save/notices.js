// 不能保存時給玩家看的提示。save.js 與 floor-save.js 的樓層共用同一份文字；沒有其他相依。
// IndexedDB 不能用時給玩家看的提示（樓層自己決定怎麼顯示）
export const STORAGE_NOTICE = {
  zh: '這個瀏覽器目前無法保存進度（可能是私密瀏覽或儲存空間不足）。可以繼續遊玩，但關閉分頁後進度會消失；需要的話請先匯出備份。',
  en: 'This browser cannot save your progress right now (private browsing or storage full). You can keep playing, but progress is lost when the tab closes; export a backup if you need one.',
};
// 舊鍵暫時讀不到時給玩家看的提示（正式主檔本身沒問題，所以不降級、不開臨時存檔）
export const LEGACY_NOTICE = {
  zh: '暫時讀不到舊存檔。為了保留原進度，目前沒有建立新存檔。請稍後重試。',
  en: 'Your older save cannot be read right now. To keep that progress safe, no new save was created. Please try again later.',
};
// floor-save.js 的樓層：原本的進度讀不到時存檔頁的說明。鍵是 info().lost 的代碼；newer 是 info().newer；exported 是 lost 時匯出後的提醒
export const LOST_NOTICE = {
  zh: {
    blocked: STORAGE_NOTICE.zh + '如果原本有進度，請重新整理頁面再試。',
    unread: '暫時讀不到舊存檔。為了保留原進度，目前沒有建立新存檔。請重新整理頁面再試，讀到後就能接續。這次的進度不會保存，關閉或重新整理分頁後就會消失。',
    newer: '存檔來自較新的版本，這個頁面讀不懂，原檔已保留。請重新整理頁面，取得最新版本後就能接續。這次的進度不會保存，請用匯出備份保存。',
    exported: '已產生存檔文字，但目前讀不到原本的進度，內容可能不完整。請先重新整理頁面再試，別急著用它匯入，以免蓋掉原本的進度',
  },
  en: {
    blocked: STORAGE_NOTICE.en + ' If you had progress here, reload the page and try again.',
    unread: 'Your older save cannot be read right now. To keep that progress safe, no new save was created. Reload the page to pick it up again. Progress from this visit is not saved and is lost when the tab is closed or reloaded.',
    newer: 'This save comes from a newer version that this page cannot read; it was left untouched. Reload the page to get the latest version and pick it up again. Progress from this visit is not saved; export a backup to keep it.',
    exported: 'The save text is ready, but your earlier progress cannot be read right now, so it may be incomplete. Reload the page and try again before importing it, or it may replace that progress.',
  },
};
// 暫存模式（startTemp）給玩家看的提示：舊存檔讀不到，玩家選擇先用暫存存檔玩
export const TEMP_NOTICE = {
  zh: '目前是暫存進度：舊存檔暫時讀不到，所以這份進度不會保存，關閉或重新整理分頁後就會消失，也沒有動到舊存檔。請用匯出備份保存進度。',
  en: 'This is temporary progress: your older save cannot be read right now, so this progress is not saved and is lost when the tab is closed or reloaded. Your older save was not touched. Export a backup to keep it.',
};
// 別的分頁重新開始或匯入存檔後，舊分頁給玩家看的提示
export const REPLACED_NOTICE = {
  zh: '存檔已在另一個分頁重新開始或匯入。這個分頁的舊進度不會再寫入，請重新整理。',
  en: 'The save was restarted or imported in another tab. This tab\'s older progress will not be saved. Please reload.',
};
// 匯入的檔案裡分不出裝備是哪一件時的提示；有問題的位置在結果的 items
export const ITEM_UID_NOTICE = {
  zh: '這份備份裡，有裝備的編號重複或不正確，分不出是哪一件，所以沒有匯入。目前的進度沒有改動，請改用另一份備份。',
  en: 'This backup was not imported: some gear in it has a repeated or invalid ID, so the pieces cannot be told apart. Your current progress was not changed. Please use another backup.',
};
