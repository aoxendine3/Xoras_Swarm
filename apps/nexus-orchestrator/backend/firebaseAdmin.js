var admin = require("firebase-admin");

// Load the service‑account key you just added
var serviceAccount = require("./serviceAccountKey.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

console.log("✅ Firebase Admin initialized");
module.exports = admin;
