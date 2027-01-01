// ══════════════════════════════════════════════════════════════
// Noor Prayer Times – Client-side Application
// FULLY DATABASE-DRIVEN – No fake/mock/generated data
// ══════════════════════════════════════════════════════════════

(function () {
  'use strict';

  const TZ = 'Europe/Moscow';
  const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const STORAGE_PREFS = 'noor-notification-preferences';
  const STORAGE_LANG = 'NEXT_LOCALE';
  const STORAGE_QUEUE = 'noor-notification-queue';
  const STORAGE_FIRED = 'noor-notification-fired';
  const STORAGE_DATA = 'noor-data-cache-v1';
  const NOTIFICATION_GRACE_MS = 2 * 60 * 1000;

  // ── i18n ──
  const translations = {
    en: {
      appName: 'Noor Prayer Times', city: 'Nizhny Novgorod', timezoneLabel: 'Moscow Time',
      prayerTimes: 'Prayer Times', fullMonth: 'Full month', explore: 'Explore', all: 'All',
      quran: 'Quran', quranSub: 'Mushaf pages', adhkar: 'Adhkar', adhkarSub: '9 sets',
      duas: 'Duas', duasSub: 'Rizq, ease, distress', more: 'More',
      adhkarSub2: 'Morning, evening & more', resumeHint: 'pick up where you stopped',
      reset: 'Reset', allAdhkar: 'All adhkar', setsWord: 'sets', daily: 'DAILY',
      adhkarMorning: 'Morning', adhkarEvening: 'Evening', adhkarIstighfar: 'Istighfar',
      adhkarAfterPrayer: 'After prayer', adhkarSleep: 'Before sleep', adhkarWaking: 'Waking up',
      adhkarAnxiety: 'Anxiety & grief', adhkarTravel: 'Travel', adhkarSalawat: 'Salawat on the Prophet',
      adhkarWord: 'adhkar', adhkarOne: 'Adhkar', doneWord: 'done', notStarted: 'Not started', recite: 'Recite',
      tapToCount: 'Tap to count', startOver: 'Start over', continueWord: 'Continue',
      prayerSection: 'Prayer', contentSection: 'Content', appSection: 'App',
      scheduleSub: 'From the mosque sheet', notifSub: 'Vibration and reminders',
      adminSub: 'Prayer sheet & data', ramadanMode: 'Ramadan mode', ramadanModeSub: 'Automatic, in season',
      language: 'Language', ramadan: 'Ramadan', ofRamadan: 'of Ramadan', iftar: 'Iftar', suhoor: 'Suhoor',
      duaAtIftar: 'Dua at iftar', fasted: 'Fasted', ofDay: 'of', dayWord: 'Day',
      quranSoon: 'The mushaf page is the next stage of the build.',
      duasSoon: 'Duas with their Arabic explanation arrive in the next stage.',
      home: 'Home', schedule: 'Schedule', alerts: 'Alerts', admin: 'Admin',
      currentPrayer: 'Current Prayer', nextPrayerIn: 'Next prayer in:', untilPrayer: 'Until',
      todaySchedule: "Today's Schedule", notifications: 'Notifications',
      adhanAudio: 'Adhan Audio', vibrateBefore: 'Vibrate Before', pushAlerts: 'Push Alerts',
      adhanPlay: 'Play adhan', adhanStop: 'Stop', adhanOpenOnly: 'The adhan plays only while this app is open on screen. When the app is closed or in the background the browser cannot play sound, so you will get a notification instead.',
      adhanCredit: 'Recording: Mahfoudou, CC BY-SA 4.0, via Wikimedia Commons', adhanFailed: 'Could not play the adhan.',
      inspiration: 'Inspiration', quote: '"Indeed, prayer has been decreed upon the believers a decree of specified times."',
      noData: 'Prayer times are not available for today yet.', today: 'Today', loading: 'Loading...',
      fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha',
      monthlySchedule: 'Monthly Schedule', date: 'Date', monthFallback: 'No prayer times for this month.',
      todayBadge: 'Today', notifTitle: 'Notification Settings',
      notifSubtitle: 'Manage your prayer reminders.',
      enableNotifTitle: 'Enable System Notifications', permDefault: 'Permission not requested yet',
      permGranted: 'Permission granted', permDenied: 'Permission blocked in browser settings',
      allowAccess: 'Allow Access', dailyPrayers: 'Daily Prayers', audioPreferences: 'Audio Preferences',
      globalAdhan: 'Global Adhan', volume: 'Volume', mute: 'Mute',
      heroEyebrow: 'Nizhny Novgorod', heroTitleStart: 'Find Peace in', heroTitleAccent: 'Every Moment',
      heroDescription: 'Accurate prayer times, gentle reminders, and monthly schedules designed for a focused, distraction-free spiritual environment.',
      cta: 'Get Started', featurePrecisionTitle: 'Precision Timing for Nizhny Novgorod',
      featurePrecisionBody: 'Calculated with meticulous accuracy for your exact location.',
      featureAdhanTitle: 'Serene Prayer Reminders', featureAdhanBody: 'Gentle, beautiful notifications that slide in to remind you.',
      featureSound: 'Sound Notifications', loadingDashboard: 'Loading your prayer dashboard...',
      continue: 'Continue', uploadSchedule: 'Upload Schedule',
      uploadSubtitle: 'Securely import monthly prayer times via CSV format.',
      adminAccessTitle: 'Admin Access', adminAccessBody: 'Enter the admin password to unlock uploads.',
      passwordLabel: 'Admin Password', unlockDashboard: 'Unlock Dashboard',
      logout: 'Log Out', dragDrop: 'Drag & Drop CSV File',
      uploadHint: 'or click to browse. Expected: date, fajr, dhuhr, asr, maghrib, isha, city',
      selectFile: 'Select File', uploadSuccessful: 'Upload Successful',
      waitingUpload: 'Waiting for upload...', manageData: 'Manage Data',
      manageHint: 'Remove existing months to prevent conflicts.', noMonths: 'No uploaded months found yet.',
      dataPreview: 'Data Preview', reminderBefore: 'Remind before prayer',
      prayerSoon: 'starts in {min} minutes', prayerNow: 'Prayer time has begun.',
      noDataShort: '--:--', tomorrowFajr: "Tomorrow's Fajr",
      dbNotConfigured: 'Database not configured. Please set up Supabase.',
      mushafSub: 'Mushaf · 604 pages', duasSub2: 'From the Quran and the Sunnah',
      searchSurah: 'Search surah', noSurahFound: 'No surah found.',
      quranLoadError: 'The Quran text could not be loaded right now. Try again in a moment.',
      quranPageError: 'This page could not be loaded right now.',
      duaLoadError: 'Could not load the duas.', duaNotFound: 'This dua was not found.',
      duaLoadOneError: 'Could not load this dua.',
      ayahsWord: 'ayahs', makkah: 'Makkah', madinah: 'Madinah',
      juzWord: 'Juz', pageWord: 'Page', previous: '‹ Previous', next: 'Next ›',
      developedBy: 'Developed by Ahmed Hussien',
      previewCsv: 'Preview CSV', confirmSave: 'Confirm & Save', cityLabel: 'City',
      rowErrors: 'Row-level Errors', ramadanOn: 'ON', ramadanAuto: 'AUTO',
      errorLoadingData: 'Error loading data',
      adminInvalidPassword: 'Invalid password', adminNetworkError: 'Network error',
      adminProcessing: 'Processing...', adminRowsSaved: 'Rows saved: {n}.',
      adminValidRows: 'Valid rows: {n} (preview).', adminZeroRows: '0 valid rows.',
      adminRowError: 'Row {row}: {msg}', deleteMonthConfirm: 'Delete all prayer times for {month}?',
      uploadFailed: 'Upload failed: {msg}', hourShort: 'h', minShort: 'm',
      ru: 'RU', en: 'EN',
    },
    ru: {
      appName: 'Noor Prayer Times', city: 'Нижний Новгород', timezoneLabel: 'Москва',
      prayerTimes: 'Время намаза', fullMonth: 'Весь месяц', explore: 'Разделы', all: 'Все',
      quran: 'Коран', quranSub: 'Страницы мусхафа', adhkar: 'Азкары', adhkarSub: '9 наборов',
      duas: 'Дуа', duasSub: 'Ризк и печаль', more: 'Ещё',
      adhkarSub2: 'Утро, вечер и другое', resumeHint: 'продолжите с места, где остановились',
      reset: 'Сброс', allAdhkar: 'Все азкары', setsWord: 'наборов', daily: 'ЕЖЕДНЕВНО',
      adhkarMorning: 'Утренние', adhkarEvening: 'Вечерние', adhkarIstighfar: 'Истигфар',
      adhkarAfterPrayer: 'После намаза', adhkarSleep: 'Перед сном', adhkarWaking: 'После пробуждения',
      adhkarAnxiety: 'Тревога и печаль', adhkarTravel: 'В пути', adhkarSalawat: 'Салават Пророку',
      adhkarWord: 'азкар', adhkarOne: 'Азкар', doneWord: 'готово', notStarted: 'Не начато', recite: 'Читать',
      tapToCount: 'Нажмите, чтобы считать', startOver: 'Заново', continueWord: 'Продолжить',
      prayerSection: 'Намаз', contentSection: 'Содержание', appSection: 'Приложение',
      scheduleSub: 'Из расписания мечети', notifSub: 'Вибрация и напоминания',
      adminSub: 'Расписание и данные', ramadanMode: 'Режим Рамадана', ramadanModeSub: 'Автоматически, в сезон',
      language: 'Язык', ramadan: 'Рамадан', ofRamadan: 'Рамадана', iftar: 'Ифтар', suhoor: 'Сухур',
      duaAtIftar: 'Дуа на ифтар', fasted: 'Прошло', ofDay: 'из', dayWord: 'День',
      quranSoon: 'Страница мусхафа — следующий этап работы.',
      duasSoon: 'Дуа с объяснением на арабском появятся на следующем этапе.',
      home: 'Главная', schedule: 'Расписание', alerts: 'Уведомления', admin: 'Админ',
      currentPrayer: 'Текущий намаз', nextPrayerIn: 'Следующий намаз через:', untilPrayer: 'До',
      todaySchedule: 'Расписание на сегодня', notifications: 'Уведомления',
      adhanAudio: 'Звук азана', vibrateBefore: 'Вибрация заранее', pushAlerts: 'Push-уведомления',
      adhanPlay: 'Прослушать азан', adhanStop: 'Остановить', adhanOpenOnly: 'Азан звучит только пока приложение открыто на экране. Если приложение закрыто или свёрнуто, браузер не может воспроизвести звук — вместо него придёт уведомление.',
      adhanCredit: 'Запись: Mahfoudou, CC BY-SA 4.0, Wikimedia Commons', adhanFailed: 'Не удалось воспроизвести азан.',
      inspiration: 'Напоминание', quote: '"Воистину, намаз предписан верующим в определенное время."',
      noData: 'На сегодня время намазов пока не загружено.', today: 'Сегодня', loading: 'Загрузка...',
      fajr: 'Фаджр', dhuhr: 'Зухр', asr: 'Аср', maghrib: 'Магриб', isha: 'Иша',
      monthlySchedule: 'Месячное расписание', date: 'Дата', monthFallback: 'Для этого месяца данных нет.',
      todayBadge: 'Сегодня', notifTitle: 'Настройки уведомлений',
      notifSubtitle: 'Управляйте напоминаниями о намазе.',
      enableNotifTitle: 'Включить системные уведомления', permDefault: 'Разрешение ещё не запрашивалось',
      permGranted: 'Разрешение получено', permDenied: 'Разрешение заблокировано',
      allowAccess: 'Разрешить', dailyPrayers: 'Ежедневные намазы', audioPreferences: 'Настройки звука',
      globalAdhan: 'Общий азан', volume: 'Громкость', mute: 'Без звука',
      heroEyebrow: 'Нижний Новгород', heroTitleStart: 'Обретайте спокойствие', heroTitleAccent: 'в каждый момент',
      heroDescription: 'Точные времена намаза, мягкие напоминания и ежемесячные расписания.',
      cta: 'Начать', featurePrecisionTitle: 'Точное расписание для Нижнего Новгорода',
      featurePrecisionBody: 'Время рассчитывается с высокой точностью именно для вашего города.',
      featureAdhanTitle: 'Спокойные напоминания', featureAdhanBody: 'Мягкие уведомления напоминают о намазе.',
      featureSound: 'Звуковые уведомления', loadingDashboard: 'Загрузка...',
      continue: 'Продолжить', uploadSchedule: 'Загрузка расписания',
      uploadSubtitle: 'Безопасно импортируйте расписание в формате CSV.',
      adminAccessTitle: 'Доступ администратора', adminAccessBody: 'Введите пароль для управления данными.',
      passwordLabel: 'Пароль администратора', unlockDashboard: 'Открыть панель',
      logout: 'Выйти', dragDrop: 'Перетащите CSV-файл',
      uploadHint: 'или нажмите для выбора. Формат: date, fajr, dhuhr, asr, maghrib, isha, city',
      selectFile: 'Выбрать файл', uploadSuccessful: 'Загрузка выполнена',
      waitingUpload: 'Ожидание загрузки...', manageData: 'Управление данными',
      manageHint: 'Удалите месяцы перед новой загрузкой.', noMonths: 'Загруженных месяцев нет.',
      dataPreview: 'Предпросмотр', reminderBefore: 'Напомнить до намаза',
      prayerSoon: 'через {min} минут', prayerNow: 'Время намаза наступило.',
      noDataShort: '--:--', tomorrowFajr: 'Фаджр завтра',
      dbNotConfigured: 'База данных не настроена. Настройте Supabase.',
      mushafSub: 'Мусхаф · 604 страницы', duasSub2: 'Из Корана и Сунны',
      searchSurah: 'Поиск суры', noSurahFound: 'Сура не найдена.',
      quranLoadError: 'Не удалось загрузить текст Корана. Попробуйте ещё раз через минуту.',
      quranPageError: 'Не удалось загрузить эту страницу.',
      duaLoadError: 'Не удалось загрузить дуа.', duaNotFound: 'Дуа не найдена.',
      duaLoadOneError: 'Не удалось загрузить эту дуа.',
      ayahsWord: 'аятов', makkah: 'Мекканская', madinah: 'Мединская',
      juzWord: 'Джуз', pageWord: 'Страница', previous: '‹ Назад', next: 'Вперёд ›',
      developedBy: 'Разработка: Ahmed Hussien',
      previewCsv: 'Проверить CSV', confirmSave: 'Подтвердить и сохранить', cityLabel: 'Город',
      rowErrors: 'Ошибки в строках', ramadanOn: 'ВКЛ', ramadanAuto: 'АВТО',
      errorLoadingData: 'Ошибка загрузки данных',
      adminInvalidPassword: 'Неверный пароль', adminNetworkError: 'Ошибка сети',
      adminProcessing: 'Обработка...', adminRowsSaved: 'Сохранено строк: {n}.',
      adminValidRows: 'Корректных строк: {n} (предпросмотр).', adminZeroRows: '0 корректных строк.',
      adminRowError: 'Строка {row}: {msg}', deleteMonthConfirm: 'Удалить все времена намаза за {month}?',
      uploadFailed: 'Ошибка загрузки: {msg}', hourShort: 'ч', minShort: 'мин',
      ru: 'RU', en: 'EN',
    }
  };

  // ══════════════════════════════════════════════════════════════
  // CENTRALIZED PRAYER STATE – Single source of truth
  // ══════════════════════════════════════════════════════════════
  const PrayerState = {
    todayData: null,       // Database row for today (or null)
    tomorrowData: null,    // Database row for tomorrow (or null)
    dataVersion: 0,        // Server-side version tracker
    lastFetchDate: '',     // Track date for rollover detection
    rolloverInFlight: false,
    loading: false,        // A server fetch is in flight (first paint shows a loading state)
    resolved: false,       // The server has answered for today (even if the answer was "no row")
  };

  // ── Client State ──
  let currentLocale = localStorage.getItem(STORAGE_LANG) || 'ru';
  let currentScheduleMonth = '';
  let notifTimers = {};
  let audioUnlocked = false;
  let adhanAudio = null;          // single player instance for the adhan
  let adhanPlaying = false;

  // Browsers block audio until the user interacts with the page. Unlock once, on the
  // first gesture, so a prayer-time adhan later in the session is allowed to start.
  function unlockAudioOnce() {
    audioUnlocked = true;
    window.removeEventListener('pointerdown', unlockAudioOnce);
    window.removeEventListener('keydown', unlockAudioOnce);
    window.removeEventListener('touchstart', unlockAudioOnce);
  }
  window.addEventListener('pointerdown', unlockAudioOnce, { passive: true });
  window.addEventListener('keydown', unlockAudioOnce);
  window.addEventListener('touchstart', unlockAudioOnce, { passive: true });
  let versionPollInterval = null;

  // ── Preferences ──
  function getPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_PREFS);
      if (raw) return { ...defaultPrefs(), ...JSON.parse(raw) };
    } catch { }
    return defaultPrefs();
  }
  function defaultPrefs() {
    return {
      prayers: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
      audio: { enabled: true, muted: false, volume: 0.8, vibrate: false, notifyBeforeMinutes: 15 }
    };
  }
  function savePrefs(p) { localStorage.setItem(STORAGE_PREFS, JSON.stringify(p)); }

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  }

  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { }
  }

  function pruneFiredNotifications() {
    const fired = readJson(STORAGE_FIRED, {});
    const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
    Object.keys(fired).forEach(key => {
      if (!fired[key] || fired[key] < cutoff) delete fired[key];
    });
    writeJson(STORAGE_FIRED, fired);
    return fired;
  }

  function hasNotificationFired(tag) {
    return Boolean(pruneFiredNotifications()[tag]);
  }

  function markNotificationFired(tag) {
    const fired = pruneFiredNotifications();
    fired[tag] = Date.now();
    writeJson(STORAGE_FIRED, fired);
  }

  // ── Moscow time helpers ──
  function getMoscowNow() {
    const f = new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    });
    const p = {};
    f.formatToParts(new Date()).filter(x => x.type !== 'literal').forEach(x => p[x.type] = x.value);
    return {
      date: `${p.year}-${p.month}-${p.day}`,
      time: `${p.hour}:${p.minute}:${p.second}`,
      hour: parseInt(p.hour), minute: parseInt(p.minute), second: parseInt(p.second)
    };
  }

  function getPrayerDateTime(date, time) {
    if (!date || !time) return null;
    const t = time.length === 5 ? time + ':00' : time;
    return new Date(`${date}T${t}+03:00`);
  }

  // ══════════════════════════════════════════════════════════════
  // CENTRALIZED PRAYER LOGIC – Always uses database data only
  // ══════════════════════════════════════════════════════════════

  /**
   * Determines current and next prayer based on DB data.
   * Prayer order: Fajr → Dhuhr → Asr → Maghrib → Isha → next day Fajr
   * Returns { current, next, nextTime, countdownSeconds, isNextDay }
   */
  function computePrayerStatus() {
    const now = new Date();
    const todayRow = PrayerState.todayData;
    const tomorrowRow = PrayerState.tomorrowData;

    // No data at all
    if (!todayRow) {
      return { current: null, next: null, nextTime: null, countdownSeconds: 0, isNextDay: false, hasData: false };
    }

    // Build today's prayer moments
    const todayMoments = PRAYERS.map(p => ({
      prayer: p,
      dt: getPrayerDateTime(todayRow.date, todayRow[p])
    })).filter(m => m.dt !== null);

    // Find current prayer and next prayer
    let current = null;
    let next = null;
    let nextDt = null;

    // Check if we're before the first prayer
    if (todayMoments.length > 0 && now < todayMoments[0].dt) {
      // Before Fajr – no current prayer, next is Fajr
      current = null;
      next = todayMoments[0].prayer;
      nextDt = todayMoments[0].dt;
      const secs = Math.max(0, Math.floor((nextDt - now) / 1000));
      return { current, next, nextTime: nextDt, countdownSeconds: secs, isNextDay: false, hasData: true };
    }

    // Find which prayer period we're in
    for (let i = 0; i < todayMoments.length; i++) {
      const thisMoment = todayMoments[i];
      const nextMoment = todayMoments[i + 1];

      if (now >= thisMoment.dt) {
        if (!nextMoment || now < nextMoment.dt) {
          current = thisMoment.prayer;
          if (nextMoment) {
            next = nextMoment.prayer;
            nextDt = nextMoment.dt;
          }
          break;
        }
      }
    }

    // If we have a next prayer today
    if (next && nextDt) {
      const secs = Math.max(0, Math.floor((nextDt - now) / 1000));
      return { current, next, nextTime: nextDt, countdownSeconds: secs, isNextDay: false, hasData: true };
    }

    // After Isha – check tomorrow's Fajr
    if (current === 'isha' && tomorrowRow) {
      const tomorrowFajrDt = getPrayerDateTime(tomorrowRow.date, tomorrowRow.fajr);
      if (tomorrowFajrDt) {
        const secs = Math.max(0, Math.floor((tomorrowFajrDt - now) / 1000));
        return { current: 'isha', next: 'fajr', nextTime: tomorrowFajrDt, countdownSeconds: secs, isNextDay: true, hasData: true };
      }
    }

    // After Isha, no tomorrow data
    if (current === 'isha') {
      return { current: 'isha', next: null, nextTime: null, countdownSeconds: 0, isNextDay: false, hasData: true };
    }

    // Fallback – shouldn't reach here normally
    return { current, next, nextTime: nextDt, countdownSeconds: 0, isNextDay: false, hasData: true };
  }

  function formatCountdown(s) {
    if (s <= 0) return '--:--:--';
    const h = String(Math.floor(s / 3600)).padStart(2, '0');
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const sec = String(s % 60).padStart(2, '0');
    return `${h}:${m}:${sec}`;
  }

  function formatTime(time) {
    if (!time) return '--:--';
    const [h, m] = time.split(':');
    return `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
  }

  // ── i18n apply ──
  function t(key) { return translations[currentLocale]?.[key] || translations.en[key] || key; }
  // Russian needs three forms: 1 азкар, 2 азкара, 5 азкаров.
  function plural(n, forms) {
    const num = Math.abs(Number(n) || 0);
    if (currentLocale !== 'ru') return forms[0];
    const mod10 = num % 10, mod100 = num % 100;
    if (mod10 === 1 && mod100 !== 11) return forms[1];
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[2];
    return forms[3];
  }
  function adhkarCount(n) { return `${n} ${plural(n, ['adhkar', 'азкар', 'азкара', 'азкаров'])}`; }
  function ayahCount(n) { return `${n} ${plural(n, ['ayahs', 'аят', 'аята', 'аятов'])}`; }

  function tf(key, vars) {
    let out = t(key);
    Object.keys(vars || {}).forEach(k => { out = out.split('{' + k + '}').join(String(vars[k])); });
    return out;
  }

  function applyI18n() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (translations[currentLocale]?.[key]) el.textContent = translations[currentLocale][key];
      else if (translations.en[key]) el.textContent = translations.en[key];
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      const val = translations[currentLocale]?.[key] || translations.en[key];
      if (val) el.setAttribute('placeholder', val);
    });
    document.documentElement.lang = currentLocale;
    localizeQuran();
  }

  // Quran: surah-row meta and page header follow the interface language
  function localizeQuran() {
    document.querySelectorAll('[data-ayahs]').forEach(el => {
      const parts = [];
      const tr = currentLocale === 'ru'
        ? (el.getAttribute('data-translation-ru') || el.getAttribute('data-translation'))
        : el.getAttribute('data-translation');
      const n = el.getAttribute('data-ayahs');
      const place = el.getAttribute('data-place');
      if (tr) parts.push(tr);
      if (n) parts.push(ayahCount(n));
      if (place) parts.push(t(place));
      if (parts.length) el.textContent = parts.join(' · ');
    });
    document.querySelectorAll('[data-quran-page]').forEach(el => {
      const juz = el.getAttribute('data-juz');
      const page = el.getAttribute('data-quran-page');
      el.textContent = (juz ? `${t('juzWord')} ${juz} · ` : '') + `${t('pageWord')} ${page} / 604`;
    });
  }

  function renderLangSwitcher() {
    document.querySelectorAll('#lang-switcher').forEach(container => {
      container.innerHTML = ['ru', 'en'].map(l =>
        `<button type="button" onclick="window.NoorApp.setLocale('${l}')" class="px-4 py-1 rounded-full text-[14px] font-medium transition-colors ${currentLocale === l ? 'on bg-primary/20 text-primary' : 'text-[#bdc9c2] hover:text-primary'}">${l.toUpperCase()}</button>`
      ).join('');
    });
  }

  // ══════════════════════════════════════════════════════════════
  // DATABASE FETCH – All data comes from Supabase via API
  // ══════════════════════════════════════════════════════════════

  // Cache-busting query param ensures we never get an intermediary CDN cached
  // response. The Service Worker also forwards API requests with cache:'no-store'
  // and the backend sets Cache-Control: no-store, so a CSV upload is reflected
  // for every client on the very next poll.
  // ── Offline-first data cache ──
  // The last successful server data is kept in localStorage so a cold open can
  // paint the real times immediately; the network then revalidates in the
  // background and quietly swaps in fresher rows.
  function dataCache() { return readJson(STORAGE_DATA, {}) || {}; }

  function cacheToday(today) {
    const c = dataCache();
    c.today = today || null;
    c.todayAt = Date.now();
    if (PrayerState.dataVersion) c.version = PrayerState.dataVersion;
    writeJson(STORAGE_DATA, c);
  }

  function cacheTomorrow(tomorrow) {
    const c = dataCache();
    c.tomorrow = tomorrow || null;
    c.tomorrowAt = Date.now();
    if (PrayerState.dataVersion) c.version = PrayerState.dataVersion;
    writeJson(STORAGE_DATA, c);
  }

  function cacheMonth(month, rows) {
    const c = dataCache();
    c.month = { key: month, rows: rows || [], at: Date.now() };
    writeJson(STORAGE_DATA, c);
  }

  function cachedMonth(month) {
    const c = dataCache();
    return c.month && c.month.key === month ? (c.month.rows || []) : null;
  }

  function dayAfter(date) {
    const d = new Date(date + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  }

  /** Load cached rows into state without touching the network. */
  function hydrateFromCache() {
    const c = dataCache();
    const today = getMoscowNow().date;
    const tomorrow = dayAfter(today);
    const rows = cachedMonth(today.slice(0, 7)) || [];
    const rowFor = (d) => rows.find(r => r.date === d) || null;

    const todayRow = (c.today && c.today.date === today) ? c.today : rowFor(today);
    const tomorrowRow = (c.tomorrow && c.tomorrow.date === tomorrow) ? c.tomorrow : rowFor(tomorrow);
    if (todayRow) { PrayerState.todayData = todayRow; PrayerState.resolved = true; }
    if (tomorrowRow) PrayerState.tomorrowData = tomorrowRow;
    if (c.version) PrayerState.dataVersion = c.version;
    return !!(todayRow || tomorrowRow);
  }

  function apiUrl(path) {
    const sep = path.includes('?') ? '&' : '?';
    return path + sep + '_=' + Date.now();
  }

  async function fetchToday() {
    try {
      const res = await fetch(apiUrl('/api/prayer-times/today'), { cache: 'no-store', credentials: 'same-origin' });
      const json = await res.json();
      if (json.success) {
        PrayerState.todayData = json.data.today || null;
        if (json.data.version) PrayerState.dataVersion = json.data.version;
        cacheToday(PrayerState.todayData);
        return true;
      }
    } catch { }
    return false;
  }

  async function fetchTomorrow() {
    try {
      const res = await fetch(apiUrl('/api/prayer-times/tomorrow'), { cache: 'no-store', credentials: 'same-origin' });
      const json = await res.json();
      if (json.success) {
        PrayerState.tomorrowData = json.data.tomorrow || null;
        if (json.data.version) PrayerState.dataVersion = json.data.version;
        cacheTomorrow(PrayerState.tomorrowData);
        return true;
      }
    } catch { }
    return false;
  }

  /** Fetch all prayer data and refresh UI */
  let dataRetryTimer = null;
  let dataRetryCount = 0;

  // A failed request is not an answer: keep the loading placeholders and try
  // again instead of telling the reader the times do not exist.
  function scheduleDataRetry() {
    if (PrayerState.resolved || dataRetryTimer) return;
    const delay = dataRetryCount < 3 ? [3000, 8000, 20000][dataRetryCount] : 60000;
    dataRetryCount++;
    dataRetryTimer = setTimeout(() => { dataRetryTimer = null; refreshAllData(); }, delay);
  }

  async function refreshAllData() {
    PrayerState.loading = true;
    try {
      const [todayOk] = await Promise.all([fetchToday(), fetchTomorrow()]);
      if (todayOk) { PrayerState.resolved = true; dataRetryCount = 0; }
    } finally {
      PrayerState.loading = false;
    }
    renderPrayerList();
    scheduleNotifications();
    // Update landing page preview if on that page
    updateLandingPreview();
    if (!PrayerState.resolved) scheduleDataRetry();
  }

  // ══════════════════════════════════════════════════════════════
  // VERSION-BASED POLLING – Detects admin uploads/deletes instantly
  // ══════════════════════════════════════════════════════════════

  async function checkDataVersion() {
    try {
      const res = await fetch(apiUrl('/api/data-version'), { cache: 'no-store', credentials: 'same-origin' });
      const json = await res.json();
      if (json.success && json.data.version !== PrayerState.dataVersion) {
        // Server data has changed – refresh everything.
        PrayerState.dataVersion = json.data.version;
        // Tell the SW to drop any cached /api/ responses (defence-in-depth).
        try { navigator.serviceWorker?.controller?.postMessage({ type: 'NOOR_CACHE_BUST' }); } catch { }
        await refreshAllData();
      }
    } catch { }
  }

  function startVersionPolling() {
    if (versionPollInterval) clearInterval(versionPollInterval);
    // Poll every 10 seconds for data changes. This is the heartbeat that
    // propagates an admin CSV upload to every connected client.
    versionPollInterval = setInterval(checkDataVersion, 10000);
  }

  // ══════════════════════════════════════════════════════════════
  // MIDNIGHT ROLLOVER – Centralized date-change handling
  // ══════════════════════════════════════════════════════════════

  async function handleMidnightRollover(newDate) {
    if (PrayerState.rolloverInFlight) return;
    PrayerState.rolloverInFlight = true;
    try {
      // If we pre-fetched tomorrow and it matches the new date, promote it
      if (PrayerState.tomorrowData?.date === newDate) {
        PrayerState.todayData = PrayerState.tomorrowData;
        PrayerState.tomorrowData = null;
      } else {
        // Fetch fresh from database
        await fetchToday();
      }
      // Always fetch new tomorrow
      await fetchTomorrow();

      // Re-render and reschedule
      renderPrayerList();
      scheduleNotifications();
      // Clear stale notification fired records
      pruneFiredNotifications();
    } finally {
      PrayerState.rolloverInFlight = false;
    }
  }

  // ══════════════════════════════════════════════════════════════
  // HOME PAGE – Live clock, prayer status, countdown
  // ══════════════════════════════════════════════════════════════

  function tickHome() {
    const moscow = getMoscowNow();

    // Live clock
    const clockEl = document.getElementById('live-clock');
    if (clockEl) clockEl.textContent = moscow.time.slice(0, 5);

    // Live date
    const dateEl = document.getElementById('live-date');
    if (dateEl) {
      const d = new Date(`${moscow.date}T12:00:00+03:00`);
      const opts = { weekday: 'short', month: 'short', day: 'numeric', timeZone: TZ };
      const locale = currentLocale === 'ru' ? 'ru-RU' : 'en-US';
      dateEl.textContent = d.toLocaleDateString(locale, opts);
    }

    // Midnight rollover – check if date changed
    if (PrayerState.lastFetchDate && moscow.date !== PrayerState.lastFetchDate) {
      handleMidnightRollover(moscow.date);
    }
    PrayerState.lastFetchDate = moscow.date;

    // Compute prayer status from centralized DB state
    const status = computePrayerStatus();
    updatePrayerUI(status);

    // Ramadan hero (no-op when the page has no Ramadan hero)
    updateRamadan();
  }

  function updatePrayerUI(status) {
    const cp = document.getElementById('current-prayer');
    const cd = document.getElementById('countdown');
    const nl = document.getElementById('next-prayer-label');

    if (!status.hasData) {
      // Still fetching on a cold open: keep the loading state rather than
      // flashing "not available" before the answer arrives.
      if (PrayerState.loading || !PrayerState.resolved) {
        if (cp) cp.textContent = t('loading');
        if (cd) cd.textContent = '--:--:--';
        if (nl) nl.textContent = '';
        return;
      }
      // The server answered and has no row for today – show the empty state
      if (cp) cp.textContent = t('noData');
      if (cd) cd.textContent = '--:--:--';
      if (nl) nl.textContent = '';
      return;
    }

    const focusPrayer = status.current || status.next;
    if (cp) cp.textContent = focusPrayer ? t(focusPrayer) : t('noData');
    if (cd) cd.textContent = formatCountdown(status.countdownSeconds);
    if (nl) {
      if (status.next) {
        const prefix = status.isNextDay ? t('tomorrowFajr') : `${t('untilPrayer')} ${t(status.next)}`;
        nl.textContent = prefix;
      } else if (status.current) {
        nl.textContent = t('today');
      } else {
        nl.textContent = '';
      }
    }

    // Update prayer list highlights (v2 rows)
    if (PrayerState.todayData) {
      PRAYERS.forEach(p => {
        const row = document.getElementById(`prayer-row-${p}`);
        if (!row) return;
        row.classList.toggle('now', p === focusPrayer);
      });
    }
  }

  // First visit, nothing cached yet: keep the layout and show the times as a
  // loading state instead of the "not available" message while the fetch runs.
  function renderPrayerListLoading() {
    const container = document.getElementById('prayer-list');
    if (container) {
      container.innerHTML = PRAYERS.map(p =>
        `<div id="prayer-row-${p}" class="v2-prow"><span class="pn">${t(p)}</span><span class="pt">--:--</span></div>`
      ).join('');
    }
    const cp = document.getElementById('current-prayer');
    if (cp) cp.textContent = t('loading');
    const cd = document.getElementById('countdown');
    if (cd) cd.textContent = '--:--:--';
  }

  function renderPrayerList() {
    const container = document.getElementById('prayer-list');
    if (!container) return;

    if (!PrayerState.todayData) {
      if (PrayerState.loading || !PrayerState.resolved) { renderPrayerListLoading(); return; }
      container.innerHTML = `<div class="v2-empty" data-i18n="noData">${t('noData')}</div>`;
      return;
    }

    const ramadan = !!document.getElementById('ramadan-iftar');
    const status = computePrayerStatus();
    const focus = status.current || status.next;

    container.innerHTML = PRAYERS.map(p => {
      let tag = '';
      if (ramadan && p === 'fajr') tag = `<span class="v2-tag">${t('suhoor')}</span>`;
      if (ramadan && p === 'maghrib') tag = `<span class="v2-tag">${t('iftar')}</span>`;
      const now = p === focus ? ' now' : '';
      return `<div id="prayer-row-${p}" class="v2-prow${now}">
        <span class="pn">${t(p)}${tag}</span>
        <span class="pt">${formatTime(PrayerState.todayData[p])}</span>
      </div>`;
    }).join('');
  }

  // ── Landing page – show DB times in preview panel ──
  function updateLandingPreview() {
    const container = document.getElementById('landing-preview-times');
    if (!container) return;

    const row = PrayerState.todayData;
    const previewPrayers = ['fajr', 'dhuhr', 'asr'];
    container.innerHTML = previewPrayers.map((p, i) => {
      const time = row ? formatTime(row[p]) : '--:--';
      const isMiddle = i === 1;
      if (isMiddle) {
        return `<div class="flex justify-between items-center p-2 rounded bg-primary/20 border border-primary/30 shadow-[0_0_15px_rgba(126,215,183,0.1)]"><span class="text-primary font-bold" data-i18n="${p}">${t(p)}</span><span class="text-primary font-bold">${time}</span></div>`;
      }
      return `<div class="flex justify-between items-center p-2 rounded bg-surface/50"><span class="text-[#bdc9c2] text-sm" data-i18n="${p}">${t(p)}</span><span class="font-medium">${time}</span></div>`;
    }).join('');
  }

  // ── Schedule page ──
  async function loadSchedule(month) {
    currentScheduleMonth = month;
    const label = document.getElementById('month-label');
    if (label) {
      const [y, m] = month.split('-').map(Number);
      const d = new Date(Date.UTC(y, m - 1, 1));
      const monthLabel = d.toLocaleDateString(currentLocale === 'ru' ? 'ru-RU' : 'en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      label.textContent = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);
    }

    const body = document.getElementById('schedule-body');
    if (!body) return;

    // Paint the cached month straight away, then revalidate in the background.
    const cachedRows = cachedMonth(month);
    if (cachedRows && cachedRows.length) renderScheduleRows(body, cachedRows);
    else body.innerHTML = `<tr><td colspan="6" class="py-8 px-6 text-[#bdc9c2]">${t('loading')}</td></tr>`;

    try {
      const res = await fetch(apiUrl(`/api/prayer-times/monthly?month=${month}`), { cache: 'no-store', credentials: 'same-origin' });
      const json = await res.json();
      const rows = json.data?.rows || [];
      cacheMonth(month, rows);
      if (currentScheduleMonth !== month) return;
      renderScheduleRows(body, rows);
    } catch {
      if (!(cachedRows && cachedRows.length)) {
        body.innerHTML = `<tr><td colspan="6" class="py-8 px-6 text-[#ffb4ab]">${t('errorLoadingData')}</td></tr>`;
      }
    }
  }

  function renderScheduleRows(body, rows) {
    const today = getMoscowNow().date;

    if (rows.length === 0) {
      body.innerHTML = `<tr><td colspan="6" class="py-8 px-6 text-[#bdc9c2]">${t('monthFallback')}</td></tr>`;
      return;
    }

    body.innerHTML = rows.map(row => {
        const isToday = row.date === today;
        const dateLabel = new Date(`${row.date}T00:00:00Z`).toLocaleDateString(currentLocale === 'ru' ? 'ru-RU' : 'en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' });
        return `<tr class="${isToday ? 'relative z-10 bg-primary/10 border-y border-primary/40 shadow-[inset_0_0_20px_rgba(126,215,183,0.15)]' : 'hover:bg-white/[0.02] transition-colors duration-200'}">
          <td class="${isToday ? 'py-4 px-6 text-[20px] leading-7 font-semibold text-primary flex items-center gap-2' : 'py-4 px-6 text-[#bdc9c2]'}">${dateLabel}${isToday ? ` <span class="text-xs text-[#e9c176]">${t('todayBadge')}</span>` : ''}</td>
          ${PRAYERS.map(p => `<td class="${isToday ? 'py-4 px-6 text-[20px] leading-7 font-semibold text-primary' : 'py-4 px-6'}">${formatTime(row[p])}</td>`).join('')}
        </tr>`;
      }).join('');
  }

  function shiftMonth(month, delta) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  }

  // ── Notifications page ──
  function renderNotifPage() {
    const prefs = getPrefs();

    // Permission status
    const status = document.getElementById('permission-status');
    if (status && 'Notification' in window) {
      const perm = Notification.permission;
      status.textContent = perm === 'granted' ? t('permGranted') : perm === 'denied' ? t('permDenied') : t('permDefault');
    }

    // Prayer list
    const list = document.getElementById('notif-prayer-list');
    if (list) {
      list.innerHTML = PRAYERS.map(p => {
        const checked = prefs.prayers[p];
        const timeStr = PrayerState.todayData ? formatTime(PrayerState.todayData[p]) : '--:--';
        return `<div class="glass-panel rounded-xl p-3 flex items-center justify-between mb-3 group transition-colors hover:bg-surface/10">
          <div class="flex items-center gap-6">
            <div class="w-12 h-12 rounded-lg flex items-center justify-center" style="background:#323536"><span class="material-symbols-outlined text-[#bdc9c2]">notifications</span></div>
            <div><div class="text-[20px] leading-7 font-semibold">${t(p)}</div><div class="text-[#bdc9c2] text-[14px] font-medium">${timeStr}</div></div>
          </div>
          <label class="noor-switch-label">
            <input type="checkbox" ${checked ? 'checked' : ''} class="sr-only peer" onchange="window.NoorApp.togglePrayerNotif('${p}', this.checked)">
            <span class="noor-switch ${checked ? 'is-on' : ''}"><span></span></span>
          </label>
        </div>`;
      }).join('');
    }

    // Adhan block: one player, honours volume and mute, and says plainly when it can play.
    const grid = list ? list.closest('.grid') : null;
    if (grid && !document.getElementById('adhan-block')) {
      const card = document.createElement('div');
      card.id = 'adhan-block';
      card.className = 'lg:col-span-12 flex flex-col gap-3';
      card.innerHTML = `
        <h3 class="text-[12px] leading-4 font-semibold uppercase tracking-widest text-[#bdc9c2]">${t('adhanAudio')}</h3>
        <div class="glass-panel rounded-xl p-4">
          <div class="flex items-start sm:items-center justify-between gap-3">
            <div class="flex items-start gap-3">
              <span class="material-symbols-outlined text-primary icon-filled" style="font-size:22px">volume_up</span>
              <div>
                <div class="text-[16px] leading-6 font-semibold">${t('adhanAudio')}</div>
                <div class="text-[#bdc9c2] text-[13px] leading-5 mt-1">${t('adhanOpenOnly')}</div>
              </div>
            </div>
            <button type="button" id="adhan-play" onclick="window.NoorApp.playAdhanPreview()" class="shrink-0 bg-primary text-[#00382a] text-[14px] font-medium px-4 py-2 rounded-lg hover:opacity-90 transition-colors">
              <span class="adhan-label">${t('adhanPlay')}</span>
            </button>
          </div>
          <div class="mt-4 flex items-center gap-3">
            <span class="text-[13px] text-[#bdc9c2] shrink-0">${t('volume')}</span>
            <input id="volume-slider" type="range" min="0" max="1" step="0.05" value="${prefs.audio.volume}" oninput="window.NoorApp.setVolume(this.value)" class="flex-1" aria-label="${t('volume')}">
            <span id="volume-display" class="text-[13px] w-12 text-right shrink-0">${Math.round(prefs.audio.volume * 100)}%</span>
          </div>
          <div class="mt-3 flex items-center justify-between">
            <span class="text-[13px] text-[#bdc9c2]">${t('mute')}</span>
            <label class="noor-switch-label">
              <input id="mute-toggle" type="checkbox" class="sr-only peer" ${prefs.audio.muted ? 'checked' : ''} onchange="window.NoorApp.toggleMute()">
              <span class="noor-switch ${prefs.audio.muted ? 'is-on' : ''}"><span></span></span>
            </label>
          </div>
          <div class="mt-3 text-[11px] leading-4 text-[#8fa39b]">${t('adhanCredit')}</div>
        </div>`;
      grid.insertBefore(card, grid.firstChild);
    }

    // Volume
    const vs = document.getElementById('volume-slider');
    const vd = document.getElementById('volume-display');
    if (vs) vs.value = prefs.audio.volume;
    if (vd) vd.textContent = Math.round(prefs.audio.volume * 100) + '%';

    // Mute
    const mt = document.getElementById('mute-toggle');
    if (mt) mt.checked = prefs.audio.muted;
  }

  // ══════════════════════════════════════════════════════════════
  // NOTIFICATION SCHEDULING – Uses ONLY database prayer times
  // ══════════════════════════════════════════════════════════════

  function notificationText(prayer, type, minutes) {
    const name = t(prayer);
    if (currentLocale === 'ru') {
      return type === 'before'
        ? { title: name, body: `${name}: ${t('prayerSoon').replace('{min}', minutes)}` }
        : { title: name, body: t('prayerNow') };
    }
    return type === 'before'
      ? { title: name, body: `${name} prayer starts in ${minutes} minutes` }
      : { title: name, body: `It is now time for ${name} prayer` };
  }

  function buildNotificationEvents() {
    const prefs = getPrefs();
    const minutes = Number(prefs.audio.notifyBeforeMinutes || 15);
    const beforeMs = minutes * 60 * 1000;
    const now = Date.now();
    // Only use database data – never generate
    const rows = [PrayerState.todayData, PrayerState.tomorrowData].filter(Boolean);
    const events = [];

    rows.forEach(row => {
      PRAYERS.forEach(prayer => {
        if (!prefs.prayers[prayer] || !row[prayer]) return;
        const prayerDt = getPrayerDateTime(row.date, row[prayer]);
        if (!prayerDt) return;
        const prayerAt = prayerDt.getTime();
        [
          { type: 'before', when: prayerAt - beforeMs },
          { type: 'at', when: prayerAt }
        ].forEach(item => {
          if (item.when < now - NOTIFICATION_GRACE_MS) return;
          const text = notificationText(prayer, item.type, minutes);
          events.push({
            id: `${row.date}-${prayer}-${item.type}-${minutes}`,
            tag: `noor-${row.date}-${prayer}-${item.type}`,
            prayer,
            type: item.type,
            when: item.when,
            title: text.title,
            body: text.body
          });
        });
      });
    });

    return events.sort((a, b) => a.when - b.when);
  }

  function scheduleNotifications() {
    // Clear ALL existing timers first
    Object.values(notifTimers).forEach(id => clearTimeout(id));
    notifTimers = {};

    // Build events from DB data only
    const events = buildNotificationEvents();
    writeJson(STORAGE_QUEUE, events);
    sendScheduleToServiceWorker(events);

    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;

    const now = Date.now();
    events.forEach(event => {
      if (hasNotificationFired(event.id)) return;
      const delay = Math.max(0, event.when - now);
      notifTimers[event.id] = setTimeout(() => fireNotificationEvent(event), delay);
    });
  }

  async function sendScheduleToServiceWorker(events) {
    if (!('serviceWorker' in navigator)) return;
    try {
      const reg = await navigator.serviceWorker.ready;
      reg.active?.postMessage({ type: 'NOOR_SCHEDULE_NOTIFICATIONS', events });
    } catch { }
  }

  async function fireNotificationEvent(event) {
    if (hasNotificationFired(event.id)) return;
    markNotificationFired(event.id);
    await showNotif(event.title, event.body, event.tag);
    showToast(event.body);

    if (event.type === 'at') {
      const prefs = getPrefs();
      if (prefs.audio.vibrate && navigator.vibrate) navigator.vibrate([200, 100, 200]);
      playAdhanAtPrayerTime();
    }
  }

  async function showNotif(title, body, tag) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      const options = {
        body,
        tag,
        renotify: false,
        icon: '/icons/icon-192.png',
        badge: '/favicon.svg',
        timestamp: Date.now(),
        data: { url: '/home', tag }
      };
      if (reg) await reg.showNotification(title, options);
      else new Notification(title, options);
    } catch { }
  }

  function showToast(message) {
    const existing = document.querySelector('.noor-toast');
    if (existing) existing.remove();
    const toast = document.createElement('div');
    toast.className = 'noor-toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 4500);
  }

  // ── Adhan audio removed: nothing in this app plays sound ──
  function playAdhan() { return; }


  function updateToggleUI() {
    const prefs = getPrefs();
    const adhanBtn = document.getElementById('toggle-adhan');
    const vibrateBtn = document.getElementById('toggle-vibrate');
    const pushBtn = document.getElementById('toggle-push');

    if (adhanBtn) {
      const on = prefs.audio.enabled && !prefs.audio.muted;
      adhanBtn.classList.toggle('is-on', on);
      adhanBtn.setAttribute('aria-pressed', String(on));
    }
    if (vibrateBtn) {
      const on = prefs.audio.vibrate;
      vibrateBtn.classList.toggle('is-on', on);
      vibrateBtn.setAttribute('aria-pressed', String(on));
    }
    if (pushBtn) {
      const on = typeof Notification !== 'undefined' && Notification.permission === 'granted';
      pushBtn.classList.toggle('is-on', on);
      pushBtn.setAttribute('aria-pressed', String(on));
    }

    // Reminder buttons
    document.querySelectorAll('.reminder-btn').forEach(btn => {
      const min = parseInt(btn.getAttribute('data-minutes'));
      btn.classList.toggle('active', min === prefs.audio.notifyBeforeMinutes);
    });

    document.querySelectorAll('.noor-switch-label input').forEach(input => {
      const control = input.parentElement?.querySelector('.noor-switch');
      if (control) control.classList.toggle('is-on', input.checked);
    });
  }

  // ── PWA Registration ──
  async function registerSW() {
    if ('serviceWorker' in navigator) {
      try { await navigator.serviceWorker.register('/sw.js'); } catch { }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // RAMADAN HERO – iftar / suhoor countdowns + fast progress
  // ══════════════════════════════════════════════════════════════
  function updateRamadan() {
    const iftarEl = document.getElementById('ramadan-iftar');
    if (!iftarEl) return;

    const today = PrayerState.todayData;
    const tomorrow = PrayerState.tomorrowData;
    const now = new Date();

    const suhoorEl = document.getElementById('ramadan-suhoor');
    const maghribEl = document.getElementById('ramadan-maghrib');
    const fajrEl = document.getElementById('ramadan-fajr');
    const barEl = document.getElementById('ramadan-bar');
    const fastedEl = document.getElementById('ramadan-fasted');
    const totalEl = document.getElementById('ramadan-total');
    const iftarTile = document.getElementById('ramadan-iftar-time');
    const suhoorTile = document.getElementById('ramadan-suhoor-time');

    const maghribToday = today ? getPrayerDateTime(today.date, today.maghrib) : null;
    const maghribTomorrow = tomorrow ? getPrayerDateTime(tomorrow.date, tomorrow.maghrib) : null;
    const fajrToday = today ? getPrayerDateTime(today.date, today.fajr) : null;
    const fajrTomorrow = tomorrow ? getPrayerDateTime(tomorrow.date, tomorrow.fajr) : null;

    // Iftar = next Maghrib
    let iftarAt = null;
    let iftarRow = null;
    if (maghribToday && now < maghribToday) { iftarAt = maghribToday; iftarRow = today; }
    else if (maghribTomorrow) { iftarAt = maghribTomorrow; iftarRow = tomorrow; }
    if (iftarAt) {
      iftarEl.textContent = formatCountdown(Math.max(0, Math.floor((iftarAt - now) / 1000)));
      if (maghribEl) maghribEl.textContent = formatTime(iftarRow.maghrib);
      if (iftarTile) iftarTile.textContent = formatTime(iftarRow.maghrib);
    }

    // Suhoor ends = next Fajr
    let suhoorAt = null;
    let suhoorRow = null;
    if (fajrToday && now < fajrToday) { suhoorAt = fajrToday; suhoorRow = today; }
    else if (fajrTomorrow) { suhoorAt = fajrTomorrow; suhoorRow = tomorrow; }
    if (suhoorAt) {
      if (suhoorEl) suhoorEl.textContent = formatCountdown(Math.max(0, Math.floor((suhoorAt - now) / 1000)));
      if (fajrEl) fajrEl.textContent = formatTime(suhoorRow.fajr);
      if (suhoorTile) suhoorTile.textContent = formatTime(suhoorRow.fajr);
    }

    // Fast progress: today's Fajr -> today's Maghrib
    if (today && fajrToday && maghribToday) {
      const totalMs = maghribToday - fajrToday;
      const doneMs = Math.min(Math.max(now - fajrToday, 0), Math.max(totalMs, 0));
      if (barEl && totalMs > 0) barEl.style.width = Math.round((doneMs / totalMs) * 100) + '%';
      const hF = Math.floor(doneMs / 3600000);
      const mF = Math.floor((doneMs % 3600000) / 60000);
      const hT = Math.floor(totalMs / 3600000);
      const mT = Math.floor((totalMs % 3600000) / 60000);
      if (fastedEl) fastedEl.textContent = `${t('fasted')} ${hF}${t('hourShort')} ${mF}${t('minShort')}`;
      if (totalEl) totalEl.textContent = `${t('ofDay')} ${hT}${t('hourShort')} ${mT}${t('minShort')}`;
    }

    // Ramadan header: "Ramadan 1448 · Day 3"
    const sub = document.getElementById('ramadan-sub');
    if (sub) {
      const year = sub.getAttribute('data-rm-year') || '';
      const day = sub.getAttribute('data-rm-day') || '';
      sub.textContent = `${t('ramadan')} ${year} · ${t('dayWord')} ${day}`;
      const dayTile = document.getElementById('ramadan-day');
      if (dayTile) dayTile.textContent = `${t('dayWord')} ${day}`;
    }
  }

  // ══════════════════════════════════════════════════════════════
  // ADHKAR – sets, reading view, counters (no audio anywhere)
  // ══════════════════════════════════════════════════════════════
  const STORAGE_ADHKAR = 'noor-adhkar-progress';
  const STORAGE_ADHKAR_LAST = 'noor-adhkar-last';
  let ADHKAR_DATA = null;

  function adhkarProgress() {
    const raw = readJson(STORAGE_ADHKAR, {});
    return raw && typeof raw === 'object' ? raw : {};
  }
  function saveAdhkarProgress(p) { writeJson(STORAGE_ADHKAR, p); }

  async function loadAdhkarData() {
    if (ADHKAR_DATA) return ADHKAR_DATA;
    const res = await fetch('/static/adhkar.json', { cache: 'no-store' });
    ADHKAR_DATA = await res.json();
    return ADHKAR_DATA;
  }

  function setDoneCount(setId, st) {
    return Object.keys(st.done || {}).filter(k => st.done[k]).length;
  }

  async function initAdhkarList() {
    let data;
    try { data = await loadAdhkarData(); } catch { return; }
    const progress = adhkarProgress();

    const counts = {};
    data.sets.forEach(set => {
      const st = progress[set.id] || { done: {}, counts: {} };
      counts[set.id] = { total: set.items.length, done: setDoneCount(set.id, st) };
      document.querySelectorAll(`[data-adhkar-count="${set.id}"]`).forEach(el => {
        el.textContent = adhkarCount(set.items.length);
      });
    });

    const tileMorning = document.getElementById('tile-morning');
    const tileEvening = document.getElementById('tile-evening');
    const fmt = (id) => {
      const c = counts[id];
      if (!c) return t('notStarted');
      if (!c.done) return t('notStarted');
      return `${c.done} / ${c.total} ${t('doneWord')}`;
    };
    if (tileMorning) tileMorning.textContent = fmt('morning');
    if (tileEvening) tileEvening.textContent = fmt('evening');

    // Continue bar: last opened set, else Morning
    const last = readJson(STORAGE_ADHKAR_LAST, null);
    const resume = document.getElementById('adhkar-resume');
    const title = document.getElementById('resume-title');
    const sub = document.getElementById('resume-sub');
    const set = (last && data.sets.find(s => s.id === last.setId)) || data.sets.find(s => s.id === 'morning');
    if (resume && set) {
      resume.setAttribute('href', `/adhkar/${set.id}`);
      const key = 'adhkar' + set.id.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join('');
      const label = translations[currentLocale]?.[key] || set.title;
      if (title) title.textContent = `${t('continueWord')} · ${label}`;
      const st = progress[set.id] || { done: {} };
      const done = setDoneCount(set.id, st);
      if (sub) sub.textContent = done ? `${done} / ${set.items.length} ${t('doneWord')}` : t('resumeHint');
    }

    const reset = document.getElementById('adhkar-reset');
    if (reset) {
      reset.addEventListener('click', () => {
        localStorage.removeItem(STORAGE_ADHKAR);
        localStorage.removeItem(STORAGE_ADHKAR_LAST);
        initAdhkarList();
      });
    }
  }

  function renderAdhkarCards(set) {
    const list = document.getElementById('adhkar-list');
    if (!list) return;
    const progress = adhkarProgress();
    const st = progress[set.id] || { done: {}, counts: {} };
    progress[set.id] = st;

    list.innerHTML = set.items.map((it, i) => {
      const repeat = it.repeat || 1;
      const done = !!st.done[i];
      const c = st.counts[i] || 0;
      const counterLabel = repeat > 1
        ? `${t('tapToCount')} · ${c} / ${repeat}`
        : t('tapToCount');
      return `<div class="v2-acard${done ? ' done' : ''}" data-idx="${i}">
        <div class="top">
          <span class="n">${t('adhkarOne')} ${i + 1} · ${t('recite')} ${repeat}×</span>
          ${done
            ? '<span class="ms fill" style="font-size:19px;color:#7ed7b7">check_circle</span>'
            : `<span class="v2-rep">×${repeat}</span>`}
        </div>
        <div class="aar" dir="rtl" lang="ar">${it.ar}</div>
        ${(it[currentLocale] || it.en) ? `<div class="aen" dir="ltr" lang="${currentLocale}">${it[currentLocale] || it.en}</div>` : ''}
        ${currentLocale === 'ru' && it.ruTr ? `<div class="atr" dir="ltr" lang="ru">${it.ruTr}</div>` : ''}
        ${currentLocale === 'ru' && it.ruNote ? `<div class="anote" dir="ltr" lang="ru">${it.ruNote}</div>` : ''}
        ${it.ref ? `<div class="asrc">${it.ref}</div>` : (currentLocale === 'ru' && it.ruSrc ? `<div class="asrc">${it.ruSrc}</div>` : '')}
        <button type="button" class="v2-counter" data-idx="${i}">
          <span class="ms" style="font-size:18px">touch_app</span>${counterLabel}
        </button>
      </div>`;
    }).join('');

    updateAdhkarProgress(set);
  }

  function updateAdhkarProgress(set) {
    const progress = adhkarProgress();
    const st = progress[set.id] || { done: {}, counts: {} };
    const done = setDoneCount(set.id, st);
    const bar = document.getElementById('adhkar-bar');
    const label = document.getElementById('adhkar-progress-label');
    if (bar) bar.style.width = Math.round((done / set.items.length) * 100) + '%';
    if (label) label.textContent = `${adhkarCount(set.items.length)} · ${done} ${t('doneWord')}`;
  }

  async function initAdhkarSet() {
    const wrap = document.querySelector('[data-adhkar-set]');
    if (!wrap) return;
    const setId = wrap.getAttribute('data-adhkar-set');
    let data;
    try { data = await loadAdhkarData(); } catch {
      const list = document.getElementById('adhkar-list');
      if (list) list.innerHTML = `<div class="v2-empty">${t('dbNotConfigured')}</div>`;
      return;
    }
    const set = data.sets.find(s => s.id === setId);
    if (!set) return;

    renderAdhkarCards(set);
    writeJson(STORAGE_ADHKAR_LAST, { setId, at: Date.now() });

    const list = document.getElementById('adhkar-list');
    if (list) {
      list.addEventListener('click', (e) => {
        const card = e.target.closest('.v2-acard');
        if (!card) return;
        const idx = Number(card.getAttribute('data-idx'));
        const item = set.items[idx];
        const repeat = item.repeat || 1;
        const p = adhkarProgress();
        const st = p[set.id] || { done: {}, counts: {} };
        st.counts = st.counts || {};
        st.done = st.done || {};
        if (st.done[idx]) return; // already complete
        const next = (st.counts[idx] || 0) + 1;
        st.counts[idx] = next;
        if (next >= repeat) st.done[idx] = true;
        p[set.id] = st;
        saveAdhkarProgress(p);
        renderAdhkarCards(set);
        writeJson(STORAGE_ADHKAR_LAST, { setId: set.id, at: Date.now() });
      });
    }

    const restart = document.getElementById('adhkar-restart');
    if (restart) {
      restart.addEventListener('click', () => {
        const p = adhkarProgress();
        delete p[set.id];
        saveAdhkarProgress(p);
        renderAdhkarCards(set);
      });
    }
  }

  // Duas (list + detail) rendered here so they follow the interface language
  let DUAS_DATA = null;
  async function loadDuas() {
    if (DUAS_DATA) return DUAS_DATA;
    const res = await fetch('/static/duas.json', { cache: 'no-store' });
    DUAS_DATA = await res.json();
    return DUAS_DATA;
  }
  function duaTitle(d) { return currentLocale === 'en' ? d.title : (d.titleRu || d.title); }

  function duaCatTitle(c) { return currentLocale === 'ru' ? (c.title || c.titleEn) : (c.titleEn || c.title); }
  function duaRow(d) {
    return `<a class="v2-dua-item" href="/duas/${d.id}">
        <div class="ar">${d.titleAr}</div>
        <div><div class="t">${duaTitle(d)}</div><div class="s">${d.titleAr}</div></div>
        <span class="ms" style="color:#5f6b66">chevron_right</span></a>`;
  }

  async function renderDuaList() {
    const list = document.getElementById('dua-list');
    if (!list) return;
    const attr = document.getElementById('dua-attr');
    try {
      const data = await loadDuas();
      const cats = data.categories || [];
      if (cats.length) {
        list.innerHTML = cats.map(c => {
          const items = data.duas.filter(d => d.category === c.id);
          if (!items.length) return '';
          return `<div class="v2-stitle" style="margin:14px 2px 6px">
            <h2>${duaCatTitle(c)}</h2><span>${items.length} ${t('duas').toLowerCase()}</span></div>`
            + items.map(duaRow).join('');
        }).join('');
      } else {
        list.innerHTML = data.duas.map(duaRow).join('');
      }
      if (attr) attr.textContent = data.attribution;
    } catch {
      list.innerHTML = `<div class="v2-empty">${t('duaLoadError')}</div>`;
    }
  }

  async function renderDuaDetail() {
    const wrap = document.querySelector('[data-dua-id]');
    const body = document.getElementById('dua-body');
    if (!wrap || !body) return;
    const id = wrap.getAttribute('data-dua-id');
    try {
      const data = await loadDuas();
      const d = data.duas.filter(x => x.id === id)[0];
      if (!d) { body.innerHTML = `<div class="v2-empty">${t('duaNotFound')}</div>`; return; }
      const titleEl = document.getElementById('dua-title');
      const catEl = document.getElementById('dua-cat');
      if (titleEl) titleEl.textContent = duaTitle(d);
      if (catEl) catEl.textContent = d.titleAr;
      let ref = '';
      if (d.ref) {
        ref = `<div class="v2-glass" style="margin-top:11px">
          <div class="metarow"><span class="k">الراوي</span><span class="v">${d.ref.rawi || ''}</span></div>
          <div class="metarow"><span class="k">المحدث</span><span class="v">${d.ref.muhaddith || ''}</span></div>
          <div class="metarow"><span class="k">المصدر</span><span class="v">${d.ref.book || ''} ${d.ref.number || ''}</span></div>
          <div class="metarow"><span class="k">الحكم</span><span class="v">${d.ref.grade || ''}</span></div>
        </div>`;
      }
      const ruBlock = (currentLocale === 'ru' && d.ru)
        ? `<div class="dua-ru" dir="ltr" lang="ru">${d.ru}</div>`
          + (d.ruTr ? `<div class="dua-tr" dir="ltr" lang="ru">${d.ruTr}</div>` : '')
          + (d.ruNote ? `<div class="dua-note" dir="ltr" lang="ru">${d.ruNote}</div>` : '')
          + (d.ruSrc ? `<div class="duasrc">${d.ruSrc}</div>` : '')
        : '';
      body.innerHTML = `<div class="dua-hero"><div class="aar" dir="rtl" lang="ar">${d.text}</div></div>` +
        ruBlock + ref + `<div class="duasrc">${data.attribution}</div>`;
    } catch {
      body.innerHTML = `<div class="v2-empty">${t('duaLoadOneError')}</div>`;
    }
  }

  function initMorePage() {
    const langRow = document.getElementById('more-language');
    const langValue = document.getElementById('more-language-value');
    if (langValue) langValue.textContent = currentLocale.toUpperCase();
    if (langRow) {
      langRow.addEventListener('click', () => {
        window.NoorApp.setLocale(currentLocale === 'ru' ? 'en' : 'ru');
      });
    }
  }

  // ══════════════════════════════════════════════════════════════
  // PUBLIC API
  // ══════════════════════════════════════════════════════════════

  window.NoorApp = {
    setLocale(l) {
      currentLocale = l;
      localStorage.setItem(STORAGE_LANG, l);
      document.cookie = `NEXT_LOCALE=${l};path=/;max-age=31536000;SameSite=Lax`;
      applyI18n();
      renderLangSwitcher();
      renderInstallBanner();
      renderPrayerList();
      updateLandingPreview();
      updateRamadan();
      if (window.__ACTIVE_PAGE__ === 'adhkar') {
        const wrap = document.querySelector('[data-adhkar-set]');
        if (wrap) { const setId = wrap.getAttribute('data-adhkar-set'); if (ADHKAR_DATA) { const st = ADHKAR_DATA.sets.find(x => x.id === setId); if (st) renderAdhkarCards(st); } }
        initAdhkarList();
      }
      if (window.__ACTIVE_PAGE__ === 'duas') { renderDuaList(); renderDuaDetail(); }
      if (window.__ACTIVE_PAGE__ === 'more') initMorePage();
      if (window.__ACTIVE_PAGE__ === 'schedule' && currentScheduleMonth) loadSchedule(currentScheduleMonth);
      if (window.__ACTIVE_PAGE__ === 'notifications') { renderNotifPage(); updateToggleUI(); }
      scheduleNotifications();
    },
    toggleAdhan() {
      const p = getPrefs();
      if (p.audio.muted) { p.audio.muted = false; }
      else { p.audio.enabled = !p.audio.enabled; }
      savePrefs(p); updateToggleUI(); scheduleNotifications();
    },
    toggleVibrate() {
      const p = getPrefs();
      p.audio.vibrate = !p.audio.vibrate;
      savePrefs(p); updateToggleUI();
    },
    togglePush() {
      if (typeof Notification === 'undefined') return;
      if (Notification.permission === 'default') {
        Notification.requestPermission().then(() => { updateToggleUI(); scheduleNotifications(); });
      } else {
        updateToggleUI();
        scheduleNotifications();
      }
    },
    setReminder(min) {
      const p = getPrefs();
      p.audio.notifyBeforeMinutes = min;
      savePrefs(p); updateToggleUI(); scheduleNotifications();
    },
    askNotifPermission() {
      if (typeof Notification === 'undefined') return;
      Notification.requestPermission().then(perm => {
        const s = document.getElementById('permission-status');
        if (s) s.textContent = perm === 'granted' ? t('permGranted') : perm === 'denied' ? t('permDenied') : t('permDefault');
        scheduleNotifications();
      });
    },
    togglePrayerNotif(prayer, checked) {
      const p = getPrefs();
      p.prayers[prayer] = checked;
      savePrefs(p); updateToggleUI(); scheduleNotifications();
    },
    setVolume(v) {
      const p = getPrefs();
      p.audio.volume = parseFloat(v);
      savePrefs(p);
      if (adhanAudio) adhanAudio.volume = p.audio.volume;
      const vd = document.getElementById('volume-display');
      if (vd) vd.textContent = Math.round(p.audio.volume * 100) + '%';
    },
    toggleMute() {
      const p = getPrefs();
      p.audio.muted = !p.audio.muted;
      savePrefs(p);
      const audio = getAdhanAudio();
      audio.muted = p.audio.muted;
      if (p.audio.muted && adhanPlaying) {
        audio.pause();
        audio.currentTime = 0;
        adhanPlaying = false;
        const label = document.querySelector('#adhan-play span.adhan-label');
        if (label) label.textContent = t('adhanPlay');
      }
      const mt = document.getElementById('mute-toggle');
      if (mt) {
        mt.checked = p.audio.muted;
        const sw = mt.parentElement && mt.parentElement.querySelector('.noor-switch');
        if (sw) sw.classList.toggle('is-on', p.audio.muted);
      }
      updateToggleUI();
    },
    playAdhanPreview() {
      const audio = getAdhanAudio();
      const btn = document.getElementById('adhan-play');
      const label = btn && btn.querySelector('span.adhan-label');
      const setLabel = (txt) => { if (label) label.textContent = txt; };
      if (adhanPlaying) {
        audio.pause();
        audio.currentTime = 0;
        adhanPlaying = false;
        setLabel(t('adhanPlay'));
        return;
      }
      const p = getPrefs();
      audio.muted = p.audio.muted;
      audio.volume = p.audio.volume;
      const started = audio.play();
      if (started && started.catch) {
        started.then(() => { adhanPlaying = true; setLabel(t('adhanStop')); })
          .catch(() => { adhanPlaying = false; setLabel(t('adhanPlay')); showToast(t('adhanFailed')); });
      } else {
        adhanPlaying = true;
        setLabel(t('adhanStop'));
      }
    }
  };

  // One Audio instance for the whole app, so a preview and a prayer-time adhan never overlap.
  function getAdhanAudio() {
    if (adhanAudio) return adhanAudio;
    adhanAudio = new Audio('/audio/adhan.mp3');
    adhanAudio.preload = 'auto';
    adhanAudio.loop = false;
    const p = getPrefs();
    adhanAudio.volume = p.audio.volume;
    adhanAudio.muted = p.audio.muted;
    adhanAudio.addEventListener('ended', () => {
      adhanPlaying = false;
      const btn = document.getElementById('adhan-play');
      const label = btn && btn.querySelector('span.adhan-label');
      if (label) label.textContent = t('adhanPlay');
    });
    return adhanAudio;
  }

  // Played from the prayer-time timer, only when the page is on screen and the user
  // has already interacted with the page (browser autoplay rules).
  function playAdhanAtPrayerTime() {
    const p = getPrefs();
    if (!p.audio.enabled || p.audio.muted) return;
    if (!audioUnlocked) return;
    if (document.visibilityState !== 'visible') return;
    const audio = getAdhanAudio();
    if (adhanPlaying) return;
    audio.muted = false;
    audio.volume = p.audio.volume;
    audio.currentTime = 0;
    const started = audio.play();
    if (started && started.then) {
      started.then(() => { adhanPlaying = true; }).catch(() => { adhanPlaying = false; });
    } else {
      adhanPlaying = true;
    }
  }

  // ══════════════════════════════════════════════════════════════
  // ADMIN – Upload/Delete triggers version bump on server
  // ══════════════════════════════════════════════════════════════

  window.NoorAdmin = {
    async login(e) {
      e.preventDefault();
      const pw = document.getElementById('admin-password').value;
      const errEl = document.getElementById('login-error');
      try {
        const res = await fetch('/api/admin/session', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: pw })
        });
        const json = await res.json();
        if (json.success) {
          document.getElementById('admin-login').classList.add('hidden');
          document.getElementById('admin-dashboard').classList.remove('hidden');
          this.refreshMonths();
        } else {
          // The server answers "Invalid password" in English; show it in the interface language.
          errEl.textContent = t('adminInvalidPassword');
          errEl.classList.remove('hidden');
        }
      } catch { errEl.textContent = t('adminNetworkError'); errEl.classList.remove('hidden'); }
      return false;
    },
    async logout() {
      await fetch('/api/admin/session', { method: 'DELETE' });
      document.getElementById('admin-login').classList.remove('hidden');
      document.getElementById('admin-dashboard').classList.add('hidden');
    },
    async refreshMonths() {
      try {
        const res = await fetch(apiUrl('/api/admin/prayer-times'), { cache: 'no-store', credentials: 'same-origin' });
        const json = await res.json();
        const months = json.data?.months || [];
        const list = document.getElementById('months-list');
        if (!list) return;
        if (months.length === 0) { list.innerHTML = `<p class="text-[#bdc9c2]">${t('noMonths')}</p>`; return; }
        list.innerHTML = months.map(m => {
          const [y, mo] = m.split('-').map(Number);
          const label = new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString(currentLocale === 'ru' ? 'ru-RU' : 'en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
          return `<div class="flex items-center justify-between p-3 rounded-lg" style="background:rgba(50,53,54,0.5)">
            <span class="text-[14px] font-medium capitalize">${label}</span>
            <button type="button" onclick="window.NoorAdmin.deleteMonth('${m}')" class="text-[#ffb4ab] hover:opacity-80"><span class="material-symbols-outlined text-sm">delete</span></button>
          </div>`;
        }).join('');
      } catch { }
    },
    async deleteMonth(month) {
      if (!confirm(tf('deleteMonthConfirm', { month }))) return;
      try {
        const res = await fetch('/api/admin/delete-month', { method: 'POST', cache: 'no-store', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ city: 'Nizhny Novgorod', month }) });
        const json = await res.json();
        if (json.success) {
          // Update local version immediately
          if (json.data?.version) PrayerState.dataVersion = json.data.version;
          this.refreshMonths();
          // Force immediate data refresh for this admin tab too
          await refreshAllData();
        }
      } catch { }
    },
    async upload(mode) {
      const fileInput = document.getElementById('csv-file');
      const file = fileInput?.files?.[0];
      if (!file) return;
      const formData = new FormData();
      formData.append('file', file);
      formData.append('mode', mode);
      const statusEl = document.getElementById('upload-status');
      const errSection = document.getElementById('error-section');
      const errList = document.getElementById('error-list');
      if (statusEl) statusEl.textContent = t('adminProcessing');

      try {
        const res = await fetch('/api/admin/prayer-times', { method: 'POST', cache: 'no-store', credentials: 'same-origin', body: formData });
        let json;
        try { json = await res.json(); }
        catch { json = { success: false, error: { message: `Server returned ${res.status} ${res.statusText}` } }; }

        // ── Surface real server errors instead of masking them as "0 valid rows" ──
        if (!json.success) {
          const msg = json.error?.message || tf('uploadFailed', { msg: `HTTP ${res.status}` });
          if (statusEl) statusEl.textContent = msg;
          if (errSection && errList) {
            errSection.classList.remove('hidden');
            errList.innerHTML = `<p class="text-[#ffb4ab]">${msg}</p>`;
          }
          return;
        }

        const data = json.data;
        if (statusEl) {
          if (data?.committed) {
            statusEl.textContent = tf('adminRowsSaved', { n: data.savedRows });
          } else if (data?.validRows > 0) {
            statusEl.textContent = tf('adminValidRows', { n: data.validRows });
          } else {
            // 0 valid rows — explain WHY using the first error message we have
            const first = data?.errors?.[0]?.message;
            statusEl.textContent = first ? `${t('adminZeroRows')} ${first}` : t('adminZeroRows');
          }
        }

        // Preview table
        const body = document.getElementById('preview-body');
        if (body && data?.rows) {
          body.innerHTML = data.rows.slice(0, 12).map(r =>
            `<tr class="border-b border-white/5 hover:bg-white/5 transition-colors">
              <td class="py-3 px-4 text-[#bdc9c2]">${r.date}</td><td class="py-3 px-4">${r.fajr}</td><td class="py-3 px-4">${r.dhuhr}</td>
              <td class="py-3 px-4">${r.asr}</td><td class="py-3 px-4">${r.maghrib}</td><td class="py-3 px-4">${r.isha}</td><td class="py-3 px-4">${r.city}</td>
            </tr>`
          ).join('');
        }

        // Errors
        if (data?.errors?.length > 0) {
          errSection?.classList.remove('hidden');
          if (errList) errList.innerHTML = data.errors.slice(0, 20).map(e => `<p class="text-[#ffb4ab]">${tf('adminRowError', { row: e.row, msg: e.message })}${e.value ? ` (value: "${e.value}")` : ''}</p>`).join('');
        } else { errSection?.classList.add('hidden'); }

        if (data?.committed) {
          // Update local version immediately
          if (data.version) PrayerState.dataVersion = data.version;
          // Tell the SW to drop any cached /api/ responses so this tab AND
          // every other tab/device picks up the new data on its next poll.
          try { navigator.serviceWorker?.controller?.postMessage({ type: 'NOOR_CACHE_BUST' }); } catch { }
          this.refreshMonths();
          // Force immediate data refresh
          await refreshAllData();
        }
      } catch (e) {
        if (statusEl) statusEl.textContent = tf('uploadFailed', { msg: e?.message || t('adminNetworkError') });
      }
    }
  };

  // ── File input label ──
  document.addEventListener('change', e => {
    if (e.target.id === 'csv-file') {
      const el = document.getElementById('selected-file');
      if (el && e.target.files?.[0]) el.textContent = e.target.files[0].name;
    }
  });

  // ── Reminder buttons ──
  document.addEventListener('click', e => {
    if (e.target.classList.contains('reminder-btn')) {
      window.NoorApp.setReminder(parseInt(e.target.getAttribute('data-minutes')));
    }
  });

  // ══════════════════════════════════════════════════════════════
  // INITIALIZATION – Database-driven from the start
  // ══════════════════════════════════════════════════════════════

  async function init() {
    const page = window.__ACTIVE_PAGE__;

    // ── Paint first, then revalidate ──
    // i18n plus whatever we already have cached renders synchronously, before
    // any network call, so a cold open shows the real times instead of waiting
    // on the API. The fetch below then quietly swaps in fresher rows.
    applyI18n();
    renderLangSwitcher();
    initInstallBanner();

    const hadCachedData = hydrateFromCache();
    if (page === 'home') {
      if (hadCachedData) { renderPrayerList(); updateToggleUI(); tickHome(); }
      else renderPrayerListLoading();
      setInterval(tickHome, 1000);
    }
    if (page === 'landing') {
      updateLandingPreview();
      tickHome();
    }

    // Service worker registration must not hold up the first render.
    registerSW();

    // Resume version polling when tab becomes visible.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        checkDataVersion();
        scheduleNotifications();
      }
    });
    // Also re-check on bfcache restore (mobile) and when the network returns.
    window.addEventListener('pageshow', () => { checkDataVersion(); });
    window.addEventListener('focus', () => { checkDataVersion(); });
    window.addEventListener('online', () => { checkDataVersion(); });

    // Start version polling on ALL pages to detect admin changes
    startVersionPolling();

    if (page === 'home') {
      await refreshAllData();
      updateToggleUI();
      tickHome();
    }

    if (page === 'landing') {
      // Fetch today's data for preview panel
      await fetchToday();
      updateLandingPreview();
    }

    if (page === 'schedule') {
      const month = getMoscowNow().date.slice(0, 7);
      await loadSchedule(month);
      document.getElementById('prev-month')?.addEventListener('click', () => loadSchedule(shiftMonth(currentScheduleMonth, -1)));
      document.getElementById('next-month')?.addEventListener('click', () => loadSchedule(shiftMonth(currentScheduleMonth, 1)));
    }

    if (page === 'adhkar') {
      await initAdhkarSet();
      await initAdhkarList();
    }

    if (page === 'duas') {
      renderDuaList();
      renderDuaDetail();
    }

    if (page === 'more') {
      initMorePage();
    }

    if (page === 'notifications') {
      await refreshAllData();
      renderNotifPage();
      updateToggleUI();
    }

    if (page === 'admin') {
      // Check if already authenticated
      try {
        const res = await fetch('/api/admin/session');
        const json = await res.json();
        if (json.data?.authenticated) {
          document.getElementById('admin-login')?.classList.add('hidden');
          document.getElementById('admin-dashboard')?.classList.remove('hidden');
          window.NoorAdmin.refreshMonths();
        }
      } catch { }
    }

    // Splash auto-redirect
    if (page === 'splash') {
      setTimeout(() => { window.location.href = '/home'; }, 2000);
    }
  }

  // ══════════════════════════════════════════════════════════════
  // INSTALL TO HOME SCREEN
  // Android/Chrome: the browser's own beforeinstallprompt is captured and
  // replayed on tap (never auto-fired — browsers block that anyway).
  // iOS Safari: no install API exists, so a one-line Share → Add to Home
  // Screen hint. Hidden when already installed (standalone) and after a
  // dismissal, so it never nags.
  // ══════════════════════════════════════════════════════════════
  const STORAGE_INSTALL = 'noor-install-prompt';
  const INSTALL_RESHOW_MS = 30 * 24 * 60 * 60 * 1000;
  const INSTALL_CSS = `
.noor-install{position:fixed;left:0;right:0;bottom:calc(84px + env(safe-area-inset-bottom));z-index:70;
  max-width:520px;margin:0 auto;padding:0 10px;transform:translateY(14px);opacity:0;
  transition:transform .26s ease,opacity .26s ease;pointer-events:none}
.noor-install.on{transform:none;opacity:1;pointer-events:auto}
.noor-install-card{display:flex;align-items:center;gap:10px;padding:10px 11px;border-radius:14px;
  background:linear-gradient(135deg,rgba(126,215,183,0.16),rgba(126,215,183,0.05) 55%,rgba(233,193,118,0.06)),#171b1c;
  border:1px solid rgba(126,215,183,0.4);box-shadow:0 14px 40px rgba(0,0,0,.5);
  backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
.noor-install .ni-ico{font-family:'Material Symbols Outlined';font-size:24px;line-height:1;color:#7ed7b7;flex:0 0 auto}
.noor-install .ni-txt{flex:1;min-width:0}
.noor-install .ni-txt b{display:block;font-size:12.5px;font-weight:800;color:#e1e3e4;letter-spacing:-.01em}
.noor-install .ni-txt span{display:block;font-size:10.5px;font-weight:600;color:#9fb0a8;margin-top:2px;line-height:1.35}
.noor-install .ni-btn{flex:0 0 auto;font-family:inherit;font-size:11.5px;font-weight:800;color:#0f1413;
  background:#7ed7b7;border:0;border-radius:99px;padding:8px 13px;cursor:pointer;white-space:nowrap}
.noor-install .ni-btn:active{transform:scale(.97)}
.noor-install .ni-x{flex:0 0 auto;width:24px;height:24px;display:flex;align-items:center;justify-content:center;
  background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:50%;color:#bdc9c2;
  cursor:pointer;padding:0}
.noor-install .ni-x .ms{font-family:'Material Symbols Outlined';font-size:15px;line-height:1}
.noor-install.ni-ios .ni-ico{color:#e9c176}
`;

  let deferredInstallPrompt = null;
  let installBannerMode = null;   // 'android' | 'ios'
  let installBannerMounted = false;
  let installInitDone = false;

  function isStandalone() {
    try {
      return window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches ||
        window.navigator.standalone === true;
    } catch { return false; }
  }

  function isIosSafari() {
    const ua = navigator.userAgent || '';
    const ios = /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|YaBrowser/.test(ua);
    return ios && /WebKit/.test(ua) && !otherBrowser;
  }

  function installState() { return readJson(STORAGE_INSTALL, {}) || {}; }

  function saveInstallState(patch) {
    writeJson(STORAGE_INSTALL, Object.assign(installState(), patch));
  }

  function hideInstallBanner() {
    const el = document.getElementById('noor-install');
    if (el) el.classList.remove('on');
  }

  function mountInstallBanner() {
    if (installBannerMounted) return;
    if (!document.getElementById('noor-install-css')) {
      const style = document.createElement('style');
      style.id = 'noor-install-css';
      style.textContent = INSTALL_CSS;
      document.head.appendChild(style);
    }
    const el = document.createElement('div');
    el.id = 'noor-install';
    el.className = 'noor-install';
    el.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-ni-close]')) { dismissInstallBanner(); return; }
      if (ev.target.closest('[data-ni-action]')) { promptInstall(); }
    });
    document.body.appendChild(el);
    installBannerMounted = true;
  }

  function renderInstallBanner() {
    const el = document.getElementById('noor-install');
    if (!el || !installBannerMode) return;
    const ru = currentLocale === 'ru';
    const close = `<button class="ni-x" type="button" data-ni-close aria-label="${ru ? 'Закрыть' : 'Close'}"><span class="ms">close</span></button>`;
    if (installBannerMode === 'ios') {
      el.className = 'noor-install on ni-ios';
      el.innerHTML = `<div class="noor-install-card">
        <span class="ni-ico">ios_share</span>
        <div class="ni-txt">
          <b>${ru ? 'Установить Noor' : 'Install Noor'}</b>
          <span>${ru ? 'Нажмите «Поделиться» → «Добавить на экран Домой»' : 'Tap Share, then Add to Home Screen'}</span>
        </div>
        ${close}
      </div>`;
    } else {
      el.className = 'noor-install on';
      el.innerHTML = `<div class="noor-install-card">
        <span class="ni-ico">install_mobile</span>
        <div class="ni-txt">
          <b>${ru ? 'Установить приложение' : 'Install app'}</b>
          <span>${ru ? 'Быстрый доступ с главного экрана' : 'Quick access from your Home screen'}</span>
        </div>
        <button class="ni-btn" type="button" data-ni-action>${ru ? 'Установить' : 'Install'}</button>
        ${close}
      </div>`;
    }
  }

  function showInstallBanner(mode) {
    if (isStandalone()) return;
    const st = installState();
    if (st.dismissed || st.installed) return;
    if (st.shownAt && (Date.now() - st.shownAt) < INSTALL_RESHOW_MS) return;
    if (window.__ACTIVE_PAGE__ === 'splash' || window.__ACTIVE_PAGE__ === 'admin') return;
    installBannerMode = mode;
    mountInstallBanner();
    renderInstallBanner();
    saveInstallState({ shownAt: Date.now() });
  }

  function dismissInstallBanner() {
    hideInstallBanner();
    saveInstallState({ dismissed: true, dismissedAt: Date.now() });
  }

  async function promptInstall() {
    const ev = deferredInstallPrompt;
    if (!ev) { dismissInstallBanner(); return; }
    deferredInstallPrompt = null;
    try {
      ev.prompt();
      const choice = await ev.userChoice;
      if (choice && choice.outcome === 'accepted') {
        saveInstallState({ installed: true, installedAt: Date.now() });
      } else {
        saveInstallState({ dismissed: true, dismissedAt: Date.now() });
      }
    } catch {
      saveInstallState({ dismissed: true, dismissedAt: Date.now() });
    }
    hideInstallBanner();
  }

  function initInstallBanner() {
    if (installInitDone) return;
    installInitDone = true;
    if (isStandalone()) { saveInstallState({ installed: true }); return; }

    window.addEventListener('appinstalled', () => {
      saveInstallState({ installed: true, installedAt: Date.now() });
      hideInstallBanner();
    });

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      showInstallBanner('android');
    });

    if (isIosSafari()) setTimeout(() => showInstallBanner('ios'), 800);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
    if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();


// ──────────────────────────────────────────────────────────────
// Noor — visit counter + presence heartbeat
// One beacon per page load, then a quiet heartbeat every 2 minutes
// while the tab is visible, so the widget can show visits today and
// how many people are online right now. No cookies, no personal data:
// the id is a random string kept in sessionStorage for this tab only.
// ──────────────────────────────────────────────────────────────
(function () {
  try {
    if (location.pathname.indexOf('/admin') === 0) return;
    var key = 'noor-vid';
    var id = sessionStorage.getItem(key);
    if (!id) {
      id = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem(key, id);
    }
    var url = '/api/noor-hit?v=' + encodeURIComponent(id);
    function beat() {
      try {
        if (navigator.sendBeacon) { navigator.sendBeacon(url); return; }
        var img = new Image();
        img.src = url;
      } catch (e) {}
    }
    beat();
    setInterval(function () {
      if (document.visibilityState !== 'hidden') beat();
    }, 120000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') beat();
    });
  } catch (e) {}
})();
