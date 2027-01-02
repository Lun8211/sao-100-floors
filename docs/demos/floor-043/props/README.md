# 第 43 層 · 望遠鏡與四種小動物

本目錄收錄 `@waterdolphinkiller` 以 Gemini 生成的 5 件純程式碼 Three.js 程序化 3D 模型，由 [forge.js](../forge.js) 在背景執行緒製作。零外部貼圖、零 GLB、零 CDN 依賴，共用 F041 的 Three.js r170。

改建成紫藤五梭城後，原本的 18 件廣場擺設不再使用，已移除。廣場和早市現在的小物件在 [wisteria-market.js](../wisteria-market.js)。舊檔可在 Git 歷史找回。

## 轉接說明

- `lite-three.js`：僅供本目錄靜態物件使用的幾何細分上限包裝層。動物的 SDF 網格模組維持原生 Three.js r170。
- `rounded-box.js`：零依賴圓角方塊幾何替代（不需 `three/addons`）。
- `studio-kernel.js`：共用的輕量程序化 PBR 材質（木／石／拉絲銅／銅綠）與接地輔助函式。

## 資產清單

- **物件（1）**：`telescope.js`（黃銅單筒望遠鏡，水門邊）
- **動物（4）**：`shiba-dog.js`（坐姿柴犬）、`tabby-cat.js`（橘白貓）、`city-pigeon.js`（廣場白鴿）、`red-squirrel.js`（歐亞紅松鼠）。位置在 [town-animals-plan.js](../town-animals-plan.js)
