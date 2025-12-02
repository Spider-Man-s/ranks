import WebSocket from "ws";
import fs from "fs";
import fetch from "node-fetch";

const COUNTER_FILE = "/data/counters.json";   // Render persistent disk

// Load counters or initialize
let counters = {};
if (fs.existsSync(COUNTER_FILE)) {
  counters = JSON.parse(fs.readFileSync(COUNTER_FILE));
} else {
  counters = {};
}

function saveCounters() {
  fs.writeFileSync(COUNTER_FILE, JSON.stringify(counters, null, 2));
}

function startWebSocket() {
  const ws = new WebSocket("wss://astro.streamelements.com");

  ws.on("open", () => {
    console.log("Connected → StreamElements Astro");

    ws.send(JSON.stringify({
      type: "subscribe",
      nonce: crypto.randomUUID(),
      data: {
        topic: "channel.activities",
        token: process.env.STREAMELEMENTS_JWT,
        token_type: "jwt"
      }
    }));
  });

  ws.on("message", (raw) => {
    const msg = JSON.parse(raw.toString());

    if (msg.type !== "message") return;
    if (msg.topic !== "channel.activities") return;

    const ev = msg.data;

    if (ev.type === "channelPointsRedemption" || ev.type === "redemption") {
      const reward = ev.data.rewardTitle?.toLowerCase();
      const username = ev.data.username;
      const userId = ev.data.providerId;

      if (reward === "first") {
        if (!counters[userId]) counters[userId] = 0;
        counters[userId]++;
        saveCounters();

        console.log(`FIRST → ${username} = ${counters[userId]}`);

        sendToChat(
          `@${username}, you have claimed First ${counters[userId]} times!`
        );
      }
    }
  });

  ws.on("close", () => {
    console.log("WS closed, reconnecting in 5s...");
    setTimeout(startWebSocket, 5000);
  });

  ws.on("error", (err) => {
    console.error("WS error:", err);
  });
}

// Twitch IRC message via API
async function sendToChat(message) {
  // Twitch IRC bridge through Helix:
  await fetch(`https://twitch-irc.chat/messages`, {
    method: "POST",
    headers: {
      "Client-ID": process.env.TWITCH_CLIENT_ID,
      "Authorization": `Bearer ${process.env.TWITCH_OAUTH}`
    },
    body: JSON.stringify({
      channel: process.env.TWITCH_CHANNEL,
      message
    })
  }).catch(e => console.error("Chat error:", e));
}

// Start listener
startWebSocket();
