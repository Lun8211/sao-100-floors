# 第 85 層音樂

六首原創循環曲以 Ogg Vorbis、22.05 kHz、立體聲、48 kbit/s 提供，單檔不超過 500 KiB。轉檔時在循環邊界做 60 ms 循環交叉淡化，以降低接縫突變；播放端可直接循環播放檔案。

| 檔案 | 對應區域／情境 |
| --- | --- |
| `niedelat-town.ogg` | 尼德拉特城鎮 |
| `forest.ogg` | 森林探索 |
| `lantern-lake-night.ogg` | 幻燈湖畔夜 |
| `stone-cave.ogg` | 清流石窟 |
| `trihead-phase-1.ogg` | 三頭漩渦 Boss 第一階段 |
| `trihead-phase-2.ogg` | 三頭漩渦 Boss 第二階段 |

音樂皆為原創；未使用或取樣任何既有作品。來源為第 85 層離線渲染的 WAV 預覽。

每首另有同名 `.mp3`（56 kbit/s，由 `.ogg` 轉出），給不支援 Ogg Vorbis 的 iPhone 使用，做法和第 24 層打擊音效相同。`audio.js` 會自動選擇，其他裝置只下載 `.ogg`。MP3 循環接縫會有極短的空白。重做 `.ogg` 時請一起轉檔：

```
ffmpeg -i forest.ogg -map_metadata -1 -c:a libmp3lame -b:a 56k forest.mp3
```
