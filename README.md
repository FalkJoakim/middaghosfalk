# Middag hos Falk

Veckomeny med recept, inköpslista och veckobrev. Detta är en fristående kopia av
Lovable-projektet `falk-veckomeny` (veckomenyn.falk.pm). Den körs parallellt med
originalet tills vi bestämmer oss för att bara ha en.

| Del | Original (Lovable) | Den här kopian |
|---|---|---|
| Hosting | Lovable | Cloudflare Workers |
| Databas och inloggning | Lovable Cloud (Supabase) | Eget Supabase-projekt |
| AI-planering | Lovables AI-gateway | Anthropic API (Claude) |
| E-post | Lovables mejl-API | Resend |
| Domän | veckomenyn.falk.pm | middag.falk.pm |

## Regler för parallellkörning

1. **Lovable-versionen är facit.** Data kopieras bara i riktningen original → kopia.
2. **Bara originalet skickar veckobrevet.** Här är `NEWSLETTER_ENABLED=false`, så
   brev går bara till `NEWSLETTER_TEST_RECIPIENTS`.
3. **Inga schemalagda körningar här** förrän vi bestämt oss för att byta.
4. Pusha aldrig den här koden till `falk-veckomeny`, eftersom den synkas till Lovable.

## Uppsättning

### 1. Supabase
1. Skapa ett projekt (region Stockholm eller Frankfurt).
2. Kör migreringarna i `supabase/migrations/` i namnordning, antingen med
   `npx supabase link --project-ref <id>` följt av `npx supabase db push`,
   eller genom att klistra in dem i SQL-editorn.
3. Under **Authentication → Sign In / Providers**: aktivera Google (klient-id och
   hemlighet från Google Cloud Console). Lägg sedan till
   `https://middag.falk.pm/auth` och `http://localhost:3000/auth` som redirect-URL:er
   under **URL Configuration**.
4. **Viktigt:** när listan `allowed_emails` är tom får det *första* konto som loggar
   in tillgång till hushållet. Logga därför in själv direkt efter driftsättningen,
   eller lägg in din adress i förväg:
   `insert into allowed_emails (email) values ('din@adress.se');`

### 2. Lokalt
```sh
cp .env.example .env   # fyll i värdena
bun install
bun run dev
bunx vitest run --config vitest.config.ts
```

### 3. Cloudflare
```sh
bun run build
npx wrangler deploy --config .output/server/wrangler.json
```
Lägg in variablerna från `.env.example` som Variables och Secrets på Workern. Koppla
sedan domänen `middag.falk.pm` under **Settings → Domains & Routes**.

`VITE_*`-variablerna bakas in vid bygget, så de måste finnas i `.env` (eller i
CI-miljön) när du kör `bun run build`.

### 4. Resend
Verifiera avsändardomänen (`falk.pm` eller en underdomän) i Resend och sätt
`NEWSLETTER_FROM_EMAIL` till en adress på den domänen.

## Flytta data från Lovable Cloud
Ännu inte gjort. Tabellerna är samma, så en export per tabell (CSV eller SQL) från
originalet kan läsas in här. Användarkonton följer inte med: alla loggar in på nytt.

## Senare, om vi lämnar Lovable
- Schemalägg `POST /api/public/hooks/generate-next-week` (varje natt) och
  `POST /api/public/hooks/send-weekly-newsletter` (varje hel timme) med
  `Authorization: Bearer $MENU_CRON_TOKEN`, till exempel med en Cloudflare Cron Trigger
  eller GitHub Actions.
- Sätt `NEWSLETTER_ENABLED=true` och stäng av utskicket i Lovable *samma dag*.
- Flytta DNS för veckomenyn.falk.pm hit, eller låt den peka om till middag.falk.pm.
