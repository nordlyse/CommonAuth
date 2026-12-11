<?php
$path = '/var/www/html/data/master.db';
$dir = dirname($path);
if (!is_dir($dir)) {
    mkdir($dir, 0775, true);
}

$pdo = new PDO('sqlite:' . $path);
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec('CREATE TABLE IF NOT EXISTS global_settings (key TEXT PRIMARY KEY, value TEXT)');

$statement = $pdo->prepare('INSERT OR REPLACE INTO global_settings (key, value) VALUES (?, ?)');
$settings = [
    'oidc_enabled' => '1',
    'oidc_provider_name' => 'CommonAuth',
    'oidc_issuer' => 'http://common.localhost/auth/realms/common',
    'oidc_scopes' => 'openid profile email',
    'oidc_redirect_uri' => 'http://common.localhost/poznote/oidc_callback.php',
    'oidc_post_logout_redirect_uri' => 'http://common.localhost/poznote/login.php',
    'oidc_auto_create_users' => '1',
    'oidc_sync_email' => '1',
];
foreach ($settings as $key => $value) {
    $statement->execute([$key, $value]);
}
