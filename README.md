# Adventure Rafting

Slovenian pre-meeting questionnaire for Blaž. "Pošlji" at the campfire emails the answers.
Answers and progress are saved in the visitor's browser. Sending does not clear them.

- `src/pages/index.astro` page, `src/questions.js` questions, `src/board.js` interactions and drawing, `src/pages/api/send.ts` email

## Local

    npm install
    npm run dev -- --host

Local runs do not send real email. The email is written to `.cloudflare/tmp/email/`.

## Deploy

Needs a domain on Cloudflare to send from. Free plan is enough.
Workers Builds uses `anze@kompozitor.si` by default. To change it, set `MAIL_FROM` in the build environment before running `npx cf build`.

1. Dashboard > Compute > Email Service > Email Sending > Onboard Domain.
2. On the free plan, verify stravs.a@gmail.com under Email Routing > Destination Addresses. The Worker can send only to this address.
3. Run `npx cf auth login`, then `MAIL_FROM=rafting@your-domain.com npm run deploy` using your onboarded domain. No secrets file is needed.
4. Open the deployed form, press "Pošlji" and check the inbox and spam folder.
