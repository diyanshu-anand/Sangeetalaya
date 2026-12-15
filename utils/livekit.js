import { AccessToken, RoomServiceClient } from "livekit-server-sdk";

// Read env lazily so dotenv has always run first
const cfg = () => ({
    url: process.env.LIVEKIT_URL,               // wss://xxxx.livekit.cloud
    key: process.env.LIVEKIT_API_KEY,
    secret: process.env.LIVEKIT_API_SECRET,
});

const httpHost = () => cfg().url.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
const roomClient = () => new RoomServiceClient(httpHost(), cfg().key, cfg().secret);

export const getWsUrl = () => cfg().url;

export async function ensureRoom(name) {
    // emptyTimeout (seconds): LiveKit itself closes a room nobody is in
    await roomClient().createRoom({ name, emptyTimeout: 10 * 60, maxParticipants: 30 });
}

export async function closeRoom(name) {
    try {
        await roomClient().deleteRoom(name);
    } catch (err) {
        console.warn("closeRoom:", err.message); // already gone is fine
    }
}

// Returns array of identities (= our user ids) or null if we couldn't find out
export async function listIdentities(name) {
    try {
        const participants = await roomClient().listParticipants(name);
        return participants.map((p) => p.identity);
    } catch {
        return null;
    }
}

export async function createJoinToken({ identity, name, room, canPublish = true }) {
    const at = new AccessToken(cfg().key, cfg().secret, { identity, name, ttl: "3h" });
    at.addGrant({ roomJoin: true, room, canPublish, canSubscribe: true, canPublishData: true });
    return await at.toJwt(); // async in SDK v2; await is harmless on v1
}
