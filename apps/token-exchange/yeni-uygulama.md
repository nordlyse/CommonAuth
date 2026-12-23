# Yeni bir uygulamayı ortak jotona bağlama

Bu liste, portalde giriş yapmış kişinin yeni bir uygulamayı ikinci şifre olmadan açması ve o uygulamada aynı kişinin hesabının kullanılması içindir. Aynı listenin İngilizcesi `apps/token-exchange/add-an-app.md` dosyasındadır. Kısa kontrol listesi `apps/token-exchange/yeni-uygulama-checklist.md` içindedir. Meerkat için doldurulmuş örnek `apps/meerkat/adimlar.md` dosyasındadır. Jetonun portalden uygulamaya gidişi `apps/token-exchange/aciklama.md` içindedir.

Sıra önemlidir. Üstteki adım bitmeden alttaki çalışmaz. Aşağıda `{id}` istemci ve düğme adıdır (`meerkat`), `{onek}` tarayıcı yoludur (`/meerkat`).

Ortak jeton Keycloak’tadır. Portal oturumu `common_session` çerezidir; bu çerez JWT değildir. Düğmeye basınca token-exchange, portal jetonunu `{id}` audience’ı için yeniden imzalar. Traefik bu Bearer değerini uygulamanın isteğine koyar. Birçok uygulama bu Bearer’ı kendi oturumu saymaz. Uygulama, jetonun `sub`, `preferred_username` ve `email` alanlarından kendi hesabını ve kendi çerezini türetir. Kullanıcı alanları uygulamadan uygulamaya değişmez. Uygulamaya göre değişen alan `azp` değeridir.

Lisans MIT veya Apache-2.0 olmalıdır. Bu hosttaki mdBook MPL-2.0 lisanslıdır ve bu host o uygulamayı sunduğu için durur. `KC_HOSTNAME` değeri `http://common.localhost/auth` olarak kalır. Bu hostu kullanan kişi o kullanımdan sorumludur.

## 1. Kimlik ve adres

Bir `{id}` ve bir `{onek}` seç. İkisi aynı kökten gelsin: `meerkat` ve `/meerkat`.

Uygulama `common-net` ağında durur. `common.localhost` adresini Traefik’in ağ takma adından çözmelidir. Host kapısına `extra_hosts` ile yönlendirmek, Traefik o kapıda dinlemiyorken bağlantıyı reddeder.

## 2. Keycloak istemcisi

Realm `common` içine gizli bir istemci ekle. Kayıt `keycloak/common-realm.json` dosyasındadır.

- `clientId`: `{id}`
- Secret: `{id}-secret`
- Standard flow açık, direct access grant kapalı
- `fullScopeAllowed`: true
- Redirect URI: uygulamanın Keycloak’a döneceği tam adres. Örnek: `http://common.localhost{onek}/api/v1/auth/oidc/callback`
- Web origin: `http://common.localhost`

Realm daha önce içe alınmışsa JSON tek başına çalışan Keycloak’ı değiştirmez. Aynı istemciyi çalışan realm’e admin API ile de ekle. Master kullanıcı `admin` / `admin`, sunucu `http://127.0.0.1:8080/auth`. Kimlik bilgisi ayrı bir `docker exec` çağrısında durmaz; iki komut aynı kabukta olmalıdır.

## 3. Audience listesi

`AudienceCatalog` içine bir satır ekle.

- id: `{id}`
- etiket: düğmede görünecek ad
- yol: `{onek}/`
- iç adres: konteynerin ağ adı ve kapısı, örneğin `http://{id}:8080`

`findByRequestPath` içine `{onek}` ile başlayan istekleri bu kayda bağla. Uygulamanın ikinci bir API öneki varsa (`/crm-api` gibi) onu da aynı kayda bağla.

Portal düğmesi bu listeden gelir. `GET /session` her kaydı `id`, `label` ve `path` olarak sayfaya verir. `home.html` içine elle düğme yazılmaz.

`ExchangePermissionSetup` açılışta her kayıt için `exchange-to-{id}` iznini ekler. İstemci Keycloak’ta yokken token-exchange başlarsa izin oluşmaz. Önce istemciyi ekle, sonra token-exchange sürecini yeniden başlat. Günlükte `Token exchange permission is ready for {id}` satırı görünmelidir.

Token-exchange yeniden başlayınca bellek içindeki portal oturumu silinir. `http://common.localhost/login` ile tekrar giriş yapılır.

## 4. Traefik yolu

Portal yönlendiricisinin kuralına `!PathPrefix(`{onek}`)` ekle. Portal önceliği 1 olduğu için bu satır yoksa istek uygulamaya değil portala gider.

Uygulama için ayrı bir yönlendirici ekle.

- Kural: `Host(common.localhost) && PathPrefix({onek})`
- Öncelik: portalden yüksek, örneğin 50
- Middleware: `common-token@docker`, sonra `frame@docker`
- Servis kapısı: uygulamanın ya da onun önündeki proxy’nin dinlediği kapı

`common-token`, `GET /exchange/authorize` çağırır ve dönen Bearer değerini `Authorization` başlığına koyar. Oturum yoksa cevap 401 olur ve gövde boştur. `frame`, sayfanın portal iframe’i içinde görünmesine izin verir.

## 5. Aynı kullanıcıyı uygulamaya yazmak

İki yoldan biri yeter. Uygulamanın kendi girişi hangisini konuşuyorsa onu kullan.

### A. Uygulamanın kendi giriş çağrısı

Sharkord, CRM, ClearFlask, Alexandrie ve Mentingo bu yoldadır. `home.html` içindeki `entryUrl`, düğmeye basılınca uygulamanın giriş adresine oturumdaki e-posta ve görünen ad ile bir istek atar. Uygulama kendi çerezini veya yerel kaydını yazar. Ardından iframe `{onek}/` yolunu açar.

Giriş çağrısı uygulamanın API’sine göre değişir. Ortak olan, ikinci şifre formunun açılmaması ve hesabın portal oturumundaki kişi olmasıdır.

### B. Uygulamanın Keycloak OIDC turu

Meerkat bu yoldadır. `entryUrl` iframe’i doğrudan OIDC girişine açar, örneğin `{onek}/api/v1/auth/oidc/login`. Uygulama tarayıcıyı Keycloak’a yollar. Portal oturumu duruyorsa Keycloak şifre sormadan kodu redirect URI’ye geri verir.

Uygulama hesabı şu sırayla bulur:

1. Daha önce bağlanmış `oidc_subject` kaydı.
2. Yoksa aynı e-posta. Bunun için uygulamanın Keycloak e-postasına güvenmesi gerekir.
3. O da yoksa `preferred_username` ile yeni hesap. Portalde `admin` ise uygulama kullanıcısı `admin`, e-posta `admin@common.localhost` olur.

OIDC ortamı en az şunları taşır: sağlayıcı `http://common.localhost/auth/realms/common`, istemci `{id}`, secret `{id}-secret`, dönüş adresi 2. adımdaki redirect URI. Şifre formu kapalı olsun. `COOKIE_SECURE` http adres için kapalı olsun. Konteyner Keycloak hazır olmadan açılırsa keşif düşer; `depends_on` ile Keycloak sağlıklı olduktan sonra başlasın. Düşerse Keycloak ayakta iken yeniden başlat.

## 6. Önek, çerez ve çerçeve

Uygulama kök yolda çalışıp tarayıcı `{onek}` altındaysa araya bir proxy koy. Traefik öneki kesmez; proxy keser.

Proxy şunları yapar:

1. `{onek}/` önekini kesip uygulamaya iletir.
2. `Set-Cookie` yolunu `{onek}` altına taşır. Aksi halde durum çerezi kök yola yazılır ve dönüş isteği onu göndermez.
3. `Location` içindeki iç kapıyı ve kök yolu `http://common.localhost{onek}/` yapar. Uygulamanın kendi nginx’i yönlendirmeyi dinlediği kapıya yazabilir. `absolute_redirect off` ve `port_in_redirect off` bu kapıyı dışarı sızdırmaz.
4. `X-Frame-Options: DENY` ve `frame-ancestors 'none'` başlıklarını kaldırır.
5. Uygulama `/static` veya `/api` gibi kökten adres kullanıyorsa HTML’deki bu adresleri `{onek}` altına çevirir ve sayfanın başına küçük bir betik ekler. Betik kabuk adresini kök yola indirir, `fetch` ve `XMLHttpRequest` içinde kalan kök adresleri `{onek}` altına yazar. Upstream `ETag` iletilmez; aksi halde tarayıcı 304 alır ve gövdesi değişmiş sayfanın eski kopyasını tutar.

Uygulama açılışta `serviceWorker.unregister` çağırıyorsa bu çağrıyı etkisiz bırak. Silinen kayıt portalın `prefix-scope.js` kaydıdır. Silinirse diğer uygulamaların önek düzeltmesi de düşer.

Proxy, upstream IP’sini açılışta önbelleğe alabilir. Uygulama konteyneri yeniden kurulunca proxy’yi de yeniden başlat. Aksi halde 502 gelir.

## 7. Portalın ilk adresi

`openSystem` her düğmede önce `POST /exchange/audiences/{id}` çağırır. Bu, jetonu ısıtır. Sonra `entryUrl` iframe adresini seçer.

Özel bir giriş yoksa `entryUrl` katalogdaki `{onek}/` yolunu kullanır. Ek fonksiyon gerekmez.

Özel bir ilk adres varsa `entryUrl` içine `{id}` dalı ekle.

- A yolunda: önce giriş çağrısı, sonra uygulamanın açılış yolu.
- B yolunda: OIDC giriş yolu. Bu bir belge değildir; servis çalışanı onu içine almamalıdır.

## 8. Servis çalışanı

`prefix-scope.js` içinde `{onek}` değerini `appPrefixes` ve `ownedPrefixes` listelerine ekle.

Uygulamanın yönlendiricisi `/` bekliyorsa kabuk gezintisini (`{onek}/`) iframe içinde kök yola indir. API, CardDAV ve OIDC dönüşü gibi gerçek yönlendirmeleri indirime alma. Onları belge sanmak Keycloak turunu bozar.

Kayıt adresindeki sorgu değerini bir artır (`prefix-scope.js?v=20` gibi). Aynı adreste eski çalışan duruyorsa tarayıcı yeni dosyayı almaz. Portal sayfası bir kez yenilenir.

Servis çalışanı ve portal sayfası token-exchange imajının içindedir. Bu iki dosya değişince yalnız token-exchange imajı yeniden kurulur. Mentingo ve CRM imajları yeniden kurulmaz.

## 9. Başlangıç dili

Uygulama, tarayıcının yerel dili uygulamada varsa o dille başlar. Tarayıcı dil listesindeki, uygulamanın gösterebildiği ilk dil kullanılır. O dil yoksa veya uygulama o dille başlayamıyorsa uygulama İngilizce başlar.

Desteklenen yerel dil varken yeni uygulama İngilizceye veya başka bir dile sabitlenmez. Önde bir proxy varsa tarayıcının `Accept-Language` başlığını iletir. Açılış betiği, tarayıcı bir dil seçmemişken sabit bir dil yazmaz.

## 10. Kontrol

1. `http://common.localhost/login` üzerinden `admin` / `admin` ile gir.
2. Yeni düğme görünsün. Görünmüyorsa katalog kaydı veya token-exchange süreci eskidir.
3. Düğme ikinci şifre sormadan uygulamayı açsın. Şifre soruyorsa redirect URI, OIDC adresi veya portal oturumu eksiktir.
4. Uygulamadaki kullanıcı adı `admin`, e-posta `admin@common.localhost` olsun.
5. Uygulama içindeki bir sayfa ve bir API çağrısı 200 dönsün. Kök `/api` veya `/static` 404 ise önek betiği veya servis çalışanı devreye girmemiştir.
6. Başka bir uygulamanın düğmesi hâlâ açılsın. Açılmıyorsa yeni uygulama portal servis çalışanını silmiştir.
7. Uygulama, tarayıcı dili varsa o dille başlasın. Dil yoksa İngilizce başlasın.
