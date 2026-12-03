# Meerkat CRM bağlama adımları

Sıra önemlidir. Üstteki adım bitmeden alttaki çalışmaz. Amaç, portalde giriş yapmış kişinin Meerkat’ı ikinci bir şifre olmadan açması ve Meerkat’ta aynı kişinin hesabının kullanılmasıdır.

Ortak jeton Keycloak’tadır. Portal jetonu `meerkat` audience’ı için yeniden imzalanır. Meerkat bu Bearer jetonunu kendi oturumu sanmaz. Ekranı, Keycloak OIDC dönüşünden sonra kendi `auth_token` çereziyle açar. Hesap, jetonun `preferred_username` ve `email` alanlarından gelir.

## 1. Keycloak istemcisi

Realm `common` içine gizli bir istemci ekle.

- İstemci adı: `meerkat`
- Secret: `meerkat-secret`
- Standard flow açık, direct access grant kapalı
- Redirect URI tam olarak `http://common.localhost/meerkat/api/v1/auth/oidc/callback`
- Web origin: `http://common.localhost`

Bu kayıt `keycloak/common-realm.json` içindedir. Realm daha önce içe alınmışsa JSON tek başına çalışan Keycloak’ı değiştirmez. Çalışan realm’e aynı istemciyi admin API ile de eklemek gerekir.

`exchange` istemcisinin bu audience için token exchange izni, token-exchange açılışında `ExchangePermissionSetup` tarafından eklenir. İstemci Keycloak’ta yokken servis başlarsa izin oluşmaz. Önce istemciyi ekle, sonra token-exchange sürecini yeniden başlat.

## 2. Audience listesi

`AudienceCatalog` içine bir satır ekle:

- id: `meerkat`
- yol: `/meerkat/`
- iç adres: `http://meerkat:8080`

`findByRequestPath` `/meerkat` ile başlayan istekleri bu audience’a bağlar. Traefik `GET /exchange/authorize` çağırınca dönen Bearer jetonunun `azp` değeri `meerkat` olur. Kullanıcı alanları (`sub`, `preferred_username`, `email`) portal jetonundaki kişiyle aynı kalır.

## 3. Traefik yolu

Portal yönlendiricisi `/meerkat` önekini yutmamalı. Kuralına `!PathPrefix(/meerkat)` ekle.

Ayrı bir yönlendirici `Host(common.localhost) && PathPrefix(/meerkat)` ile proxy’ye gider. Öncelik portalden yüksek olmalı. Middleware sırası `common-token`, sonra `frame` dir. `common-token` değişmiş jetonu `Authorization` başlığına koyar.

## 4. Uygulamanın OIDC ayarı

Meerkat imajı `ghcr.io/meerkatcrm/meerkat-crm` (MIT). Ortam değişkenleri:

| Değişken | Değer | Neden |
| --- | --- | --- |
| `FRONTEND_URL` | `http://common.localhost/meerkat` | Dönüş adresi buna `/api/v1/auth/oidc/callback` eklenerek kurulur |
| `OIDC_PROVIDER_URL` | `http://common.localhost/auth/realms/common` | Keycloak issuer adresi |
| `OIDC_CLIENT_ID` | `meerkat` | 1. adımdaki istemci |
| `OIDC_CLIENT_SECRET` | `meerkat-secret` | Aynı secret |
| `OIDC_PROVIDER_NAME` | `Common` | Giriş düğmesinde görünen ad |
| `OIDC_AUTO_PROVISION` | `true` | İlk girişte bu kişi için Meerkat hesabı eklenir |
| `OIDC_TRUST_EMAIL` | `true` | Keycloak e-postasını hesap eşlemesi için kabul eder |
| `DISABLE_PASSWORD_LOGIN` | `true` | İkinci şifre formu kapanır |
| `COOKIE_SECURE` | `false` | Adres http olduğu için |

Konteyner `common.localhost` adresini Traefik’in ağ takma adından çözmelidir. Host kapısına yönlendirmek Traefik kapalıyken bağlantıyı reddeder. Keşif belgesi ve kod değişimi bu adres üzerinden gider. Keycloak hazır olmadan süreç açılırsa OIDC kurulumu düşer; `depends_on: keycloak healthy` ve yeniden başlatma bunu toparlar.

## 5. Önek, çerez ve çerçeve

Meerkat kök yolda çalışır. Tarayıcı ise `/meerkat` altındadır. `apps/meerkat/proxy.nginx.conf` şunları yapar:

1. `/meerkat/` önekini kesip uygulamaya iletir.
2. `Set-Cookie` yolunu `/meerkat` altına taşır. OIDC durum çerezi aksi halde `/api/v1/auth/oidc/callback` yoluna yazılır ve dönüş isteği onu göndermez.
3. `Location` yanıtındaki `:8080` kapısını ve kök yolu `/meerkat/` yapar. Uygulamanın kendi nginx’i yönlendirmeyi dinlediği kapıya yazar. Aksi halde tarayıcı `common.localhost:8080` adresine gider ve sayfa açılmaz.
4. `X-Frame-Options: DENY` ve `frame-ancestors 'none'` başlıklarını kaldırır. Portal uygulamayı iframe içinde açar.
5. HTML içindeki `/static/` adreslerini `/meerkat/static/` yapar ve sayfanın başına `boot.js` ekler. Upstream `ETag` iletilmez; aksi halde tarayıcı 304 alır ve gövdesi değişmiş sayfanın eski kopyasını tutar. Bu betik, servis çalışanı iframe’i yönetmese de şunları yapar:
   - Kabuk adresini kök yola indirir. React yönlendiricisi `/` bekler.
   - `fetch` ve `XMLHttpRequest` içinde `/api/`, `/static/`, `/carddav` ve logo yollarını `/meerkat` altına yazar.
   - Tam sayfa gidişlerinde `/login` ve `/register` yollarını aynı öneke taşır.
   - `ServiceWorkerRegistration.unregister` çağrısını etkisiz bırakır. Meerkat açılışta kayıtlı servis çalışanını siler. Silinen kayıt portalın `prefix-scope.js` kaydıdır; silinirse diğer uygulamaların önek düzeltmesi de düşer.

## 6. Portal sayfası

`home.html` kişi düğmeye basınca iki iş yapar. İkisi de tarayıcıdan çıkar.

1. `POST /exchange/audiences/meerkat` jetonu ısıtır. Cevap sayfaya döner.
2. `startMeerkat` iframe adresini `/meerkat/api/v1/auth/oidc/login` yapar.

Bu adres Meerkat’ın OIDC girişidir. Meerkat tarayıcıyı Keycloak’a yollar. Portal oturumu duruyorsa Keycloak şifre sormadan kodu `/meerkat/api/v1/auth/oidc/callback` adresine geri verir.

## 7. Servis çalışanı

`prefix-scope.js` listesine `/meerkat` eklenir.

- Kabuk sayfaları (`/meerkat/`, `/meerkat/login`) iframe içinde kök yola indirilir. React yönlendiricisi `/` bekler.
- `/meerkat/api` ve `/meerkat/carddav` indirilmez. OIDC dönüşü bir yönlendirmedir; onu belge sanıp içeri almak Keycloak turunu bozar.
- İframe `/` olduktan sonra `/static` ve `/api` istekleri yine `/meerkat` önekine yazılır.

Sayfa kaydı `prefix-scope.js?v=19` olmalıdır. Eski çalışan duruyorsa tarayıcı bir kez yenilenir.

## 8. Aynı kullanıcı

Keycloak kullanıcısının e-postası ve `preferred_username` değeri ID token’da gelir. Meerkat sırayla şunları yapar:

1. Daha önce bağlanmış `oidc_subject` kaydını arar.
2. Yoksa aynı e-postalı hesabı bağlar. `OIDC_TRUST_EMAIL` bunu açar.
3. O da yoksa `OIDC_AUTO_PROVISION` ile yeni hesap ekler. Kullanıcı adı `preferred_username` olur: portalde `admin` ise Meerkat kullanıcısı `admin`, e-posta `admin@common.localhost` olur.

Meerkat bundan sonra kendi JWT’sini `auth_token` çerezine yazar. Ekran bu çereze bakar. Ortak kimlik Keycloak jetonundan gelir; Meerkat oturumu o kimlikten türetilir.
