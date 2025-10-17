// --- 定数とDOM要素の取得 ---
const GAME_AREA = document.getElementById('game-area');
const PLAYER_BOARD = document.getElementById('player-board');
const SCORE_ELEM = document.getElementById('score');
const COMBO_ELEM = document.getElementById('combo');
const START_BUTTON = document.getElementById('start-button');
const SONG_SELECT = document.getElementById('song-select');
const GAME_AUDIO = document.getElementById('game-audio');
const HIT_SE = document.getElementById('hit-se');
const VOLUME_SLIDER = document.getElementById('volume-slider');
const VOLUME_VALUE_ELEM = document.getElementById('volume-value');
const COUNTDOWN_DISPLAY = document.getElementById('countdown-display'); // ★追加

// JSON生成モード関連DOM
const GAME_PANEL = document.getElementById('game-panel');
const CREATE_PANEL = document.getElementById('create-panel');
const MODE_GAME_BUTTON = document.getElementById('mode-game-button');
const MODE_CREATE_BUTTON = document.getElementById('mode-create-button');
const CREATE_SONG_SELECT = document.getElementById('create-song-select');
const RECORD_BUTTON = document.getElementById('record-button');
const DOWNLOAD_BUTTON = document.getElementById('download-button');
const RECORDED_NOTES_COUNT_ELEM = document.getElementById('recorded-notes-count');
const CLEAR_NOTES_BUTTON = document.getElementById('clear-notes-button');


const CONTAINER_WIDTH = GAME_AREA.clientWidth;
const CONTAINER_HEIGHT = GAME_AREA.clientHeight;
const BOARD_WIDTH = PLAYER_BOARD.clientWidth; // 5px
const BOARD_HEIGHT = PLAYER_BOARD.clientHeight; // 100px
const NOTE_SIZE = 20; // ★修正: ノーツの直径 (20px)

// 判定の基準となるY座標
const HIT_Y_POS = 500; 
const TRAVEL_DISTANCE = HIT_Y_POS; 

const NOTE_SPEED = 300; // ノーツの速度 (ピクセル/秒) - 調整が必要

// バーのY軸の範囲
const BOARD_TOP_Y = 450;
const BOARD_BOTTOM_Y = BOARD_TOP_Y + BOARD_HEIGHT;

// --- ゲーム状態管理 ---
let currentMode = 'game'; 
let gameData = null; 
let notes = [];      
let score = 0;
let combo = 0;
let gameStartTime = 0;
let isPlaying = false; 
let isStarting = false; // ★追加: カウントダウン中フラグ
let animationFrameId;

// JSON生成モード状態
let isRecording = false; 
let recordedNotes = []; 

// マウス位置の追跡用変数
let currentMouseX = CONTAINER_WIDTH / 2; // 初期位置は中央

// --- 初期化処理 ---

/** #song-select のオプションを #create-song-select にコピーする */
function syncSongSelects() {
    CREATE_SONG_SELECT.innerHTML = SONG_SELECT.innerHTML;
}

/** 初期音量とJSONパスの設定 */
function initialize() {
    setMasterVolume(parseFloat(VOLUME_SLIDER.value));
    loadSong(SONG_SELECT.value);
    syncSongSelects();
    enterGameMode(); 
    
    // ★追加: ゲームエリア外でもマウスX座標を追跡
    document.addEventListener('mousemove', (e) => {
        // ゲームエリアの境界を取得
        const rect = GAME_AREA.getBoundingClientRect();
        
        // マウスのウィンドウ全体でのX座標
        const mouseX = e.clientX;
        
        // マウスXをゲームエリアの左端からの相対位置に変換
        let relativeX = mouseX - rect.left;
        
        // 画面外に出た場合でも、バーが画面端に張り付くように制限
        if (relativeX < 0) {
            relativeX = 0;
        } else if (relativeX > CONTAINER_WIDTH) {
            relativeX = CONTAINER_WIDTH;
        }
        
        currentMouseX = relativeX;
        
        // ゲームモードでプレイ中または待機中ならバーを更新
        if (currentMode === 'game' && (isPlaying || !isStarting)) {
            updatePlayerBoardPosition(currentMouseX);
        }
    });
}

/** プレイヤーバーの位置を更新する関数 */
function updatePlayerBoardPosition(mouseX) {
    // バーの中心がmouseXになるようにleftを設定 (幅の半分を考慮)
    const halfBoardWidth = BOARD_WIDTH / 2;
    let newX = Math.max(halfBoardWidth, Math.min(CONTAINER_WIDTH - halfBoardWidth, mouseX));
    PLAYER_BOARD.style.left = `${newX}px`;
}

// --- モード切替ロジック (既存) ---

function enterGameMode() {
    currentMode = 'game';
    GAME_PANEL.style.display = 'block';
    CREATE_PANEL.style.display = 'none';
    PLAYER_BOARD.style.display = 'block'; 
    clearVisualNotes();
    MODE_GAME_BUTTON.disabled = true;
    MODE_CREATE_BUTTON.disabled = false;
    setAudioSource(SONG_SELECT);
    // バーを初期マウス位置に更新
    updatePlayerBoardPosition(currentMouseX);
}

function enterCreateMode() {
    if (isPlaying || isStarting) return; // ゲーム中は切り替え不可
    currentMode = 'create';
    GAME_PANEL.style.display = 'none';
    CREATE_PANEL.style.display = 'block';
    PLAYER_BOARD.style.display = 'none'; 
    clearVisualNotes();
    MODE_GAME_BUTTON.disabled = false;
    MODE_CREATE_BUTTON.disabled = true;
    RECORD_BUTTON.textContent = '記録開始';
    isRecording = false;
    setAudioSource(CREATE_SONG_SELECT);
}


// --- データの読み込みとオーディオ設定 (既存) ---

function setAudioSource(selectElement) {
    const selectedOption = selectElement.options[selectElement.selectedIndex];
    const audioSrc = selectedOption.getAttribute('data-audio-src');
    if (audioSrc) {
        GAME_AUDIO.src = audioSrc;
        GAME_AUDIO.load(); 
    }
}

async function loadSong(fileName) {
    if (currentMode === 'game') {
        try {
            const response = await fetch(fileName);
            gameData = await response.json();
            console.log("曲データ読み込み完了:", gameData.title);
        } catch (error) {
            console.error("曲データの読み込みエラー:", error);
        }
    }
}


// --- 音量調節ロジック (既存) ---
function setMasterVolume(volume) {
    GAME_AUDIO.volume = volume;
    HIT_SE.volume = volume;
    VOLUME_VALUE_ELEM.textContent = `${Math.round(volume * 100)}%`;
}


// --- ゲームモード (修正: カウントダウン追加) ---

/** 3秒のカウントダウンを実行 */
function startCountdown() {
    isStarting = true;
    START_BUTTON.disabled = true; // カウントダウン中はボタン無効化
    COUNTDOWN_DISPLAY.style.display = 'block';

    let count = 3;
    COUNTDOWN_DISPLAY.textContent = count;

    const interval = setInterval(() => {
        count--;
        if (count > 0) {
            COUNTDOWN_DISPLAY.textContent = count;
        } else if (count === 0) {
            COUNTDOWN_DISPLAY.textContent = 'Go!';
        } else {
            clearInterval(interval);
            COUNTDOWN_DISPLAY.style.display = 'none';
            START_BUTTON.disabled = false;
            startGameLogic(); // カウントダウン終了後、ゲーム本編開始
        }
    }, 1000);
}

/** 実際のゲーム開始ロジック */
function startGameLogic() {
    if (gameData === null) return;
    
    // 初期化
    score = 0;
    combo = 0;
    notes.forEach(note => note.element.remove());
    notes = [];
    SCORE_ELEM.textContent = score;
    COMBO_ELEM.textContent = combo;
    nextNoteIndex = 0;
    
    // 音楽の再生開始
    GAME_AUDIO.currentTime = 0;
    GAME_AUDIO.play().catch(error => {
        console.error("音楽の再生に失敗しました。ユーザーの操作が必要です。", error);
    });

    gameStartTime = performance.now();
    isStarting = false;
    isPlaying = true;
    
    // アニメーションループ開始
    gameLoop();
}

function endGame() {
    isPlaying = false;
    cancelAnimationFrame(animationFrameId);
    console.log("ノーツ処理終了。最終スコア:", score);
}


// --- ノーツ生成ロジック (修正: ノーツサイズ対応) ---
let nextNoteIndex = 0; 

function generateNote(currentTime) {
    if (currentMode !== 'game') return;

    while (nextNoteIndex < gameData.notes.length) {
        const noteData = gameData.notes[nextNoteIndex];
        const targetHitTime = noteData.time * 1000;
        
        const travelTimeSeconds = TRAVEL_DISTANCE / NOTE_SPEED; 
        const actualSpawnTime = targetHitTime - (travelTimeSeconds * 1000); 

        if (currentTime >= actualSpawnTime) {
            
            const noteEl = document.createElement('div');
            noteEl.classList.add('note');
            
            let xPos = noteData.positionX * CONTAINER_WIDTH;
            // ★修正: ノーツの幅の半分 (NOTE_SIZE / 2 = 10px) を引いて中央寄せ
            noteEl.style.left = `${xPos - (NOTE_SIZE / 2)}px`;
            
            GAME_AREA.appendChild(noteEl);
            
            notes.push({
                element: noteEl,
                targetTime: targetHitTime, 
                hit: false,
                // ノーツの中心Y座標
                positionY: -NOTE_SIZE + (NOTE_SIZE / 2) 
            });
            
            nextNoteIndex++;
        } else {
            break;
        }
    }
    
    if (nextNoteIndex === gameData.notes.length && notes.length === 0) {
        endGame(); 
    }
}

// --- ゲームループ (修正: ノーツサイズ対応) ---
function gameLoop(currentTime) {
    if (!isPlaying || currentMode !== 'game') return;

    const elapsedTime = currentTime - gameStartTime;

    // 1. ノーツの生成
    generateNote(elapsedTime);

    // 2. ノーツの移動と判定
    notes = notes.filter(note => {
        if (note.hit) {
            note.element.remove();
            return false;
        }

        const timeToHit = note.targetTime - elapsedTime;
        const distanceToTravel = timeToHit / 1000 * NOTE_SPEED;
        
        let currentY = HIT_Y_POS - distanceToTravel;
        note.element.style.top = `${currentY}px`;
        
        // ノーツの中心Y座標を更新 (ノーツの上端Y + 半径 NOTE_SIZE/2)
        note.positionY = currentY + (NOTE_SIZE / 2); 

        if (note.positionY >= BOARD_TOP_Y && note.positionY <= BOARD_BOTTOM_Y) { 
            checkHit(note);
        }

        // 画面外に出ていれば削除 (miss)
        // ノーツの下端(currentY + NOTE_SIZE)が画面の底辺(600px)を通過したらミス
        if (currentY + NOTE_SIZE > CONTAINER_HEIGHT) { 
            note.element.remove();
            missNote();
            return false;
        }

        return true;
    });

    // 3. 次のフレームを要求
    animationFrameId = requestAnimationFrame(gameLoop);
}

// --- 判定ロジック (修正: ノーツサイズ/バー幅対応) ---

function playHitSE() {
    HIT_SE.currentTime = 0; 
    HIT_SE.play().catch(error => {
        console.warn("SEの再生に失敗しました。", error);
    });
}

function checkHit(note) {
    if (note.hit) return; 
    
    const playerRect = PLAYER_BOARD.getBoundingClientRect();
    const gameAreaRect = GAME_AREA.getBoundingClientRect();
    
    // ノーツの中心X座標 (DOMのleft + ノーツ半径)
    const noteCenterX = note.element.offsetLeft + (NOTE_SIZE / 2); 
    // プレイヤーのバーの中心X座標
    const playerCenterX = playerRect.left + (playerRect.width / 2) - gameAreaRect.left; 
    
    const diffX = Math.abs(noteCenterX - playerCenterX);
    
    // 横軸の接触許容範囲 (ノーツの半径 + バーの幅の半分 = 10px + 2.5px = 12.5px)
    const hitToleranceX = (NOTE_SIZE / 2) + (BOARD_WIDTH / 2); // 10 + 2.5 = 12.5

    // 判定条件: 横軸が接触している
    if (diffX <= hitToleranceX) { 
        // 判定成功！
        note.hit = true;
        note.element.style.backgroundColor = 'green';
        
        playHitSE();
        
        // ----------------------------------------------------
        // スコア計算ロジック
        const maxScore = 100;
        const minScore = 1;
        const scoreRange = maxScore - minScore;
        
        // 距離に基づいてスコアを計算 (diffX=0で最大、diffX=12.5で最小)
        let calculatedScore = minScore + scoreRange * (1 - (diffX / hitToleranceX));
        
        let finalScore = Math.floor(calculatedScore);
        finalScore = Math.max(minScore, finalScore);
        
        score += finalScore;
        combo++;
        // ----------------------------------------------------
    } 
    
    SCORE_ELEM.textContent = score;
    COMBO_ELEM.textContent = combo;
}

function missNote() {
    combo = 0;
    COMBO_ELEM.textContent = combo;
}


// --- JSON生成モード (既存) ---

function toggleRecording() {
    if (!isRecording) {
        recordedNotes = [];
        RECORDED_NOTES_COUNT_ELEM.textContent = recordedNotes.length;
        DOWNLOAD_BUTTON.disabled = true;
        
        GAME_AUDIO.currentTime = 0;
        GAME_AUDIO.play().then(() => {
            isRecording = true;
            RECORD_BUTTON.textContent = '記録停止';
            GAME_AUDIO.addEventListener('ended', stopRecording, { once: true });
        }).catch(error => {
            console.error("音楽の再生に失敗しました。", error);
        });

        clearVisualNotes();
    } else {
        stopRecording();
        GAME_AUDIO.removeEventListener('ended', stopRecording);
    }
}

function stopRecording() {
    GAME_AUDIO.pause();
    isRecording = false;
    RECORD_BUTTON.textContent = '記録開始';
    DOWNLOAD_BUTTON.disabled = recordedNotes.length === 0;
    console.log("ノーツ記録停止。記録数:", recordedNotes.length);
}

function recordNote(event) {
    if (!isRecording) return;

    const clickTime = GAME_AUDIO.currentTime; 

    const rect = GAME_AREA.getBoundingClientRect();
    const clickX = event.clientX - rect.left;
    const positionX = Math.min(1.0, Math.max(0.0, clickX / CONTAINER_WIDTH));

    recordedNotes.push({
        time: parseFloat(clickTime.toFixed(3)), 
        positionX: parseFloat(positionX.toFixed(3))
    });

    RECORDED_NOTES_COUNT_ELEM.textContent = recordedNotes.length;
    
    // 視覚的なノーツを生成 (ノーツサイズに合わせて調整)
    const noteEl = document.createElement('div');
    noteEl.classList.add('note');
    noteEl.style.backgroundColor = 'blue'; 
    noteEl.style.top = `${HIT_Y_POS - (NOTE_SIZE / 2)}px`; // 判定ラインの中心に配置
    noteEl.style.left = `${clickX - (NOTE_SIZE / 2)}px`;
    GAME_AREA.appendChild(noteEl);

    setTimeout(() => noteEl.remove(), 500); 

    playHitSE();
}

function downloadJson() {
    const selectedOption = CREATE_SONG_SELECT.options[CREATE_SONG_SELECT.selectedIndex];
    const audioSrc = selectedOption.getAttribute('data-audio-src');
    const songTitle = selectedOption.textContent.trim();
    
    const jsonObject = {
        title: songTitle,
        audio_src: audioSrc,
        notes: recordedNotes.sort((a, b) => a.time - b.time) 
    };
    
    const jsonString = JSON.stringify(jsonObject, null, 4);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `${songTitle.replace(/\s/g, '_')}_notes.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function clearVisualNotes() {
    Array.from(GAME_AREA.getElementsByClassName('note')).forEach(el => el.remove());
}

function clearRecordedNotes() {
    if (isRecording) stopRecording();
    recordedNotes = [];
    RECORDED_NOTES_COUNT_ELEM.textContent = 0;
    DOWNLOAD_BUTTON.disabled = true;
    clearVisualNotes();
    console.log("記録ノーツをクリアしました。");
}

// --- イベントリスナーの統合と追加 ---

MODE_GAME_BUTTON.addEventListener('click', enterGameMode);
MODE_CREATE_BUTTON.addEventListener('click', enterCreateMode);

RECORD_BUTTON.addEventListener('click', toggleRecording);
DOWNLOAD_BUTTON.addEventListener('click', downloadJson);
CLEAR_NOTES_BUTTON.addEventListener('click', clearRecordedNotes);
CREATE_SONG_SELECT.addEventListener('change', () => {
    setAudioSource(CREATE_SONG_SELECT);
    clearRecordedNotes();
});

SONG_SELECT.addEventListener('change', () => {
    if (isPlaying || isStarting) return; 
    setAudioSource(SONG_SELECT);
    loadSong(SONG_SELECT.value);
});

// ★修正: スタートボタンでカウントダウンを開始
START_BUTTON.addEventListener('click', () => {
    if (!isPlaying && !isStarting && currentMode === 'game') {
        loadSong(SONG_SELECT.value).then(() => {
            startCountdown();
        });
    }
});

// マウス移動でのバー操作は document.mousemove で処理済み

GAME_AREA.addEventListener('click', recordNote);

VOLUME_SLIDER.addEventListener('input', (e) => {
    const newVolume = parseFloat(e.target.value);
    setMasterVolume(newVolume);
});


// ページロード時に実行
initialize();