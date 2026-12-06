<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/75c9dd74-e7e0-449f-87d7-d80e66a736d0

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Copy [.env.example](.env.example) to `.env`, then set `GEMINI_API_KEY` and other required values in `.env`. Keep real secrets out of `.env.example` and never commit `.env`.
3. Run the app:
   `npm run dev`
