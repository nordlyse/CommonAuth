<?php

declare(strict_types=1);

namespace CommonAuth\SolidInvoice;

use Doctrine\ORM\EntityManagerInterface;
use SolidInvoice\UserBundle\Entity\User;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Security\Core\Authentication\Token\Storage\TokenStorageInterface;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Core\Exception\AuthenticationException;
use Symfony\Component\Security\Core\Exception\CustomUserMessageAuthenticationException;
use Symfony\Component\Security\Http\Authenticator\AbstractAuthenticator;
use Symfony\Component\Security\Http\Authenticator\Passport\Badge\UserBadge;
use Symfony\Component\Security\Http\Authenticator\Passport\Passport;
use Symfony\Component\Security\Http\Authenticator\Passport\SelfValidatingPassport;
use Symfony\Component\Security\Http\EntryPoint\AuthenticationEntryPointInterface;
use Symfony\Component\Security\Http\Event\LoginSuccessEvent;

/** Rejects requests that did not come from the token gate, including later session hits. */
final class CommonIdentityGuard implements EventSubscriberInterface
{
    public static function getSubscribedEvents(): array
    {
        return [KernelEvents::REQUEST => ['onKernelRequest', 8]];
    }

    public function onKernelRequest(RequestEvent $event): void
    {
        if (!$event->isMainRequest()) {
            return;
        }
        $request = $event->getRequest();
        if ($request->getPathInfo() === '/health') {
            return;
        }
        if (!CommonIdentity::accepted($request)) {
            $event->setResponse(new JsonResponse(['error' => 'Open SolidInvoice from CommonAuth.'], 401, [
                'Cache-Control' => 'private, no-store',
            ]));
        }
    }
}

/** Shared header checks for the gate secret and the verified CommonAuth identity. */
final class CommonIdentity
{
    public static function accepted(Request $request): bool
    {
        $file = getenv('COMMON_SSO_SECRET_FILE') ?: '/run/secrets/common_sso_secret';
        $secret = is_readable($file) ? trim((string) file_get_contents($file)) : '';
        $provided = $request->headers->get('Authorization', '');
        $subject = $request->headers->get('X-Common-Subject', '');
        $email = strtolower(trim($request->headers->get('X-Common-Email', '')));
        $username = rawurldecode($request->headers->get('X-Common-Username', ''));
        return strlen($secret) >= 32
            && hash_equals('Bearer ' . $secret, $provided)
            && $subject !== '' && strlen($subject) <= 255
            && (bool) filter_var($email, FILTER_VALIDATE_EMAIL)
            && $username !== '';
    }

    public static function email(Request $request): string
    {
        return strtolower(trim($request->headers->get('X-Common-Email', '')));
    }

    public static function username(Request $request): string
    {
        return rawurldecode($request->headers->get('X-Common-Username', ''));
    }
}

/** LoginSuccessEvent listeners can replace the authenticator response. Keep the identity JSON. */
final class CommonIdentityResponse implements EventSubscriberInterface
{
    public static function getSubscribedEvents(): array
    {
        return [LoginSuccessEvent::class => ['onLoginSuccess', -20]];
    }

    public function onLoginSuccess(LoginSuccessEvent $event): void
    {
        if ($event->getRequest()->getPathInfo() !== '/common-identity') {
            return;
        }
        $token = $event->getAuthenticatedToken();
        $event->setResponse(new JsonResponse([
            'email' => $token->getUser()->getUserIdentifier(),
            'subject' => $event->getRequest()->headers->get('X-Common-Subject'),
            'username' => CommonIdentity::username($event->getRequest()),
        ], 200, ['Cache-Control' => 'private, no-store']));
    }
}

/** Accepts identities only from the token gate over the private Docker network. */
final class CommonAuthenticator extends AbstractAuthenticator implements AuthenticationEntryPointInterface
{
    public function __construct(
        private readonly EntityManagerInterface $entityManager,
        private readonly TokenStorageInterface $tokenStorage,
    ) {
    }

    public function supports(Request $request): ?bool
    {
        // Keep the native session after the first verified login. Re-authenticating
        // every request fires LoginSuccessEvent again, and onboarding then redirects
        // to itself until the browser stops. The gate secret is still checked on
        // every request by CommonIdentityGuard, and a session for another email is
        // replaced here so a leftover cookie cannot keep the previous person.
        if ($request->getPathInfo() === '/common-identity') {
            return true;
        }
        $user = $this->tokenStorage->getToken()?->getUser();
        $email = CommonIdentity::email($request);
        if ($user instanceof User && strtolower((string) $user->getEmail()) === $email && $email !== '') {
            return false;
        }
        return true;
    }

    public function authenticate(Request $request): Passport
    {
        if (!CommonIdentity::accepted($request)) {
            throw new CustomUserMessageAuthenticationException('Open SolidInvoice from CommonAuth.');
        }
        $subject = $request->headers->get('X-Common-Subject', '');
        $email = CommonIdentity::email($request);
        $username = CommonIdentity::username($request);

        return new SelfValidatingPassport(new UserBadge($subject, function () use ($subject, $email, $username): User {
            $connection = $this->entityManager->getConnection();
            // Dedicated mapping keeps immutable Keycloak subjects bound to one native account.
            // An email change or email reuse requires an explicit administrative relink.
            $connection->executeStatement('CREATE TABLE IF NOT EXISTS common_identity_links (
                subject VARCHAR(255) PRIMARY KEY, email VARCHAR(180) NOT NULL UNIQUE)');
            $linked = $connection->fetchOne('SELECT email FROM common_identity_links WHERE subject = ?', [$subject]);
            $owner = $connection->fetchOne('SELECT subject FROM common_identity_links WHERE email = ?', [$email]);
            if (($linked !== false && $linked !== $email) || ($owner !== false && $owner !== $subject)) {
                throw new CustomUserMessageAuthenticationException('CommonAuth identity requires administrator review.');
            }
            $user = $this->entityManager->getRepository(User::class)->findOneBy(['email' => $email]);
            if (!$user instanceof User) {
                $user = new User();
                $user->setEmail($email);
                $user->setFirstName(mb_substr($username, 0, 45));
                // No shared password and no reusable CommonAuth password is stored.
                $user->setPassword(password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT));
                $user->setEnabled(true);
                $user->setVerified(true);
                $this->entityManager->persist($user);
                $this->entityManager->flush();
                // New users keep SolidInvoice's normal company onboarding.
                // Access to CommonAuth does not grant access to existing billing companies.
            }
            if (!$user->isEnabled() || !$user->isVerified()) {
                throw new CustomUserMessageAuthenticationException('SolidInvoice account is inactive or unverified.');
            }
            if ($user->getFirstName() !== mb_substr($username, 0, 45)) {
                $user->setFirstName(mb_substr($username, 0, 45));
                $this->entityManager->flush();
            }
            if ($linked === false) {
                $connection->executeStatement('INSERT INTO common_identity_links (subject,email) VALUES (?,?)', [$subject, $email]);
            }
            return $user;
        }));
    }

    public function onAuthenticationSuccess(Request $request, TokenInterface $token, string $firewallName): ?Response
    {
        if ($request->getPathInfo() === '/common-identity') {
            return new JsonResponse([
                'email' => $token->getUser()->getUserIdentifier(),
                'subject' => $request->headers->get('X-Common-Subject'),
                'username' => CommonIdentity::username($request),
            ], 200, ['Cache-Control' => 'private, no-store']);
        }
        return null;
    }

    public function onAuthenticationFailure(Request $request, AuthenticationException $exception): ?Response
    {
        return new JsonResponse(['error' => 'SolidInvoice identity validation failed. Contact your administrator.'], 403);
    }

    public function start(Request $request, ?AuthenticationException $authException = null): Response
    {
        return new JsonResponse(['error' => 'Open SolidInvoice from CommonAuth.'], 401);
    }
}
