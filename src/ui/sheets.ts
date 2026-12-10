// 遊びかた・設定・開発者メニュー。素の DOM で、開くときに作って body に足し、閉じるときに外す。
import { demoSvg, pieceImg } from './art.ts';
import { isBgmOn, isOn, setBgmOn, setOn, sfx } from './sfx.ts';
import { MARK_COLORS, THEMES, type Theme } from './theme.ts';
import { SYMBOLS } from '../logic.ts';
import { isPrivacyOptionsRequired, openPrivacyOptions } from '../native/ads.ts';
import type { Progress } from './storage.ts';

function openSheet(body: string, wire?: (root: HTMLElement, close: () => void) => void): void {
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `<div class="sheet">${body}</div>`;
  document.body.appendChild(overlay);
  sfx.open();
  let closing = false;
  const close = (): void => {
    if (closing) return;
    closing = true;
    document.removeEventListener('keydown', onKey);
    sfx.back();
    overlay.classList.add('closing'); // とじる あいだは クリックを 吸わない（CSS: pointer-events: none）
    window.setTimeout(() => overlay.remove(), 170);
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    if (t === overlay || t.closest('.sheet-close')) close();
  });
  wire?.(overlay, close);
}

export function openHelpSheet(k = 3, theme: Theme = THEMES[0]!): void {
  const cell = (svg: string, name: string, how: string): string => `<div class="lg-cell"><span class="lg-pic">${svg}</span><span class="lg-name">${name}</span><span class="lg-how">${how}</span></div>`;
  const items = [cell(pieceImg('sleep'), '群れ', 'できた'), cell(pieceImg('worry'), 'のこされた', 'もう群れになれない')];
  openSheet(
    `<h2 class="sheet-title">遊び方</h2>
     <ul class="help-list" style="list-style:none;padding-left:0"><li>つながった${k}匹に${k}種類が1匹ずつ揃うと群れになります。すべての猫を群れに入れよう。</li></ul>
     <button class="sheet-btn sheet-close" type="button">閉じる</button>`,
  );
}

export function openSettingsSheet(): void {
  openSheet(
    `<h2 class="sheet-title">設定</h2>
     <div class="sheet-row static">
       <span>効果音</span>
       <button class="switch mute-toggle" type="button" role="switch" aria-checked="${isOn()}" aria-label="効果音の入切"></button>
     </div>
     <div class="sheet-row static">
       <span>BGM</span>
       <button class="switch bgm-toggle" type="button" role="switch" aria-checked="${isBgmOn()}" aria-label="BGMの入切"></button>
     </div>
     ${isPrivacyOptionsRequired() ? '<button class="sheet-link privacy-btn" type="button">広告とプライバシーの設定</button>' : ''}
     <button class="sheet-btn sheet-close" type="button">閉じる</button>`,
    (root) => {
      root.querySelector('.privacy-btn')?.addEventListener('click', () => {
        sfx.tap();
        void openPrivacyOptions();
      });
      const t = root.querySelector<HTMLButtonElement>('.mute-toggle')!;
      t.addEventListener('click', () => {
        const next = !isOn();
        setOn(next);
        if (next) sfx.tap();
        t.setAttribute('aria-checked', String(next));
      });
      const b = root.querySelector<HTMLButtonElement>('.bgm-toggle')!;
      b.addEventListener('click', () => {
        const next = !isBgmOn();
        setBgmOn(next);
        sfx.tap();
        b.setAttribute('aria-checked', String(next));
      });
    },
  );
}

export function openDevSheet(store: Progress, refresh: () => void): void {
  openSheet(
    `<h2 class="sheet-title">テストツール</h2>
     <p class="dev-note">本番では使わない、動作確認用のボタンです。</p>
     <button class="sheet-row unlock-all" type="button">全ステージ開放</button>
     <button class="sheet-row danger clear-all" type="button">記録を全部消す</button>
     <p class="dev-note">6×6 固定の難しさ試作（保存しません）</p>
     ${[1, 2, 3, 4, 5].map((n) => `<button class="sheet-row proto-open" type="button" data-p="p${n}">試作 ${n}</button>`).join('')}
     <p class="dev-status"></p>
     <button class="sheet-link sheet-close" type="button">閉じる</button>`,
    (root) => {
      const status = root.querySelector<HTMLElement>('.dev-status')!;
      root.querySelector('.unlock-all')!.addEventListener('click', () => {
        sfx.tap();
        store.unlockAll();
        status.textContent = '全ステージを開放しました。';
        refresh();
      });
      root.querySelectorAll<HTMLElement>('.proto-open').forEach((b) =>
        b.addEventListener('click', () => {
          sfx.tap();
          window.location.hash = `#/play/${b.dataset.p}`;
          root.remove();
        }),
      );
      root.querySelector('.clear-all')!.addEventListener('click', () => {
        sfx.tap();
        if (!window.confirm('記録を全部消しますか？')) return;
        store.clear();
        status.textContent = '記録を消しました。';
        refresh();
      });
    },
  );
}
