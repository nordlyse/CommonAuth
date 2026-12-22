#!/bin/sh
set -eu
# The pinned standalone binary extracts its embedded Symfony tree on first use.
solidinvoice console --version >/dev/null
app=''
for candidate in /root/.SolidInvoice/app_*; do
    if [ -f "$candidate/config/packages/security.php" ]; then app="$candidate"; break; fi
done
[ -n "$app" ] || { echo 'SolidInvoice extraction unavailable' >&2; exit 1; }
[ -s /run/secrets/common_sso_secret ] || { echo 'CommonAuth SSO secret is missing' >&2; exit 1; }
cp /opt/commonauth/CommonAuthenticator.php "$app/config/CommonAuthenticator.php"
cat > "$app/config/services_prod.php" <<'PHP'
<?php
use Symfony\Component\DependencyInjection\Loader\Configurator\ContainerConfigurator;
require_once __DIR__ . '/CommonAuthenticator.php';
return static function (ContainerConfigurator $container): void {
    $container->services()->set(\CommonAuth\SolidInvoice\CommonAuthenticator::class)
        ->file(__DIR__ . '/CommonAuthenticator.php')->autowire()->autoconfigure();
    $container->services()->set(\CommonAuth\SolidInvoice\CommonIdentityGuard::class)
        ->file(__DIR__ . '/CommonAuthenticator.php')->autowire()->autoconfigure();
    $container->services()->set(\CommonAuth\SolidInvoice\CommonIdentityResponse::class)
        ->file(__DIR__ . '/CommonAuthenticator.php')->autowire()->autoconfigure();
};
PHP
security="$app/config/packages/security.php"
if ! grep -q "CommonAuth" "$security"; then
    grep -q "'custom_authenticators' => \[OAuthAuthenticator::class\]" "$security" || {
        echo 'Unsupported SolidInvoice security configuration, refusing to start' >&2; exit 1;
    }
    sed -i "s/'custom_authenticators' => \[OAuthAuthenticator::class\]/'custom_authenticators' => [\\\\CommonAuth\\\\SolidInvoice\\\\CommonAuthenticator::class], 'entry_point' => \\\\CommonAuth\\\\SolidInvoice\\\\CommonAuthenticator::class, 'remember_me' => false/" "$security"
    # Native password login cannot switch away from the verified CommonAuth user.
    sed -i "/'default_target_path' => '_select_company',/d" "$security"
    sed -i "/'custom_authenticators' => \[\\\\CommonAuth/a\            'form_login' => false," "$security"
    # Remove the now-empty main form_login block only, not api_login's configuration.
    sed -i "/'form_login' => \[$/{N;/\n            \],/d;}" "$security"
fi
# Native layout generates a logout URL, but the gate rejects native account switching.
sed -i "s/, 'logout' => false//" "$security"
# Route only returns the identity already authenticated by the native firewall.
rm -f "$app/config/routes/prime.php"
cat > "$app/config/routes/common.php" <<'PHP'
<?php
use Symfony\Component\Routing\Loader\Configurator\RoutingConfigurator;
return static function (RoutingConfigurator $routes): void {
    $routes->add('common_identity', '/common-identity')->controller('unused')->methods(['GET']);
    $routes->add('_login_main', '/login')->controller('unused');
    $routes->add('_logout_main', '/logout')->controller('unused');
};
PHP
# This route is loaded via the standard routes directory imports in the base kernel.
# Install only an empty volume. Existing users, companies and configuration stay
# untouched on restart. SSO accounts are provisioned separately without admin
# roles or access to other users' billing companies.
if ! ls /etc/solidinvoice/solidinvoice.SOLIDINVOICE_INSTALLED.*.php >/dev/null 2>&1; then
    solidinvoice console solidinvoice:install --no-interaction \
        --database-driver=pdo_sqlite --database-name=/etc/solidinvoice/solidinvoice.db \
        --locale=en --admin-email=bootstrap@solidinvoice.invalid \
        --admin-password="$(cat /run/secrets/install_password)" \
        --application-url=http://common.localhost/solidinvoice --disable-telemetry
fi
# Always clear the compiled container when the mounted integration is updated.
solidinvoice console cache:clear --no-warmup --no-interaction >/dev/null
exec solidinvoice run --disable-https "$@"
