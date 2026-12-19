const COPY = Object.freeze({
  ru: Object.freeze({
    polish: 'Прогресс сохраняется на этом устройстве. После входа родителя и привязки профиля он автоматически синхронизируется с сервером. Без соединения изменения остаются на устройстве и синхронизируются позже.',
    english: 'Прогресс английского хранится отдельно от польского. После входа родителя и привязки профиля он автоматически синхронизируется с сервером. Без соединения изменения остаются на устройстве и синхронизируются позже.'
  }),
  pl: Object.freeze({
    polish: 'Postępy są zapisywane na tym urządzeniu. Po zalogowaniu rodzica i połączeniu profilu są automatycznie synchronizowane z serwerem. Bez połączenia zmiany pozostają na urządzeniu i zsynchronizują się później.',
    english: 'Postępy z angielskiego są oddzielone od polskiego. Po zalogowaniu rodzica i połączeniu profilu są automatycznie synchronizowane z serwerem. Bez połączenia zmiany pozostają na urządzeniu i zsynchronizują się później.'
  })
});

export function getProgressSyncNotice(language = 'ru', course = 'polish') {
  const locale = language === 'ru' ? 'ru' : 'pl';
  const scope = course === 'english' ? 'english' : 'polish';
  return COPY[locale][scope];
}
