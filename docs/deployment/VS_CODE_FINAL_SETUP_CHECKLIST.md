# VS Code Final Setup Checklist

- [ ] Install the project dependencies with `npm install`.
- [ ] Copy the root `.env.example` to `.env`:
  - PowerShell: `Copy-Item .env.example .env`
  - Git Bash: `cp .env.example .env`
- [ ] Add local credentials and configuration values to `.env`. Keep actual secrets out of `.env.example` and do not commit `.env`.
- [ ] Confirm `firebase-applet-config.json` is present and configured for the intended Firebase app. Do not put Firebase service-account private keys in this client configuration.
- [ ] Run `npm test`, `npm run lint`, and `npm run build`.
- [ ] Start the local application with `npm run dev`.
- [ ] For deployment, provide secrets through the hosting platform's secret manager and build with `npm run build`; do not upload `.env`.
