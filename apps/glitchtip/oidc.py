import os
import sys

sys.path.insert(0, "/code")
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "glitchtip.settings")

import django

django.setup()

from allauth.socialaccount.models import SocialApp

settings = {
    "server_url": "http://common.localhost/auth/realms/common",
    "verified_email": True,
}
app = SocialApp.objects.filter(provider="openid_connect", provider_id="keycloak").first()
if app is None:
    app = SocialApp(
        provider="openid_connect",
        provider_id="keycloak",
        name="Keycloak",
        client_id="glitchtip",
        secret="glitchtip-secret",
        settings=settings,
    )
else:
    app.name = "Keycloak"
    app.client_id = "glitchtip"
    app.secret = "glitchtip-secret"
    app.settings = settings
app.save()

from portal_name import backfill_portal_names

backfill_portal_names()
