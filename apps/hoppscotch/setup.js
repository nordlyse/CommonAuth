const base = "http://hoppscotch/backend/v1/onboarding";

const mail = {
  VITE_ALLOWED_AUTH_PROVIDERS: "EMAIL",
  MAILER_SMTP_ENABLE: "true",
  MAILER_USE_CUSTOM_CONFIGS: "true",
  MAILER_ADDRESS_FROM: "hoppscotch@common.localhost",
  MAILER_SMTP_HOST: "mentingo-mail",
  MAILER_SMTP_PORT: "1025",
  MAILER_SMTP_SECURE: "false",
  MAILER_TLS_REJECT_UNAUTHORIZED: "false",
  MAILER_SMTP_IGNORE_TLS: "true"
};

function wait(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

async function main() {
  for (let attempt = 1; attempt <= 60; attempt++) {
    try {
      const status = await fetch(base + "/status");
      if (status.ok) {
        const body = await status.json();
        if (body.onboardingCompleted) {
          console.log("Hoppscotch onboarding is ready");
          return;
        }
        const saved = await fetch(base + "/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(mail)
        });
        if (!saved.ok) {
          const detail = await saved.text();
          console.error("Hoppscotch onboarding returned " + saved.status + " " + detail);
          process.exit(1);
        }
        console.log("Hoppscotch onboarding is ready");
        return;
      }
    } catch (error) {
      console.log("Waiting for Hoppscotch");
    }
    await wait(2000);
  }
  console.error("Hoppscotch onboarding was not ready");
  process.exit(1);
}

main();
