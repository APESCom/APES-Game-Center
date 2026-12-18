import webpush from "npm:web-push@4.0.0";

// Generate once per APES environment. Never commit this output to GitHub.
const keys = webpush.generateVAPIDKeys();
console.log(JSON.stringify(keys, null, 2));
