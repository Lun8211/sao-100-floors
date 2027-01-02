---
ai_assisted: true
ai_role: "Codex 核對上游契約、撰寫代理執行指引，補充採用清單與證據分級，待人工審閱"
human_reviewed: false
human_curator: "@CyberNovaPixelPulse"
repository: waterdolphinkiller/sao-100-floors
verified_main: f514c751df418955adc4395d57140350dea5e580
verified_date: 2026-12-19
verified_scope: "索引與使用端靜態引用，未作全塔實機驗收"
status: integration_guide
---

# SAO 100 Floors｜AI 樓層共用系統接入指令

你是接手某一樓層的開發代理。直接依任務盤點、實作、驗證、回報，無須人填表。此文件可單獨搭配專案使用。所有路徑從倉庫根目錄起算。這是執行指引，不具新增官方規範的效力。

## 接入索引

先按每個入口掃描下表及 §3 的 X 表。下表決定要查什麼，§2 同號段落說明怎麼接、怎麼驗。**現行**指有現行規範，強制範圍看原文。**可用**指有可選實作。**原型**需驗證相容性。**草案**只追蹤。混合狀態按段落內各契約分開判定。未接某個可選模組時，另查等價實作。

|ID|何時查|依據類型|原始檔或規範（倉庫相對路徑）|
|---|---|---|---|
|S01|登入、重入、玩家 ID|可用|docs/shared/link-start-login.js#launchLinkStartLogin|
|S02|選單、HUD、偏好|可用|docs/shared/aincrad-ui/menu.js#createMenu,settingsPanel,syncSettings,paintVolume,symbol,quality docs/shared/aincrad-ui/menu.css docs/demos/floor-001/interface.css docs/shared/aincrad-hud/README.md docs/shared/aincrad-hud/hud.js#createTouchHud docs/shared/aincrad-hud/hud.css docs/shared/aincrad-hud/layout-prefs.js#loadPrefs,savePrefs,resetPrefs|
|S03|玩家或 NPC 外觀與動畫|可用|systems/characters/README.md docs/shared/models/manifest.json docs/shared/models/texture-budget.js#shrink,limitTextures,shareTextures,shareSources assets/models/manifest.yaml docs/shared/avatar/README.md docs/shared/avatar/kirito-rig.js#loadKiritoAvatar docs/shared/avatar/kirito-anims.glb docs/shared/avatar/acal-compat.js#resolveClipAlias,visualChoice,createClipCueClock,outfitChoice docs/shared/avatar/library.html docs/shared/avatar/library.css docs/shared/avatar/library.mjs docs/shared/avatar/library-data.mjs#entries,search,packet docs/shared/avatar/viewer.mjs#mount docs/shared/avatar/catalog.json docs/shared/avatar/catalog.mjs#resolveMotion,selectMotion docs/shared/avatar/clip-data.mjs#CLIP_CATALOG,ONE_SHOT_CLIPS,BARE_HAND_CLIPS docs/shared/avatar/timeline.mjs#timingFor,cueClock docs/shared/avatar/pose-fallback.js#applyFallbackPose docs/shared/avatar/weapon-profiles.js#getWeaponPreset,ensureAvatarSockets docs/shared/models/rig-loader.js#loadModelFromUrl,autoRigFromUrl,getSmartGltfLoader,SAO_RIG_SPEC,buildAutoSkinnedHumanoid,enhanceNativePbrMaterial docs/demos/floor-001/town-player.js#loadTownPlayer docs/demos/floor-001/glb-rig-loader.js#loadSmartGlb,getSmartGltfLoader|
|S04|戶外、天空、時鐘與近景天氣|現行+原型+可用|docs/shared/sky/README.md docs/shared/sky/API.md docs/shared/sky/sky-core.js#AincradClock,validatePreset,jstToMs,getStarCatalog,starInfo docs/shared/sky/sky-render.js#AincradSky,loadPreset,loadStarData,loadSkyData,detectQuality docs/shared/sky/sky-sleigh.js#createSleigh docs/shared/sky/sky-fireworks.js#createFireworks docs/shared/sky/sky-fireworks-words.js#dotsOf docs/shared/sky/presets/index.json docs/shared/sky/sky-preset.schema.json docs/shared/sky/data/bsc5.bin docs/shared/sky/data/eclipses.json docs/shared/sky/data/dome-heights.json docs/shared/near-weather/README.md docs/shared/near-weather/API.md docs/shared/near-weather/near-weather.mjs#createNearWeather docs/shared/near-weather/sky-source.mjs#createSkySource docs/shared/near-weather/weather-state.mjs#resolveWeather,prefersReducedMotion docs/shared/near-weather/near-weather-art.mjs#makeSnowTexture docs/shared/near-weather/near-weather-mobile.mjs#createMobilePrecipitation docs/shared/near-weather/demo-scene.js#createWinterScene|
|S05|3D 渲染與光影|現行+可用|TECH_STACK_AND_ENGINE_MANUAL.md docs/demos/floor-001/aincrad-lighting.js#createAincradCinemaPipeline docs/demos/floor-041/three.module.min.js|
|S06|啟動、存讀、切換樓層|現行+可用|systems/save-schema.json TECH_STACK_AND_ENGINE_MANUAL.md docs/shared/aincrad-save/README.md docs/shared/aincrad-save/MIGRATION.md docs/shared/aincrad-save/save.js#openSave,getFlag,hasKeyItem,itemsByTab,isUnlocked,resumePoint,devFromURL,STORAGE_NOTICE,LEGACY_NOTICE,REPLACED_NOTICE,LEGACY_MIRROR docs/shared/aincrad-save/floor-save.js#createFloorSave,bufferSave docs/shared/aincrad-save/notices.js#STORAGE_NOTICE,LEGACY_NOTICE,TEMP_NOTICE,REPLACED_NOTICE|
|S07|任何可見 UI 文字|現行+可用|TECH_STACK_AND_ENGINE_MANUAL.md docs/shared/i18n/i18n.mjs#createI18n,resolveLocale,interpolate docs/shared/i18n/common.mjs#COMMON_BUNDLES,COMMON_LOCALES systems/dictionary/README.md|
|S08|3D 桌面鍵鼠（現行預設不變，RFC-0004 僅供選用試行）、可操作入口與焦點切換、觸控 HUD|現行+可用|docs/shared/desktop-input/desktop.mjs#mountDesktop docs/shared/desktop-input/settings.mjs#createSettings docs/shared/desktop-input/bindings.mjs#defaults docs/shared/desktop-input/README.md TECH_STACK_AND_ENGINE_MANUAL.md docs/shared/aincrad-hud/action-bridge.js#createActionBridge,bindKeyboard|
|S09|音樂、音效、音量設定|可用|docs/shared/audio/bgm-player.js#BgmCrossfader docs/shared/audio/sfx-player.js#createSharedSfx docs/shared/audio/README.md docs/shared/audio/synth/synth.mjs#check docs/shared/audio/synth/cli.mjs docs/shared/audio/synth/README.md docs/shared/audio/synth/tests/synth.test.mjs docs/shared/audio/synth/loudness.mjs#measureLoudness docs/shared/audio/synth/tests/loudness.test.mjs docs/shared/audio/synth/score-player.mjs#createScorePlayer,notesIn docs/shared/audio/synth/scene-music.mjs#createSceneChooser,createSceneMusic docs/shared/audio/synth/tests/scene-music.test.mjs docs/demos/floor-001/audio-engine.js#SaoAudioEngine docs/demos/floor-001/town-audio.js#TownAudioEngine|
|S10|生物、NPC 或任務|現行+可用|systems/creatures/README.md systems/characters/README.md systems/CORE_MECHANICS_SPEC.md|
|S11|戰鬥、技能或 Boss|現行|systems/CORE_MECHANICS_SPEC.md systems/combat/README.md systems/skills/README.md systems/bosses/README.md docs/demos/floor-001/palette.js#mountBar,readSlot,highlight docs/demos/floor-001/practice.js#createPractice|
|S12|美術與模型載入|現行+可用|ART_DIRECTION_BIBLE.md lore/STRATA_BIBLE.md docs/demos/floor-001/env-model-loader.js#loadEnvGlb docs/demos/floor-001/town-assets.js#createTownPBRMaterials|
|S13|地圖、迷霧、探索進度、快捷傳送資格|可用|docs/shared/exploration/README.md docs/shared/exploration/exploration.js#createExploration docs/shared/exploration/in-save.js#exploreInSave|
|S14|門、寶箱、採集點等可互動物件的提示與觸發|可用|docs/shared/interact/README.md docs/shared/interact/target.js#createInteractTargets|
|S15|作者手寫任務的進度、日誌與一次性獎勵|可用|docs/shared/quest-log/README.md docs/shared/quest-log/quest-log.js#createQuestLog,defineQuests docs/shared/quest-log/example-floor-024.js#floor024Quests|
|S16|角色數值、負重、體力、耐久、異常狀態|可用|systems/stats/stats-rules.yaml systems/stats/stats.schema.json systems/stats/README.md rfcs/0010-character-stats-and-stamina.md docs/shared/stats/README.md docs/shared/stats/stats-rules.json docs/shared/stats/stats-core.js#ACTION_IDS,SPEND_ACTIONS,hpMax,strRequired,deriveStats,moveSpeed,actionCost,explainAction,canAct,spend,staminaTick,skillTiming,zeroPolicy,applyWear,repairItem,damageMultFromDurability,armsBlastWear docs/shared/stats/stats-core.d.ts docs/shared/stats/legacy.js#withRules,fromLegacy,LEGACY_PROFILES docs/shared/stats/legacy.d.ts|
|S17|採集、配方、生活技能熟練度與使用物品|可用|docs/shared/life-skills/README.md docs/shared/life-skills/life-skills.js#createLifeSkills,createGathering,createRecipes,createProficiency,createItemUse,createInventory|
|S18|任務或生活技能的解謎小遊戲（1A2B、燈陣、順序記憶、時機條、撬鎖）|可用|docs/shared/puzzles/README.md docs/shared/puzzles/puzzles.js#createPuzzle,loadPuzzle,createBullsCows,createLightsOut,createSequence,createTimingBar,createLockpick,LOCK_TIERS,qualityOf docs/shared/puzzles/puzzle-panel.js#mountPuzzlePanel|
|S19|NPC 商店買賣、庫存補貨、報價與收購|可用|docs/shared/shop/README.md docs/shared/shop/shop.js#createShop,DEFAULT_SELL_RATIO|
|S20|鍛造配方、裝備實例、強化、耐久與修理|可用|docs/shared/forge/README.md docs/shared/forge/forge.js#createForge,FORGE_VERSION|
|S21|第三人稱鏡頭不穿牆、不穿進 Boss，擋住英雄的物件變透；大型 Boss 戰時英雄與 Boss 都留在畫面裡|可用|docs/shared/camera/README.md docs/shared/camera/follow-camera.js#createFollowCamera,clearDistance,castShapes,rayBox,rayCapsule,fadeFor docs/shared/camera/see-through.js#createSeeThrough,markThin,keptAt,easeStrength,figureKept docs/shared/camera/fight-view.js#createFightView,aimAt,lensFor docs/shared/camera/wall-view.js#createWallView|
|S22|Demo 驗收：固定機位截圖、每視角三角面與繪製次數上限、手機觸控視窗|可用|docs/shared/acceptance/README.md docs/shared/acceptance/example.json docs/shared/acceptance/probe.js scripts/demo_acceptance.py|
|S23|模型面數過高、要做遠距或手機版模型|可用|scripts/reduce_glb/README.md scripts/reduce_glb/reduce_glb.py scripts/reduce_glb/batch.py scripts/reduce_glb/glbtools.py scripts/reduce_glb/compare_views.py scripts/reduce_glb/test_reduce_glb.py|
|S24|採集與製作的小遊戲（釣魚、採藥、煉金、採礦、鍛打、料理、捕蟲、伐木）|可用|docs/shared/minigames/README.md docs/shared/minigames/index.js#createMinigame docs/shared/minigames/core.js#grantToInventory,craftWithOutcome docs/shared/minigames/fishing.js#createFishing docs/shared/minigames/herbs.js#createHerbGathering docs/shared/minigames/alchemy.js#createBrew docs/shared/minigames/mining.js#createMining docs/shared/minigames/smithing.js#createSmithing,smithingBonus docs/shared/minigames/cooking.js#createCooking docs/shared/minigames/bugs.js#createBugCatching docs/shared/minigames/woodcutting.js#createWoodcutting docs/shared/minigames/panel.js#mountMinigamePanel docs/shared/minigames/scenes.js#createScenes docs/shared/minigames/sfx.js#createMinigameSfx docs/shared/minigames/sample-data.js#FISH,ORES,SMITH_RECIPES,DISHES,HERBS,BREWS,BUGS,TREES docs/shared/minigames/tests/helpers.mjs#run|
|S25|手機或低階裝置畫面卡頓、要自動降低解析度|可用|docs/shared/dynres/README.md docs/shared/dynres/dynres.js#createDynres,step,createState,enabled,DEFAULTS docs/shared/dynres/quality.js#initialQuality,sampleQuality,trimOf,trims,maxTrim|
|S26|玩家中毒、出血、緩速、暈眩等異常與藥水增益的計時|可用|docs/shared/status/README.md docs/shared/status/status.js#createStatus,DEFAULT_GRACE docs/shared/status/example-floor-024.js#floor024Kinds,floor024Casts,floor024Buffs|
|S27|大招出手前的特寫、喊招與命中閃光，守層首領的進場特寫|可用|docs/shared/burst/README.md docs/shared/burst/burst-cinema.js#createCinema,prefersReducedMotion,DEFAULTS docs/shared/burst/burst-overlay.js#createBurstOverlay,OVERLAY_DEFAULTS docs/shared/burst/entrance.js#createEntrance,listenForSkip,SHORT|
|S28|城鎮路人、背景人群、依時段增減的走動 NPC|可用|docs/shared/town-life/README.md docs/shared/town-life/index.js docs/shared/town-life/walk.js#routeFrom,fit,sample,stopsFor,crowdShare,createWalker,createCrowd docs/shared/town-life/looks.js#crowdLook,hexToLinear,kindsFor,DEFAULT_OUTFITS,DEFAULT_HAIR docs/shared/town-life/crowd.js#createTownCrowd,bakeCrowdModel,bakeWalk,walkShader,joinBody|
|S29|快捷傳送、路石解鎖、傳送淡出淡入|可用|docs/shared/travel/README.md docs/shared/travel/travel.js#createTravel,allOpen,TEXTS,REASONS,TIMING|
|S30|角色眨眼、受擊與微笑表情|可用|docs/shared/avatar/README.md docs/shared/avatar/expression.js#createExpression,paintExpression,findFaces,EXPRESSION_NAMES,EXPRESSION_TIMING|
|S31|租攤位、寄售物品、NPC 店員代售與櫃台保管箱|可用|docs/shared/stall/README.md docs/shared/stall/stall.js#createStall,STALL_VERSION|
|S32|命中頓幀、相機震動、FOV 收縮、手機震動與受擊閃白|可用|docs/shared/feel/README.md docs/shared/feel/feel.js#createFeel,hitStop,createShake,createBuzz,createPunch,browserVibrate,EVENTS,STOPS,PULSES docs/shared/feel/hit-flash.js#createHitFlash docs/shared/anime/patch-material.js#patchMaterial,cloneMaterial|
|S33|普通攻擊刀光、命中斬痕、突刺光束|可用|docs/shared/sword-trail/README.md docs/shared/sword-trail/sword-trail.js#createSwordTrail,DEFAULT_COLORS docs/shared/sword-trail/trail-core.js#createRibbon,buildRibbon,ribbonFade,createPool,levelConfig|
|S34|角色動漫描邊（骨架角色可用、遠距變細、手機降級）與動漫光影材質|可用|docs/shared/anime/anime-material.js#createAnimeLook docs/shared/outline/README.md docs/shared/outline/outline.js#createOutline docs/shared/outline/outline-core.js#DEFAULTS,LEVELS,levelConfig,widthAt,approach,pickMeshes docs/shared/outline/target.js#createTargetOutline docs/shared/anime/people-light.js#setPeopleLight,lightPeople,lightBeast,compile,setLeadLight,lightLead,setHeroLight|
|S35|湖、港灣、淺灘水面材質（水深漸變、岸邊泡沫、手機版）|可用|docs/shared/water/README.md docs/shared/water/water-material.js#createWaterMaterial docs/shared/water/water-core.js#resolveWater,createWaterClock,fillDepth,shoreMix,PRESETS,DEFAULTS|
|S36|血條、等級、狀態效果、快捷欄、怪物名牌、連擊與傷害數字、地名與目標、背包與任務頁，以及第 24 層樣式的介面外框與觸控鍵|可用|docs/shared/status-hud/README.md docs/shared/status-hud/status-hud.js#createStatusHud,hpView,levelView,touchHudOn,DEFAULT_LABELS,DEFAULT_COLORS docs/shared/status-hud/pages.js#createMenuPages docs/shared/status-hud/status-hud.css docs/shared/status-hud/field-xp.js#mountFieldXp,fieldRewardText docs/shared/status-hud/field-xp.css docs/shared/status-hud/frame.js#createHudFrame,buildHudFrame,removeHudFrame,joystick,thumbButtons,guardZoom docs/shared/status-hud/frame.css docs/shared/status-hud/frame-skin.css docs/shared/status-hud/menu-frame.js#createMenuFrame docs/shared/status-hud/boss-bar.js#createBossBar,createFightFold,barView docs/shared/status-hud/boss-bar.css docs/shared/status-hud/keys.js#onTouch,promptWords,byDevice|
|S37|合照按鈕：同伴進場、輪流擺姿勢、鏡頭推近、自動截圖加浮水印、預覽儲存或分享（姿勢與角色由樓層提供）|可用|docs/shared/group-photo/README.md docs/shared/group-photo/example.html docs/shared/group-photo/group-photo.js#createGroupPhoto,drawWatermark docs/shared/group-photo/group-photo-core.js#PHOTO_DEFAULTS,placeParty,entryPoint,nearestLandmark,partyHeading,frameShot,watermarkText,readiness,createTimeline,headingTo|
|S38|手機實機測試用 FPS 顯示（網址加 ?fps=1，含 1% 低幀、最長幀與動態解析度比例）|可用|docs/shared/fps-meter/README.md docs/shared/fps-meter/example.html docs/shared/fps-meter/fps-meter.css docs/shared/fps-meter/fps-meter.js#createFpsMeter,fpsOn,frameStats,formatStats,PAUSE_MS|
|S40|全塔主程式（RFC-0011 雛形）：樓層模組介面、換層生命週期、輸入路由、單一畫面更新迴圈|原型|docs/shared/shell/README.md docs/shared/shell/index.html docs/shared/shell/scope.js#createScope docs/shared/shell/registry.js#FLOORS,resolveDestination,listDestinations docs/shared/shell/services/input.js#createInputService docs/shared/shell/services/touch.js#createTouchService docs/shared/shell/services/frame.js#createFrameService docs/shared/shell/services/settings.js#createSettings,PREFS_KEY docs/shared/shell/services/session.js#createSessionStore docs/shared/shell/services/save.js#createSaveService,TRIAL_DB_NAME,TRIAL_CHANNEL_NAME docs/shared/shell/ui.js#createShellUi docs/shared/shell/menu.js#createShellMenu docs/shared/shell/pages/journal.js#loadJournal,journalHtml docs/shared/shell/pages/character.js#loadCharacter,characterHtml docs/shared/shell/pages/map.js#loadMap,mapHtml docs/shared/shell/adapters/legacy-frame.js#createLegacyFrameModule docs/shared/shell/focus-handoff.js#createLoginHandoff,closeSystemMenu docs/shared/shell/boot-login.js#runLoginStep,showLoginFailure,showStartupFailure docs/shared/shell/boot-destination.js#decideBootDestination,TRIAL_DEFAULT_FLOOR docs/shared/shell/descriptor.js#checkFloorEntry,resolveShared,SUPPORTED_MODULE_API,SHARED_SYSTEMS,SHARED_DIR_NAMES docs/shared/shell/travel.js#createTravelController docs/shared/shell/INTERFACE.md docs/shared/shell/examples/floor-entry.js#exampleFloor docs/shared/shell/examples/minimal-module.js#mount docs/shared/shell/shell.js docs/shared/shell/services/almanac.js#createAlmanacService|
|S41|手機轉向後畫面沒跟著轉、連點放大頁面、iPhone 沒有聲音、切到背景仍在播放|可用|docs/shared/phone/README.md docs/shared/phone/orient.js#watchOrientation docs/shared/phone/zoom.js#stopZoom docs/shared/phone/sound.js#unlockOnTap,playWhenSilent,pauseInBackground|
|S42|樓層頁面放進 The Seed 的網站時跟 NPC 對話（登入與對話內容都在樓層外面）|原型|docs/shared/seed-port/README.md docs/shared/seed-port/example.html docs/shared/seed-port/scene-port.js#connectShell|
|S43|怪物出手前的地面攻擊預警（圓形、扇形、直線），範圍與傷害判定一致|可用|docs/shared/ground-warn/README.md docs/shared/ground-warn/example.html docs/shared/ground-warn/LICENSE.txt docs/shared/ground-warn/ground-warn.js#createGroundWarn,covers,DEFAULT_COLOR,LAND_TIME,CANCEL_TIME docs/shared/ground-warn/ground-warn-core.js#resolveArea,covers docs/shared/ground-warn/ground-drape.js#drapeGroundWarn|
|S44|單層大檔超過 15 MiB、要把模型貼圖音檔放到主倉外、重複下載大檔、找不到現成素材或不知道誰在用|可用|docs/shared/assets/README.md docs/shared/assets/NAMING.md docs/shared/assets/MAINTENANCE.md docs/shared/assets/assets.js#createAssets,clearAssetCache,manifestProblems,mirrorUrl,rateLimitSeconds,ASSET_BASE_URL,CACHE_NAME,DEFAULTS scripts/asset_manifest.mjs#checkFolder,checkMirror,notOnMain,fetchFiles,addFiles,findManifests,duplicatePaths,manifestsAt,changedEntries,changesTable,prefixOf,nameProblems,nameHints,NAME docs/shared/assets/asset-search.js#searchAssets,areaOf,KINDS docs/shared/assets/model-view.js#showModel,hideModel scripts/asset_index.mjs#buildIndex,knownFacts scripts/demo_size_budget.py|
|S45|全塔天氣排程和節日日曆（草案）：天氣、季節、節日的純函式，只算資料不畫畫面|原型|docs/shared/almanac/README.md docs/shared/almanac/weather.js#weatherAt,weatherSpells,lightningBetween,climateAt,seasonAt,seedFor docs/shared/almanac/calendar.js#holidaysAt,holidaysBetween,checkHolidays,towerDay docs/shared/almanac/lunar-table.js#lunarDateOf docs/shared/almanac/compose.js#composeSnapshot,forecast,checkConfig docs/shared/almanac/cycle.js#WEATHER_KINDS,hashU32,floorSeedOf,slotOf,slotStartMs,shuffleSlotOf,seasonMixAt,effectiveWeights,pickIndex,cycleWeatherAt,cycleSpells,shuffleIndex docs/shared/almanac/floor-weather.js#FLOOR_WEATHER docs/shared/almanac/tools/build_floor_weather.py docs/shared/almanac/tests/parity-cases.mjs#runCases|
|S46|玩家閃避用的翻滾：距離、無敵時間、方向、全身姿勢（骨頭用名稱指定）與塵土|可用|docs/shared/roll/README.md docs/shared/roll/example.html docs/shared/roll/roll.js#createRoll,ROLL,rollShare,rollStep,rollWay,rollAt,foldSword,rollPose docs/shared/roll/roll-body.js#createRollBody,SKELETONS docs/shared/roll/roll-dust.js#createRollDust docs/shared/roll/skin-hull.js#measureSkin,lowest|
|S47|3D 畫面上的目標標記：名稱、距離，畫面外停在邊緣指方向，會避開主角與按鈕|可用|docs/shared/goal-marker/README.md docs/shared/goal-marker/goal-marker.js#createGoalMark,placeMark,markStrength,wayText,RULE|
|S48|野外菁英魔物「名字 [菁英]」：倍率、出現機率與等待、掉落加成、換色|可用|docs/shared/elite/README.md docs/shared/elite/elite.js#ELITE,FIELD,createElites,eliteName,stronger docs/shared/elite/elite-look.js#createEliteLook|
|S49|守層首領大招的水、石、蒸氣特效：環形與直線浪、水刃、水柱、漩渦、手繪水花、地面痕跡、碎石、火花；鋪滿場地的水、高浪與水龍捲|可用|docs/shared/boss-fx/README.md docs/shared/boss-fx/example.html docs/shared/boss-fx/boss-fx.js#createBossFx,PALETTE docs/shared/boss-fx/boss-fx-core.js#LEVELS,CELLS,PUFFS,LEE,splashAt,capped,besideView,sheltered,cost docs/shared/boss-fx/shaders.js#wave,ribbon,column,vortex,card,lying,stone,spark docs/shared/boss-fx/big-water.js#createBigWater docs/shared/boss-fx/big-water-core.js#BIG,bigCost,edgeOf,widest docs/shared/boss-fx/big-water-shaders.js#floor,surge,spout|
|S50|全層地圖：縮放、拖動、雙指，主角方向、目標距離、不重疊的地名、傳送清單，直式與橫式版面|可用|docs/shared/floor-map/README.md docs/shared/floor-map/panel.js#createFloorMap docs/shared/floor-map/view.js#RULES,createFrame,pointAt,projector,rimMark,metres,scaleBar docs/shared/floor-map/labels.js#createFitter,overlap docs/shared/floor-map/marks.js#paintMarks,arrow,text,INK,FONT docs/shared/floor-map/gestures.js#mapGestures,TAP docs/shared/floor-map/floor-map.css|
|S51|下載失敗、停住或很慢時的處理：必要的檔案再試一次後問玩家，可以沒有的檔案不擋遊戲|可用|docs/shared/steady-load/README.md docs/shared/steady-load/steady-load.js#createRetry,createDownloads,WORDS,AGAIN|
|S52|顯示卡的貼圖記憶體：看不到的地方放掉貼圖、走近之前放回，陰影貼圖只留一份深度|可用|docs/shared/texture-rest/README.md docs/shared/texture-rest/texture-rest.js#createPlaceRest,createRest,onlyOf docs/shared/texture-rest/lean-shadow.js#leanShadow|
|S53|大場景首幀慢、切區時著色器與貼圖第一次上傳卡頓，要背景預熱並顯示進度|可用|docs/shared/preheat/README.md docs/shared/preheat/preheat.js#createPreheat,PREHEAT_DEFAULTS|
|S54|介面風格：共用選單、狀態層與觸控鍵的兩款外觀（白色浮列、全息投影）與切換開關，另附 HUD、選單頁與 NPC 對話的外觀元件|可用|docs/shared/ui-skin/README.md docs/shared/ui-skin/skin.js#createUiSkin,SKINS,KEY,skinKey,DEFAULT_ACCENT,isSkin,inkOn,firstSkin docs/shared/ui-skin/glyphs.js#glyph,glyphNames,paintGlyphs docs/shared/ui-skin/skin.css docs/shared/ui-skin/holo.css docs/shared/ui-skin/talk.css docs/shared/ui-skin/bridge.css docs/shared/ui-skin/check.js#checkPage,tryPage,shows,slides,taller,worstContrast,parseColour,filled docs/shared/ui-skin/example.html|
|S55|N03：讀全塔物品定義，或在存檔交易中使用回復、解毒及轉移結晶|可用+原型|systems/items/README.md systems/items/id-history.json systems/items/legacy-issued.json docs/shared/items/README.md scripts/build_item_catalog.py scripts/browser_n03_crystal_travel.py docs/shared/items/catalog.mjs#loadItemCatalog,resolveItem,resolveFloorItem docs/shared/items/crystals.mjs#createCrystalEngine,crystalCount,consumeCrystal,newCrystalOperation docs/shared/items/test-gym.html docs/shared/items/test-gym.mjs docs/shared/items/test-gym.css|
|S57|野外擊殺獎勵：經驗、Col、材料與裝備，同次重送防重、重生可重領|可用|docs/shared/field-rewards/README.md docs/shared/field-rewards/rewards.mjs#createFieldRewards,advanceFieldGrowth|

只需機讀清單時可執行 `python3 scripts/validate_integration.py --json`。無 Python 時直接讀兩表。索引完整不證明樓層有載入。

查單層或全塔採用情況可執行 `python3 scripts/integration_adoption.py`。加 `--json` 讀 `floors["032"].checks.S02.paths` 等實際引用鏈，再核對入口和適用性。空白不能推定需重做。詳見 §4 採用清單。

## 0　先決定能做什麼

**只收到「開發第 N 層」時**，先讀樓層契約並核對入口及索引，再選第一個能在遊戲裡驗證的接入缺口。若有已追蹤的入口卻在磁碟缺失，先用 `git show HEAD:路徑`、`git ls-files -t` 和 git status 區分稀疏簽出與使用者刪除。只在完整可寫的入口工作，不覆蓋刪除、不另建同名檔。資料樓層按其交付範圍處理。

- **先定適用性**。每入口核對全部 S/X。來源明文要求才標必接，附依據和觸發條件。明列「模組缺口」及「行為風險」兩欄。優先接通現行必接項目，保護資料及輸入。不可降級成原型規避義務。
- **再選實作**。已可操控的探索場景，檢查進場、設定和離場是否完整。若缺進場或玩家身分流程，優先評估 S01。若已有零散聲音、天空或畫面選項，優先用 S02 把它們接到可操作的選單。技術相容、情境適用且沒有等價功能時，優先主動引入既有模組，接通一個完整操作後再加新劇情。這是開發建議。保留原有快速入口、離線需求與等價自製方案，不為湊數強塞登入或重複 UI。新編號按同樣規則選用。
- **驗證差異**。記下原版本的入口、缺失、預期及判據。回報區分首次接入、改善既有、沿用、自訂、不適用。首次接入須證明原入口沒有該模組、新版有真實呼叫、使用者能觸發效果、退出後可恢復。純程式檢查無法確認效果時保留 PENDING。

**指定功能、修錯或驗收時**，依任務核對適用的共用契約、既有接入及操作安全。實作限於任務相關的接入與修正，其他缺口列入回報。

1. 從任務與檔案推斷 `floor`（001–100）、`scope`（資料／機制原型／公開試玩／完整樓層／Gold）、`mode`（只查／修改／驗收）、允許寫入範圍。樓層不明先查，不得猜測後寫入。明示唯讀時只回報。授權開發時不要停在建議清單。不得自動發布、切分支或重設使用者改動。
2. 讀適用的 AGENTS.md、樓層 README／CONTRACT、`CONTRIBUTING.md`、`ARCHITECTURE.md`、`AI_COLLABORATION.md`。核對 `git status --short --branch`、`git rev-parse HEAD`、`git remote -v`（輸出時遮蔽憑證）。有網路以官方倉庫 main SHA 核對差異。部署目標、工作樹和本文基準分列。若不同，以**目標版本的實際檔案**判定可用 API，另報上游差異。離線則寫明尚未查新，不猜最新。
3. 在 `floors/floor-NNN/`、`docs/demos/floor-NNN/` 及站點入口追蹤每個 HTML、語系、深連結、重新載入、跨頁、Boss 捷徑、除錯與返回路徑。看 HTML 的 import map、入口 JS、動態 import、事件綁定和生命週期。沿用原技術與所有權。另記每個 CDN、浮動 main、動態資料與回退來源，含版本、實際 URL（遮蔽憑證）、內容雜湊或未取得原因。原始碼 SHA 不等於執行期資料版本。只有設定資料時做 §3 的資料契約核對，不建立假 Demo。F100 先讀 §3 例外。
4. 逐一判斷 索引所有 S 項與 §3 所有 X 項。先找已接入的地方，再補授權範圍內的缺口。禁止把其他樓層某次做法升格成全塔依賴。代碼存在、被匯入、實際執行、效果正確分四步查。分開記每個入口，不能用主頁結果涵蓋捷徑。

5. 每次重掃目標版本。用 `git ls-files -- docs/shared systems rfcs templates .github/workflows` 加上工作樹新增檔案，搜尋全倉庫共用模組的匯入端、資料讀寫端和最新規範。對照 §2–4，發現未列入的共用事項時，給予臨時 ID（如 TEMP-map），同樣查適用條件、接入位置、版本與證據，並回報指引需更新處。若目標提交與工作樹不同，對該提交用 `git ls-tree -r --name-only <SHA>` 核對。新發現的模組不自動成為強制要求。

**優先順序**　遵守任務授權和專案指示。專案現行規範及維護者明確決議決定行為，實際匯出決定呼叫方法。兩者衝突要保留差異並暫停有爭議的變更，繼續獨立部分。下文「現行」按適用範圍遵守，「可用」是可引用的實作，「建議」可用等價方案，「草案」不得當作強制依賴。四個可玩交付範圍來自 [#364 討論](https://github.com/waterdolphinkiller/sao-100-floors/pull/364#issuecomment-7765162783)，不是官方段位。

- **原型**　標題與頁內明示機制原型，能完成互動、結束和重試。無登入或解鎖需求可不新增，仍要保護既有進度。2D 原型若在 docs/demos/floor-* 下，現有 validate_demos.py 同樣掃描入口、HTML／JS／CSS 合計 120 行下限、體積及重複引擎等項目。沒有 3D 路徑不必硬裝 3D 模組。純 3D 規範對 2D 的適用疑義須列出，不能自行豁免 E 組。
- **公開試玩**　按實際提供的功能接入，優先處理操作、退出、選單、雙語和偏好。未定案的通用登入要求不可當作阻擋條件。
- **完整樓層**　沿登入或重入、主城、野外、迷宮、Boss、結算、轉移、返回、重讀走完適用主線。缺一段須報缺口。
- **Gold**　另逐條查 G01–G08 和真人證明。AI 交付樓層程式另查 E01–E08，兩組不得互抵。

## 1　任何可玩入口先保護輸入和存檔

**先畫出讀寫邊界再啟動。** 搜尋 `localStorage`、`sessionStorage`、`indexedDB`、匯入匯出、預設初始化、重設、離頁保存、裝備、獎勵、自動存檔與所有快捷鍵。列出鍵、儲存區、讀者、寫者、合法變更欄位。引用[焦點與分域決議](https://github.com/waterdolphinkiller/sao-100-floors/issues/376#issuecomment-7774534067)與[交易及測試隔離要求](https://github.com/waterdolphinkiller/sao-100-floors/issues/386#issuecomment-7774533199)。

- **測試**　使用隔離來源、全新臨時設定檔、合成進度、靜音，以及實作支援的 `readOnly: true` 或 `?dev=1`。逐跳檢查實際儲存目標、參數及寫入事件。無法保證隔離就停止動態測試，改做唯讀檢查。不得用真實玩家資料。只因唯讀跳過寫入，寫入安全仍待驗。
- **焦點**　全域遊戲快捷鍵派送前排除 INPUT／TEXTAREA／SELECT／isContentEditable，兼查事件路徑和目前焦點。登入、對話框、輸入法組字或畫布未獲有效遊戲焦點時不派送、不攔原生操作。失焦、切頁、開選單、解除指標鎖定時清掉持續輸入。驗輸入 ID 時按 2 只改字串，提交前動作及進度寫入均為零，回到遊戲再按一次只觸發一次。
- **分域**　ID、設定、樓層快照、共用進度各有所有者。禁止以樓層預設或舊快照整份蓋回共用狀態。更新共用進度時在同一讀寫交易內讀最新值、核權、只改允許的差異、驗 schema 與未授權欄位不變，再提交。失敗中止，提交成功後才發成功事件。不可把 localStorage 的讀改寫當成原子交易。
- **驗證**　有／無本層快照各走登入、正常操作、捷徑；對照 A→B→A、重整、兩分頁交錯及重複結算。記下第一次異動前後的等級、Col、物品 ID 和數量、裝備、解鎖、其他層旗標。本指引另採安全建議，未知版本或毀損檔保留原值，不默認覆寫。發現污染立即停寫，記錄最小重現，不用新建空檔掩蓋。

## 2　共用模組與接入位置

下列跨層引用供相容性核對，沒有新增強制依賴。以下 `shared/` 指 `docs/shared/`，`F1/` 指 `docs/demos/floor-001/`。從 `docs/demos/floor-NNN/game.js` 到兩者分別用 `../../shared/` 和 `../floor-001/`。巢狀模組按實際位置重算。JS 資產可用 `new URL(relative, import.meta.url).href`，HTML 及 CSS 按各自基準解析。保留站點子路徑，檢查回應型別及解碼，不把回傳 HTML 的 200 當資產成功。不得複製引擎、GLB 或貼圖到各層。

**寫入順序（建議）**　本次要接入或修改共用系統時，先定位 boot、場景建立、輸入、更新、渲染、存檔與 dispose 的所有者。沿用入口已註冊的實例，只在缺接點時增加最小轉接。先確認相關的 S06／S08 保護，再依任務接入選定的項目。支援的輸入與遊戲狀態由場景決定。每次改動先驗正常、拒絕、退出再進入，再進下一項。不要為了通過檢查修改測例期待值或別層資料。

### S01　登入與進場
可用 `shared/link-start-login.js`（9 幕 21.8 秒開場：護目鏡／Link Start、七彩光柱隧道、五感校準環、語言選擇、帳號登入、角色登錄、Welcome 樓層揭示、按需建立並即時釋放的 WebGL 光速躍遷 Shader 含 2D 降級、白光睜眼；選填 `characterLabel`、`showFloorReveal`）。舊 prototypes/link-start 引擎範例已被 Seed SDK 取代，與此登入不同。遮罩可能晚於 Promise 完成才移除，焦點恢復須核對 DOM。在啟用玩家控制前等待 `launchLinkStartLogin({floorNumber:Number(n),floorTitle,allowCustomId:true,muted:true})`，結果為 `{playerId,skipped}`。使用 Promise 或 `onComplete` 單一完成路徑。`sao_player_id` 是本機顯示名稱，不是授權依據。驗首次、自訂、略過、重入與卸載後不重複控制。G05 要求共用 LINK START。原型無登入只豁免本項，繼續查 S06、S08。

### S02　系統選單、HUD、偏好
可用 `shared/aincrad-ui/{README.md,menu.css,menu.js}`。樓層樣式後引入 CSS。每頁一個原生 dialog，`createMenu(dialog,tabs,floor)` → `menu.render({id,html,info})` → `dialog.showModal()`。例如 tabs 為 `{settings:["設定","SYSTEM"]}`，id 為 settings。只傳可信 HTML，外來文字用 textContent。由樓層處理 data-action、返回、關閉與恢復焦點。`settingsPanel`、`syncSettings`、`paintVolume` 只管畫面。syncSettings 需要完整設定 DOM，局部介面自行同步。同步改引擎與偏好，音量 0–100 轉 0–1。驗重整、換頁和返回後的顯示值、實際增益與畫質。按 systems/cardinal/README.md §3 對照裝備狀態、物品結晶、技能、組隊公會、地圖任務及訊息好友。只顯示實際支援的操作，不得捏造連線狀態。G05 光學 HUD 另驗。觸控 HUD 與系統選單分工，勿把預覽頁當遊戲實作。

**觸控 HUD**。[#421](https://github.com/waterdolphinkiller/sao-100-floors/pull/421) 已合併。涉及觸控操作先讀 `docs/shared/aincrad-hud/README.md`，與 aincrad-ui 選單分工。從樓層 HTML 引入 `../../shared/aincrad-hud/hud.css`，用 S08 的 bridge 呼叫 `createTouchHud({bridge})`。透過 registerInteract、setSkills 連到實際目標及技能，更新 setAnchor。不要重複掛載既有觸控按鈕。直橫向版面分開驗，確認 safe-area、多指、編輯、還原。共用版面鍵 `aincrad-hud.layout.v1` 與進度分離，隔離試驗可傳 `storage:null`。未實際操作不得宣稱已接入。

相容性參考。F028、032 沿用 F1/interface.css，保留既有樣式與層疊順序，檢查 dialog 遮擋。

### S03　玩家、NPC 外觀、骨架及動畫
先讀 `systems/characters/README.md` 和 `shared/models/{README.md,manifest.json}`。核對 `assets/models/manifest.yaml` 的 floors_usable、面數、身高、壓縮與授權。共用或自製外觀均可，保留已有角色。主城可沿用 `F1/town-player.js` 的 `await loadTownPlayer()`，掛 `group`，每幀 `updatePose({speed,time,walkPhase,turnBank})`。貼圖記憶體過高時，用 `texture-budget.js` 的 `limitTextures(loader,url => 上限或 0)` 在載入時縮圖，多個檔案帶同一張貼圖時用 `shareTextures`，貼圖要各自捲動或重複時用 `shareSources`；執行 `node --test docs/shared/models/tests/*.test.mjs`。驗實際回傳、Run／Idle、Chest、backSocket 與回退身分。

**AVATAR 資源查詢**。使用[角色素材庫](../../docs/shared/avatar/library.html)查詢、試播及複製 AI 任務。保留[原實驗室](../../docs/shared/avatar/index.html)。網站與命令列共用搜尋邏輯，預覽未驗證跨角色相容。模型、服裝、表情、裝備、NPC 與動作先查 [清冊](../../docs/shared/avatar/catalog.json) 的 routes、assets、clips。可執行 `node scripts/avatar/find.mjs 鐵匠`。主線用 `avatar@2/Jump` 這類明確鍵。辨識舊碼用 `resolveMotion`，僅在 `selectMotion` 回傳 clip 時交給 `playAction`。查無版本或相容證據時保留原生表現。核對 [限制與驗法](../../docs/shared/avatar/README.md)，執行 `node scripts/avatar/build.mjs` 及 `node --test docs/shared/avatar/tests/*.test.mjs`。

**共用 Avatar v2**。需要共用角色的骨架、持武器與動畫時，先讀 [Avatar 接入說明](../../docs/shared/avatar/README.md)。沿用樓層的 Three.js import map，從 `shared/avatar/kirito-rig.js` 匯入 `loadKiritoAvatar`。呼叫後確認回傳的 `group`，掛入場景並每幀呼叫 `update(dt, {speed, walkPhase, wade, grounded})`。預設主模型與回退模型取自 F001，動畫庫位於 `shared/avatar/kirito-anims.glb`。如需換資產，依說明傳入 `playerUrl`、`animsUrl`、`fallbackUrl`。用現有遊戲入口驗 Idle／Run、裝卸武器、掛點及實際支援的動作，再用 `forceFallback: true` 驗 11 骨回退。離場呼叫 `dispose()` 停止動畫，從場景移除 `group` 並按本層所有權清理資源，重進時確認無殘留。

**跨層模型載入**。一般 GLB 用 `shared/models/rig-loader.js` 的 `loadModelFromUrl(url, options)` 或其別名 `autoRigFromUrl`。使用模型清單時依 `relative_from_demo` 重算路徑，驗正確載入、回傳骨架及資產缺失時的處理。`F1/glb-rig-loader.js` 保留既有轉接，`loadSmartGlb(filename)` 仍先查第一層允許清單，樓層既有呼叫可沿用。依人形規格核對 Mixamo、socket_weapon_r／socket_weapon_l、socket_back_sheath／socket_hip_sheath、socket_cape_root 的實際映射，以及主角／核心 NPC 15k–30k、群眾 5k–10k 三角面。驗動作切換、腳底、掛點與衣物，G05 另查完整蒙皮與融合。

### S04　天空、塔鐘、氣候
戶外先讀 `shared/sky/README.md`、`presets/index.json`、本層 `environment.yaml`，函式全表和「從 v0.2 升級到 v0.3」見 `shared/sky/API.md`。可用 v0.3 原型（`SKY_CORE_VERSION` 為 `0.3.0`），採 Three.js WebGL2，其他渲染器先驗相容性。從 `sky-core.js` 取 AincradClock、validatePreset，從 `sky-render.js` 取 loadSkyData、loadPreset、AincradSky。`loadSkyData()` 只呼叫一次，載入 `data/` 的星表、日月蝕表和各層天幕高度；只用 v0.2 的 loadStarData 也能跑，但沒有日月蝕，天幕一律當 380 m。validatePreset 回傳錯誤陣列，選實存預設並核對樓層，缺預設不可猜 URL。先加燈光、設好 `renderer.shadowMap.enabled`，再 `new AincradSky({renderer,scene,camera,preset})`；有載入畫面的，收掉前 `await sky.precompile()`。每幀 `sky.update(clock.tick(dt),dt)`（dt 秒），再 `sky.applyLighting({sun,hemi,fog,scene})`（傳 scene 才有環境光照），卸載 dispose。閃爍、夜視等玩家設定接 S02 選單。依 [#305 定案](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7880816217)，「減少動態效果」（`prefs.quiet`）是全畫面的無障礙開關：天空的 `reduceFlicker` 和鏡頭前天氣的 `reduceMotion` 預設 `'auto'`，跟著系統和 `<body class="still">`；泛光、閃電等樓層自己的效果由樓層接同一個開關，開著時每秒亮度閃動不超過 3 次。劇情或樓層要改外緣天空的時刻或天氣，先讀 README「劇情和樓層覆寫共用天空的時刻與天氣」；介面發布前外緣一律照塔鐘。統一 JST、35°N，核對[紅玉星決議](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7774665990)。自訂天幕、色調、遮蔽和天氣。驗同刻跨層、外緣接縫與玩法時間；共用天空本身改動時跑 `node scripts/test_sky_core.mjs` 和 `python scripts/sky_regress.py`。室內可說明無可見天空，仍查時鐘。勿把未發布的參數當已支援。

**鏡頭前天氣**　需要近景雪花、雨絲或薄霧時，可採用 [接入說明](../../docs/shared/near-weather/README.md)。使用場景的同一份 Three.js，呼叫 `createNearWeather({scene,camera,renderer})`。可手動設定，或傳入 `source: createSkySource(sky)` 疊加在共用天空的既有天氣上。每幀先更新天空和相機，再呼叫 `nearWeather.update(dt)`，卸載時呼叫 `nearWeather.dispose()`。執行 `node --test docs/shared/near-weather/tests/*.test.mjs`，另在瀏覽器核對急轉及瞬移、第一／第三人稱、減少動態效果（`reduceMotion` 預設 `'auto'`，切換 `<body class="still">` 要跟著變）、畫質與強度為 0 時的畫面。

**聖誕雪橇**　12/24～12/26（UTC+9）共用天空的天邊偶爾有雪橇剪影飛過，預設開，平常日子不載入。不需要的樓層傳 `sleigh:false` 或呼叫 `sky.setSleigh(false)`；驗法見 `shared/sky/README.md`「節日小彩蛋」。

**跨年煙火**　每年 1/1 00:00（UTC+9）起，共用天空的遠處放約十分鐘煙火，午夜和最後一波前寫祝福的字，預設開；12/31 23:55～1/1 00:11 才載入，其他時候不載入。不需要的樓層傳 `fireworks:false` 或呼叫 `sky.setFireworks(false)`；驗法同上。

### S05　光影、渲染及畫質
先讀技術手冊 §0、§2、§4、§9。對齊 Three.js、addons、import map 與 WebGL／WebGPU，避免重複實例。例：手冊 §0 談 r187，本基準 F001 的 index.html 用 0.170.0。先查當地版本與實際支援，不要順手升級。可用 `F1/aincrad-lighting.js`。此版 `createAincradCinemaPipeline(renderer,camera)` 捕捉 camera，非 WebGL2 會回傳 null，先檢查再逐幀 `pipeline.render(scene)`，換鏡先查是否須重建，卸載 `dispose()`。CONTRIBUTING 示例另傳 camera，現行實作不靠第二參數換鏡。禁止空參數、吞錯或以備援冒充成功。驗陰影、曝光、尺寸變更、高低畫質、Console/WebGL。DPR 上限桌面 1.55、行動 1.25。UI 的 auto/detail/smooth 對應實際品質由樓層明訂。

跨層 Three.js 引用清單用下方 §4 的影響報告查詢 `docs/demos/floor-041/three.module.min.js`。F027 另用 F010 的 `vendor/`，改版須一起核對。本基準為 r170，它是既有版本依賴，先查 REVISION 與 addons，一個入口只用一份 Three。

### S06　進度、解鎖、換層
F001–099 正式進度依手冊 §8.1 和 `systems/save-schema.json`，IndexedDB 加 `.sao.json` 匯出匯入，`schema_version:"1.0"`，保留 player、progression、inventory、world_flags 及原有擴充。層內快照不等於共用存檔。旗標沿用 `flag_fNNN_*` 命名空間。正常擊破才更新 cleared_bosses、unlocked_floors 與獎勵，重試、捷徑不得重發。轉移先提交、卸載舊場景、載入已解鎖目的地、驗返回與失敗回退。驗匯出→空測試槽→匯入→逐欄比對。執行 §1，不能只看格式。

**共用存檔模組**　可用 `shared/aincrad-save/save.js`（[#386](https://github.com/waterdolphinkiller/sao-100-floors/issues/386) 定案），說明見同目錄 README，本層舊鍵的進度用 `patch(w=>w.once(…))` 搬一次，只能領一次的獎勵用 `w.claimReward(id,fn)` 發（同一次寫入記進 `reward_claims`），寫法見 MIGRATION.md。`openSave({floor})` 開共用存檔（IndexedDB `aincrad-save`），`load()` 回傳 `{status,doc}`（status 另有 `unavailable`：儲存裝置出問題又沒有可信內容）。使用本模組更新一般進度時用 `patch(w=>…)`，玩家確認的匯入與重新開始另走 `importFile`／`replace`：同步函式，在同一交易裡讀最新值，只能改本層的 `flag_fNNN_*`、`floorNNN_world` 和這次增減的物品，寫回前檢查別層資料與關鍵物品沒被動到。寫出的內容要符合 save-schema 每個已定義欄位，被拒時回傳 `{ok:false,status:'rejected',reason}`；參數有效時，存檔或儲存裝置的問題都以結果物件回報，不丟例外（樓層編號錯誤等仍會丟出）。`enterFloor()` 不解鎖，只有 `clearBoss()` 解鎖下一層，要不要擋人看 `isUnlocked`。要讓玩家從原處續玩時，在安全點呼叫 `enterFloor({scene,safePoint})`，載入時在 `patch` 裡先用 `resumePoint(w.get())` 讀，再呼叫 `enterFloor()`；它只是建議位置，找不到場景就走樓層的預設入口，只有安全點找不到就留在那個場景。同名裝備要分得出是哪一把時用 `uid`（模組產生，`addItem` 回傳），用 `updateItem(uid,…)` 改耐久、耐久上限 `durability_max` 和強化，用 `removeByUid(uid)` 移除；找不到或分不出是哪一把時整筆不寫。匯入的檔案裡編號重複時不匯入，回傳 `reason:"item-uid"` 和位置。關鍵物品用 `addKeyItem` 放在 `key_items[]`，不能賣、丟、合成；`indestructible` 只管耐久（同 S16）。舊鍵 `sao_save_state` 只在確認共用存檔是空的時匯入一次，舊鍵不能匯入時保留原文；舊鍵暫時讀不到時回報 `legacy-unreadable` 和 `LEGACY_NOTICE`，不建立主檔，請玩家稍後重試；之後只單向鏡像、不回讀，別的樓層直接寫過舊鍵時保留不蓋掉；第 15 層實機驗證後，是否及何時停止預設鏡像（`LEGACY_MIRROR`），由站長決定。IndexedDB 不能用時降級成記憶體或唯讀，降級後不讀舊鍵、不鏡像、不廣播，`load()` 可能回報 `unavailable`（先提示再讓玩家選擇臨時遊玩），用 `onStorageIssue` 或 `storageStatus()` 拿 `STORAGE_NOTICE` 提示玩家。測試和試玩傳 `readOnly:true` 或用 `?dev=1`。換層、卸載時先取消 `onChange` 再呼叫 `close()`。各層舊鍵的對照見 `shared/aincrad-save/MIGRATION.md`，要不要遷移由層主決定。執行 `node --test docs/shared/aincrad-save/tests/*.test.mjs`。schema 的選填增補照樣寫 `"1.0"`，等 #315 相關欄位就緒後再統一升 v1.1。

**共用存檔的舊分頁**　建議以 `onReplaced: () => location.reload()` 處理其他分頁的換檔。在同一份 IndexedDB 使用新版模組，並先讀取進度。若改用 `load()`，要先停寫，並等已呼叫的 `patch()` 結束。讀取成功後用新進度重建遊戲再繼續。未接回呼時，平常一般寫入仍合併最新資料；若別的分頁整份換檔（重新開始或匯入），預設一樣比對換檔狀態，改存記憶體（`fallback: 'readonly'` 時轉為唯讀並回 `reason: 'replaced'`）不碰正式主檔（每次存檔都重開連線的樓層除外），並呼叫一次 `onStorageIssue` 及在瀏覽器畫面上方顯示可關閉的內建換檔提示條。未接回呼時，重讀會保留本頁舊進度，重新開啟 session 才能正式寫入新檔。`patch()` 正式寫入遇到儲存錯誤，且內容未被拒絕時，最多當場再試一次。匯入和重新開始不重做，有可核對的結果才讀回確認。重試或確認未換檔後發現畫面已過期時，有接回呼就通知重讀，沒接就依 `fallback` 降級。有故障待核對時，重讀若發現差異就拒絕已排隊的舊寫入，未發現差異，或前一筆已經存成，則在那批寫入的交易裡繼續核對。主檔交易失敗後，即使重試成功或其實已經寫成，當時已交給同一個實例排隊的 `patch()` 仍逐筆核對。樓層自己排隊時，須立即交給模組或取消過期操作。沒有待核對的故障時，別頁的一般存檔不會取消已排隊的舊操作。重開連線前後不可直接重送舊畫面。各樓層接入時要自己驗收：在換檔失敗後，以及普通寫入重試成功後，都讓另一頁先推進檢查點，確認已排隊的舊寫入和樓層的手動重試都無法把它改回。這不代表目前所有樓層都已通過。

**層內存檔**　還沒改用共用存檔的樓層，可用 `shared/aincrad-save/floor-save.js` 把本層進度存成 localStorage 裡一份有版本的存檔，說明見同目錄 README「層內存檔」。它不寫共用存檔，也不解鎖樓層。

### S07　雙語
手冊 §8.1 要求 UI 提供 `name_zh`、`name_en`。沿用本層 i18n 和網址／偏好優先序，靜態與動態文字、操作提示、選單、HUD、任務、錯誤及結算都要查。切換語言後重繪已開啟的 UI，驗插值、缺鍵回退、溢出、重入與進度不變。全文劇情翻譯範圍未決，列缺口。

N05 共用切換器在 `docs/shared/i18n/i18n.mjs`。傳入各語言字串表，使用 `t()` 查詢、`apply()` 更新帶 `data-i18n` 的純文字、`subscribe()` 重新繪製動態介面。S40 選單示範與接入說明見 [遊戲詞典與雙語接入](../dictionary/README.md)。新詞條依全塔、原著錨點、樓層來源選擇對應檔案，循現有 PR 流程審核。
詞典來源索引也支援沒有 `map.yaml` 的樓層，並可從 `areas/*/environment.yaml` 收錄分區地名。執行 `python scripts/test_dictionary.py` 驗證。

### S08　鍵鼠、手把與觸控
**桌面鍵鼠現行預設不變**。新建與既有 3D 入口均依[技術手冊 §9](../../TECH_STACK_AND_ENGINE_MANUAL.md) 保留 WASD 移動、左鍵斬擊／蓄力、右鍵彈反、Space 閃避、Q 換手、Tab 鎖敵、F 捏結晶。依 [#297 決議](https://github.com/waterdolphinkiller/sao-100-floors/issues/297)，正式切換前須通過隔離實機與真人盲測（每項至少 9/10 成功、零誤觸且不低於原版），並完成至少 72 小時的 Tier 4 公開討論、取得社群共識。

**RFC-0004 僅供選用試行**。未選擇試行時，無須接入桌面模組或更換鍵位。選擇試行的樓層先列出衝突和回退方式，再依[桌面接入範例](../../docs/shared/desktop-input/README.md) 從 `../../shared/desktop-input/desktop.mjs` 引入 `mountDesktop`。試行版探索與戰鬥共用候選鍵表，F 互動、E 劍技、Q 爆發、Space 跳躍、左 Shift／右鍵閃避或疾跑、Tab 輪盤。保留原版供回退，停用重複監聽，勿將候選鍵表或 #355 提案當成必接規範。

**試行接法與驗收**　畫布或 isGameFocus 指定的非模態 HUD 取焦且已離開登入、文字與選單時才啟用。混用觸控時傳同一個 bridge 給 mountDesktop 與 createTouchHud，不再綁 bindKeyboard。F 透過 getInteractTarget 讀取 S14 目標，Z 必須提供 canUse 分別驗證短長按在按下與執行時的資格。逐幀 tick，換場／開面板立即 reset，卸載 dispose。用 createSettings 取得實際鍵表及提示，改鍵與匯入需預覽確認。跑 `node --test docs/shared/desktop-input/tests/*.test.mjs`。實測探索→選單→文字→戰鬥→失焦→返回，核對鎖鼠、卡鍵、改鍵、實際消耗及舊版回退。沒實機就 PENDING。手把另驗震動，觸控另驗方向及多指取消。

**既有 HUD 橋接**　從 `shared/aincrad-hud/action-bridge.js` 建立 `bridge = createActionBridge(adapter)`。樓層提供同步 `adapter.dispatch(e)`，依動作回傳 accepted、rejected 或 unsupported，不重送。用 `adapter.reset(reason)` 清除移動與疾跑，失焦、旋轉、切背景不可等待後續 stop。若採用 `unbind = bindKeyboard(bridge, {isEnabled, getInteractTarget})`，先移除重複按鍵處理，編輯、選單、文字輸入時停用，開面板立即 `unbind.release()`。離場呼叫 `unbind()`（有綁定時）和 `hud.destroy()`。驗同一動作只觸發一次、重入無殘留。執行 `node --test docs/shared/aincrad-hud/tests/*.test.mjs`，另記瀏覽器略過項目。

### S09　音效、音樂與空間聲景
查 `audio/`、`shared/audio/README.md` 及 `bgm-player.js`。可用 `new BgmCrossfader({tracks,defaultVolume})`，只在使用者互動後 unlock／play，接 setMasterVolume、setMuted、setIntensity，離場 stop／destroy。檢查授權、路徑、解碼、切區淡化、背景暫停與回復，SFX 定位及戰鬥曲另驗。自動測試隔離靜音，不改系統音量，未真人聽驗勿宣稱聽感合格。原創合成樂譜／音效 JSON 用 `shared/audio/synth/`：`cli.mjs check` 校驗、`render --out` 出 WAV 試聽，格式見其 README。瀏覽器端即時播放這些樂譜用 `score-player.mjs#createScorePlayer`；依場景自動選曲（戰鬥、城鎮防抖）與插播勝利／失敗短曲用 `scene-music.mjs#createSceneMusic`，曲目對應由樓層以 `trackOf` 提供。

F040 分別沿用 F1/audio-engine.js 的 SaoAudioEngine 和 town-audio.js 的 TownAudioEngine。兩者內含 BgmCrossfader，前者用 setAmbientLevel，後者用 setLevels，均有 setMuted。先查場景生命週期，避免新增第二份播放來源，驗切場後舊場景無聲。

#### S09 補充：共用音效播放器

共用音效可用 `createSharedSfx({map,getContext,getDestination,isEnabled,getVolume})`（`docs/shared/audio/sfx-player.js#createSharedSfx`，音檔單次放置於 `docs/demos/floor-001/audio/sfx/`、CC BY-SA 4.0，相對路徑複用不複製）；`play()` 回 false 時樓層走原程序化合成 fallback，`?sfx=local` 可強制本機音效。已接入第 47／55／56 層。

### S10　生物、NPC、任務

需要放置野怪或配置刷怪點時，先用 `node scripts/acl_search.mjs --query 狼`（替換關鍵字）查現有作品，再依[引用與交件流程](../creatures/SCAN.md)核對版本、授權、依賴與目標樓層。驗證查詢可執行 `node --test scripts/acl_search.test.mjs`。

交件前依[本機規格檢查](../creatures/SCAN.md)跑 `node scripts/acl_scan.mjs --check --review`，並用 `node --test scripts/acl_review.test.mjs` 驗證。提醒與人工待查項分開記錄。

無法使用 Node 時直接查 [GLB 清單](../../docs/shared/models/manifest.json)和 [ACL 清冊](../../docs/creature-library/registry/registry.json)，逐件核對授權與驗收。手機初篩可用 `node scripts/acl_search.mjs --mobile-candidate --sort triangles`，以 `node --test scripts/acl_cost.test.mjs` 驗證。

製作或盤點生物先查[製作指南草案](../creatures/guides/CREATURE_CREATION_GUIDE.md)和[資產登記說明](../creatures/registry/README.md)，沿用既有 ID，找不到作者或尚未驗收時保留未知。先用 [本機掃描](../creatures/SCAN.md) `node scripts/acl_scan.mjs --check` 找出模型變更與待查線索。登記變更可用 `node scripts/build_acl_registry.mjs --check` 核對。這套分級仍在討論，現行物種校驗照常執行。

[ACL 生物素材庫](https://waterdolphinkiller.github.io/sao-100-floors/creature-library/)（[操作與同步說明](../../docs/creature-library/README.md)）提供圖鑑、模型預覽與 032／034 試接包。共用物種規格與正式紀錄以 `systems/creatures/` 為準。試接成功不代表已核准授權或完成人工驗收。

讀 `systems/creatures/README.md`、`systems/characters/README.md`、`systems/CORE_MECHANICS_SPEC.md` §4。區分共用物種、樓層配置、實際模型與行為。ACL 資產查 `assets/models/manifest.yaml`，Demo 外觀查 `shared/models/manifest.json`。依 systems/creatures/creature.schema.json，物種資料建議放 records/<creature_version>/<creature_id>.json，舊版本不覆寫。核對物種 ID、適用樓層、引用、授權、動畫、碰撞與刷新。單層 NPC 放本層 npcs，對接日程、知識邊界、聲望、商店、對話和任務旗標。驗重進不重複領獎，G07 另查至少三名具象 3D NPC。ACL 規格仍在演進，已有驗證器的部分按實際 CI 執行。

### S11　戰鬥、劍技、夥伴及 Boss
讀 `systems/{combat,skills,bosses}/README.md`、核心機制 §1–3、手冊 §6–7。對齊 HP、STR／AGI、裝備負重、熟練度、技能槽、前搖／命中窗／硬直、仇恨和 Switch。遵守無魔法、無 MP。按動作時間驅動碰撞與判定，分驗安全區、野外、隊友接手、轉階、團滅、重試、Boss 結算、尾刀獎勵與回讀。主線、標題捷徑、測試直入分開記。G06 查多階段與實際 Hitbox。

依 [#444](https://github.com/waterdolphinkiller/sao-100-floors/pull/444) 核對升級自動提升 HP、STR、AGI 與技能槽，無自由配點、INT 或 MP。HP 曲線、經驗衰減、尾刀獎勵、血條百分比和硬直秒數屬專案設計。對照核心規範 §1–3 實算，驗 Lv1 HP 342、升級與回讀。熟練度上限 1000，分段門檻依專案。區分打擊與貫通傷害。Skill Connect 只允許符合條件的非攻擊側手臂動作銜接，驗不符條件仍有收招硬直，禁止通用取消。

F028、032 共享 F1/palette.js 的 mountBar、readSlot、highlight，F028 另用 practice.js 的 createPractice。mountBar 依賴 #hud-layer，readSlot(event.code) 用 != null 保留第 0 格。檢查查詢字串，?v=1 與 ?v=2 會建不同實例。先核對 f001.palette.v1 與 f001.practice.v1 的既有讀寫契約，避免重設跨層快捷欄，驗重入後按鍵只觸發一次。

### S12　美術、模型與場景
讀 `ART_DIRECTION_BIBLE.md`、`lore/STRATA_BIBLE.md`、`assets/README.md` 及本層環境。1 單位 1 公尺，Y 向上。建物可查 `F1/env-model-loader.js` 的 loadEnvGlb，確認 ./models/env/ 與空值回退，成功才掛載 result.group。共用 PBR 查 `F1/textures/pbr/`。漫反射 sRGB，法線、粗糙度等資料圖 NoColorSpace。檢查材質、尺度、接地、碰撞、LOD、陰影、局部風格、作者與逐件授權。共享快取按所有權釋放。圖片 ≤500 KB，GLB 按 CI ≤3 MB。超過 1 MB 的新增 GLB 見 E08，Gold 的 WebP 與手冊 KTX2 要求不同，遇衝突列明適用對象，勿擅自豁免。

F040、059 引用 F1/town-assets.js 的 createTownPBRMaterials。檢查風場參數與貼圖所有權，驗重入材質未失效。

### S13　探索紀錄
有地圖、迷霧、購圖或快捷傳送時查 `shared/exploration/README.md`。依 [#415](https://github.com/waterdolphinkiller/sao-100-floors/issues/415) 製作的第一版，可選用，不含畫面。`createExploration({storage,readOnly})` 回傳紀錄器，以樓層加區域 ID 分開記 visited（親自到訪）、walked（走過的道路）、charted（看過地圖）。首次進層呼叫 `enterFloor(floor,hub)`，進區 `visit`、走路 `walk`、購圖 `chart`，地圖用 `level`、`known` 自行繪製，快捷傳送只看 `canTravel`。預設鍵 `aincrad-exploration.v1`，每筆紀錄分鍵新增，跨分頁寫入不互相覆蓋；購圖後以 `flush()` 確認保存，`unsaved` 表示尚未保存的筆數；毀損或未知版本回報 `unusable` 並保留原值。#386 定案前不寫入共用存檔。區域 ID 建議沿用 `sub_zones`。驗首次只亮主城、買鄰區地圖後重整兩區保留、迷宮深處隱藏、換層同名區域不連動、買圖區不可快捷傳送，執行 `node --test docs/shared/exploration/tests/*.test.mjs`。樓層有自己的存檔時，用 `in-save.js` 的 `exploreInSave` 把紀錄放在裡面，並把舊紀錄補進來。已有自製探索紀錄的樓層可沿用，不強制遷移。

### S14　互動目標選取
場景有兩個以上可互動物件時查 `shared/interact/README.md`。依 [#416](https://github.com/waterdolphinkiller/sao-100-floors/issues/416)「目標選取與提示」製作的第一版，可選用，不含畫面。`createInteractTargets({margin,range,blocked})` 每幀 `update(candidates)` 從物件的距離、可用條件、提示中選出唯一目標，回傳 `{id,prompt}` 給提示文字與 `hud.registerInteract`。目前目標仍可用時，另一個需近 `margin`（預設 0.5 m）才切換。把 `dispatch` 接到 S08 adapter 的 `world.interact`，`getInteractTarget` 傳給 `bindKeyboard`，若使用 S08 桌面模組則改傳給 `mountDesktop`，鍵盤與觸控走同一動作。目標不符、已用過、`blocked()` 為真時回 rejected，每次 update 之間最多執行一次 `use()`。發獎、存檔與動畫留在樓層。驗並排物件提示與執行一致、站在中間不跳動、連按只發一次、輸入 ID 時不觸發，執行 `node --test docs/shared/interact/tests/*.test.mjs`。

### S15　任務日誌
有作者手寫任務、委託或任務獎勵時查 `shared/quest-log/README.md`。依 [#414](https://github.com/waterdolphinkiller/sao-100-floors/issues/414) 製作的第一版，可選用，不含畫面，與 #405 的生成任務分開。`defineQuests(list)` 以樓層加任務 ID 定義步驟、前置與獎勵，`createQuestLog({quests,flags,storage,readOnly})` 記錄進度。樓層判定完成時呼叫 `advance`，只接受下一步；`claim` 先寫入已領再回傳獎勵，寫入失敗不給。旗標由樓層的 `flags()` 讀取，讀不到時不前進，並由 `unknownFlags` 列出待確認欄位。預設鍵 `aincrad-quest-log.v1`，寫前讀最新合併，毀損保留原值。#386 定案前不寫入共用存檔。驗不能跳步、重開續做、重進不重複領獎、同名任務跨層不衝突，執行 `node --test docs/shared/quest-log/tests/*.test.mjs`。

### S16　角色數值、負重、體力、耐久、異常狀態

適用：樓層要算 HP 上限、STR／AGI、負重等級、移速、閃避無敵、體力（SP）消耗與回復、裝備耐久、Arms Blast 或異常狀態時。決議來源：[#315](https://github.com/waterdolphinkiller/sao-100-floors/issues/315) 維護者 2026-12-16 定案，升級成長與 HP 公式依 [#444](https://github.com/waterdolphinkiller/sao-100-floors/pull/444) 後的 `systems/CORE_MECHANICS_SPEC.md`；規格是 `rfcs/0010-character-stats-and-stamina.md`（草案）。版本：`stats-rules.yaml` 的 `version`（目前 0.2.0），`schema: sao-100-floors/stats-rules/v1`。

常數只改 `systems/stats/stats-rules.yaml`，再執行 `python scripts/build_stats_rules.py` 產生 `docs/shared/stats/stats-rules.json`。樓層讀 JSON，import `docs/shared/stats/stats-core.js` 的具名匯出（純 ES module，不碰 DOM、Three.js，沒有全域狀態，不需要初始化或清理）。舊 demo 可用 `legacy.js` 的 `fromLegacy(rules, profile)` 保留原本的 HP、體力或耐久數字，再逐項換成共用規則。沒有自由配點：`deriveStats()` 只收等級，收到 `str`／`agi` 會丟錯。`spend()` 只收一次性動作，疾跑與攀爬交給 `staminaTick()`；HUD 要顯示能不能做、拒絕原因和剩餘 SP 時用 `explainAction()`，與實際扣款同一套判定。破防等有持續時間的狀態由樓層依 `duration_s` 計時，`docs/shared/stats/README.md` 有範例。替代路徑：不接模組時，依 RFC §2 和 YAML 的數字自行實作，並以 `stats.schema.json` 的 `$defs` 核對物品與存檔欄位。

驗證：`python scripts/build_stats_rules.py --check`、`python scripts/test_build_stats_rules.py`、`node --test "docs/shared/stats/tests/*.test.mjs"`；改了型別宣告時另跑 `tsc --noEmit --strict` 編譯 `stats-core.d.ts` 與 `legacy.d.ts`（指令見 `docs/shared/stats/README.md`）；物品 frontmatter 用 `python scripts/validate_item_stats.py`（只發警告）。樓層實測：Lv.1 HP 342、Lv.78 HP 14,500；超載時不能閃避或疾跑；SP 歸零進入力竭，攀爬與疾跑在同一幀停止；破防 1.1 秒內只能說話；探索模式耐久歸零是損壞可修、鐵人模式碎裂。失敗時：`--check` 不同步、`deriveStats()` 丟錯、或數字跟 YAML 不符，先確認 JSON 已重建、沒有傳入舊的配點欄位。

### S24　生活技能小遊戲
採集或製作要讓玩家親手操作時查 `shared/minigames/README.md`。可選用，規則與畫面分開。`createMinigame(type,opts)` 建立釣魚、採藥、煉金、採礦、鍛打、料理、捕蟲或伐木，每種依實際動作分步驟，資料（魚種、草藥與相似種、配方溫度與攪拌、礦石硬度等）由樓層提供，範例在 `sample-data.js`。時間只靠 `step(dt)` 推進，亂數以 `seed` 或 `rng` 注入。輸入為 `press`、`release`、`choose`，單鍵可玩。結果的 `quality` 與 S17、S18 同一組字串；`grantToInventory` 依品質分堆，`craftWithOutcome` 成功才呼叫 S17 `craft`，鍛打以 `smithingBonus` 補充 S20。`difficulty`、`assist`、`autoComplete` 供無障礙與測試。觸控面板 `mountMinigamePanel` 與音效 `createMinigameSfx` 可省略。執行 `node --test docs/shared/minigames/tests/`。已有自製小遊戲的樓層可沿用，不強制遷移。編號可能與其他進行中的分支衝突，合併時依序改號。

### S18　解謎小遊戲
任務或生活技能需要解開機關時查 `shared/puzzles/README.md`。可選用，規則與畫面分開。`createPuzzle(type,opts)` 建立 1A2B、燈陣、順序記憶、時機條或撬鎖，`input` 錯誤回傳 `{ok:false,reason}`；時機條的 `quality` 可接 S17 配方品質。上鎖寶箱用 `createLockpick({tier,cycle})`，難度分級見 `LOCK_TIERS`，以 `attempt(angle,timing)` 作答。失敗 N 次後可開放 `hint()` 與 `skip()`，跳過費用只回報，由樓層扣除。存檔用 `toJSON()`、`loadPuzzle()`，#386 定案前不寫入共用存檔。觸控面板 `mountPuzzlePanel` 用 CSS 變數換外觀。執行 `node --test docs/shared/puzzles/tests/`。已有自製解謎的樓層可沿用，不強制遷移。

### S22　Demo 驗收腳本

依 [#487](https://github.com/waterdolphinkiller/sao-100-floors/issues/487) 製作的第一版，可選用，不納入 CI。樓層在場景建好後設 `window.__demo = {renderer, scene, camera, setView?}`，再寫一份機位設定（格式見 `docs/shared/acceptance/example.json`），執行 `python scripts/demo_acceptance.py 設定檔 --channel msedge`。腳本在桌機與手機觸控視窗各拍每個機位，量繪製次數、三角面與貼圖記憶體估計，超過設定上限時結束碼為 1，並輸出 `report.json`、`report.md`。全塔尚無統一上限，數字由樓層自訂並在 PR 說明。驗證 `python scripts/test_demo_acceptance.py`。編號 S17–S21 由其他分支使用，合併順序不同時可能需要重新編號。

### S23　模型減面

模型面數過高、或要做 `_low.glb` 遠距版時查 `scripts/reduce_glb/README.md`。依 [#488](https://github.com/waterdolphinkiller/sao-100-floors/issues/488) 製作，可選用，只需 Blender。`reduce_glb.py` 以 `--ratio` 或 `--tris` 減面，焊回接縫並鎖住 UV 島邊界，保留材質、節點名稱、骨架權重與動畫；預設不動貼圖，`--max-texture` 才縮圖；有形態鍵的網格原樣保留。`batch.py` 處理整個資料夾。meshopt 壓縮的檔案須先解開。同版 Blender、同參數時面數可重現。驗證：`BLENDER=路徑 python scripts/reduce_glb/test_reduce_glb.py`（找不到 Blender 時略過）。編號 S17–S22 由其他分支使用，合併時若衝突依序改號。

### S40　全塔主程式（原型）

開啟 `docs/shared/shell/index.html` 時，網址沒寫 `floor` 才讀取試驗存檔的樓層與續玩位置。沒有存檔時先進第 80 層。存檔記的樓層還沒接入時，保留原檔並顯示單層網址。第一次寫入會在同一筆交易核對讀到的原文。讀取失敗時只准建新檔，原文已變動時會要求重新載入。網址明寫 `floor` 則直接照網址進場。

這是 RFC-0011 的隔離雛形，供試驗換層生命週期、輸入路由與單一畫面更新迴圈，不是樓層必接的 API，各層原本的單層網址不受影響。試驗入口為 `docs/shared/shell/index.html?floor=80`，網址參數與樓層模組介面見 `docs/shared/shell/README.md`。第 80 層登錄了三個場景：城鎮用可嵌入舊頁的方式掛原本的單層頁面，戰鬥試驗場和測試小院是測試場景。驗證執行 `node --test docs/shared/shell/tests/*.test.mjs`、`node --test docs/demos/floor-080/shell/tests/*.test.mjs` 和 `python scripts/validate_integration.py`（Node 測試要給檔案樣式，只給資料夾名稱在新版 Node 不能用）。

## 3　沿功能查漏，沒有共用程式也要核對資料契約

用 `systems/CORE_MECHANICS_SPEC.md`、`TECH_STACK_AND_ENGINE_MANUAL.md` §1–9、`lore/world-charter.md`、`templates/` 和實際樓層檔案交叉核對。下列代號只供代理追蹤，不是官方新增門檻。對每項判斷是否觸發。已有資料規範不代表存在可 import 的服務。

|代號與觸發點|接入位置及必查效果|
|---|---|
|X01 樓層資料、引擎輸入|核對 `floors/INDEX.md`、本層 README、map、environment.yaml 與 `world-pack.yaml`。單層資料留本層，共用定義先查 systems。依 `templates/environment-template.yaml` 和 `systems/cardinal/README.md` 對齊 sub_zones、五感、天候和物理，實機證明已被消費。涉及 Seed 才查 `systems/cardinal/UPSTREAM.json`、同目錄的 CONVERSION.md 和 convert_floors.py；轉換器支援 F001 基本形狀與 `npcs`／`quests`；`areas/<區名>/` 是分區入口，每個都要有自己的 README、environment.yaml 並各自轉成一區，不能放一般資料；其他檔案原樣保留（巢狀 extras）但會落在 `world-pack.yaml`、`environment.yaml`、`README.md`、`cardinal-extras.yaml`、`personas/`、`zones/`、`npcs/`、`quests/` 等 Seed 保留路徑（大小寫不敏感）者拒收；`images/` 不複製；先寫暫存包，strict audit 通過才替換正式輸出（`--no-audit` 是唯一不稽核就提交的例外），且 strict 不代表未機讀的行為規則被強制。其他樓層是否已轉換仍以實際輸出與 audit 為準，不可假報。曲線檢查已執行，預設警告，--strict-progression 才阻擋。RFC-0001/2/3/6 為草案，不任意改引擎或生成資料。|
|X02 地圖與移動|查 `systems/CORE_MECHANICS_SPEC.md`。區分 safe_zone、field、labyrinth、anti_crystal_zone。驗安全區傷害阻擋、反結晶限制、迷霧與測繪、地標、碰撞、相機遮擋、復活點和地圖邊界。對照核心規範 §5 與本層地圖。核心 §7 每幕至少一項新環境或物理機制，地形與手工地標分工。未定義的地圖資料不得擅加共用存檔欄位。|
|X03 分區、切頁與轉移門|核對 `systems/save-schema.json` 的解鎖狀態。入口、暫停、離開、重入分開處理。取消 RAF、計時器、監聽、輸入和舊場景非同步回呼；釋放本層幾何、材質、貼圖、RenderTarget、音訊及 WASM／導航資源。共用資源等最後持有者釋放。驗連續切換三輪、記憶體及返回位置。已解鎖才可傳送，F100 無下一層。|
|X04 成長、裝備、物品、背包|依 #444 分驗回復、解毒、轉移結晶。轉移目標須為已造訪主城，結晶無效區不得生效或扣物。迴廊、錄影結晶屬專案設計。對照 `systems/progression-curve.yaml`、`systems/items/README.md`、技能與人物規範。用穩定 item_id、qty、equipped、crystals，核對等級、HP、熟練度、耐久、掉落與限制。不以名稱或陣列位置作唯一鍵，不用本層背包重建全塔背包。|
|X05 商店、鍛造、採集、料理、房產|查 `systems/items/README.md`。購租、旅館與 NPC 店員查核心規範，#417 寄售結算仍在討論。本層商人、資源點與配方依物品定義。分查 Col、買賣、材料、耐久、容量、互動距離和冷卻。用一次核准的事件結算，重按、失敗或重載不重扣、不複製。未定價值不能猜成全塔標準。|
|X06 任務、對話與互動物|本層 quests、npcs、門、寶箱及 `templates/quest-template.md`。以穩定 ID 和本層旗標串起前置、狀態、完成與領獎。查切頁、對話中斷、重複觸發、返回後互動與文字一致。|
|X07 公會、隊伍、玩家狀態與死亡|涉及休息和飲食查疲勞與飽食設計。查 `systems/guilds/README.md`、核心規範 §4、§6 與手冊 §8。區分公會、攻略夥伴、貢獻、游標顏色、守衛和安全區。探索模式預設復活與代價、選用硬核封存分開驗；不可拿正式檔測毀損、扣款或永封。|
|X08 共用特效與站點資源|如需站點光標、碎片或通知，先查 `docs/sao-vfx.js` 的 initSaoVfx 與使用端，避免重掛全域事件。先查 `docs/app.js`、現有連結、語系和部署基底，勿把官網腳本全數引入遊戲。只有授權站點變更才調整站點入口。|
|X09 第 100 層|全社群共創，禁止單人占用。另讀手冊 §8.2 和 #387。核對終局入口、資格、離線降級、隱私及權威狀態。不能把可修改的本地存檔當線上可信證明，不得擅接外部服務或假造終局資格。F001–099 走本地單機規範。|

**另查核心機制 §6**　情節涉及使魔與復活、房產／旅館／離線店員、系統外技能、疲勞與飽食、地圖卷軸交易、結晶指令、生命之碑時，分別沿 S10、X05、S11、X05、X02、S08、X07 核對事件來源、權限、失敗回退與跨層保存。不得自行開啟麥克風或假設全塔已有服務。Cardinal 生態與市場動態屬引擎設計，勿把試算當玩家權威狀態。

## 4　不要猜尚未存在的 API

下列均在 `https://github.com/waterdolphinkiller/sao-100-floors` 下查。Issue 用 `/issues/編號`，PR 用 `/pull/編號`。每次先查目標提交有無檔案、API 和適用決議，認領、PR、原型及主線可用是不同狀態。

- 人形 #334、F060 試接 #384、跨層載入 #326、歷史動作草稿 #385/#406、ACL #286 與已合併的[引用草案](../creature-catalog/README.md)（#394）。現有 Avatar 和跨層載入器見 S03。ACL 管物種、AVATAR 提供人形動作與選用資料、HCS 管人形外觀。依目標提交核對其他人形資產入口。
- 體能 #315（共用模組見 S16）、鍵鼠 #297、存檔 #386、終局 #387、Cardinal PR #405（RFC-0007 草案）。決議中已明確的資料保護與焦點要求仍適用；未定案的公式、鍵表、資料欄位和網路協定不自動採用。
- 新討論 #409 物品索引、#410 物價、#411 商店、#412 製作、#413 生活技能、#414 任務日誌（可用實作見 S15）、#415 探索地圖、#416 互動物件、#417 旅館與店員。依 X02、X04–X06 查現有規範與本層實作，保留可替換接點，不發明跨層套件。
- 版本更新時比較本文 SHA 與目標 SHA 的 `docs/shared/`、`docs/demos/floor-001/`、`docs/sao-vfx.js`、`systems/`、`rfcs/`、`templates/`、手冊、Gold、貢獻指南、CI 與實際入口。對新增模組補觸發條件、檔案、匯出、狀態、驗法及替代路徑。對破壞性變更列舊新行為、受影響入口、過渡期和回退法，重測後才更新基準。不得把舊證據換上新 SHA。


### S45　天氣排程和節日日曆（草案）

編號可能依其他進行中的共用項目調整。這是草案，供主程式（S40）的曆書（almanac：全塔共用的時間、季節、節日和天氣）服務使用，不是樓層必接的 API。`docs/shared/almanac/` 只有純函式：依塔內時間（UTC+9）算出天氣、季節和節日；有寫天氣清單的樓層預設照清單抽，不讀寫儲存空間，也不畫畫面。樓層不直接匯入它，要用天氣和節日的資料時，透過主程式的 `services.almanac`（草案）。說明見 `docs/shared/almanac/README.md`。測試：`node --test docs/shared/almanac/tests/*.test.mjs`。

透過 `services.almanac.subscribe` 收天氣時，離場前呼叫訂閱傳回的取消函式。最後一位訂閱者在回呼裡取消又有人重訂，重訂者先收到當下的快照。若回呼期間換了天氣，這輪結束後會比對並補送更新。通知欄位沒變就不重送。用 `node --test docs/shared/shell/tests/almanac.test.mjs` 驗證覆寫到期與重訂。

各層的 `climate.weather_cycle` 變動後，執行 `python docs/shared/almanac/tools/build_floor_weather.py` 重新產生共用清單，再加 `--check` 核對。若描述檔指定 `mode: 'cycle'` 卻沒有清單，換層時會警告並按預設設定進場。用 `node --test docs/shared/shell/tests/travel.test.mjs` 驗證。

### S17　生活技能
有採集點、調製配方或可使用的消耗品時查 `shared/life-skills/README.md`。依 [#413](https://github.com/waterdolphinkiller/sao-100-floors/issues/413) 製作的第一版，可選用，不含畫面，互動入口沿用 S08。`createLifeSkills({nodes,recipes,effects,now,hour,onEffect})` 回傳 `gather`、`recipes`、`proficiency`、`use`、`inventory`。採集用 `start`、`cancel`、`complete`，取消不給物品、不加熟練度；`craft` 材料不足整筆拒絕；熟練度按種類分開；`use` 只呼叫一次 `onEffect`，由角色系統（S16）套用效果。存檔由樓層保存 `toJSON()`，`load()` 不重送效果，#386 定案前不寫入共用存檔。驗兩份野果煮一碗果湯、使用只扣一碗、取消不加熟練、讀檔不重複套用，執行 `node --test docs/shared/life-skills/tests/*.test.mjs`。已有自製採集或製作的樓層可沿用，不強制遷移。

### S19　商店與收購
有 NPC 商店、攤位或收購時查 `shared/shop/README.md`。依 [#411](https://github.com/waterdolphinkiller/sao-100-floors/issues/411) 與 [#410](https://github.com/waterdolphinkiller/sao-100-floors/issues/410) 製作的第一版，可選用，不含畫面與樓層資料。`createShop({id,shelf,restock,sellRatio,basePrice,isKey,buyBackBudget,now,wallet,inventory,persist})` 建立一間店，`quote` 報價不動背包，`buy`／`sell` 全部檢查通過才成交，同一 `txId` 只成交一次，`persist` 失敗整筆還原。收購價為基準價乘倍率（預設 0.5），關鍵物品拒收。補貨依注入時間按日或固定間隔，讀檔不補滿。#386 定案前不寫入共用存檔。驗兩攤搶最後一瓶、連按、寫檔失敗、0.4／0.6 倍率報價，執行 `node --test docs/shared/shop/tests/*.test.mjs`。`restock.forward:true` 時鐘往回調不補貨。

### S20　鍛造
有工坊製作、裝備強化或修理時查 `shared/forge/README.md`。依 [#412](https://github.com/waterdolphinkiller/sao-100-floors/issues/412) 製作的第一版，可選用，不含畫面與樓層數值。`createForge({recipes,inventory,rng,now,enhance,repair})` 提供 `craft`、`enhance`、`damage`、`canEquip`、`repair`。材料不足或用到劇情保護物品時整筆拒絕；裝備有流水號與製作者；強化成功率與失敗處理由樓層設定，預設失敗不降級；耐久歸零不能裝備，修理費依倍率計算。同一 `opId` 重送不重複結算。背包介面與生活技能相同，耐久損耗公式以 S16 為準。存檔由樓層保存 `toJSON()`，#386 定案前不寫入共用存檔。驗證執行 `node --test docs/shared/forge/tests/*.test.mjs`。代號 S17–S19 可能已被其他進行中的分支使用，合併時視情況調整。

### S21　第三人稱鏡頭碰撞與遮擋透視

適用：樓層有第三人稱跟隨鏡頭，且有牆、窄門或大型 Boss。來源：[#486](https://github.com/waterdolphinkiller/sao-100-floors/issues/486)。先讀 `docs/shared/camera/README.md`。用 `createFollowCamera` 傳入軸對齊盒、膠囊體或樓層自己的 `cast(origin,dir,far)`，Boss 用 `addBody` 註冊膠囊體，離場 `removeBody`。每幀 `update(target,yaw,pitch,dt)` 後 `apply(camera,player)`。轉向輸入仍由樓層與 S08 處理。驗貼牆、貼身 Boss、穿過窄門三種情況。物件擋住英雄時，用 `createSeeThrough()` 的 `patch(material)` 逐材質選用，每幀 `update(player.position,dt,on)`，被擋處以網點挖空，不多一次繪製；驗柱子擋在鏡頭前時英雄可見、過場時淡出。打比人大很多的 Boss 時用 `createFightView`，每幀給英雄、Boss 與介面留下的範圍，並用 `createSeeThrough({second:true})` 讓出看 Boss 的視線；驗各站位的英雄與出手部位都看得見、玩家拖曳時不被轉回。執行 `node --test "docs/shared/camera/tests/*.test.mjs"`。編號可能依其他進行中的共用項目調整。

### S25　動態解析度

適用：3D 樓層在手機或低階裝置會持續掉幀。先讀 `docs/shared/dynres/README.md`。用 `createDynres({on,apply})` 建立，`apply(scale)` 由樓層乘上自己的基礎像素比後設定算圖器。每幀 `sample(now,ms)`，暫停或載入後 `reset(now)`。`?dynres=0` 可關閉。門檻與上下限可覆寫，預設見 `DEFAULTS`。解析度降到底仍卡時，用 `quality.js` 的 `sampleQuality` 逐步減少陰影與細節，每級畫什麼由樓層決定。不含畫質選單，沿用 S02 或樓層自訂。驗持續慢幀會逐級降到下限、恢復順暢後才調回、`?dynres=0` 不變，執行 `node --test docs/shared/dynres/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S26　玩家異常與增益狀態

適用：樓層有怪物命中附帶異常、行動鎖定或藥水增益。先讀 `docs/shared/status/README.md`。用 `createStatus({vitals,kinds,buffs,casts,grace,roll,immune})` 建立，狀態種類、數值與名稱全部由樓層傳入，範例表在 `example-floor-024.js`。命中時 `afflict(來源)`，喝藥 `boost(id,大小,秒數)`，每幀 `step(dt)`，移動乘 `pace`，`stunned` 時擋輸入，HUD 用 `view()`。數值規範以 S16 為準，本模組只管計時與觸發，不含畫面與存檔。驗持續傷害不扣最後 1 點、鎖定後保護時間、增益取大，執行 `node --test docs/shared/status/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S27　大招特寫

適用：樓層有大招或必殺技，想在出手前停住戰鬥並喊出招式名。先讀 `docs/shared/burst/README.md`。`burst-cinema.js` 的 `createCinema` 只算時間，不碰 DOM；`burst-overlay.js` 的 `createBurstOverlay` 會在指定容器加一層 DOM 疊在畫布上，`destroy()` 清除。放招 `start(skill,color)`，每個固定步 `step()` 回傳技能時才真正出招，命中 `hit(last)`，畫面 `overlay.render(view)`，暫停時傳 `null`。減少動態用 `prefersReducedMotion()` 傳入 `calm`。運鏡、停敵與音效由樓層處理。守層首領的進場特寫用 `entrance.js` 的 `createEntrance`，接同一個畫面層。驗特寫長度、最後一擊閃光較大、減少動態時不閃光，執行 `node --test docs/shared/burst/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S28　城鎮人群

適用：城鎮或聚落需要走動的路人。來源：第 24 層城鎮人群。先讀 `docs/shared/town-life/README.md`。`routeFrom(streets,spec)` 以街道 ID 或座標點建路線，`fit(route,free)` 量可走寬度。`createTownCrowd({scene,routes,models,load,ground,quality,caps,pool,outfits,hair})` 載入樓層提供的模型（需有 Walk 動作），把走路動作烘成貼圖後以 InstancedMesh 繪製，每人換衣服與髮色、保留膚色。每幀 `update(player,hours,dt)`，離場 `dispose()`。手機與筆電分開設模型清單與同時顯示上限。需 WebGL2。驗白天人多、深夜只剩少數，手機同時人數不超過上限，相鄰路人造型不同，執行 `node --test docs/shared/town-life/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S29　路石快捷傳送

適用：樓層有路石、轉移門或傳送水晶，要在走過的地點之間移動。來源：第 24 層路石。先讀 `docs/shared/travel/README.md`。`createTravel({stones,at,move,unlocked,busy,prepare,store,key,all,record})` 不含畫面；`always` 路石一開始可用，`visit` 路石走近後記在樓層指定的儲存鍵，其他路石由 `unlocked(place)` 決定，可接 S13 的 `canTravel`。`request(id)` 回傳空字串代表出發，否則是給玩家的原因；每幀 `step(dt)`，依 `view().dark` 畫黑幕，全黑時呼叫一次 `move`。`busy()` 回傳的代碼對應決鬥、守層戰等拒絕文字。網址加 `?travel=all`（`allOpen`）全部開放且不存檔，供測試；`record:true` 時仍記下走到的 `visit` 路石。`home()` 無視限制回到轉移門，用在所在地點的檔案沒有下載完時。。驗未到訪不能傳、走近後重整仍記得、戰鬥中拒絕、連按只傳一次、慢場景維持全黑，執行 `node --test docs/shared/travel/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S30　臉部表情

適用：玩家或 NPC 模型有眨眼、微笑等變形目標。來源：第 24 層英雄表情。先讀 `docs/shared/avatar/README.md` 的臉部表情段。`createExpression({timing,rng})` 不含 three.js，`hurt()` 顯示 0.4 秒痛苦並蓋過微笑，`smile(秒)` 顯示微笑，每幀 `paintExpression(findFaces(model),face.weights(time))` 寫入；痛苦或微笑時眨眼讓位。預設名稱 `Blink`、`Hurt`、`Smile`，對應共用英雄模型，缺少的表情略過，名稱不同時傳第三個參數。驗受擊時表情出現後消失、升級時微笑、平時每數秒眨眼，執行 `node --test docs/shared/avatar/tests/expression.test.mjs`。編號可能依其他進行中的共用項目調整。

### S31　租攤與寄售

適用：樓層有可租的攤位、寄售或由 NPC 店員代售。依 [#417](https://github.com/waterdolphinkiller/sao-100-floors/issues/417)。先讀 `docs/shared/stall/README.md`。用 `createStall({id,now,clerk,wallet,inventory,persist,usageRight})` 建立，錢包與背包轉接同 S19。`rent`、`consign`、`collect`、`withdraw`、`claim` 都接受 `txId`。只依遊戲內時間 `now()` 結算，不做離線與玩家間交易；租約到期剩貨進保管箱，不塞回背包。不寫共用存檔，樓層保存 `toJSON()`。驗客人買走唯一一件後只入帳一次、重讀不重複、未售出可取回、背包滿不遺失，執行 `node --test docs/shared/stall/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S32　打擊手感

適用：樓層有近戰或受擊，要頓幀、相機震動或手機震動。來源：第 24 層戰鬥。先讀 `docs/shared/feel/README.md`。`createFeel({vibrate,now,reducedMotion,events})` 不含 DOM 與 three.js，`vibrate` 用 `browserVibrate()`。命中呼叫 `landed({heavy,crit,last,burst})`，受擊等用 `emit(事件名)`，頓幀幀數用 `hitStop`。每幀 `step(dt,hold)` 回傳位移、滾轉與 FOV 減量，由樓層套到相機。設定用 `setOptions({motion,buzz})`，系統減少動態用 `setReducedMotion`。強度表可整組由樓層傳入。受擊閃白用 `hit-flash.js` 的 `createHitFlash(模型,{own})`，會保留材質原有的著色器改動；材質要再加改動時用 `docs/shared/anime/patch-material.js`。驗落空不頓幀、連續輕擊不連震、特寫時相機靜止、減少動態時不晃，執行 `node --test docs/shared/feel/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S33　劍光

適用：樓層有近戰揮劍，需要斬擊帶、命中斬痕或突刺光束。來源：第 24 層普通攻擊特效。先讀 `docs/shared/sword-trail/README.md`。`createSwordTrail({THREE,scene,camera,colors,level})` 由樓層傳入 three.js 與顏色表；揮劍時每幀 `sample(hilt,tip,look,{hand})`，揮完 `end(hand)`，命中 `mark(point,along,heavy,look,normal)`，突刺 `thrust(hilt,tip,look,heavy)`，每幀 `update(dt)`，離開 `dispose()`。`level:'phone'` 減少取樣並關閉火花。繪製 2 至 3 次，每幀不配置物件。招式專屬特效由樓層自理。驗揮劍有白芯彩尾且約 0.16 秒淡出、雙手各自成帶、重擊有光環與火花、換場後場景不留物件，執行 `node --test docs/shared/sword-trail/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S34　角色描邊

適用：樓層要讓角色、NPC 或怪物有動漫風的外框線，或要標示任務目標物。先讀 `docs/shared/outline/README.md`。three.js 由樓層傳入，`createOutline(THREE,{level})` 建立，`add(id,root,{color,width})` 註冊角色，每幀 `update(dt,camera,寬,高)`。線寬以螢幕像素計，遠了變細、超過距離不畫。每個描邊網格多一次繪製，手機用 `phone`，關閉用 `off`。任務目標用 `target.js` 的 `createTargetOutline`。夜晚看不清人臉時，用 `docs/shared/anime/people-light.js`：角色載入後 `lightPeople(root)`、魔物材質 `lightBeast(material)`，每幀 `setPeopleLight(0 到 1)`，只支援 MeshStandardMaterial，白天無影響。暗處只想照亮主角時，主角改用 `lightLead(root)` 或 `lightPeople(root,true)`，每幀 `setLeadLight(0 到 1)`；鏡頭站得很遠時，第二個數字加上一圈淺色輪廓。驗骨架動作時線跟著動、遠近線寬變化、`off` 不增加繪製次數，執行 `node --test docs/shared/outline/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S35　水面

適用：樓層有湖、港灣、淺灘或水池。來源：第 24 層港灣湖面、第 85 層石窟湖。先讀 `docs/shared/water/README.md`。用 `createWaterMaterial(T,{preset,phone,...})` 建立，`T` 為樓層的 three.js；網格要有 `depth` 頂點屬性，用 `fillDepth(位置,水面高度,groundAt)` 算，陸地為負數自動隱藏。每幀 `update(dt,{sun,night,sky,paused})`。預設有 `harbor`、`reed`、`grotto`，顏色、波紋、泡沫寬度都可覆寫；手機傳 `phone` 省略細波紋。不含倒影、折射與水下效果。驗岸邊泡沫、陸地不顯示、暫停時靜止，執行 `node --test docs/shared/water/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S36　狀態顯示層

適用：樓層要顯示血條、等級、狀態效果、快捷欄、怪物血條與名牌、連擊、傷害數字、地名、目標與訊息，或要背包與任務記錄頁。來源：第 24 層。先讀 `docs/shared/status-hud/README.md`。`createStatusHud(config)` 不讀樓層資料，名稱、文字與顏色由 `config` 傳入，每幀 `render(state)`、`tick(dt)`。已有自己版面的樓層可用 `config.nodes` 交出節點，外觀不變。要和第 24 層同一套介面（圖示鈕列、角色名框、圓形攻擊與技能鍵、搖桿、隊伍切換、任務框、操作說明、選單外框）時用 `frame.js` 的 `createHudFrame` 與 `menu-frame.js`，按鈕、技能名稱與按鍵由設定傳入；觸控二選一：預設用外框自己的觸控鍵；`?hud=shared` 時由 S08 的 aincrad-hud 負責，樓層在它載入後寫上 `<html data-hud="shared">`，外框的觸控鍵與血條就讓出。本模組不修改 aincrad-hud。頁面開了 S54 介面風格時，外框、觸控鍵與選單外框由 `frame-skin.css`（`frame.css` 會載入）一起換色，沒開時不作用。首領血條用 `boss-bar.js` 的 `createBossBar`，固定在畫面上方；戰鬥時收起哪些介面由 `createFightFold({fold:{field,chief}})` 的清單決定，結束立刻恢復。離開時呼叫各自的 `dispose()`。執行 `node --test docs/shared/status-hud/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S37　合照按鈕

適用：樓層想讓玩家叫出三位主角一起拍照打卡。來源：第 24 層合照設計（桌機 P、HUD 相機圖示、手機技能鍵上方的小相機鈕）。先讀 `docs/shared/group-photo/README.md`。`createGroupPhoto({THREE,renderer,scene,camera,leader,companions,loadCompanion,poses,ground,free,canShoot,budget,hideForShot,landmarks,watermark})` 建立，每幀在樓層鏡頭與角色姿勢之後呼叫 `update(dt)`，`button()` 產生相機按鈕，`busy` 期間樓層停止玩家操作。角色物件要有 `place`、`walk`、`pose`、`face`、`opacity`、`leave`；姿勢資料格式由樓層自訂，原樣傳回 `pose()`。`canShoot()` 傳回原因時按鈕變灰並提示；`budget()` 傳回 `'solo'` 時只拍主角並提示「此處只能單人合照」。浮水印預設開啟，只畫進截圖。驗戰鬥中不能拍、三人不穿模且腳貼地、截圖與預覽正常、關閉後同伴退場且介面恢復，並用 S22 量合照狀態的面數與繪製次數；執行 `node --test docs/shared/group-photo/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S38　FPS 顯示

適用：樓層要在手機實機看幀率。來源：第 24 層。先讀 `docs/shared/fps-meter/README.md`。`createFpsMeter({param,position,getScale,parent})` 在網址有 `?fps=1` 時建立計數器，否則回傳 `null`；每幀呼叫 `meter?.tick(now)`，`dispose()` 清理。樣式自帶，避開安全區，點一下重設。驗無參數時不出現、背景切回不產生假的最長幀；執行 `node --test docs/shared/fps-meter/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S41　手機轉向、防放大與聲音

適用：樓層要在手機上玩。來源：第 24 層與第 85 層。先讀 `docs/shared/phone/README.md`。`watchOrientation(win,root)` 在 iOS 晚回報尺寸時補送 `resize`，`stopZoom(doc)` 攔下雙指縮放與點兩下放大，第二下仍會送出點擊；兩者建議在登入畫面之前啟動。`unlockOnTap(run)` 在每次點擊時呼叫 `run` 啟用聲音，`playWhenSilent()` 讓 iPhone 靜音時仍播放，`pauseInBackground({pause,resume,close})` 處理切到背景。音樂與音量沿用 S09。離場呼叫各自回傳的函式移除監聽。驗轉向後畫面填滿、連點按鈕每下都有反應、文字欄位照常選字、切到背景會停止，執行 `node --test docs/shared/phone/tests/*.test.mjs`。點兩下放大需在 iPhone 實機確認。編號可能依其他進行中的共用項目調整。

### S42　在 The Seed 的網站裡對話

適用：樓層的單層頁要放進 The Seed 的網站，讓玩家在那裡跟 NPC 對話；不放就不需要。和 S40 是兩件事，可以並存。來源：The Seed 的 `clients/shell/kit/scene-port.js`，原樣複製（MIT）。先讀 `docs/shared/seed-port/README.md`，效果看同目錄的 `example.html`。`connectShell()` 每頁只在開頭呼叫一次；直接打開樓層時回傳 `null`，行為不變。樓層只說載入進度、玩家在誰旁邊、要跟誰說話；登入、輸入列與對話內容都在外面，樓層拿不到。隨頁面結束，不需另外清理。驗直接打開與接入前相同；在 The Seed 裡用鍵盤與觸控各開一次對話，離開後能繼續走；執行 `node --test "docs/shared/seed-port/tests/*.test.mjs"`。編號可能依其他進行中的共用項目調整。

### S43　地面攻擊預警

適用：怪物或首領有蓄力動作，要在地上標出會打到的圓形、扇形或直線範圍。來源：第 24 層與第 85 層的攻擊預警。先讀 `docs/shared/ground-warn/README.md`。`createGroundWarn({THREE,scene,color,lift,overGround,calm})` 由樓層傳入 three.js，`show({x,y,z,radius,facing,halfAngle})` 直接用傷害判定的半徑與角度，直線改給 `length` 與 `width`，還在瞄準時用 `follow()` 跟著怪物，蓄力期間每幀 `progress(0–1)` 與 `update(dt)`，命中 `land()`，被打斷 `cancel()`，離開 `dispose()`。判定可用同一份範圍的 `covers(x,z)`；另加體型或緩衝距離時，傳入的半徑、長與寬也要加。預設是水平面；地面起伏大時加 `drapeGroundWarn({THREE,warn,height})` 貼著地面。替代：樓層已有範圍正確的預警可保留。驗圈內外的判定與畫面一致、打斷後圖形消失；執行 `node --test "docs/shared/ground-warn/tests/*.test.mjs"`。著色器改自 MIT 授權的 00GameDevs-VFX-Library，`LICENSE.txt` 要一併保留。

### S44　外置資產載入

適用：單層素材超過 15 MiB 預算，或大檔要放到主倉以外。來源：[#684](https://github.com/waterdolphinkiller/sao-100-floors/issues/684)。先讀 `docs/shared/assets/README.md`，新素材的位置與檔名照 `docs/shared/assets/NAMING.md`，搬移流程、權限與故障處理見 `docs/shared/assets/MAINTENANCE.md`。每個場景各建一個 `createAssets({base:import.meta.url,manifest:'./asset-manifest.json',signal})`，`await bytes(path)` 交給 `GLTFLoader.parseAsync`，貼圖用 `await blobUrl(path)`，音檔用 `await bytes(path)` 再 `decodeAudioData`（The Seed 不放行 `blob:` 音檔），離場 `dispose()` 只取消與釋放這個場景的東西。未列在清單的路徑照舊讀本地檔。快取只寫 `aincrad-assets-v1`，有上限並替存檔留空間。本機預覽時磁碟上的檔案一定優先。被限流時會等候並呼叫 `onWait`，載入畫面應顯示。離線遊玩先執行 `node scripts/asset_manifest.mjs --fetch docs/demos/floor-NNN`。鏡像只在 `ASSET_BASE_URL` 設定。上傳與登記用 `node scripts/asset_upload.mjs docs/demos/floor-NNN --dry-run` 先看清單，再去掉 `--dry-run` 執行；檔案進了資產倉的 `main` 才會登記，每個檔案各自鎖定版本；其他樓層也在用的檔案，要等引用者都改用載入器才能移出，先用 `node scripts/asset_index.mjs --find 路徑` 查使用者；**移出主倉前先執行 `node scripts/asset_backup.mjs --status`，看到「已備份」才移除**。替代：素材在預算內的樓層不必接。驗二次進場沒有重新下載、斷線時快取可用、離場後沒有殘留下載；執行 `node --test "docs/shared/assets/tests/*.test.mjs"` 與 `node scripts/asset_manifest.mjs --check`。

### S46　翻滾

適用：樓層要讓玩家翻滾閃避。來源：第 24 層與第 85 層。先讀 `docs/shared/roll/README.md`。`createRoll()` 管時間、距離、無敵與冷卻：`start(方向,面向)`、每幀 `step(dt)`、受擊時看 `safe`。`createRollBody(T,{root,bones,sword,after})` 在樓層動畫之後把姿勢疊到人形骨架，`T` 為樓層的 three.js；每幀先 `release()`、更新動畫，再 `apply()`。已有自己姿勢程式的樓層可只用 `rollAt`、`foldSword`、`rollPose`。塵土選用 `createRollDust(T,scene)`，離場 `dispose()`。裙襬、長髮、傷害、碰撞與鏡頭由樓層負責。替代路徑：樓層自己的閃避動作。驗每個方向都走完全程、身體貼地、劍尖不入地、起身後原動畫恢復，執行 `node --test docs/shared/roll/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S47　目標標記

適用：玩家要走一段路才到目標。來源：第 24 層。先讀 `docs/shared/goal-marker/README.md`。`createGoalMark({avoid})` 建立標記，每幀在鏡頭更新後呼叫 `update(目標,dt,{quiet,keep})`，離場 `dispose()`。樓層負責投影、選出目標、列出要避開的矩形，並在戰鬥、對話與面板開啟時傳 `quiet`。替代路徑：只用小地圖與任務列。驗目標在前方、側面與背後時的位置，靠近後消失，標記不蓋主角、提示與按鈕，執行 `node --test docs/shared/goal-marker/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S48　野外菁英魔物

適用：野外的一般魔物偶爾要以強化版出現。來源：第 24 層的野外菁英，第 85 層共用同一套數值。先讀 `docs/shared/elite/README.md`。`createElites({key,store,rules,near,vary})` 決定哪一隻是：魔物每次出現時呼叫 `roll(ground,place,foe,spec)`，傳回這次用的數值或 `null`；擊倒時 `fell(ground,foe)`，那一區開始等，重開網頁照算；收起一區時 `left(ground)`。每層用自己的 `key`，傳送門等地點由 `near` 判斷。數值單純的樓層用 `stronger()`，其他傳自己的 `vary`。外觀用 `createEliteLook()` 加 S34 描邊，不加光環。替代：Boss 與任務指定的魔物不套用，列入 `rules.never`。驗同一區最多一隻、擊倒後不會馬上再出現、變回一般時大小與顏色復原、打一隻的時間約為一般的兩倍；執行 `node --test "docs/shared/elite/tests/*.test.mjs"`。

### S49　守層首領大招特效

適用：守層首領的招式要有水浪、碎石與蒸氣。來源：第 24 層，第 85 層接著用。先讀 `docs/shared/boss-fx/README.md`。`createBossFx(T,scene,{level,calm,palette})` 建立，`T` 為樓層的 three.js；每幀 `begin(dt,主角,鏡頭)`，把這一刻正在傷人的範圍原樣傳給 `ring`、`front`、`column`、`vortex`，再 `end()`；離場 `dispose()`。樓層負責判定、時間、聲音與鏡頭。站立的石板用 `slabs()` 與 `sheltered()`，畫面與判定用同一條規則。和 N02 共用首領戰鬥（#1168）分工：S49 只畫特效，不含血量、判定、階段與結算，兩者可以一起用，也可以只用一個。要水鋪滿場地、高過人的環形浪或通到屋頂的水龍捲時，加 `createBigWater(T,scene,fx,{parts})`，不另外下載檔案；顏色與亮度用參數調。替代路徑：樓層自己的特效。驗畫出的邊界等於傷害邊界、主角旁的水花壓低、減少動態時無碎石與火花、三角形不超過 `cost()`，執行 `node --test docs/shared/boss-fx/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S50　全層地圖

適用：樓層要有一張可以放大、拖動並從上面傳送的地圖。來源：第 24 層的全層地圖，第 85 層先採用。先讀 `docs/shared/floor-map/README.md`。`createFloorMap({root,frame,extent,base,marks,onTravel,legend})` 建立整個面板：`base(ctx,view,size)` 由樓層從自己的座標畫底圖，`marks()` 交出主角、目標、可前往的地方與人物，能否前往由樓層的 `can` 決定。`open()`、`close()`、`refresh()` 控制顯示。只要範圍計算或地名排列時，可單獨用 `view.js`、`labels.js`。和 S13 探索紀錄、S47 目標標記是不同的事，可以並用。替代路徑：樓層自己的地圖。驗四種畫面大小下地名不重疊、關閉鈕完整可按、打開時主角在正中、雙指不會放大網頁，執行 `node --test "docs/shared/floor-map/tests/*.test.mjs"`。編號可能依其他進行中的共用項目調整。

### S51　穩定載入

適用：樓層要下載模型、貼圖或資料檔。來源：第 85 層與第 24 層。先讀 `docs/shared/steady-load/README.md`。`createDownloads({root,onState})` 下載並放棄停住的檔案；`createRetry()` 的 `need` 等到必要的檔案為止，`onStuck` 指定怎麼問玩家，`retry()` 只重抓失敗的；`patient` 在背景每 30 秒試一次；`twice` 給遊戲開始之後用。樓層負責分出哪些檔案必要、面板、替代品與暫停。替代路徑：只用 S26 的 `createAssets`，自己處理失敗。驗擋掉一個必要的檔案時出現訊息、只重抓那一個、存檔不變，擋掉裝飾時照常開始且不會連續重抓，執行 `node --test docs/shared/steady-load/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S52　顯示卡的貼圖記憶體

適用：整層的貼圖同時留在顯示卡，手機或筆電的記憶體過高。先讀 `docs/shared/texture-rest/README.md`。`createPlaceRest({scene,places,up})` 依「哪些東西在哪裡才看得到」放掉與放回貼圖；只有裡外兩種狀態時用 `createRest` 與 `onlyOf`（來源：第 24 層的 `outside-rest.js`）。`leanShadow(T,renderer,light)` 讓陰影貼圖只留一份深度，要在第一個畫面之前叫。第 85 層先採用。和 S03 的 `texture-budget.js` 是不同的事：那邊在載入時縮圖或合併相同的圖。驗走一整趟的最高用量與最久一幀、傳送、換主角、畫面前後相同，執行 `node --test "docs/shared/texture-rest/tests/*.test.mjs"`。編號可能依其他進行中的共用項目調整。

### S53　預熱面板與暖機佇列

適用：大場景首幀慢，或切區時著色器編譯、貼圖上傳、分區建置第一次執行會卡頓。先讀 `docs/shared/preheat/README.md`。`createPreheat({zones,onError})` 建立，`start()` 顯示面板，`setWant(ids)` 指定玩家附近的區（進度分母跟隨），`enqueue(id,run,priority)` 排入樓層供應的暖機任務，`markReady(id)` 標記已暖好並移除佇列中同 id 任務，離場 `destroy()` 取消重試計時器。面板不擋操作、可跳過，第一批完成後淡出不再出現；佇列並發有上限、失敗退避重試且不擋已就緒的低優先任務，用完次數計入失敗並回報 `onError`。不下載檔案（下載是 S51），不讀寫存檔，不依賴 three.js。目前尚無樓層接入，首個接入者先以旗標試行並實機量首幀。驗任務完成後格子亮起、站著不動進度不誤判卡住、失敗不卡面板、跳過後不再出現，執行 `node --test docs/shared/preheat/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S54　介面風格

適用：樓層要換介面外觀，或讓玩家在兩款之間切換。來源：第 15 層。版本 1。先讀 `docs/shared/ui-skin/README.md`。`createUiSkin({accent,floor,fallback,skins,panel,lean,lang,onChange})` 載入樣式並套到 S02 選單、S36 狀態層（`frame.js` 外框由 S36 的 `frame-skin.css` 換色）與 S08 觸控鍵，也替 S24 生活技能面板與 S37 合照按鈕換色，這些模組的程式、位置與按鍵不變；`control()` 產生設定頁的一列切換開關，`use(id)`、`next()` 換款，`dispose()` 還原。每層各有開關並分開記住，存在 `aincrad-ui.skin.v1.樓層`，`floor` 省略時從網址的 `/floor-NNN/` 或 `?floor=N` 判斷；`?skin=holo` 只預覽、不儲存。樓層負責主色、元件位置，以及把頁面內寫死的字色與底色改成 `--us-*` 變數，否則卡片上寫死的淺色字會看不清楚；`#window` 這類 ID 選擇器的外觀規則會蓋過本模組，要先移除。`skins:['white']` 可以先只開放一款；沿用 `floor-001/interface.css` 的樓層加選用的 `bridge.css`；`check.js` 在主控台列出自己頁面上看不清楚的字，`taller(元素)` 量換款後高了多少。NPC 對話要一起換外觀時加選用的 `talk.css`，它只有樣式，開關、按鍵與焦點仍由樓層或之後的 N06 處理。替代路徑：不接入就維持原本的 `menu.css`；`skin.css` 載入失敗時也會保留原外觀，`ready` 為 `false`。驗兩款下每個選單分頁都讀得到、重新整理後記得選擇、換款不影響其他樓層、擋掉樣式表時選單照常可用，並看手機直式、橫式與鍵盤焦點，執行 `node --test docs/shared/ui-skin/tests/*.test.mjs`。編號可能依其他進行中的共用項目調整。

### S55　共用物品目錄與結晶

目錄適用於道具名稱、翻譯、分類與樓層命名對照。先讀 [維護規則](../items/README.md#n03-共用物品目錄)，確認正式發放 ID 和樓層草稿。結晶先讀 [S06/S40 接入與驗證](../../docs/shared/items/README.md)。S40 第 10、80 層城鎮在實際進場就緒後，同一筆存檔寫入扣物、回執和續玩位置。其他玩法可接共用執行期傳入 S16 狀態和目的地載入接點；一般路石仍可用 S29。執行 `python scripts/test_build_item_catalog.py`、`node --test docs/shared/items/tests/*.test.mjs` 和 `python scripts/browser_n03_crystal_travel.py`，驗證失敗、連點、雙向轉移與重新載入。

### S57　野外擊殺獎勵

一般野怪用 S06 的 `patch` 寫入 EXP、Col、物品和當前刷怪點的生命序號。第 15 層直接入袋，第 24 層保留地面拾取，採用共同的 S36 經驗顯示。見[接法與驗收](../../docs/shared/field-rewards/README.md)的樓層掉落表、重生與舊檔說明。驗同一生命不重領、重新整理、再生、升級、滿袋及寫入回滾。

### 新增或更新共用系統

1. 全塔規格和資料留在 `systems/`，瀏覽器可直接使用的資源放 `docs/shared/`。樓層專屬轉接留在本層。只有範例可用時指向範例，不移動既有模組。單純提議列 §4。
2. 同功能增加實作就更新原列。新功能在上表追加一列，沿用四欄與空格分隔的檔案路徑，先查主線和未合併 PR，取未使用的 S 編號。對具名匯出在路徑後加 `#函式名,類別名`（不加空格），例如 `docs/shared/example.js#mountPanel`。在 §2 加同號三級標題與正文，列適用條件、決議來源、版本、匯出、初始化與清理、替代路徑、成功與失敗驗法。只有功能契約時可在 §3 加 X 列，倉庫檔案用反引號包覆完整相對路徑。代號永久保留，淘汰時列遷移目的地及仍有效的規範路徑。
3. 執行 `python3 scripts/validate_integration.py`。CI 檢查核心代號、S 列與同號接法、已登記來源是否存在且非空，以及指定的具名匯出。自動查漏限於 `docs/shared/` 內的 `.js`、`.mjs`、`.ts`、`.css`，排除各模組根目錄的 `demo.js`、`demo.css` 和模組 `tests/` 下的 `*.test.mjs`。JSON、YAML、GLB、`systems/` 規格和其他路徑的跨層程式，由同一個 PR 補登記，再由審查者核對。API 簽名、版本、資料語意和遊戲效果依 §0、§5 核對及實測。機讀清單由 `--json` 產生。

4. 共用模組作者用 `python3 scripts/integration_impact.py docs/shared/aincrad-ui/menu.js` 查受影響樓層（替換為實際路徑，可多個）。不給路徑列全塔相依，`--json` 供工具讀取，`--base <提交>` 比對該提交和 HEAD 的已提交變更。PR 的 CI 用合併結果與第一個父提交比較，主線列全表。樓層作者依清單從入口重測，破壞性變更由模組作者說明遷移與回退，維護者審查。
5. 報告從 `docs/demos/floor-NNN/index.html` 追同層 HTML 連結、相對路徑、簡單 import map、字面量 import 和樣式表。列出的樓層包含來源層自身（若有引用）。缺檔、跨模組具名引用漏登、共用區改動未同步索引列提醒。內部同目錄引用不要求公開。僅看目前檔案樹，刪除引用後的舊使用者、運算網址、外部套件、執行期分支和素材載入需另查。另列 `source_hints`，只表示 `floors/floor-NNN/` 程式或建置腳本出現共用路徑字串，例如 F032 手機版 HUD。改動後查是否須重新打包，不併入網頁載入數。靜態可達不代表已啟用，空清單也不能證明可安全刪除。

### 採用清單與證據分級

從 `floors/INDEX.md` 讀樓層，按本頁 S 表建立欄位。X 表是跨系統檢查，另列代號。每層從 `docs/demos/floor-NNN/index.html` 追到的子頁歸回該層。缺入口先檢查稀疏簽出；沒有主入口的層不計入採用統計。沿用影響報告的掃描限制。

|證據|適用範圍|判讀|
|---|---|---|
|L0|系統|已登記。本輪未取得模組測試通過紀錄。|
|L1|模組|加 `--test-modules` 在可信版本用 Node 22 執行探索、任務日誌、數值的純程式測試。限列出的套件，失敗或跳過列提醒。|
|L2|層與系統|從入口可達至少一個已登記具名匯出的執行模組。只計一次，含來源樓層自身。範例、型別、合成工具、單獨 CSS、底層 Three.js 與打包線索均不算。|
|L3|入口情境|§6 同版本隔離或真人操作紀錄，確認透過共用模組或轉接生效。|
|L4|入口情境|同時附本次回歸案例和各自的通過證據。只限所列案例。|

模組測試和入口證據各自記錄。例：S02 的選單和 HUD 可分別由 `paths` 和 `source_hints` 追查；一項有引用不代表另一項生效。只追到樣式、只有資料契約、未找到或可能有自製替代時保留待查。每層的 `next` 優先列失效、已確認的接入缺口，再核對打包、樣式與引用，並未自動判定樓層違規。

PR 與 main 驗證會在 Actions 摘要列矩陣，`integration-adoption` 產物保留 JSON 14 天。預設不匯入外部驗收紀錄。可在本機加 `--output 新檔路徑` 同時保留 JSON。報告放在工作樹外；有未提交變更時版本為空，不能套用實測證據。

**匯入驗收紀錄**　可重複加 `--evidence 報告.json`，沿用 §6 格式。先由驗收者彙整為每層每個 S 一筆主入口結論，子情境寫入證據。上限依所有適用情境共同通過的範圍，仍有反例時保留 FAIL。工具只核對結構，不會開啟或認證證據檔。

- `floor` 用三位數字字串，`target_sha` 必須是乾淨工作樹的完整 HEAD，`entry` 用主入口倉庫相對路徑。每筆附 `location`、`expected`、`observed` 與非空字串陣列 `evidence`。不同版本、重複結論或錯誤入口須先釐清。
- PASS 的 `evidence_kind` 限隔離執行或真人。直接共用或轉接的 `source` 用 S 表模組路徑（不帶匯出名）；另加 `regression` 物件以案例名稱對應通過紀錄位置。自訂等價功能另列，不計共用採用。FAIL、N/A 分別列失效、不適用。
- 尚未接入用 PENDING 且 `method` 為未接。只有 `applicable: true`、`compatible: true`、`equivalent: false` 同時明確，且已有可用模組、無衝突的引用或打包線索才建議試接。其他 PENDING 保留自動掃描結果。

## 5　交付檢查

1. 查 `CONTRIBUTING.md` 的四條 Demo 紅線。每人同時最多一份 3D Demo PR、真實可玩且標準確、共用模組實機無錯誤且不得靜默失效、禁複製引擎與二進位資產。遵守 `LICENSE`、`LICENSE-CODE`、`LICENSE-CONTENT` 及第三方例外。保留 AI 揭露，未經本人確認不得代勾審校、授權或簽核。
2. 查 `.github/workflows/validate.yml`。執行 `python3 scripts/validate_floors.py`，涉及 Demo 再跑 `python3 scripts/validate_demos.py`，涉及 ACL 查 `scripts/validate_creatures.py` 與 `scripts/test_validate_creatures.py`，涉及 Seed 查 `systems/cardinal/sync_seed.py --check` 及 `systems/cardinal/test_convert_floors.py`。遵守各套依賴與本層自測。記錄實際執行、退出碼與略過原因，生成器只在可寫副本執行。CI 不驗全部跨頁、操作、聽感與真人資格。
3. **E 組**　AI 代理交付樓層程式，提交前對照手冊 §12 全部原文。E01 編譯、Inspector、棄用警告。E02 城鎮 Draw Calls <120、大戰 <150、三角形 <120 萬。E03 色彩、日暮曝光與暗部。E04 移動跳躍切頁 5 秒返回。E05 360° 剔除。E06 掛卸三輪 GPU／WASM。E07 F001–099 離線完整流程。E08 授權、去重及壓縮。不適用有疑義列待確認，未全通不可宣稱完成工程驗收。
4. **驗收與環境**　座標慣例為北方、Y 軸向上、單位公尺。缺檔前先用 `git ls-files` 區分稀疏簽出未取出與倉庫確實缺檔。畫面驗收用固定機位，附桌機與手機對照截圖。中斷後的續接紀錄寫明固定位置（入口、座標、朝向）與當時狀態。
5. **G 組**　申請 Gold 才逐條套用 `AINCRAD_GOLD_STANDARD.md`。G01 物理與碰撞，G02 PBR 光影，G03 五感氣象，G04 空間音訊，G05 角色登入及 HUD，G06 戰鬥與 Boss，G07 主城與主線閉環，G08 60 FPS、資源、完整連續通關錄影與至少兩位真人各自通關簽核。AI 不得授予 Gold。

## 6　回傳可由下一個 AI 接續的結果

先列最高風險及下一個具體動作，再回傳 JSON。這是報告格式，不得寫入遊戲。每個入口都覆蓋 兩表全部 ID，可將同一原因的 N/A 合併。E、G 各列適用條件；適用時逐項列出，不適用時整組說明。大型任務可分批輸出，不得默默省略未測項。完成前比對每入口 ID 聯集，以當前兩表為準，另加本次發現的臨時 ID，檢查漏項、重複和互斥結論。同一 ID 有多情境時拆列，覆蓋計數按 ID 去重。每個 FAIL 都要給出實際寫入端或觸發端、最小修正與重測步驟。

```json
{
  "floor":"NNN","scope":"待辨識","mode":"只查","target_sha":null,"upstream_sha":null,
  "runtime_sources":[],"entries":[],"changed_files":[],
  "checks":[{"entry":"實際入口","ids":["S06"],"rule":"現行","evidence_kind":"未驗","method":"待查","source":"規範或模組","location":"檔名與行號","expected":"未授權欄位不變","observed":null,"status":"PENDING","evidence":[],"next":"核對寫入端與隔離"}],
  "E":{"applies":null,"results":[]},"G":{"applies":null,"results":[]},
  "commands":[],"blockers":[],"rollback":[],"human_reviewed":false
}
```

每筆都帶 entry 或明確的共用入口預設值。rule 必填現行／建議／草案／待釐清。evidence_kind 必填靜態／隔離執行／真人／未驗。靜態反例只能判定該段程式的特定性質，另列執行期 PENDING。只有現行要求與適用範圍都明確時才可稱違規。建議未採用不代表違規。

method 填直接共用／轉接／自訂／未接／待查。`PASS` 限指定版本與入口，具可重現證據；`FAIL` 必須有明確預期與反例；`PENDING` 用於未測、證據不足、未定案、備援未辨明或環境受阻；`N/A` 需證明入口不涉及。純讀碼只證明靜態事實。不得將未授權改動、無法執行或沒有共用套件寫成 N/A。示例只有一列，實際必須補齊。
