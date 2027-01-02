# 標準 65 骨範本

[#668](https://github.com/waterdolphinkiller/sao-100-floors/issues/668) 的交付：65 個骨位、一個素色測試人偶，以及擺姿勢用的控制器。由 AI 協助製作。

| 檔案 | 內容 |
|---|---|
| `rig.glb` | 65 骨、單一蒙皮、4,008 點、7,682 三角面、一張 512 像素貼圖，272,576 bytes |
| `rig.glb.avatar.json` | 投稿欄位與 `rig.glb` 的 SHA-256 |
| `bones.json` | 每根骨的父骨、世界位置、相對位置、受它影響的點數 |

骨位直接讀 `scripts/avatar/rig/standard.json`（`standard-65-rc1`，SHA-256 `e592126fb3e1e317bc1ed8257e99edaf7d663cc5293d8def878c808d564a01dd`），人偶的外形配合骨位調整，骨位沒有動過。

## 重建

需要 Blender 4.5.18 LTS。檔案都在倉庫裡，不必另外下載。在專案根目錄執行：

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/avatar/rig/build.py -- 輸出資料夾
```

輸出三個交付檔與含控制器的 `rig.blend`。`rig.blend` 不收進倉庫。`rig.glb` 就是從這個含控制器的場景匯出的，裡面只有 65 骨與人偶。

建議用這個方式在自己的電腦產生 `rig.blend`。不想重建的話，可以下載 #1125 當時做好的 [rig-controls.blend](https://github.com/YiShan8787/sao-100-floors/releases/download/avatar-rig-controls/rig-controls.blend)（464,834 bytes），開啟前先核對 SHA-256：

```
4ccdaa4b9d3413cd3b08660f4182026ce9d2f64641f13849da89d03011aa47ff
```

雜湊不符就不要開啟。下載檔內嵌的面板腳本是 #1125 的版本。自己重建的 `.blend` 每次雜湊都不同，不能拿來和它比。

`scripts/avatar/rig/base.npz` 是從原始素體取出的幾何。要從頭重做，準備下方那個 `Base_Male.vrm`，再執行 `python -I scripts/avatar/rig/extract.py Base_Male.vrm scripts/avatar/rig/base.npz`（Python 3.11、NumPy 2.2.6）。

## 控制器

用 Blender 4.5 開啟 `rig.blend`，選取 `Controls`，切到 Pose Mode。控制器在 `Controls` 這個獨立骨架裡，65 骨的 `Rig` 只跟著轉，所以擺姿勢選 `Controls`，匯出選 `Rig` 和人偶。藍色是角色左側，紅色是右側，黃色是中間。

切換按鈕在 3D 視窗側邊欄（N 鍵）的 Rig 分頁，由檔案內嵌的 `rig_ui.py` 提供。Blender 偏好設定的 Auto Run Python Scripts 開啟時，開檔就會自動載入它。沒有開啟時，到 Scripting 工作區選文字檔 `rig_ui.py`，按 Run Script，重複執行也沒關係。沒有執行它，控制器一樣能用。

| 控制器（`.L`、`.R` 為左右） | 用途 |
|---|---|
| `root`、`hips` | 整個角色、骨盆以上的移動與旋轉 |
| `spine`、`chest`、`neck`、`head` | 軀幹與頭；`spine` 平均分給三節脊椎 |
| `clavicle` | 鎖骨，X 抬肩、Z 前後 |
| `upper_arm_fk`、`forearm_fk`、`hand_fk` | 逐節轉手臂，X 為彎曲 |
| `hand_ik`、`elbow_pole` | 拉手掌帶動手臂，球決定手肘朝向 |
| `thigh_fk`、`shin_fk`、`foot_fk`、`toe_fk` | 逐節轉腿 |
| `foot_ik`、`knee_pole`、`toe_ik` | 拉腳掌帶動腿，球決定膝蓋朝向 |
| `foot_roll` | X 往負轉是腳跟著地，0 到 45° 踩前腳掌，再往上是腳尖 |
| `fist` | X 轉 90° 是整個拳頭 |
| `thumb`、`index`、`middle`、`ring`、`little` | 單指彎曲（X）與張開（Z） |
| `thumb1` 到 `little3` | 逐節微調，在預設隱藏的 `Finger details` |
| `eyes`、`eye` | 眼睛看的位置；`follow_head` 決定目標是否跟著頭 |
| `jaw` | 張口 |

- `hand_ik` 與 `foot_ik` 的 `ik` 屬性切換兩種操作方式，1 為 IK、0 為 FK。手臂預設 FK，腿預設 IK。直接改屬性會跳到另一組的姿勢，用面板按鈕切換才會保留姿勢。按鈕不會自動加關鍵影格。
- 手掌與腳掌的扭轉有一半分給前臂與小腿的扭轉骨；上臂與大腿也一樣分擔。
- 手肘與膝蓋在兩種操作方式下都不會反折。手指、脊椎、頸、頭、鎖骨、下巴與眼睛也有角度限制。手腕與腳踝只有 FK 控制器有限制，用 IK 轉過頭再切到 FK，會停在限制的角度。上臂與大腿沒有限制。

套到自己的角色：角色要用同名、同位置的 65 骨，停在靜止姿勢。在 Blender 的 Python 主控台執行：

```python
import sys; sys.path.insert(0, r"專案路徑/scripts/avatar/rig")
import controls; controls.attach(bpy.data.objects["骨架物件名稱"])
```

## 六組姿勢

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/avatar/rig/poses.py -- 輸出資料夾/rig.blend 姿勢資料夾 --pictures
```

用控制器做出抬肩、屈肘、前臂扭轉、握拳、屈髖屈膝、踮腳，各匯出一個 25 格的 GLB，再讀回空場景逐格比對 65 骨。最後替讀回的骨架重新裝上控制器，擺出同一個姿勢再比一次。`--pictures` 會從讀回的檔案算出正面、側面與近看圖。

## 檢查

```sh
node scripts/avatar/p3.mjs check docs/shared/avatar/submissions/rig.glb
python scripts/avatar/rig/check.py docs/shared/avatar/submissions/rig.glb
python -m unittest scripts/avatar/rig/test_check.py
blender -b --factory-startup --python-exit-code 1 -P scripts/avatar/rig/check.py -- docs/shared/avatar/submissions/rig.glb
blender -b --factory-startup --python-exit-code 1 -P scripts/avatar/rig/check.py -- 輸出資料夾/rig.blend
```

第一行是正式驗證器，由 #667 提供，用 Node 24.21.0 執行。其餘是補充：逐骨比對名稱、父骨、位置、軸向、比例與綁定矩陣，缺骨、多骨或改名時會指出是哪一根。第四行比對的是 Blender 重新匯入後的骨架。最後一行檢查控制器：靜止姿勢不變、控制器不會匯出、IK 與 FK 來回切換不動、手肘與膝蓋的限制在 IK 與 FK 都有效、手腳大幅擺動時沒有突然翻轉。

`p3.mjs check` 顯示 `used: 64`，因為 `Root` 只負責整體位移，沒有綁任何點。

## 來源與授權

- 人偶基礎：VRoid Project 的 `Base_Male.vrm`，VRoidStudio-0.14.0 匯出，SHA-256 `ab9af434a229283c192546486f9e6eb9cd855bf7d8d45b5037ac211938cb903c`。檔案內的授權欄位是 `licenseName: CC0`，並註明可修改、可再散布、不需署名。
- 只取身體、臉、眼睛與眉毛的幾何。原始貼圖、頭髮、衣服、鞋子都沒有使用，貼圖由程式產生。
- 只適用這一個檔案。其他 VRoid 素體與範例的條款要另外查。
- 樣件本身以 CC0-1.0 提供。

## 限制

- 只供校對與擺姿勢，不是正式角色。
- 手臂舉過頭時，肩膀上方有凹折，腋下也會凹進去。手肘彎到 135° 時外側偏尖。
- 規格的 `Twist` 骨位比前臂中線偏後約 11 mm，手掌轉 90° 時前臂中段會略微偏向一側。
- 規格的拇指根部與其他指根同高，五指等長，手掌也較短，人偶的手因此比一般比例小，拳頭的拇指根部看起來偏尖。
- `fist` 是照這個人偶調的，手指粗細不同的角色要用逐節控制器微調。
- 沒有伸縮手腳，也沒有表情；下巴與眼睛只有簡單權重。
- 靜止姿勢的轉角全為 0，所以 `Rig` 的每根骨在 Blender 裡都朝正上方。請用 `Controls` 擺姿勢。
