# M-Pesa Expense Tracker

A personal expense tracker for M-Pesa. When you send money, pay a bill, withdraw cash or buy airtime, your phone forwards the confirmation message to your own backend. The backend parses it, saves it, categorizes it and sends you a push notification. A dashboard, installable as a PWA, shows where your money went.

It is a single-user tool that you host yourself. Your data lives in your own Postgres database.

> Not affiliated with, endorsed by or connected to Safaricom or M-Pesa. It reads the confirmation messages you already receive on your own phone and does not use any Safaricom API.

> **Read [Security and privacy](#security-and-privacy) before deploying with real data.** In its current form the dashboard has no login.

## Features

- Automatic capture of money-out messages: send money (to a person, a till or Pochi la Biashara), paybill, cash withdrawal and airtime.
- A parser built and tested against real message text. It copes with inconsistent spacing, casing and word order, and reads timestamps as East Africa Time.
- Duplicate-safe: each M-Pesa transaction code is stored once, so retries never create duplicates.
- Categories: seeded defaults, automatic categorization by recipient (categorize one payment and future payments to the same recipient follow), and inline recategorization.
- A push notification for every captured transaction, for example "Ksh 150 to AARON MWANGI".
- Dashboard with totals and charts for today, this week, this month and this year, a transaction table, and an Insights page with largest transactions, top payees and recurring payees.
- Installable PWA with an offline snapshot of the last loaded dashboard.
- Resilient phone-side capture: the macro waits for real connectivity and retries failed requests.
- Messages that look like an expense but fail to parse are stored in the `UnparsedMessage` table instead of being dropped.

## How it works

```mermaid
flowchart LR
    A["M-Pesa SMS"] --> B["Notification in your Messages app"]
    B --> C["MacroDroid on your phone"]
    C -->|"POST + secret header"| D["Next.js API route: /api/ingest"]
    D --> E["SMS parser"]
    E --> F[("Neon Postgres")]
    E --> G["Web Push to your phone"]
    F --> H["PWA dashboard"]
```

Your server cannot read your SMS inbox, so something on the phone has to forward each message. MacroDroid does that. It listens for the Messages notification rather than the SMS itself, because on some phones (this was needed on a Tecno phone running HiOS) the SMS trigger did not fire reliably in the background.

The server does everything else: it checks the secret, parses the text, saves the transaction, applies a category if it has seen the recipient before, and sends the push notification.

## Tech stack

- Next.js 16 (App Router), React 19, TypeScript
- Tailwind CSS v4, shadcn/ui, Recharts
- Postgres on Neon, with Prisma 6 using the Neon driver adapter (no native query engine)
- `web-push` and a hand-written service worker for notifications and offline caching
- Vitest for tests
- pnpm, deployed on Vercel
- MacroDroid on Android for capture

## Prerequisites

- Node.js 20.9 or newer, and pnpm. The repo pins its pnpm version, so `corepack enable` is the easiest way to get the right one.
- A free [Neon](https://neon.tech) account
- A free [Vercel](https://vercel.com) account. You can try the dashboard locally without it, but your phone needs a public URL to reach your backend.
- An Android phone with [MacroDroid](https://play.google.com/store/apps/details?id=com.arlosoft.macrodroid)
- Chrome or Edge while developing, for push notifications

## Quick start (run it locally)

### 1. Clone and install

```bash
git clone https://github.com/milk-in-a-bag/finance-tracker.git
cd finance-tracker
pnpm install
```

If pnpm reports ignored build scripts (`ERR_PNPM_IGNORED_BUILDS`), run `pnpm approve-builds`, approve them, then run `pnpm install` again.

### 2. Create the database

Create a project at [neon.tech](https://neon.tech) in a region close to you. From the connection details, copy two strings:

- the **pooled** connection string (the host contains `-pooler`)
- the **direct** connection string

### 3. Generate your secrets

```bash
# Shared secret the phone sends with every request
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Key pair for push notifications
pnpm exec web-push generate-vapid-keys
```

### 4. Create `.env`

Create a file named `.env` in the project root. It is gitignored, so do not commit it.

```env
# Neon pooled connection string (used by the app at runtime)
DATABASE_URL="postgresql://USER:PASSWORD@ep-xxxx-pooler.REGION.aws.neon.tech/neondb?sslmode=require"

# Neon direct connection string (used for migrations)
DIRECT_URL="postgresql://USER:PASSWORD@ep-xxxx.REGION.aws.neon.tech/neondb?sslmode=require"

# The secret you generated in step 3
WEBHOOK_SECRET="paste-the-random-hex-string"

# From `web-push generate-vapid-keys`
NEXT_PUBLIC_VAPID_PUBLIC_KEY="paste-public-key"
VAPID_PRIVATE_KEY="paste-private-key"
VAPID_SUBJECT="mailto:you@example.com"

# Base URL of the app, no trailing slash
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

### 5. Create the tables and seed the categories

```bash
pnpm prisma migrate deploy
pnpm prisma db seed
```

The seed creates eight default categories: Food, Transport, Rent, Bills, Airtime, Entertainment, Friends & Family and Miscellaneous. Edit `prisma/seed.ts` to change them. Running it twice is safe.

### 6. Start the app

```bash
pnpm dev
```

Open <http://localhost:3000> in Chrome and allow notifications when asked. That registers your browser for push notifications.

### 7. Send a test transaction

The message below is made up. Replace `YOUR_SECRET` with your `WEBHOOK_SECRET`.

```bash
curl -X POST http://localhost:3000/api/ingest \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: YOUR_SECRET" \
  -d '{"message":"ABC1D2EFGH Confirmed. Ksh100.00 sent to JOHN DOE on 19/8/26 at 12:43 PM. New M-PESA balance is Ksh95.40. Transaction cost, Ksh0.00. Amount you can transact within the day is 499,597.00."}'
```

On Windows PowerShell:

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/ingest `
  -Headers @{ "x-webhook-secret" = "YOUR_SECRET" } `
  -ContentType "application/json" `
  -Body '{"message":"ABC1D2EFGH Confirmed. Ksh100.00 sent to JOHN DOE on 19/8/26 at 12:43 PM. New M-PESA balance is Ksh95.40. Transaction cost, Ksh0.00. Amount you can transact within the day is 499,597.00."}'
```

You should get `{"status":"parsed","id":"...","autoCategorized":false}`. The transaction appears on the dashboard, and your browser shows a push notification. Sending the same message again returns `{"status":"duplicate"}`.

### 8. Run the tests

```bash
pnpm test:run
```

The unit tests cover the SMS parser and the categorization logic.

## Deploy to Vercel

1. Push your copy of the repo to GitHub, then create a new project in Vercel and import it.
2. Add all seven environment variables from `.env`. Set `NEXT_PUBLIC_APP_URL` to the production URL, for example `https://your-app.vercel.app`, with no trailing slash. If you do not know the URL yet, deploy once, add the variable, then redeploy. `NEXT_PUBLIC_` values are baked in at build time, so a redeploy is required after changing it.
3. Deploy. The build script runs `prisma generate` before `next build`, so no extra build settings are needed.
4. If production uses the same Neon database you set up locally, the tables already exist. If you created a separate production database, run `pnpm prisma migrate deploy` and `pnpm prisma db seed` against it. Run `migrate deploy` again whenever you change the schema.

Run `pnpm build` locally before pushing. `pnpm dev` does not fail on type errors, but the production build does.

## Connect your phone (MacroDroid)

### 1. Prepare the phone

- Install MacroDroid and grant it **Notification access** when it asks. It needs this to read notifications.
- Exclude MacroDroid from battery optimization. On phones with aggressive vendor battery managers (Tecno, Xiaomi, Oppo and similar), also enable **Autostart** for MacroDroid and lock it in the recent apps list. Without this the macro silently stops running in the background.
- Make sure M-Pesa messages produce a visible notification. If your Messages app mutes or hides them, MacroDroid never sees them.

### 2. Import the macro

1. Copy [`macrodroid/mpesa-ingest.macro`](macrodroid/mpesa-ingest.macro) to your phone (email, Drive, USB, a messaging app).
2. In MacroDroid open the menu and choose the import option (the wording varies by version), then pick the file.

### 3. Fill in your URL and secret

Open the imported macro and edit the **HTTP Request** action:

- **URL:** replace `https://YOUR-APP.vercel.app/api/ingest` with your own deployment URL.
- **Header:** under the header parameters, replace `PASTE_YOUR_WEBHOOK_SECRET_HERE` with your `WEBHOOK_SECRET`. Paste it rather than typing it. A trailing space in the header name or value breaks the request.

Optionally, edit the trigger to restrict it to your Messages app. By default it matches any notification containing "M-PESA".

### 4. Test it

Make a real transaction. The cheapest is Ksh 1 of airtime. Then open the macro's **System Log**. A working run ends with `HTTP response code: 201`. The transaction should appear on the dashboard and you should get a push notification.

To test against a local server instead of Vercel, expose port 3000 with a tunnel (VS Code port forwarding set to Public, or ngrok) and use that URL in the macro. While the tunnel is open, anyone with the URL can reach your local server. The secret only protects `/api/ingest`.

### What the macro does

| Step              | Behavior                                                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Trigger           | A notification whose text contains "M-PESA"                                                                                                            |
| Reset             | Sets `response_code` to 0                                                                                                                              |
| Connectivity loop | Up to 720 times: checks that the phone can reach the internet, and waits 30 seconds if not. This gives a ceiling of about 6 hours.                     |
| Send loop         | Up to 3 attempts, 5 seconds apart, POSTing `{"message":"<notification text>"}` with the secret header. Stops as soon as the server answers 200 or 201. |
| Failure log       | If the response is still not 200 or 201 after 3 attempts, writes an error line to the MacroDroid log                                                   |

Each running instance checks connectivity for itself. An earlier version used a shared "wait until trigger" step, and messages that arrived close together while the phone was offline could be lost.

The macro does not retry beyond those 3 attempts. If your server is down for more than about 20 seconds, that transaction is not delivered. The original SMS stays in your inbox, and you can replay it (see [Recovering missed transactions](#recovering-missed-transactions)).

<details>
<summary>Macro file (JSON)</summary>

MacroDroid imports this exact structure. It is the same content as `macrodroid/mpesa-ingest.macro`.

```json
{
  "macroExportVersion": 1,
  "macro": {
    "m_name": "M-Pesa Ingest",
    "m_description": "Forwards M-PESA notifications to the M-Pesa Tracker backend. Polls for real connectivity (up to 6 hours), then POSTs the message with up to 3 quick retries on failure.",
    "m_enabled": true,
    "m_completed": true,
    "m_GUID": 0,
    "aiGenerated": 1,
    "localVariables": [
      {
        "m_name": "response_code",
        "m_type": 1,
        "m_intValue": 0,
        "isLocalVar": true
      },
      {
        "m_name": "connectivity_ok",
        "m_type": 0,
        "m_booleanValue": false,
        "isLocalVar": true
      }
    ],
    "m_triggerList": [
      {
        "m_classType": "NotificationTrigger",
        "m_SIGUID": 0,
        "m_option": 0,
        "separateTitleAndMessage": true,
        "matchOptionTitle": 0,
        "matchOptionMessage": 2,
        "messageContent": "M-PESA",
        "ignoreCase": true
      }
    ],
    "m_actionList": [
      {
        "m_classType": "SetVariableAction",
        "m_SIGUID": 0,
        "m_variable": {
          "m_name": "response_code",
          "m_type": 1,
          "isLocalVar": true
        },
        "m_newIntValue": 0
      },
      {
        "m_classType": "LoopAction",
        "m_SIGUID": 0,
        "m_option": 0,
        "m_fixedOptionCount": 720
      },
      {
        "m_classType": "ConnectivityCheckAction",
        "m_SIGUID": 0,
        "site": "www.google.com",
        "timeout": 5000,
        "variable": {
          "m_name": "connectivity_ok",
          "m_type": 0,
          "isLocalVar": true
        },
        "blockActions": true
      },
      {
        "m_classType": "IfConditionAction",
        "m_SIGUID": 0,
        "m_constraintList": [
          {
            "m_classType": "MacroDroidVariableConstraint",
            "m_SIGUID": 0,
            "m_variable": {
              "m_name": "connectivity_ok",
              "m_type": 0,
              "isLocalVar": true
            },
            "m_booleanValue": true
          }
        ]
      },
      { "m_classType": "BreakFromLoopAction", "m_SIGUID": 0 },
      { "m_classType": "ElseAction", "m_SIGUID": 0 },
      {
        "m_classType": "PauseAction",
        "m_SIGUID": 0,
        "m_delayInSeconds": 30
      },
      { "m_classType": "EndIfAction", "m_SIGUID": 0 },
      { "m_classType": "EndLoopAction", "m_SIGUID": 0 },
      {
        "m_classType": "LoopAction",
        "m_SIGUID": 0,
        "m_option": 0,
        "m_fixedOptionCount": 3
      },
      {
        "m_classType": "HttpRequestAction",
        "m_SIGUID": 0,
        "requestConfig": {
          "requestType": 1,
          "urlToOpen": "https://YOUR-APP.vercel.app/api/ingest",
          "requestTimeOutSeconds": 30,
          "maxTotalDurationSeconds": 3600,
          "contentType": "application/json",
          "contentBodySource": 0,
          "contentBodyText": "{\"message\":\"{notification}\"}",
          "blockNextAction": true,
          "saveReturnCodeToVariable": true,
          "returnCodeVariableName": "response_code",
          "followRedirects": true,
          "headerParams": [
            {
              "paramName": "x-webhook-secret",
              "paramValue": "PASTE_YOUR_WEBHOOK_SECRET_HERE"
            }
          ]
        }
      },
      {
        "m_classType": "IfConditionAction",
        "m_SIGUID": 0,
        "m_isOrCondition": true,
        "m_constraintList": [
          {
            "m_classType": "MacroDroidVariableConstraint",
            "m_SIGUID": 0,
            "m_variable": {
              "m_name": "response_code",
              "m_type": 1,
              "isLocalVar": true
            },
            "m_intValue": 200
          },
          {
            "m_classType": "MacroDroidVariableConstraint",
            "m_SIGUID": 0,
            "m_variable": {
              "m_name": "response_code",
              "m_type": 1,
              "isLocalVar": true
            },
            "m_intValue": 201
          }
        ]
      },
      { "m_classType": "BreakFromLoopAction", "m_SIGUID": 0 },
      { "m_classType": "ElseAction", "m_SIGUID": 0 },
      {
        "m_classType": "PauseAction",
        "m_SIGUID": 0,
        "m_delayInSeconds": 5
      },
      { "m_classType": "EndIfAction", "m_SIGUID": 0 },
      { "m_classType": "EndLoopAction", "m_SIGUID": 0 },
      {
        "m_classType": "IfConditionAction",
        "m_SIGUID": 0,
        "m_isOrCondition": false,
        "m_constraintList": [
          {
            "m_classType": "MacroDroidVariableConstraint",
            "m_SIGUID": 0,
            "m_variable": {
              "m_name": "response_code",
              "m_type": 1,
              "isLocalVar": true
            },
            "m_intValue": 200,
            "m_intNotEqual": true
          },
          {
            "m_classType": "MacroDroidVariableConstraint",
            "m_SIGUID": 0,
            "m_variable": {
              "m_name": "response_code",
              "m_type": 1,
              "isLocalVar": true
            },
            "m_intValue": 201,
            "m_intNotEqual": true
          }
        ]
      },
      {
        "m_classType": "LogAction",
        "m_SIGUID": 0,
        "m_logText": "M-Pesa ingest failed after 3 attempts. Last response code: {lv=response_code}",
        "logLevel": 40
      },
      { "m_classType": "EndIfAction", "m_SIGUID": 0 }
    ],
    "m_constraintList": []
  },
  "globalVariables": [],
  "userIcons": null
}
```

</details>

### Recovering missed transactions

If the macro failed or MacroDroid was not running, send the original message text to the server yourself, using the same request as in the [test step](#7-send-a-test-transaction) with your real deployment URL. Replaying is safe: a transaction that already exists returns `{"status":"duplicate"}`. Each replay also sends a push notification.

## Install the dashboard on your phone

1. Open your deployment URL in Chrome on the phone.
2. Allow notifications when asked. The dashboard registers your browser for push on load.
3. Use the browser menu to install the app or add it to the home screen.

Every browser that grants permission receives the notifications. Subscriptions that stop working are removed automatically. Push delivery goes through the browser vendor's push service, and the payload is encrypted with your subscription's keys.

## Supported messages

The parser is written for Safaricom Kenya's English confirmation messages. It recognizes four expense types:

| Type         | Recognized by                     | Example (made up)                                                                                              |
| ------------ | --------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `SENT`       | `sent to NAME on`                 | `ABC1D2EFGH Confirmed. Ksh100.00 sent to JOHN DOE 0712345678 on 19/8/26 at 12:43 PM. ...`                      |
| `PAYBILL`    | `sent to NAME for account REF on` | `ABC1D2EFGH Confirmed. Ksh25.00 sent to KPLC PREPAID for account 12345678901 on 19/8/26 at 7:53 PM ...`        |
| `WITHDRAWAL` | `Withdraw KshN from AGENT`        | `ABC1D2EFGH Confirmed.on 10/6/26 at 3:16 PMWithdraw Ksh300.00 from 123456 - Agent Name New M-PESA balance ...` |
| `AIRTIME`    | `bought KshN of airtime`          | `ABC1D2EFGH confirmed.You bought Ksh50.00 of airtime on 22/8/26 at 3:23 PM.New M-PESA balance ...`             |

Notes:

- `SENT` covers payments to a person, a till and Pochi la Biashara. The SMS wording does not distinguish them, so category is what tells them apart. A person and a business with the same name stay separate if only one message includes a phone number.
- Messages containing none of "sent to", "Withdraw" or an airtime purchase are **ignored**. That covers money received, balance checks, promotions and system notices.
- Messages that contain one of those markers but do not match the exact patterns are saved to `UnparsedMessage` so you can review them and extend the parser.

## API reference

| Method and path                          | Auth                      | Purpose                                                                                                                                |
| ---------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/ingest`                       | `x-webhook-secret` header | Receives `{"message": "<raw SMS text>"}`                                                                                               |
| `GET /api/transactions`                  | none                      | Lists transactions with their category                                                                                                 |
| `GET /api/categories`                    | none                      | Lists categories                                                                                                                       |
| `GET /api/summary?period=`               | none                      | Totals, per-category totals and a time series. `period` is `today`, `week`, `month`, `year` or `all`. Defaults to all time if omitted. |
| `GET /api/insights?period=`              | none                      | Top spends, top payees, recurring payees, spend by type, fees and more. Same `period` values as summary; defaults to `all`.            |
| `PATCH /api/transactions/:id/categorize` | none                      | Body `{"categoryId": "..."}`. Updates the transaction and remembers the choice for that recipient.                                     |
| `POST /api/push/subscribe`               | none                      | Stores a browser push subscription                                                                                                     |

`POST /api/ingest` responses:

| Status | Body                                                    | Meaning                                                              |
| ------ | ------------------------------------------------------- | -------------------------------------------------------------------- |
| 201    | `{"status":"parsed","id":"...","autoCategorized":true}` | New transaction saved                                                |
| 200    | `{"status":"duplicate"}`                                | That transaction code was already stored                             |
| 200    | `{"status":"ignored"}`                                  | Not an expense message, nothing saved                                |
| 200    | `{"status":"unparsed"}`                                 | Looked like an expense but did not match, saved to `UnparsedMessage` |
| 400    | `{"error":"..."}`                                       | Missing or invalid `message`                                         |
| 401    | `{"error":"Unauthorized"}`                              | Wrong or missing secret                                              |
| 500    |                                                         | Server error, check your deployment logs                             |

## Configuration reference

| Variable                       | Used for                                                                                                        |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                 | Neon pooled connection string, used by the app at runtime                                                       |
| `DIRECT_URL`                   | Neon direct connection string, used by Prisma migrations                                                        |
| `WEBHOOK_SECRET`               | Shared secret checked on `/api/ingest`                                                                          |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Push notifications, public key (sent to the browser)                                                            |
| `VAPID_PRIVATE_KEY`            | Push notifications, private key (server only)                                                                   |
| `VAPID_SUBJECT`                | Contact for push services, a `mailto:` address                                                                  |
| `NEXT_PUBLIC_APP_URL`          | Base URL of the app. Server components use it to call the app's own API, so a wrong value breaks the dashboard. |

## Project structure

```
prisma/
  schema.prisma          Category, Transaction, CounterpartyRule, UnparsedMessage, PushSubscription
  migrations/
  seed.ts                default categories
macrodroid/
  mpesa-ingest.macro     importable MacroDroid macro
public/
  sw.js                  service worker: push notifications and offline cache
  icon-192.png, icon-512.png
src/
  app/
    api/
      ingest/route.ts
      transactions/route.ts
      transactions/[id]/categorize/route.ts
      categories/route.ts
      categories/stats/route.ts
      summary/route.ts
      insights/route.ts
      push/subscribe/route.ts
    dashboard/           dashboard page
    insights/            insights page
    manifest.ts          PWA manifest
  components/
    ui/                  shadcn/ui primitives
    web/                 app components
  lib/
    mpesa-parser.ts      SMS parser (+ mpesa-parser.test.ts)
    categorize.ts        categorization decision (+ categorize.test.ts)
    db.ts                the shared Prisma client, built with the Neon adapter
    period.ts            period helpers shared between summary and insights
```

## Development notes

- **Use the shared client.** Import `prisma` from `@/lib/db`. Do not call `new PrismaClient()` anywhere else. The client is generated with `engineType = "client"`, which requires the Neon driver adapter, and a bare client throws "Missing configured driver adapter".
- **Keep versions matched.** `@prisma/adapter-neon` must be on the same version as `prisma` and `@prisma/client`. A newer adapter silently fails to attach to an older client.
- **Generated types.** Import from `@/generated/prisma/client`.
- **Schema changes.** Edit `prisma/schema.prisma`, run `pnpm prisma migrate dev --name what-changed` locally, commit the migration, and run `pnpm prisma migrate deploy` against production when you deploy.
- **Adding or fixing an SMS format.**
  1. Copy the message and redact names, numbers and the transaction code.
  2. Add a failing test case to `src/lib/mpesa-parser.test.ts`.
  3. Add or adjust a pattern in `src/lib/mpesa-parser.ts`. Order matters: the more specific patterns (withdrawal, airtime, paybill) run before the generic `sent to` pattern.
  4. Run `pnpm test:run`.
- **Another timezone.** Timestamps are interpreted as UTC+3 (East Africa Time). To change that, edit the `+03:00` offset in `parseDateTime` in `src/lib/mpesa-parser.ts` and `EAT_OFFSET_MS` in `src/lib/period.ts`.

## Security and privacy

This is a single-user MVP, and the following matters before you put real data on a public URL.

- **The dashboard and its read and write endpoints have no authentication.** Only `/api/ingest` checks a secret. Anyone who knows your deployment URL can view your spending, change categories and subscribe their own browser to your notifications. Before using real data, put the app behind access control, for example middleware with basic auth or an auth provider, in a way that still lets `/api/ingest` through for your phone.
- Keep `.env` out of git. If `WEBHOOK_SECRET` or `VAPID_PRIVATE_KEY` leaks, replace it and redeploy, and update the secret in the macro.
- Each transaction stores the raw SMS text, which includes recipient names and phone numbers. Anyone with database access can read them.
- Push notifications carry the amount and recipient. They travel through the browser vendor's push service, encrypted with your subscription's keys.

## Troubleshooting

| Symptom                                                                | Likely cause and fix                                                                                                                                                      |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MacroDroid log shows `Unexpected char 0x20 ... in header name`         | A trailing space in the header name. Delete the field and retype `x-webhook-secret`.                                                                                      |
| Macro never runs on a real message                                     | The Messages notification is muted, MacroDroid lacks Notification access, or the phone's battery manager killed it. See [Prepare the phone](#1-prepare-the-phone).        |
| `HTTP response code: 401`                                              | The secret in the macro does not match `WEBHOOK_SECRET`. Check for trailing spaces.                                                                                       |
| `HTTP response code: 400`                                              | The body was not valid JSON. The `{notification}` text may be empty or contain a double quote.                                                                            |
| `HTTP response code: 500`                                              | Open the runtime logs for `/api/ingest` in your host. A common cause is a schema change deployed without running `pnpm prisma migrate deploy` on the production database. |
| Response is 200 but no transaction appears                             | The message was `ignored` or `unparsed`. Check the `UnparsedMessage` table, then see [Supported messages](#supported-messages).                                           |
| Dashboard returns a 500 and logs mention `ECONNREFUSED 127.0.0.1:3000` | `NEXT_PUBLIC_APP_URL` is unset or still `http://localhost:3000` in production. Set it and redeploy.                                                                       |
| `PrismaClientInitializationError: could not locate the Query Engine`   | The build is not using the adapter. Check `engineType = "client"`, that every file imports `prisma` from `@/lib/db`, and that the adapter version matches Prisma.         |
| `Missing configured driver adapter`                                    | Some file, including `prisma/seed.ts`, creates a `PrismaClient` without the adapter. Use the shared client.                                                               |
| `ERR_PNPM_IGNORED_BUILDS`                                              | Run `pnpm approve-builds`, approve the packages, then `pnpm install`.                                                                                                     |
| `EPERM ... rename` during `prisma generate` on Windows                 | The dev server has the engine file open. Stop `pnpm dev` and run it again.                                                                                                |
| `Registration failed - push service not available`                     | Use Chrome or Edge. Some embedded browsers, and Brave by default, block the push service.                                                                                 |

## Known limitations

- Expenses only. Money received is deliberately ignored.
- One user and one currency (KES).
- Written for Safaricom Kenya's English message wording. Formats it has not seen, such as Lipa Na M-Pesa till payments if your messages say "paid to", are ignored rather than captured.
- The macro gives up after about 20 seconds of server errors. See [Recovering missed transactions](#recovering-missed-transactions).
- The macro builds its JSON body by text substitution, so a message containing a double quote would produce an invalid request.
