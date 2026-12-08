import email_validator
import django

email_validator.SPECIAL_USE_DOMAIN_NAMES = [
    name for name in email_validator.SPECIAL_USE_DOMAIN_NAMES if name != "localhost"
]

_django_setup = django.setup


def setup(set_prefix=True):
    _django_setup(set_prefix=set_prefix)
    from portal_name import connect_portal_name

    connect_portal_name()


django.setup = setup
