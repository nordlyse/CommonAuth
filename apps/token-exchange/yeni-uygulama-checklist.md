# Ortak jeton kontrol listesi

Kısa liste. Ayrıntı `apps/token-exchange/yeni-uygulama.md` içindedir. İngilizcesi `apps/token-exchange/add-an-app-checklist.md` dosyasındadır.

`{id}` düğme ve istemci adıdır (`meerkat`). `{onek}` tarayıcı yoludur (`/meerkat`). Sırayı bozma. Lisans MIT veya Apache-2.0. Bu hosttaki mdBook MPL-2.0 lisanslıdır. `KC_HOSTNAME` değişmez. Bu hostu kullanan kişi o kullanımdan sorumludur.

## Hazırlık

- [ ] `{id}` ve `{onek}` aynı kökten.
- [ ] Uygulama `common-net` üzerinde. `common.localhost` Traefik takma adından çözülür. `extra_hosts` yok.

## Keycloak

- [ ] `keycloak/common-realm.json` içine gizli istemci `{id}` eklendi.
- [ ] Secret `{id}-secret`. Standard flow açık, direct access grant kapalı.
- [ ] Redirect URI tam adres. Web origin `http://common.localhost`.
- [ ] Aynı istemci çalışan realm’e de eklendi. JSON, dolu bir realm’i tek başına güncellemez.

## Portal jetonu

- [ ] `AudienceCatalog` satırı: id, etiket, `{onek}/`, iç adres.
- [ ] `findByRequestPath` bu öneki, varsa ikinci API önekini de, bu kayda bağlıyor.
- [ ] İstemci eklendikten sonra token-exchange yeniden başlatıldı.
- [ ] Günlük: `Token exchange permission is ready for {id}`.
- [ ] `http://common.localhost/login` ile tekrar girildi. Eski oturum silinir.

## Adres

- [ ] Portal kuralına `!PathPrefix({onek})` eklendi.
- [ ] Ayrı yönlendirici: `PathPrefix({onek})`, öncelik 50, middleware `common-token` sonra `frame`.

## Aynı kullanıcı

Birini işaretle.

- [ ] A: `home.html` giriş çağrısı portal e-postası ve adıyla uygulamanın kendi çerezini yazar. Sonra iframe `{onek}/` açılır.
- [ ] B: iframe doğrudan OIDC girişine gider. Keycloak şifre sormaz. Hesap `oidc_subject`, yoksa e-posta, yoksa `preferred_username` ile yazılır.

## Önek

Uygulama kök yolda çalışıyorsa:

- [ ] Proxy `{onek}/` keser, çerez yolunu `{onek}` altına alır, `Location` içindeki kapıyı ve kök yolu düzeltir.
- [ ] Çerçeve engeli kalkar. `X-Frame-Options: DENY` gizlenir.
- [ ] `/static` ve `/api` kök adresleri `{onek}` altına çevrilir. Upstream `ETag` iletilmez.
- [ ] Uygulama `serviceWorker.unregister` çağırıyorsa bu çağrı etkisizdir.
- [ ] Uygulama konteyneri yenilenince proxy de yeniden başlar.

## Sayfa ve servis çalışanı

- [ ] Düğme katalogdan gelir. `home.html` içine elle düğme yazılmaz.
- [ ] Özel ilk adres varsa `entryUrl` dalı eklendi. OIDC dönüşü belge sanılıp yutulmaz.
- [ ] `prefix-scope.js` listelerine `{onek}` eklendi. Kayıt sorgusu bir artırıldı (`?v=`).
- [ ] Yalnız token-exchange imajı yeniden kuruldu.

## Başlangıç dili

- [ ] Uygulama, tarayıcı dili varsa o dille başlar. Dil yoksa İngilizce başlar.
- [ ] Proxy `Accept-Language` başlığını iletir. Açılış betiği boş seçimin üstüne sabit dil yazmaz.

## Son bakış

- [ ] Düğme görünüyor ve ikinci şifre sormuyor.
- [ ] Uygulamadaki kişi `admin` / `admin@common.localhost`.
- [ ] Bir sayfa ve bir API çağrısı 200.
- [ ] Diğer uygulamaların düğmeleri hâlâ açılıyor.
- [ ] Uygulama, tarayıcı dili varsa o dille başlar. Dil yoksa İngilizce başlar.
