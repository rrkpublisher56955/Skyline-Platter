/**
 * Lightweight locale manager powered exclusively by ytgame.system.getLanguage().
 * Keeps language state purely in memory (never stored in save data, never reads navigator.language).
 */

export interface UiStrings {
  walkTheRope: string;
  paintPlates: string;
  pausedTitle: string;
  resumeRun: string;
  plateDesigner: string;
  photoMode: string;
  restartRun: string;
  titleScreen: string;
  tryAgain: string;
  customizeChef: string;
  reviveAd: string;
  doubleScoreAd: string;
  adLoading: string;
  adUnavailable: string;
  reviveCallout: string;
  doubleScoreCallout: string;
  bestLabel: string;
}

const EN_STRINGS: UiStrings = {
  walkTheRope: 'WALK THE ROPE',
  paintPlates: '🎨 PAINT PLATES',
  pausedTitle: '⏸ PAUSED',
  resumeRun: '▶ RESUME RUN',
  plateDesigner: '🎨 PLATE DESIGNER',
  photoMode: '📷 PHOTO MODE',
  restartRun: '↻ RESTART RUN',
  titleScreen: '🏠 TITLE SCREEN',
  tryAgain: 'TRY AGAIN',
  customizeChef: 'CUSTOMIZE CHEF',
  reviveAd: '🎬 REVIVE RUN (+3 PLATES)',
  doubleScoreAd: '🎬 2X SCORE BONUS',
  adLoading: 'LOADING AD...',
  adUnavailable: 'Ad unavailable right now',
  reviveCallout: 'SECOND CHANCE! +3 PLATES!',
  doubleScoreCallout: '2X SCORE BONUS APPLIED!',
  bestLabel: 'Best',
};

const LOCALE_OVERRIDES: Record<string, Partial<UiStrings>> = {
  es: {
    walkTheRope: 'CAMINAR EN LA CUERDA',
    paintPlates: '🎨 PINTAR PLATOS',
    pausedTitle: '⏸ PAUSA',
    resumeRun: '▶ REANUDAR',
    plateDesigner: '🎨 DISEÑAR PLATOS',
    photoMode: '📷 MODO FOTO',
    restartRun: '↻ REINICIAR',
    titleScreen: '🏠 INICIO',
    tryAgain: 'REINTENTAR',
    customizeChef: 'PERSONALIZAR CHEF',
    reviveAd: '🎬 REVIVIR (+3 PLATOS)',
    doubleScoreAd: '🎬 PUNTOS X2',
    adLoading: 'CARGANDO ANUNCIO...',
    adUnavailable: 'Anuncio no disponible ahora',
    reviveCallout: '¡SEGUNDA OPORTUNIDAD! +3 PLATOS',
    doubleScoreCallout: '¡PUNTOS DUPLICADOS X2!',
    bestLabel: 'Mejor',
  },
  pt: {
    walkTheRope: 'ANDAR NA CORDA',
    paintPlates: '🎨 PINTAR PRATOS',
    pausedTitle: '⏸ PAUSADO',
    resumeRun: '▶ CONTINUAR',
    plateDesigner: '🎨 DESIGNER DE PRATOS',
    photoMode: '📷 MODO FOTO',
    restartRun: '↻ REINICIAR',
    titleScreen: '🏠 INÍCIO',
    tryAgain: 'TENTAR DE NOVO',
    customizeChef: 'PERSONALIZAR CHEF',
    reviveAd: '🎬 REVIVER (+3 PRATOS)',
    doubleScoreAd: '🎬 BÔNUS 2X PONTOS',
    adLoading: 'CARREGANDO ANÚNCIO...',
    adUnavailable: 'Anúncio indisponível no momento',
    reviveCallout: 'SEGUNDA CHANCE! +3 PRATOS!',
    doubleScoreCallout: 'PONTUAÇÃO 2X APLICADA!',
    bestLabel: 'Recorde',
  },
  fr: {
    walkTheRope: 'SUR LE FIL',
    paintPlates: '🎨 PEINDRE ASSIETTES',
    pausedTitle: '⏸ PAUSE',
    resumeRun: '▶ REPRENDRE',
    plateDesigner: '🎨 STUDIO ASSIETTES',
    photoMode: '📷 MODE PHOTO',
    restartRun: '↻ REJOUER',
    titleScreen: '🏠 ACCUEIL',
    tryAgain: 'RÉESSAYER',
    customizeChef: 'PERSONNALISER',
    reviveAd: '🎬 REVIVRE (+3 ASSIETTES)',
    doubleScoreAd: '🎬 SCORE X2',
    adLoading: 'CHARGEMENT PUB...',
    adUnavailable: 'Publicité indisponible',
    reviveCallout: 'SECONDE CHANCE ! +3 ASSIETTES !',
    doubleScoreCallout: 'SCORE DOUBLÉ X2 !',
    bestLabel: 'Record',
  },
  de: {
    walkTheRope: 'AUFS SEIL',
    paintPlates: '🎨 TELLER BEMALEN',
    pausedTitle: '⏸ PAUSE',
    resumeRun: '▶ FORTSETZEN',
    plateDesigner: '🎨 TELLER-DESIGNER',
    photoMode: '📷 FOTOMODUS',
    restartRun: '↻ NEUSTART',
    titleScreen: '🏠 HAUPTMENÜ',
    tryAgain: 'NOCHMAL',
    customizeChef: 'KOCH ANPASSEN',
    reviveAd: '🎬 WEITER (+3 TELLER)',
    doubleScoreAd: '🎬 2X PUNKTE',
    adLoading: 'WERBUNG LÄDT...',
    adUnavailable: 'Werbung derzeit nicht verfügbar',
    reviveCallout: 'ZWEITE CHANCE! +3 TELLER!',
    doubleScoreCallout: '2X PUNKTEBONUS!',
    bestLabel: 'Bestwert',
  },
  ja: {
    walkTheRope: '綱渡りを始める',
    paintPlates: '🎨 お皿をデザイン',
    pausedTitle: '⏸ 一時停止',
    resumeRun: '▶ 再開',
    plateDesigner: '🎨 プレートデザイン',
    photoMode: '📷 フォトモード',
    restartRun: '↻ やり直す',
    titleScreen: '🏠 タイトルへ',
    tryAgain: 'もう一度',
    customizeChef: 'シェフをカスタマイズ',
    reviveAd: '🎬 広告を見て復活 (+3皿)',
    doubleScoreAd: '🎬 スコア2倍ボーナス',
    adLoading: '広告を読み込み中...',
    adUnavailable: '現在広告を利用できません',
    reviveCallout: '復活！ +3皿！',
    doubleScoreCallout: 'スコア2倍ボーナス獲得！',
    bestLabel: 'ベスト',
  },
  ko: {
    walkTheRope: '줄타기 시작',
    paintPlates: '🎨 접시 꾸미기',
    pausedTitle: '⏸ 일시정지',
    resumeRun: '▶ 계속하기',
    plateDesigner: '🎨 접시 디자이너',
    photoMode: '📷 포토 모드',
    restartRun: '↻ 다시 시작',
    titleScreen: '🏠 타이틀 화면',
    tryAgain: '다시 도전',
    customizeChef: '셰프 꾸미기',
    reviveAd: '🎬 광고 보고 부활 (+3 접시)',
    doubleScoreAd: '🎬 점수 2배 보너스',
    adLoading: '광고 불러오는 중...',
    adUnavailable: '지금은 광고를 재생할 수 없습니다',
    reviveCallout: '부활 성공! +3 접시!',
    doubleScoreCallout: '점수 2배 보너스 적용!',
    bestLabel: '최고 기록',
  },
  zh: {
    walkTheRope: '走上高空钢丝',
    paintPlates: '🎨 彩绘餐盘',
    pausedTitle: '⏸ 已暂停',
    resumeRun: '▶ 继续游戏',
    plateDesigner: '🎨 餐盘工坊',
    photoMode: '📷 拍照模式',
    restartRun: '↻ 重新开始',
    titleScreen: '🏠 返回主菜单',
    tryAgain: '再来一局',
    customizeChef: '装扮大厨',
    reviveAd: '🎬 看广告复活 (+3 餐盘)',
    doubleScoreAd: '🎬 观看广告得分翻倍',
    adLoading: '正在加载广告...',
    adUnavailable: '暂时无法播放广告',
    reviveCallout: '复活成功！+3 餐盘！',
    doubleScoreCallout: '双倍得分已生效！',
    bestLabel: '最佳',
  },
  it: {
    walkTheRope: 'CAMMINA SUL FILO',
    paintPlates: '🎨 DIPINGI PIATTI',
    pausedTitle: '⏸ PAUSA',
    resumeRun: '▶ RIPRENDI',
    restartRun: '↻ RICOMINCIA',
    titleScreen: '🏠 SCHERMATA INIZIALE',
    tryAgain: 'RIPROVA',
    customizeChef: 'PERSONALIZZA CHEF',
    reviveAd: '🎬 RIVIVI (+3 PIATTI)',
    doubleScoreAd: '🎬 BONUS 2X PUNTI',
    bestLabel: 'Migliore',
  },
  id: {
    walkTheRope: 'JALAN DI TALI',
    pausedTitle: '⏸ JEDA',
    resumeRun: '▶ LANJUTKAN',
    restartRun: '↻ ULANGI',
    titleScreen: '🏠 LAYAR UTAMA',
    tryAgain: 'COBA LAGI',
    reviveAd: '🎬 BANGKIT (+3 PIRING)',
    doubleScoreAd: '🎬 BONUS SKOR 2X',
    bestLabel: 'Terbaik',
  },
  hi: {
    walkTheRope: 'रस्सी पर चलें',
    pausedTitle: '⏸ रुका हुआ',
    resumeRun: '▶ फिर से शुरू करें',
    restartRun: '↻ दोबारा शुरू करें',
    titleScreen: '🏠 मुख्य स्क्रीन',
    tryAgain: 'फिर कोशिश करें',
    reviveAd: '🎬 विज्ञापन देखें और जारी रखें (+3 प्लेट)',
    doubleScoreAd: '🎬 2X स्कोर बोनस',
    bestLabel: 'सर्वश्रेष्ठ',
  },
};

let activeLocaleTag = 'en';
let activeStrings: UiStrings = { ...EN_STRINGS };

export function setActiveLocale(bcp47Tag: string): void {
  const cleaned = bcp47Tag && bcp47Tag.trim().length > 0 ? bcp47Tag.trim() : 'en';
  activeLocaleTag = cleaned;
  try {
    document.documentElement.lang = cleaned;
  } catch {
    // Ignore DOM restrictions
  }
  const baseLang = cleaned.split(/[-_]/)[0].toLowerCase();
  const overrides = LOCALE_OVERRIDES[cleaned.toLowerCase()] ?? LOCALE_OVERRIDES[baseLang] ?? {};
  activeStrings = { ...EN_STRINGS, ...overrides };
}

export function getActiveLocale(): string {
  return activeLocaleTag;
}

export function getUiStrings(): UiStrings {
  return activeStrings;
}

export function formatLocaleInt(value: number): string {
  const n = Math.floor(value);
  try {
    return new Intl.NumberFormat(activeLocaleTag).format(n);
  } catch {
    return String(n);
  }
}
