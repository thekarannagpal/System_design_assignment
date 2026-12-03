export async function sendNotification(input: { userId: string; title: string; body: string }) {
  // Local demo provider. Replace this adapter with Firebase Admin SDK in production.
  if (process.env.MOCK_NOTIFICATIONS !== "false") {
    console.log("[MOCK PUSH]", JSON.stringify(input));
    return { provider: "mock", accepted: true };
  }
  throw new Error("FCM provider is not configured. Set up Firebase Admin credentials.");
}
