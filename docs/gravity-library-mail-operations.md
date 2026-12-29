# Gravity library sign-in email operations

- The library's registration and returning-member sign-in emails use the separate production Netlify secret `BREVO_LIBRARY_API_KEY`. Do not fall back to `BREVO_API_KEY`: the latter belongs to the Gravity Report newsletter/contacts integration.
- In Brevo, the library key is named **Gravity library sign-in emails**. It has Restricted access, with Transactional email set to All (the minimum available setting that allows sending). It does not grant other resource permissions. Keep the actual key out of source control, logs and client code.
- The credential is scoped to the production deploy context and available to Netlify Functions. A Netlify redeploy is required after changing the value. Replace the credential before its December 29, 2027 scheduled expiry or if it expires from 90 days of inactivity; never rotate the newsletter key as part of that repair.
- After rotation, test a registration email and returning-member email with an owned test address; verify actual arrival, one-time link redemption in a fresh session, protected reader access, and rejection on replay. A successful Brevo API response alone is not evidence of inbox delivery.
