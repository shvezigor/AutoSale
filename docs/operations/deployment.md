# Розгортання Sales AITO на Linux Docker host

Для первинного розгортання, міграції, масштабування або відновлення production у Hetzner спочатку використовуйте [`hetzner-production.md`](hetzner-production.md). Цей документ описує provider-neutral реліз уже підготовленого Docker host.

## Оновлення чинного сервісу

Для поточного Windows-хоста і запущеного Linux Compose використовуйте один сценарій [rollout.mjs](../../infra/scripts/rollout.mjs) через відповідну обгортку. Потрібні Node.js 24, Docker Compose v2 або новіший, Buildx та чистий checkout перевіреного SHA. Перед релізом перевірте свіжу копію PostgreSQL і MinIO та наявність місця для старих і нових образів. Звичайний реліз допускає тільки сумісні зміни схеми. Видалення колонок, тривалі блокування таблиць, ротацію облікових даних, зміну Caddyfile, мереж чи змінних середовища плануйте окремо.

### Підготовка образів

Збирайте й тестуйте на окремій машині тієї самої архітектури. На Windows перевірте `./infra/scripts/check-release-memory.ps1` і стан сайту ще до завантаження архіву образів. Передайте збирачу лише публічні значення `NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID` та `NEXT_PUBLIC_GOOGLE_PICKER_API_KEY`. Для інших змінних під час збірки достатньо `.env.example`. Підготуйте всі п’ять образів, включно зі службовими. Не зберігайте архів усередині checkout. Передайте його на хост захищеним каналом і виконайте `docker image load -i /private/release.tar` до перемикання.

```sh
node infra/scripts/rollout.mjs prepare .env.example
sha=$(git rev-parse HEAD)
docker image save -o /private/release.tar "autosale-api:$sha" "autosale-web:$sha" \
  "autosale-worker:$sha" "autosale-migrate:$sha" "autosale-database_roles:$sha"
```

Режим підготовки відхиляє збірку на активному Docker-проєкті. Див. [інцидент із підкачкою пам’яті](observability.md#перевірка-1-січня-2027-року). Навіть обмежений за CPU та пам’яттю збирач поділяє з робочим стеком фізичний диск і файл підкачки. На Windows потрібен PowerShell 7. Перед перемиканням `infra/scripts/check-release-memory.ps1` вимагає від 4 GiB доступної пам’яті. Він зупиняє реліз, якщо у двох із трьох вимірів різниця між private bytes і working set для vmmemWSL перевищує 4 GiB і Windows виконує понад 100 операцій читання сторінок за секунду. Це запобіжна евристика для цього хоста. Коли перевірка показує перевантаження, відкладіть реліз. Не запускайте навантажувальні тести на робочому Docker-хості.

### Перемикання

З того самого SHA на сервері запустіть одну з команд. Файл середовища лишається на хості. Для іншого домену задайте `DEPLOY_HEALTHCHECK_URL` з його публічним origin.

```powershell
./scripts/deploy-local.ps1 -EnvFile C:\path\to\.env
```

```sh
sh infra/scripts/deploy.sh
```

1. Docker резервує ім’я `autosale-release-lock` для всіх робочих дерев. Скрипт звіряє SHA образів, змінні запущених сервісів та ролі бази. До міграцій перевіряє публічні маршрути, потім запускає migrate і database_roles. Під час перемикання образи не збираються.
2. Тимчасові API та web працюють без спільних DNS-імен `api` і `web`. Тимчасовий web звертається до власного API. Перевірки охоплюють Docker health, Redis PING, PostgreSQL SELECT 1, сторінку входу і відмову анонімній сесії. Перед запуском Nest API до 30 секунд очікує підключення черг BullMQ, створених під час реєстрації модулів.
3. Caddy через внутрішній admin API застосовує копію активної конфігурації з двома заміненими адресами. Після перевірки `/health/live` та `/login` і 15 секунд для завершення запитів скрипт послідовно замінює основні API, web та worker. Воркер один, отримує до 120 секунд на завершення роботи. Поки він перезапускається, обробка завдань може затриматися. Після повторних перевірок Caddy повертається на основні імена. Не запускайте паралельно інші збірки, `compose up`, перезапуск Caddy чи відновлення БД.
4. Перевірте сайт і вхід у браузері, воркер та черги, callbacks і `infra/scripts/verify-edge-network-boundary.ps1 -Live`. Запишіть час, SHA, ID копії та неперевірені кроки. Відмова єдиного хоста, диска, проксі чи тунелю може перервати доступ. Поведінку довгих з’єднань і відкритих вкладок із попередніми JS-файлами перевіряйте окремо.

### Відновлення після перерваного релізу

До перемикання невдалий кандидат прибирається. Після перемикання сценарій повертає зачеплені сервіси з локальних тегів `rollback-<ідентифікатор>`. Міграції залишаються. Якщо відкат не підтверджено або процес обірвано, спочатку перевірте активні upstream-и через локальний admin API Caddy, `docker ps -a`, стан обох пар і час блокування. Не видаляйте резервну пару чи lock, доки вони можуть обслуговувати реліз. Відновіть основні сервіси з перевірених образів і звірте з’єднання з БД та Redis. Коли основні сервіси готові й змонтований Caddyfile збігається з чинною політикою, поверніть звичайні маршрути через `docker exec autosale-proxy-1 caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile`. Підтвердіть обидва публічні маршрути, дочекайтеся завершення старих запитів, зупиніть лише тимчасові контейнери цього релізу, потім видаліть його неактивний lock. Не запускайте загальне очищення Docker.

Регресійна перевірка `ROLLOUT_DOCKER_TEST=1 node --test infra/scripts/rollout.test.mjs` використовує окремий Compose-проєкт, реальний Caddy та синтетичні HTTP-сервіси. Вона перевіряє конфлікт блокування, відмову до перемикання, відкат і успішне оновлення з безперервними запитами. Для неї не потрібні облікові дані production.

## Реліз безпеки 2026-12-31

Codex завершив ручне оновлення production на чинному Windows-хості з Docker Desktop о 19:49 UTC. Після зупинки паралельної збірки етапи `scripts/deploy-local.ps1` виконано послідовно. Автодеплой залишився вимкненим.

- API `409f89079be4`, worker `81f6e6c1d757`, migrate і database_roles зібрано з `eea095bf9e1f9e36c434e48c172f1ff93452d195`. Перевірено версії залежностей, завантаження ExcelJS і обидва способи планування BullMQ в ізольованих образах API та worker.
- Вебінтерфейс оновлювався паралельно. Залишено образ `e32ae49302fc`. BuildKit вказує базову ревізію `ad3ae96fa4e8aac1a6d3fec54b8ad17ad3efe56e`, яка містить реліз безпеки з тими самими залежностями.
- Перед оновленням перевірено локальну копію `20261231T190939Z` за чотирма контрольними сумами, списком об’єктів PostgreSQL і вмістом архіву MinIO. Окрему копію поза хостом і пробне відновлення в цьому релізі не виконували. Попередні образи збережено з тегом `before-eea095bf`.
- Під час збірки й паралельної заміни вебконтейнера спостерігалися HTTP 502 та 530. Приблизно з 19:23 до 19:25 UTC сторінка `/uk` повертала 502. Доступ відновлено через тимчасовий вебконтейнер. Для заміни API також використано тимчасовий екземпляр. Обидва тимчасові контейнери прибрано. Стартові тайм-аути Redis в API припинилися після підключення.
- Завершено 85 міграцій, очікують 0. Перевірено обмежені ролі БД, стан і метрики API та worker, Redis, MinIO, мережеву ізоляцію, публічний `/health/live` та відсутність перезапусків. Воркера замінено за відсутності активних завдань.
- У браузері перевірено `/uk`, `/en` та `/login` на ширинах 375, 768 і 1440 px, валідацію порожньої форми та перенаправлення гостя. У чинній сесії перевірено завантаження дашборду, зміну періоду й повторне завантаження. Перевірено реєстрацію маршрутів webhook та OAuth і адреси повернення Google. Без окремого тестового акаунта не перевіряли новий вхід за паролем чи OAuth, реальні події провайдерів та надсилання повідомлень.

## Вимоги

- Linux x86_64/arm64, Docker Engine із Compose v2, Git і щонайменше 4 ГБ RAM.
- DNS домену спрямований на сервер; відкриті лише TCP 80/443 і адміністративний SSH.
- Репозиторій розгорнутий під окремим системним користувачем без root-login.
- `.env` створений із `.env.example`. Для tenant Google Sheets використовується OAuth; service-account JSON дозволений лише як тимчасовий development fallback і не потрібен у production.
- Основний Compose фіксує `NODE_ENV=production` для публічного API; значення `NODE_ENV` у кореневому `.env` не може його знизити. Ізольований lifecycle acceptance має окремий override для development. Якщо SMTP не налаштований, не обіцяйте роботу реєстрації, запрошень чи відновлення пароля; див. [`authentication.md`](authentication.md).
- `POSTGRES_API_PASSWORD`, `POSTGRES_WORKER_PASSWORD` і `POSTGRES_BACKUP_PASSWORD` — три різні URL-safe секрети щонайменше з 32 символів. Вони не збігаються з owner-паролем у `DATABASE_URL`.

Для поточного Windows-host секрети можна створити без їх виведення в консоль:

```powershell
& .\scripts\ensure-runtime-db-secrets.ps1 -EnvFile .\.env
```

Скрипт не змінює вже наявні валідні значення. Планову ротацію трьох role-секретів запускають тим самим скриптом із `-Rotate`, після чого одразу виконують повний deploy. `.env` не можна додавати до Git або копіювати в журнали.

## Реліз

Docker виключає з контексту збірки локальні `.env`, `.env.*` (крім `.env.example`), каталоги `secrets/`, результати Playwright, `backups/` і `artifacts/`. Резервні копії залишаються на диску та перевіряються окремо до релізу.

Перед збиранням перевірте за зафіксованим `pnpm-lock.yaml` повний і production-аудит (`corepack pnpm audit --audit-level moderate` та `corepack pnpm audit --prod --audit-level high`). Для окремого прототипу запустіть `npm audit --audit-level moderate` у `apps/web/dev-fixtures/settings-assistant-prototype`. CI виконує всі три перевірки до встановлення пакетів.

Для BullMQ 5.58.5 використовуйте разом зафіксований `cron-parser` 5, патч із `patches/` і тест `apps/worker/src/bullmq-scheduling.spec.ts`. Docker копіює патч до першого встановлення пакетів. Під час оновлення BullMQ перевірте обидва способи планування і вилучіть патч та відповідне перевизначення, коли бібліотека підтримуватиме новий API самостійно.

Після оновлення залежностей обов'язкові чиста збірка, перевірка типів, автоматичні тести й браузерна перевірка робочого кабінету та публічних маршрутів; сам успішний аудит не доводить сумісності релізу.

```sh
git fetch --all --prune
git checkout <approved-commit-or-tag>
chmod +x infra/scripts/*.sh
infra/scripts/deploy.sh
```

При першому розгортанні на порожньому хості або після офлайн-відновлення скрипт спочатку перевіряє Compose, збирає образи, запускає залежності й виконує одноразовий `prisma migrate deploy` під owner-ідентичністю. Потім одноразовий `database_roles` створює або обертає non-owner ролі `autosale_api`, `autosale_worker` та read-only `autosale_backup`; тільки після цього стартують runtime-контейнери з окремими URL. Backup-роль має `BYPASSRLS`, бо повна disaster-recovery копія повинна містити всі tenant-рядки, але не має прав запису, DDL, виконання прикладних функцій або членства в runtime-ролях. Її пароль передається лише ефемерному tools-контейнеру під час backup. Якщо міграція або provisioning завершується помилкою, API та worker нової версії не розгортаються. Після успіху перевірте `docker compose ps`, `/health/live`, вхід менеджера та внутрішні `/metrics`.

Після першого auth-релізу створіть платформного адміністратора або прив'яжіть наявну організацію за процедурою [`authentication.md`](authentication.md). Bootstrap ніколи не запускається автоматично під час старту контейнерів.

## Tenant lifecycle rollout

Після міграції перевірте, що API і worker підключені різними non-owner ролями, а worker слухає чергу `tenant-lifecycle`. Безпечний smoke-test обмежується `EXPORT` для виділеної fictional-організації: дочекайтеся `EXPORT_READY`, перевірте metadata SHA-256/розмір, завантажте через step-up і скасуйте запит після перевірки. Не створюйте production `DELETE`-запит під час smoke-test — він одразу заморожує нові бізнес-мутації.

Артефакт приватний і після step-up передається як same-origin attachment через API; внутрішня адреса object storage та ключ об'єкта не потрапляють у браузер. Metadata завантаження очищається після семи днів. Для `FAILED` спочатку усуньте причину за безпечним кодом, потім використайте retry в admin UI; не додавайте довільні BullMQ retries. Для помилково замороженої організації скасуйте активну підготовку видалення та перевірте `CANCELLED`. Повний чекліст: [`../acceptance/tenant-data-lifecycle-checklist.md`](../acceptance/tenant-data-lifecycle-checklist.md).

## Публічний origin для Meta каналів

Для Instagram/Facebook OAuth і Meta webhook API читає тільки `APP_PUBLIC_URL`. До
запуску встановіть його у кореневому `.env` в точний публічний HTTPS origin та
перезапустіть API/стек. Дозволений OAuth callback завжди має вигляд
`<APP_PUBLIC_URL>/api/integrations/instagram/callback` для Instagram або
`<APP_PUBLIC_URL>/api/integrations/facebook/callback` для Facebook, а спільний
webhook callback — `<APP_PUBLIC_URL>/webhooks/meta`.

Для локального тестування використовуйте призначений ngrok development domain
і тримайте Docker, комп'ютер та ngrok active. Для власного домену можна
використати named Cloudflare Tunnel: `cloudflared` створює вихідне з'єднання,
тому origin не потребує публічної IP-адреси або відкритого inbound port
forwarding. У поточному Compose тунель і Caddy спільно використовують мережу
`edge`; маршрут hostname має вести на `http://proxy:80`, **не** на host port.
Склад мереж навмисно вузький: `cloudflared` працює лише в `edge`, `proxy` — в
`edge` і `internal`, `web` — лише в ізольованій `internal`, а `api` і `worker` —
в `internal` та окремій неізольованій `provider_egress`. Остання потрібна для
вихідних DNS/HTTPS-запитів до Meta, Google, OpenAI та інших провайдерів;
`internal: true` сама по собі не має зовнішнього маршруту. `provider_egress`
не підключена до тунелю, proxy, web, PostgreSQL, Redis або MinIO. Не
підключайте API або worker до `edge`: це відкриває прямий обхід Caddy для
контейнерів цієї мережі й суперечить межі довіри `trust proxy` в API.
Перевіряйте конфігурацію скриптом
`infra/scripts/verify-edge-network-boundary.ps1`; після ручного мережевого
релізу запустіть його з `-Live`, щоб перевірити фактичні мережі контейнерів,
недоступність API/worker напряму з `edge`, вихідний DNS і HTTPS із API/worker
до Meta та здоровий маршрут через proxy. HTTPS-проба приймає будь-яку HTTP-
відповідь від `lookaside.fbsbx.com`: вона доводить мережевий шлях і TLS, але
не перевіряє доступ до конкретного медіа чи авторизацію провайдера. Для
контрольованої негативної перевірки скрипта на запущеному локальному Compose
стеку використовуйте `infra/scripts/verify-provider-egress-failure.spec.ps1`;
вона не надсилає клієнтських даних або повідомлень.
Caddy публікує 80/443 тільки на `127.0.0.1` для локальних перевірок. Не
відкривайте ці порти для LAN/Internet і не спрямовуйте інший контейнер на
`host.docker.internal:80`: loopback-binding не гарантує доступ із контейнера.
Перед зміною binding перевірте всі додаткові тунелі; застарілі Quick Tunnel
зупиніть або переналаштуйте на `proxy:80` у тій самій Docker-мережі.

Після зміни домену оновіть **і** Meta redirect URI, **і** Meta webhook
callback, потім повторіть webhook verification та приймальний OAuth-тест.
Детальні runbooks: [`../integrations/meta-instagram-oauth.md`](../integrations/meta-instagram-oauth.md)
та [`../integrations/meta-facebook-messenger.md`](../integrations/meta-facebook-messenger.md).

`FACEBOOK_MESSENGER_ENABLED` за замовчуванням має залишатися `false`. Для
контрольованої перевірки ввімкніть його одночасно в API і worker, виконайте
міграції, перевірте health та лише тоді під'єднайте тестову Page. Швидкий
відкат — повернути прапорець у `false` в обох сервісах і перезапустити їх;
збережені підключення та діалоги не видаляються.

## Google OAuth і приватні таблиці

У production використовується один Google Cloud застосунок AutoSale для всіх клієнтів. Кожен власник організації входить у власний Google-акаунт у Settings і через Picker дозволяє доступ лише до обраних ним файлів. Він не вводить Client ID, Client Secret або JSON-ключ.

Перед релізом:

1. Увімкніть Google Sheets API, Google Drive API та Google Picker API.
2. Налаштуйте OAuth consent screen, verified domain `sales-aito.com`, homepage, Privacy Policy і Terms.
3. Додайте origin `https://sales-aito.com` і callback `https://sales-aito.com/api/integrations/google/callback`.
4. Обмежте Picker API key точним production origin та Google Picker API.
5. Задайте `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`, `NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID` і `NEXT_PUBLIC_GOOGLE_PICKER_API_KEY` через deployment secrets/environment.
6. Не задавайте `GOOGLE_SERVICE_ACCOUNT_FILE` для production tenant operations.

Після зміни публічного домену одночасно оновіть callback у Google Console і `GOOGLE_OAUTH_REDIRECT_URI`. Повний checklist: [`../integrations/google-oauth-setup.md`](../integrations/google-oauth-setup.md).

## Відкат

Перейдіть на попередній перевірений Git tag і повторно запустіть deploy. Міграції БД мають бути backward-compatible; автоматичного downgrade Prisma немає. Якщо реліз містить несумісну міграцію даних, відновіть backup у контрольоване вікно за процедурою `backup-restore.md`.

Не копіюйте `.env`, OpenAI/Meta ключі чи Google JSON у Git, Docker image або CI artifacts.

## Комплектація та Telegram-сповіщення

- Worker також читає `APP_PUBLIC_URL`: він формує лише безпечне посилання на замовлення в особистому Telegram-сповіщенні.
- Після additive-міграції старі підтверджені замовлення з позиціями `UNASSESSED` обробляються пакетами до 25, від найстарішого. Повторний запуск безпечний.
- До передачі постачальнику менеджер перевіряє кожну позицію: `Є на складі` або `Треба замовити`. У Telegram постачальнику потрапляють тільки позиції `TO_ORDER`.
- Персональні сповіщення не містять ПІБ, телефону чи адреси клієнта. Користувач окремо керує трьома типами подій у **Налаштування → Telegram**.
- Після релізу перевірте метрики `procurement_assessment`, `procurement_transition`, `telegram_supplier_delivery` та `telegram_personal_alert`; дозволені лише обмежені значення `result`.
- Для відкату вимкніть worker попередньої версії перед запуском старого образу. Additive-поля та вже створені резерви залишаються в БД; не видаляйте їх вручну.

