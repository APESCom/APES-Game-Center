# APES Neo AI setup

The Neo floating assistant is deployed on the public APES pages. The 3D avatar and chat panel load from:
- `assets/neo-assistant.js`
- `assets/neo-assistant.css`

The chat backend is the Supabase Edge Function `apes-neo`. It calls Gemini 2.5 Flash server-side. The provider key must never be placed in GitHub Pages or browser JavaScript.

## Required one-time setup

1. Create a Gemini API key in Google AI Studio: https://aistudio.google.com/app/apikey
2. Open Supabase Dashboard for project `kjnhcsyknsmaxvhylzup`.
3. Go to Edge Functions → Secrets.
4. Add a secret named exactly `GEMINI_API_KEY` and paste the key as its value.
5. Wait for the secret to become available, then reload the APES website.

Until this secret exists, Neo's chat endpoint intentionally returns `neo_ai_not_configured`; the robot UI can still appear.

## Deployment

Function slug: `apes-neo`  
Endpoint: `https://kjnhcsyknsmaxvhylzup.supabase.co/functions/v1/apes-neo`  
Runtime model: `gemini-2.5-flash`

The function is deployed with JWT verification disabled to allow guest visitors to use the public helper. Before promoting the assistant heavily, add abuse controls (per-IP or per-user rate limits, request quotas, and spending alerts) and consider requiring sign-in for higher usage. Never expose the provider API key to the browser.

## Scope and limitations

The initial version answers from the model's built-in knowledge and a small APES-specific system brief. It does not yet perform live web search, read private account data, inspect wallet balances, approve top-ups, or perform admin actions. It must not be treated as a payment authority.
