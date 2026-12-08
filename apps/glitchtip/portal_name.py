def portal_username(extra):
    if not isinstance(extra, dict):
        return ""
    info = extra.get("userinfo") if isinstance(extra.get("userinfo"), dict) else {}
    token = extra.get("id_token") if isinstance(extra.get("id_token"), dict) else {}
    for source in (info, token, extra):
        username = source.get("preferred_username") or source.get("name")
        if username:
            return str(username)
    return ""


def apply_portal_name(user, extra):
    if user is None or getattr(user, "name", None):
        return
    username = portal_username(extra)
    if not username:
        return
    user.name = username
    if user.pk:
        user.save(update_fields=["name"])


def remember_social_login(sender, request, sociallogin, **kwargs):
    apply_portal_name(sociallogin.user, sociallogin.account.extra_data)


def connect_portal_name():
    from allauth.socialaccount.signals import pre_social_login

    pre_social_login.connect(remember_social_login, dispatch_uid="commonauth-portal-name")


def backfill_portal_names():
    from allauth.socialaccount.models import SocialAccount

    for account in SocialAccount.objects.select_related("user"):
        apply_portal_name(account.user, account.extra_data)
