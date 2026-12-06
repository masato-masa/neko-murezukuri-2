// 広告（AdMob）。アプリ版（Capacitor）でだけ動く。ブラウザ版（Pages）は全部 no-op で、画面も変わらない。
//
// 方針:
//  - 出すのは画面下のバナー（320×50）だけ。インタースティシャルは出さない。
//  - 高さ「バナー + セーフエリア」の枠を、読み込み前から CSS（html.has-ad の --ad-h）で確保する。
//    盤・ボタンに重ならず、読み込み完了でも画面が跳ねない。読み込みに失敗しても枠は空のまま残る。
//  - 同意（UMP）→ ATT → SDK 初期化 → バナー表示の順。何が失敗してもゲームは止めない。
//  - 本番の広告ユニット ID は環境変数 VITE_ADMOB_BANNER_IOS（.env.app.local か Codemagic）。
//    無いときは Google のテスト用 ID（開発中はこれ）。

import { isNativeApp, nativePlatform } from './platform';

/** バナーの高さ（CSS の --ad-h と同じ値）。 */
export const BANNER_HEIGHT = 50;

/** Google 公式のテスト用バナー ID（誰でも使ってよい。本番 ID と混ぜない）。 */
const TEST_BANNER = {
  ios: 'ca-app-pub-3940256099942544/2934735716',
  android: 'ca-app-pub-3940256099942544/6300978111',
};

const env = import.meta.env as Record<string, string | undefined>;
const BANNER_ID: string =
  (nativePlatform === 'ios' ? env.VITE_ADMOB_BANNER_IOS : undefined) ||
  (nativePlatform === 'ios' ? TEST_BANNER.ios : TEST_BANNER.android);
const IS_TEST_ID = BANNER_ID.startsWith('ca-app-pub-3940256099942544/');

// 枠は最初の描画前に確保する（import された時点で付ける）。
if (isNativeApp) document.documentElement.classList.add('has-ad');

type AdMobModule = typeof import('@capacitor-community/admob');
let starting: Promise<void> | null = null;
let admob: AdMobModule | null = null;

// UMP が「プライバシー設定（同意の取り消し）への入口を出せ」と言っているか。
// 取れない・日本など不要の地域では false のまま（= 設定にボタンを出さない）。
let privacyRequired = false;
export const isPrivacyOptionsRequired = (): boolean => privacyRequired;

/** 起動時に 1 度呼ぶ。同意 → ATT → 初期化 → バナー表示。何が失敗しても例外は外に出さない。 */
export function initAds(): Promise<void> {
  if (!isNativeApp) return Promise.resolve();
  starting ??= (async () => {
    try {
      admob = await import('@capacitor-community/admob');
      const { AdMob, AdmobConsentStatus, BannerAdSize, BannerAdPosition } = admob;

      // 1. UMP（同意）。EEA・英国などでだけフォームが出る。
      let info = await AdMob.requestConsentInfo();
      if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) {
        info = await AdMob.showConsentForm();
      }

      privacyRequired = String(info.privacyOptionsRequirementStatus) === 'REQUIRED';

      // 2. ATT（iOS）。まだ聞いていないときだけ。拒否されても広告は出せる（非パーソナライズ）。
      if (nativePlatform === 'ios') {
        const { status } = await AdMob.trackingAuthorizationStatus();
        if (status === 'notDetermined') await AdMob.requestTrackingAuthorization();
      }

      if (!info.canRequestAds) return;
      await AdMob.initialize();

      // 3. バナー（画面下）。セーフエリアの分はプラグインが避けて置く。
      await AdMob.showBanner({
        adId: BANNER_ID,
        adSize: BannerAdSize.BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: IS_TEST_ID,
      });
    } catch {
      /* 広告まわりの失敗でゲームを止めない */
    }
  })();
  return starting;
}

/** 設定の「プライバシー設定」から呼ぶ（UMP で必要な場合のみ有効）。 */
export async function openPrivacyOptions(): Promise<void> {
  if (!isNativeApp || !admob) return;
  try {
    await admob.AdMob.showPrivacyOptionsForm();
    const info = await admob.AdMob.requestConsentInfo();
    privacyRequired = String(info.privacyOptionsRequirementStatus) === 'REQUIRED';
  } catch {
    /* 無視 */
  }
}
