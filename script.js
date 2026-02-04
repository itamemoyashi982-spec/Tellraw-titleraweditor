/**
 * Tellraw Editor for Minecraft Bedrock Edition
 * ビジュアルブロックでtellrawコマンドを簡単に生成
 */

// ========================================
// ブロッククラス定義
// ========================================

class TellrawBlock {
    constructor(type, data = {}) {
        this.id = Date.now().toString(36) + Math.random().toString(36).substr(2);
        this.type = type;
        this.data = data;
    }

    toJSON() {
        throw new Error('サブクラスで実装してください');
    }

    getDisplayText() {
        throw new Error('サブクラスで実装してください');
    }
}

class TextBlock extends TellrawBlock {
    constructor(text = 'テキスト') {
        super('text', { text });
    }

    toJSON() {
        return { text: this.data.text };
    }

    getDisplayText() {
        return `"${this.data.text}"`;
    }
}

class SelectorBlock extends TellrawBlock {
    constructor(selector = '@p') {
        super('selector', { selector });
    }

    toJSON() {
        return { selector: this.data.selector };
    }

    getDisplayText() {
        return this.data.selector;
    }
}

class ScoreBlock extends TellrawBlock {
    constructor(name = '@s', objective = 'score') {
        super('score', { name, objective });
    }

    toJSON() {
        return {
            score: {
                name: this.data.name,
                objective: this.data.objective
            }
        };
    }

    getDisplayText() {
        return `${this.data.name}:${this.data.objective}`;
    }
}

class TranslateBlock extends TellrawBlock {
    constructor(translate = 'chat.type.text', withArgs = []) {
        super('translate', { translate, with: withArgs });
    }

    toJSON() {
        const json = { translate: this.data.translate };
        if (this.data.with && this.data.with.length > 0) {
            json.with = this.data.with;
        }
        return json;
    }

    getDisplayText() {
        return this.data.translate;
    }
}

// ========================================
// エディター管理クラス
// ========================================

class TellrawEditor {
    constructor() {
        this.blocks = [];
        this.editingBlockId = null;
        this.pendingBlock = null;  // 新規追加中のブロック（保存前）
        this.draggedBlock = null;
        this.commandType = 'tellraw';  // 'tellraw' or 'titleraw'
        this.titlePosition = 'title';  // 'title', 'subtitle', 'actionbar'

        this.initElements();
        this.initEventListeners();
        this.updateOutput();
    }

    initElements() {
        // DOM要素の取得
        this.targetSelect = document.getElementById('target-select');
        this.customTarget = document.getElementById('custom-target');
        this.editorArea = document.getElementById('editor-area');
        this.editorPlaceholder = document.getElementById('editor-placeholder');
        this.commandOutput = document.getElementById('command-output');
        this.copyButton = document.getElementById('copy-button');
        this.copyFeedback = document.getElementById('copy-feedback');

        // コマンドタイプ選択
        this.typeButtons = document.querySelectorAll('.type-button');
        this.titlerawPositionSection = document.getElementById('titleraw-position-section');
        this.positionButtons = document.querySelectorAll('.position-button');

        // モーダル要素
        this.modalOverlay = document.getElementById('modal-overlay');
        this.modal = document.getElementById('block-modal');
        this.modalTitle = document.getElementById('modal-title');
        this.modalBody = document.getElementById('modal-body');
        this.modalSave = document.getElementById('modal-save');
        this.modalCancel = document.getElementById('modal-cancel');
        this.modalClose = document.getElementById('modal-close');

        // パレットブロック
        this.paletteBlocks = document.querySelectorAll('.palette-block');
    }

    initEventListeners() {
        // コマンドタイプ選択
        this.typeButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                this.typeButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.commandType = btn.dataset.type;

                // titleraw選択時は表示位置セクションを表示
                if (this.commandType === 'titleraw') {
                    this.titlerawPositionSection.style.display = 'block';
                } else {
                    this.titlerawPositionSection.style.display = 'none';
                }
                this.updateOutput();
            });
        });

        // 表示位置選択
        this.positionButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                this.positionButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.titlePosition = btn.dataset.position;
                this.updateOutput();
            });
        });

        // ターゲットセレクター
        this.targetSelect.addEventListener('change', () => {
            if (this.targetSelect.value === 'custom') {
                this.customTarget.style.display = 'block';
                this.customTarget.focus();
            } else {
                this.customTarget.style.display = 'none';
            }
            this.updateOutput();
        });

        this.customTarget.addEventListener('input', () => {
            this.updateOutput();
        });

        // パレットブロックのクリック
        this.paletteBlocks.forEach(btn => {
            btn.addEventListener('click', () => {
                const type = btn.dataset.type;
                this.addBlock(type);
            });
        });

        // コピーボタン
        this.copyButton.addEventListener('click', () => {
            this.copyToClipboard();
        });

        // モーダル
        this.modalClose.addEventListener('click', () => this.closeModal());
        this.modalCancel.addEventListener('click', () => this.closeModal());
        this.modalOverlay.addEventListener('click', (e) => {
            if (e.target === this.modalOverlay) {
                this.closeModal();
            }
        });
        this.modalSave.addEventListener('click', () => this.saveBlockEdit());

        // キーボードショートカット
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.modalOverlay.classList.contains('show')) {
                this.closeModal();
            }
        });

        // ドラッグ＆ドロップ
        this.editorArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            this.editorArea.classList.add('drag-over');
        });

        this.editorArea.addEventListener('dragleave', () => {
            this.editorArea.classList.remove('drag-over');
        });

        this.editorArea.addEventListener('drop', (e) => {
            e.preventDefault();
            this.editorArea.classList.remove('drag-over');
        });
    }

    // ブロックの追加（モーダルで編集開始、保存時に実際に追加）
    addBlock(type) {
        let block;
        switch (type) {
            case 'text':
                block = new TextBlock();
                break;
            case 'selector':
                block = new SelectorBlock();
                break;
            case 'score':
                block = new ScoreBlock();
                break;
            case 'translate':
                block = new TranslateBlock();
                break;
            default:
                return;
        }

        // 新規ブロックを一時保存し、モーダルを開く（まだ配列には追加しない）
        this.pendingBlock = block;
        this.openEditModal(block.id, true);
    }

    // ブロックの削除
    removeBlock(id) {
        this.blocks = this.blocks.filter(b => b.id !== id);
        this.renderBlocks();
        this.updateOutput();
    }

    // ブロックの編集モーダルを開く
    openEditModal(id, isNewBlock = false) {
        // 新規ブロックの場合はpendingBlockから、既存ブロックの場合はblocks配列から取得
        const block = isNewBlock ? this.pendingBlock : this.blocks.find(b => b.id === id);
        if (!block) return;

        this.editingBlockId = id;
        this.modalTitle.textContent = this.getBlockTitle(block.type);
        this.modalBody.innerHTML = this.getModalContent(block);
        this.modalOverlay.classList.add('show');

        // セレクター/スコアブロックの場合、カスタム入力のイベントリスナーを設定
        if (block.type === 'selector' || block.type === 'score') {
            this.setupSelectorPresetListener();
        }
    }

    // ブロックタイプに応じたタイトル
    getBlockTitle(type) {
        const titles = {
            text: 'テキストブロック編集',
            selector: 'セレクターブロック編集',
            score: 'スコアブロック編集',
            translate: '翻訳ブロック編集'
        };
        return titles[type] || 'ブロック編集';
    }

    // モーダルの内容を生成
    getModalContent(block) {
        switch (block.type) {
            case 'text':
                return `
                    <div class="form-group">
                        <label class="form-label">表示テキスト</label>
                        <input type="text" class="form-input" id="edit-text" 
                               value="${this.escapeHtml(block.data.text)}" 
                               placeholder="表示するテキストを入力">
                    </div>
                `;
            case 'selector':
                return `
                    <div class="form-group">
                        <label class="form-label">セレクター</label>
                        <select class="form-select" id="edit-selector-preset">
                            <option value="@a" ${block.data.selector === '@a' ? 'selected' : ''}>@a - 全プレイヤー</option>
                            <option value="@p" ${block.data.selector === '@p' ? 'selected' : ''}>@p - 最も近いプレイヤー</option>
                            <option value="@s" ${block.data.selector === '@s' ? 'selected' : ''}>@s - コマンド実行者</option>
                            <option value="@r" ${block.data.selector === '@r' ? 'selected' : ''}>@r - ランダムなプレイヤー</option>
                            <option value="@e" ${block.data.selector === '@e' ? 'selected' : ''}>@e - 全エンティティ</option>
                            <option value="custom" ${!['@a', '@p', '@s', '@r', '@e'].includes(block.data.selector) ? 'selected' : ''}>カスタム...</option>
                        </select>
                    </div>
                    <div class="form-group" id="custom-selector-group" style="${['@a', '@p', '@s', '@r', '@e'].includes(block.data.selector) ? 'display:none' : ''}">
                        <label class="form-label">カスタムセレクター</label>
                        <input type="text" class="form-input" id="edit-selector-custom" 
                               value="${this.escapeHtml(block.data.selector)}" 
                               placeholder="例: @a[tag=vip]">
                    </div>
                `;
            case 'score':
                return `
                    <div class="form-group">
                        <label class="form-label">プレイヤー名/セレクター</label>
                        <select class="form-select" id="edit-selector-preset">
                            <option value="@s" ${block.data.name === '@s' ? 'selected' : ''}>@s - コマンド実行者</option>
                            <option value="@p" ${block.data.name === '@p' ? 'selected' : ''}>@p - 最も近いプレイヤー</option>
                            <option value="@a" ${block.data.name === '@a' ? 'selected' : ''}>@a - 全プレイヤー</option>
                            <option value="@r" ${block.data.name === '@r' ? 'selected' : ''}>@r - ランダムなプレイヤー</option>
                            <option value="*" ${block.data.name === '*' ? 'selected' : ''}>* - 全エントリ</option>
                            <option value="custom" ${!['@s', '@p', '@a', '@r', '*'].includes(block.data.name) ? 'selected' : ''}>カスタム...</option>
                        </select>
                    </div>
                    <div class="form-group" id="custom-selector-group" style="${['@s', '@p', '@a', '@r', '*'].includes(block.data.name) ? 'display:none' : ''}">
                        <label class="form-label">カスタムセレクター/プレイヤー名</label>
                        <input type="text" class="form-input" id="edit-selector-custom" 
                               value="${this.escapeHtml(block.data.name)}" 
                               placeholder="例: @a[tag=vip] または プレイヤー名">
                    </div>
                    <div class="form-group">
                        <label class="form-label">オブジェクティブ名</label>
                        <input type="text" class="form-input" id="edit-score-objective" 
                               value="${this.escapeHtml(block.data.objective)}" 
                               placeholder="例: kills">
                    </div>
                `;
            case 'translate':
                return `
                    <div class="form-group">
                        <label class="form-label">翻訳キー</label>
                        <input type="text" class="form-input" id="edit-translate-key" 
                               value="${this.escapeHtml(block.data.translate)}" 
                               placeholder="例: chat.type.text">
                    </div>
                    <div class="form-group">
                        <label class="form-label">引数（カンマ区切り）</label>
                        <input type="text" class="form-input" id="edit-translate-with" 
                               value="${block.data.with ? block.data.with.join(', ') : ''}" 
                               placeholder="例: arg1, arg2">
                    </div>
                `;
            default:
                return '';
        }
    }

    // ブロック編集を保存
    saveBlockEdit() {
        // 新規ブロックの場合はpendingBlockから、既存ブロックの場合はblocks配列から取得
        const block = this.pendingBlock || this.blocks.find(b => b.id === this.editingBlockId);
        if (!block) return;

        switch (block.type) {
            case 'text':
                const textInput = document.getElementById('edit-text');
                block.data.text = textInput.value;
                break;
            case 'selector':
                const presetSelect = document.getElementById('edit-selector-preset');
                const customInput = document.getElementById('edit-selector-custom');
                block.data.selector = presetSelect.value === 'custom' ? customInput.value : presetSelect.value;
                break;
            case 'score':
                const scorePresetSelect = document.getElementById('edit-selector-preset');
                const scoreCustomInput = document.getElementById('edit-selector-custom');
                block.data.name = scorePresetSelect.value === 'custom' ? scoreCustomInput.value : scorePresetSelect.value;
                block.data.objective = document.getElementById('edit-score-objective').value;
                break;
            case 'translate':
                block.data.translate = document.getElementById('edit-translate-key').value;
                const withInput = document.getElementById('edit-translate-with').value;
                block.data.with = withInput ? withInput.split(',').map(s => s.trim()).filter(s => s) : [];
                break;
        }

        // 新規ブロックの場合は配列に追加
        if (this.pendingBlock) {
            this.blocks.push(this.pendingBlock);
            this.pendingBlock = null;
        }

        this.closeModal();
        this.renderBlocks();
        this.updateOutput();
    }

    // モーダルを閉じる
    closeModal() {
        this.modalOverlay.classList.remove('show');
        this.editingBlockId = null;
        this.pendingBlock = null;  // 新規ブロック追加をキャンセル
    }

    // ブロックをレンダリング
    renderBlocks() {
        // プレースホルダーの表示制御
        if (this.blocks.length === 0) {
            this.editorPlaceholder.style.display = 'flex';
        } else {
            this.editorPlaceholder.style.display = 'none';
        }

        // 既存のブロック要素を削除
        const existingBlocks = this.editorArea.querySelectorAll('.editor-block');
        existingBlocks.forEach(el => el.remove());

        // ブロックを描画
        this.blocks.forEach((block, index) => {
            const el = this.createBlockElement(block, index);
            this.editorArea.appendChild(el);
        });

        // セレクターのカスタム入力表示制御（モーダル内）
        this.setupSelectorPresetListener();
    }

    // セレクタープリセットのリスナー設定
    setupSelectorPresetListener() {
        const presetSelect = document.getElementById('edit-selector-preset');
        const customGroup = document.getElementById('custom-selector-group');

        if (presetSelect && customGroup) {
            presetSelect.addEventListener('change', () => {
                customGroup.style.display = presetSelect.value === 'custom' ? 'block' : 'none';
            });
        }
    }

    // ブロック要素を作成
    createBlockElement(block, index) {
        const el = document.createElement('div');
        el.className = `editor-block block-${block.type}`;
        el.dataset.id = block.id;
        el.draggable = true;

        const typeLabels = {
            text: 'TEXT',
            selector: 'SEL',
            score: 'SCORE',
            translate: 'TRANS'
        };

        el.innerHTML = `
            <span class="block-type-badge">${typeLabels[block.type]}</span>
            <span class="block-content">${this.escapeHtml(block.getDisplayText())}</span>
            <div class="block-actions">
                <button class="block-btn edit-btn" title="編集">✏️</button>
                <button class="block-btn delete-btn" title="削除">🗑️</button>
            </div>
        `;

        // イベントリスナー
        el.querySelector('.edit-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            this.openEditModal(block.id);
        });

        el.querySelector('.delete-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            this.removeBlock(block.id);
        });

        // ドラッグ＆ドロップ
        el.addEventListener('dragstart', (e) => {
            this.draggedBlock = block;
            el.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
        });

        el.addEventListener('dragend', () => {
            el.classList.remove('dragging');
            this.draggedBlock = null;
        });

        el.addEventListener('dragover', (e) => {
            e.preventDefault();
            if (this.draggedBlock && this.draggedBlock.id !== block.id) {
                const rect = el.getBoundingClientRect();
                const midX = rect.left + rect.width / 2;

                if (e.clientX < midX) {
                    el.style.borderLeft = '3px solid var(--accent-primary)';
                    el.style.borderRight = '';
                } else {
                    el.style.borderRight = '3px solid var(--accent-primary)';
                    el.style.borderLeft = '';
                }
            }
        });

        el.addEventListener('dragleave', () => {
            el.style.borderLeft = '';
            el.style.borderRight = '';
        });

        el.addEventListener('drop', (e) => {
            e.preventDefault();
            el.style.borderLeft = '';
            el.style.borderRight = '';

            if (this.draggedBlock && this.draggedBlock.id !== block.id) {
                const fromIndex = this.blocks.findIndex(b => b.id === this.draggedBlock.id);
                const toIndex = this.blocks.findIndex(b => b.id === block.id);

                // 挿入位置を決定
                const rect = el.getBoundingClientRect();
                const midX = rect.left + rect.width / 2;
                let insertIndex = e.clientX < midX ? toIndex : toIndex + 1;

                // 配列操作
                const [removed] = this.blocks.splice(fromIndex, 1);
                if (insertIndex > fromIndex) insertIndex--;
                this.blocks.splice(insertIndex, 0, removed);

                this.renderBlocks();
                this.updateOutput();
            }
        });

        return el;
    }

    // ターゲットを取得
    getTarget() {
        if (this.targetSelect.value === 'custom') {
            return this.customTarget.value || '@a';
        }
        return this.targetSelect.value;
    }

    // 出力を更新
    updateOutput() {
        const target = this.getTarget();
        const rawtext = this.blocks.map(b => b.toJSON());
        const rawtextJson = `{"rawtext":${JSON.stringify(rawtext)}}`;

        let command;
        if (this.commandType === 'tellraw') {
            command = `/tellraw ${target} ${rawtextJson}`;
        } else {
            // titleraw: 表示位置を含める
            command = `/titleraw ${target} ${this.titlePosition} ${rawtextJson}`;
        }

        this.commandOutput.textContent = command;
    }

    // クリップボードにコピー
    async copyToClipboard() {
        const command = this.commandOutput.textContent;

        try {
            await navigator.clipboard.writeText(command);
            this.showCopyFeedback();
        } catch (err) {
            // フォールバック
            const textarea = document.createElement('textarea');
            textarea.value = command;
            textarea.style.position = 'fixed';
            textarea.style.opacity = '0';
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            this.showCopyFeedback();
        }
    }

    // コピー完了フィードバック
    showCopyFeedback() {
        this.copyFeedback.classList.add('show');
        setTimeout(() => {
            this.copyFeedback.classList.remove('show');
        }, 2000);
    }

    // HTMLエスケープ
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// ========================================
// 初期化
// ========================================

document.addEventListener('DOMContentLoaded', () => {
    window.tellrawEditor = new TellrawEditor();
});
